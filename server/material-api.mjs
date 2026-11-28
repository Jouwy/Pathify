import { randomUUID } from 'node:crypto';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { generateFocus, generateMaterial } from './material-ai.mjs';
import { insertMaterialWithOriginal, listMaterials, originalPdfPath, readCanvasCourse, readMaterial, saveMaterial, saveOriginalPdf } from './material-store.mjs';
import { extractPdf, matchesSavedExtraction, MAX_PDF_BYTES, safePdfName } from './pdf.mjs';
import { ProviderError } from './provider.mjs';

const focusReasons = new Set(['overload', 'concept', 'start']);
const unavailable = 'Live AI is unavailable. Check the server’s AI configuration and try again.';
const pdfAssets = new Map([
  ['cmaps', /^[\w-]+\.bcmap$/],
  ['standard_fonts', /^[\w-]+\.(?:pfb|ttf)$/],
  ['iccs', /^[\w-]+\.icc$/],
  ['wasm', /^(?:jbig2|openjpeg|qcms_bg)\.wasm$|^(?:jbig2|openjpeg)_nowasm_fallback\.js$/],
]);
const pdfBody = express.raw({ type: 'application/pdf', limit: MAX_PDF_BYTES, inflate: false });
function requirePdf(req, res, next) {
  if (!req.is('application/pdf')) return res.status(415).json({ error: 'Upload a PDF file.' });
  next();
}

const json = express.json({ limit: '2kb', inflate: false });

async function publicMaterial(material, jobs) {
  const { id, courseId, fileName, bytes, createdAt, chapters, generationError, pages, canvasSource } = material;
  const hasOriginal = Boolean(await originalPdfPath(id, bytes));
  const generationProgress = chapters.length ? undefined : jobs.get(id);
  return {
    id, courseId, fileName, bytes, createdAt, chapters, generationError, canvasSource, hasOriginal, generationProgress,
    pageCount: pages.length,
    textPageCount: pages.filter(({ text }) => text).length,
    status: chapters.length ? 'ready' : generationProgress ? 'generating' : 'extracted',
  };
}

function materialError(error) {
  return error instanceof ProviderError ? error.message : 'Course material could not be processed locally. Try again.';
}

export function createMaterialApi(provider, catalog, getCanvasCourse) {
  const router = express.Router();
  const jobs = new Map();
  let activeFocus = 0;

  router.get('/', async (_req, res) => {
    const [materials, canvasCourse] = await Promise.all([listMaterials(), readCanvasCourse()]);
    const customCourses = new Map(materials.filter(({ customCourse }) => customCourse)
      .map(({ customCourse }) => [customCourse.id, customCourse]));
    if (canvasCourse) customCourses.set(canvasCourse.id, canvasCourse);
    res.json({ materials: await Promise.all(materials.map((material) => publicMaterial(material, jobs))), customCourses: [...customCourses.values()] });
  });

  router.post('/', requirePdf, pdfBody, async (req, res) => {
    const { name, courseId, courseTitle } = req.query;
    const fileName = safePdfName(name);
    if (!fileName || fileName.length > 180 || !fileName.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({ error: 'Choose a PDF with a filename of up to 180 characters.' });
    }

    let customCourse;
    if (courseId === 'new') {
      const title = typeof courseTitle === 'string' ? courseTitle.trim().replace(/[\p{Cc}\p{Cf}]/gu, '') : '';
      if (!title || title.length > 100) return res.status(400).json({ error: 'Enter a course name of up to 100 characters.' });
      customCourse = {
        id: `local-${randomUUID()}`,
        title,
        shortTitle: title,
        color: 'mint',
        description: 'Study from your uploaded lecture materials.',
        objectives: [],
        chapters: [],
        custom: true,
      };
    } else if (!catalog.some((course) => course.id === courseId)) {
      const canvasCourse = await readCanvasCourse();
      customCourse = canvasCourse?.id === courseId ? canvasCourse
        : (await listMaterials()).find((material) => material.customCourse?.id === courseId)?.customCourse;
      if (!customCourse && typeof courseId === 'string' && courseId.startsWith('canvas-')) {
        customCourse = await getCanvasCourse(courseId.slice(7));
      }
      if (!customCourse) return res.status(400).json({ error: 'Choose an existing course or create one.' });
    }

    const extracted = await extractPdf(req.body);
    if (extracted.error) return res.status(extracted.status ?? 422).json({ error: extracted.error });
    const material = {
      id: randomUUID(),
      courseId: customCourse?.id ?? courseId,
      customCourse,
      fileName,
      bytes: req.body.length,
      createdAt: new Date().toISOString(),
      pages: extracted.pages,
      chapters: [],
    };
    await insertMaterialWithOriginal(material, req.body);
    return res.status(201).json({ material: await publicMaterial(material, jobs), customCourse });
  });

  router.get('/pdf-assets/:directory/:name', (req, res) => {
    const { directory, name } = req.params;
    if (!pdfAssets.get(directory)?.test(name)) return res.sendStatus(404);
    const root = fileURLToPath(new URL(`../node_modules/pdfjs-dist/${directory}/`, import.meta.url));
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    return res.sendFile(name, { root, cacheControl: false });
  });

  router.get('/:id/original', async (req, res) => {
    const material = await readMaterial(req.params.id);
    const path = material && material.bytes <= MAX_PDF_BYTES && await originalPdfPath(material.id, material.bytes);
    if (!path) return res.status(404).json({ error: 'The original PDF is not saved locally.' });
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    res.set('Content-Security-Policy', "sandbox; default-src 'none'");
    res.attachment(material.fileName);
    // This route authorizes the exact UUID-backed file inside our private data directory.
    return res.type('application/pdf').sendFile(path, { cacheControl: false, dotfiles: 'allow' });
  });

  router.post('/:id/original', requirePdf, pdfBody, async (req, res) => {
    const material = await readMaterial(req.params.id);
    if (!material) return res.status(404).json({ error: 'Course material was not found.' });
    if (await originalPdfPath(material.id, material.bytes)) return res.json({ restored: false });
    const extracted = await extractPdf(req.body);
    if (extracted.error) return res.status(extracted.status ?? 422).json({ error: extracted.error });
    if (!matchesSavedExtraction(material, req.body, extracted.pages)) {
      return res.status(409).json({ error: 'This file does not match the saved PDF. Choose the original document.' });
    }
    const restored = await saveOriginalPdf(material.id, req.body);
    if (!restored && !await originalPdfPath(material.id, material.bytes)) {
      return res.status(409).json({ error: 'A local PDF already exists and could not be verified.' });
    }
    return res.json({ restored });
  });

  router.post('/:id/generate', json, async (req, res) => {
    if (req.body?.consent !== true) {
      return res.status(400).json({ error: 'Confirm that the extracted lecture text can be sent to the external AI provider.' });
    }
    const material = await readMaterial(req.params.id);
    if (!material) return res.status(404).json({ error: 'Course material was not found.' });
    if (material.chapters.length) return res.json(await publicMaterial(material, jobs));
    if (jobs.has(material.id)) return res.status(202).json(await publicMaterial(material, jobs));
    if (!provider) return res.status(503).json({ error: unavailable });
    if (jobs.size >= 1) return res.status(429).json({ error: 'Another PDF is generating now. Try again once it finishes.' });

    jobs.set(material.id, { stage: 'preparing' });
    const { generationError: previousError, ...pending } = material;
    let current = pending;
    void (async () => {
      try {
        await saveMaterial(pending);
        const chapters = await generateMaterial(provider, pending, async (draft) => {
          const checkpoint = { ...pending, draft };
          await saveMaterial(checkpoint);
          current = checkpoint;
        }, (progress) => jobs.set(material.id, progress));
        jobs.set(material.id, { stage: 'saving' });
        const { draft, ...completed } = current;
        await saveMaterial({ ...completed, chapters });
      } catch (error) {
        await saveMaterial({ ...current, generationError: materialError(error) }).catch(() => {
          console.error('Could not save the course material generation status.');
        });
      } finally {
        jobs.delete(material.id);
      }
    })();
    return res.status(202).json(await publicMaterial(pending, jobs));
  });

  router.post('/:id/focus', json, async (req, res) => {
    const { consent, chapterId, reason } = req.body ?? {};
    if (consent !== true) return res.status(400).json({ error: 'Confirm that this topic’s lecture text can be sent to the external AI provider.' });
    if (!focusReasons.has(reason)) return res.status(400).json({ error: 'Choose a Focus Assist reason.' });
    const material = await readMaterial(req.params.id);
    const chapter = material?.chapters.find((item) => item.id === chapterId);
    if (!chapter) return res.status(404).json({ error: 'The generated topic was not found.' });
    if (!provider) return res.status(503).json({ error: unavailable });
    if (activeFocus >= 2) return res.status(429).json({ error: 'Focus Assist is busy. Try again shortly.' });
    activeFocus += 1;
    try {
      return res.json(await generateFocus(provider, material, chapter, reason));
    } catch (error) {
      return res.status(502).json({ error: materialError(error) });
    } finally {
      activeFocus -= 1;
    }
  });

  router.use((error, _req, res, _next) => {
    if (error.status === 413) return res.status(413).json({ error: 'The request exceeds the upload limit (10 MB for PDFs).' });
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: 'The upload or request could not be read.' });
    return res.status(500).json({ error: materialError(error) });
  });
  return router;
}
