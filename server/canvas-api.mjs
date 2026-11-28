import { createHash } from 'node:crypto';
import express from 'express';
import { CanvasError, canvasConfig, canvasId, downloadCanvasPdf, listCanvasCourses, listCanvasMaterials } from './canvas.mjs';
import { insertMaterialWithOriginal, originalPdfPath, readCanvasCourse, readMaterial, saveOriginalPdf, selectCanvasCourse } from './material-store.mjs';
import { extractPdf, matchesSavedExtraction, MAX_PDF_BYTES, safePdfName } from './pdf.mjs';

const json = express.json({ limit: '1kb', inflate: false });

function importId(courseId, fileId) {
  const digest = createHash('sha256').update(`sjtu-canvas/${courseId}/${fileId}`).digest('hex');
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}-${digest.slice(16, 20)}-${digest.slice(20, 32)}`;
}

function courseRecord(course) {
  return {
    id: `canvas-${course.id}`,
    canvasCourseId: course.id,
    canvasCourseCode: course.code,
    title: course.title,
    shortTitle: course.title,
    color: 'blue',
    description: 'Study from lecture PDFs imported from SJTU Canvas.',
    objectives: [],
    chapters: [],
    custom: true,
  };
}

export function createCanvasApi() {
  const router = express.Router();
  const config = canvasConfig();
  let courseList;
  const materialLists = new Map();
  let activeImport = false;

  function requireConfig() {
    if (!config) throw new CanvasError(503, 'Configure SJTU Canvas in the local server environment to connect.');
    return config;
  }

  function loadCourses() {
    if (courseList && Date.now() < courseList.until) return courseList.request;
    const request = listCanvasCourses(requireConfig()).catch((error) => {
      if (courseList?.request === request) courseList = undefined;
      throw error;
    });
    courseList = { request, until: Date.now() + 60_000 };
    return request;
  }

  async function getCourse(id) {
    if (!canvasId(id)) return null;
    const enrolled = (await loadCourses()).find((course) => course.id === id);
    return enrolled ? courseRecord(enrolled) : null;
  }

  async function requestedCourse(id) {
    if (id === undefined) {
      const selected = await readCanvasCourse();
      if (selected) return selected;
      throw new CanvasError(409, 'Select a Canvas course first.');
    }
    const course = await getCourse(canvasId(id));
    if (!course) throw new CanvasError(404, 'Choose a course from your accessible Canvas courses.');
    return course;
  }

  function loadMaterials(course) {
    const id = course.canvasCourseId;
    const cached = materialLists.get(id);
    if (cached && Date.now() < cached.until) return cached.request;
    const request = listCanvasMaterials(requireConfig(), id).catch((error) => {
      if (materialLists.get(id)?.request === request) materialLists.delete(id);
      throw error;
    });
    materialLists.set(id, { request, until: Date.now() + 60_000 });
    return request;
  }

  router.get('/', async (_req, res) => {
    res.json({ configured: Boolean(config), course: await readCanvasCourse() });
  });

  router.get('/courses', async (_req, res) => {
    const [courses, course] = await Promise.all([loadCourses(), readCanvasCourse()]);
    return res.json({ courses, course });
  });

  router.post('/course', json, async (req, res) => {
    const id = canvasId(req.body?.courseId);
    if (!id) throw new CanvasError(400, 'Choose one Canvas course.');
    const existing = await readCanvasCourse();
    if (existing) {
      if (existing.canvasCourseId === id) return res.json({ course: existing });
      throw new CanvasError(409, 'This workspace already has a selected Canvas course.');
    }

    const selected = await getCourse(id);
    if (!selected) throw new CanvasError(404, 'Choose a course from your accessible Canvas courses.');
    if (await selectCanvasCourse(selected)) return res.status(201).json({ course: selected });
    const saved = await readCanvasCourse();
    if (saved?.canvasCourseId === id) return res.json({ course: saved });
    throw new CanvasError(409, 'This workspace already has a selected Canvas course.');
  });

  router.get('/materials', async (req, res) => {
    return res.json(await loadMaterials(await requestedCourse(req.query.courseId)));
  });

  router.post('/import', json, async (req, res) => {
    const fileId = canvasId(req.body?.fileId);
    if (!fileId) throw new CanvasError(400, 'Choose one Canvas lecture PDF.');
    const course = await requestedCourse(req.body?.courseId);
    const id = importId(course.canvasCourseId, fileId);
    const existing = await readMaterial(id);
    const restoreOriginal = req.body?.restoreOriginal === true;
    if (restoreOriginal && !existing) throw new CanvasError(404, 'The previously imported PDF could not be found.');
    if (existing && (!restoreOriginal || await originalPdfPath(id, existing.bytes))) {
      return res.json({ materialId: id, imported: false });
    }
    if (existing && (existing.canvasSource?.courseId !== course.canvasCourseId || existing.canvasSource.fileId !== fileId)) {
      throw new CanvasError(409, 'This PDF does not match the saved Canvas import.');
    }
    if (activeImport) throw new CanvasError(429, 'A Canvas PDF import is already in progress.');

    activeImport = true;
    try {
      const { groups } = await loadMaterials(course);
      const selected = groups.flatMap(({ files }) => files).find((file) => file.id === fileId);
      if (!selected) throw new CanvasError(404, 'Choose a PDF listed in the selected Canvas course.');
      if (selected.bytes > MAX_PDF_BYTES) throw new CanvasError(413, 'This Canvas PDF exceeds the 10 MB limit.');
      const { file, buffer } = await downloadCanvasPdf(requireConfig(), course.canvasCourseId, fileId);
      const extracted = await extractPdf(buffer);
      if (extracted.error) throw new CanvasError(extracted.status ?? 422, extracted.error);
      if (existing) {
        if (!matchesSavedExtraction(existing, buffer, extracted.pages)) {
          throw new CanvasError(409, 'Canvas now serves a different PDF. Your saved course material has been preserved.');
        }
        const restored = await saveOriginalPdf(id, buffer);
        if (!restored && !await originalPdfPath(id, existing.bytes)) {
          throw new CanvasError(409, 'A local PDF already exists and could not be verified.');
        }
        return res.json({ materialId: id, imported: false, restored });
      }
      const title = safePdfName(file.title);
      const stem = title.replace(/\.pdf$/i, '').slice(0, 176).trim() || `lecture-${fileId}`;
      const stored = await insertMaterialWithOriginal({
        id,
        courseId: course.id,
        customCourse: course,
        fileName: `${stem}.pdf`,
        canvasSource: { courseId: course.canvasCourseId, courseTitle: course.title, fileId, title: file.title },
        bytes: buffer.length,
        createdAt: new Date().toISOString(),
        pages: extracted.pages,
        chapters: [],
      }, buffer);
      return res.status(stored ? 201 : 200).json({ materialId: id, imported: stored });
    } finally {
      activeImport = false;
    }
  });

  router.use((error, _req, res, _next) => {
    if (error instanceof CanvasError) return res.status(error.status).json({ error: error.message });
    if (error.status === 413) return res.status(413).json({ error: 'The Canvas request was too large.' });
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: 'The Canvas request could not be read.' });
    return res.status(500).json({ error: 'Canvas state could not be read or saved locally.' });
  });
  return { router, getCourse };
}
