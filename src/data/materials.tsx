import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { courses as demoCourses, type Course, type GeneratedChapter } from './catalog';

export type GenerationProgress = {
  stage: 'preparing' | 'roadmap' | 'lesson-quiz' | 'review' | 'saving';
  completedTopics?: number;
  totalTopics?: number;
};

export type Material = {
  id: string;
  courseId: string;
  fileName: string;
  pageCount: number;
  hasOriginal: boolean;
  textPageCount: number;
  status: 'extracted' | 'generating' | 'ready';
  generationError?: string;
  generationProgress?: GenerationProgress;
  canvasSource?: { courseId: string; courseTitle: string; fileId: string; title: string };
  chapters: GeneratedChapter[];
};
type CanvasEnrollment = { id: string; title: string; code: string };
type Library = { materials: Material[]; customCourses: Course[] };
type Upload = { material: Material; customCourse?: Course };
const emptyLibrary: Library = { materials: [], customCourses: [] };

const MaterialsContext = createContext<{
  courses: Course[];
  sampleCourse?: Course;
  canvasCourses: Course[];
  canvasConfigured: boolean | null;
  canvasLoading: boolean;
  canvasError: string;
  refreshCanvas: () => Promise<void>;
  materials: Material[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  addMaterial: (upload: Upload) => void;
  startGeneration: (materialId: string) => Promise<void>;
} | null>(null);

export async function readApi<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== 'object') {
    throw new Error(typeof body?.error === 'string' ? body.error : 'The local Pathify API could not be reached.');
  }
  return body as T;
}

export function uploadMaterial(file: File, courseId: string, courseTitle: string, progress: (value: number) => void) {
  return new Promise<Upload>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const params = new URLSearchParams({ name: file.name, courseId });
    if (courseId === 'new') params.set('courseTitle', courseTitle);
    xhr.open('POST', `/api/materials?${params}`);
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.responseType = 'json';
    xhr.timeout = 45_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100));
    };
    xhr.upload.onload = () => progress(100);
    xhr.onload = () => {
      if (xhr.status === 201 && xhr.response?.material) resolve(xhr.response);
      else reject(new Error(xhr.response?.error ?? 'The PDF could not be uploaded.'));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('The upload could not finish. Check the local server and try again.'));
    xhr.send(file);
  });
}

export function MaterialsProvider({ children }: { children: ReactNode }) {
  const [enrollments, setEnrollments] = useState<CanvasEnrollment[]>([]);
  const [canvasConfigured, setCanvasConfigured] = useState<boolean | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(true);
  const [canvasError, setCanvasError] = useState('');
  const canvasRequest = useRef(0);
  const [library, setLibrary] = useState(emptyLibrary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const current = await readApi<Library>(await fetch('/api/materials', { signal: AbortSignal.timeout(10_000) }));
      if (request !== latest.current) return;
      setLibrary(current);
      setError('');
    } catch {
      if (request === latest.current) setError('Saved course materials could not be loaded.');
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  const refreshCanvas = useCallback(async () => {
    const request = ++canvasRequest.current;
    setCanvasLoading(true);
    setCanvasError('');
    try {
      const signal = AbortSignal.timeout(35_000);
      const { configured } = await readApi<{ configured: boolean }>(await fetch('/api/canvas', { signal }));
      if (request !== canvasRequest.current) return;
      setCanvasConfigured(configured);
      if (!configured) {
        setEnrollments([]);
        return;
      }
      const { courses } = await readApi<{ courses: CanvasEnrollment[] }>(
        await fetch('/api/canvas/courses', { signal }),
      );
      if (request === canvasRequest.current) setEnrollments(courses);
    } catch (error) {
      if (request !== canvasRequest.current) return;
      setEnrollments([]);
      setCanvasError(error instanceof TypeError || !(error instanceof Error)
        ? 'Could not reach the local Canvas API.' : error.message);
    } finally {
      if (request === canvasRequest.current) setCanvasLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); void refreshCanvas(); }, [refresh, refreshCanvas]);
  const generating = library.materials.some((material) => material.status === 'generating');
  useEffect(() => {
    if (!generating) return;
    let stopped = false;
    let timer: number;
    const poll = async () => {
      await refresh();
      if (!stopped) timer = window.setTimeout(poll, 2500);
    };
    timer = window.setTimeout(poll, 2500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [generating, refresh]);

  const addMaterial = useCallback(({ material, customCourse }: Upload) => {
    latest.current += 1;
    setLibrary((current) => ({
      materials: [...current.materials.filter(({ id }) => id !== material.id), material],
      customCourses: customCourse
        ? [...current.customCourses.filter(({ id }) => id !== customCourse.id), customCourse]
        : current.customCourses,
    }));
    void refresh();
  }, [refresh]);

  const startGeneration = useCallback(async (materialId: string) => {
    const response = await fetch(`/api/materials/${materialId}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consent: true }),
      signal: AbortSignal.timeout(12_000),
    });
    const material = await readApi<Material>(response);
    latest.current += 1;
    setLibrary((current) => ({ ...current, materials: current.materials.map((item) => item.id === materialId ? material : item) }));
    void refresh();
  }, [refresh]);

  const { courses, canvasCourses } = useMemo(() => {
    const catalog = new Map([...demoCourses, ...library.customCourses].map((course) => [course.id, course]));
    for (const { id, title, code } of enrollments) {
      const courseId = `canvas-${id}`;
      catalog.set(courseId, {
        id: courseId, canvasCourseId: id, canvasCourseCode: code, title, shortTitle: title,
        color: 'blue', custom: true, chapters: [], objectives: [],
        description: 'Study from lecture PDFs imported from SJTU Canvas.',
      });
    }
    const courses = [...catalog.values()].map((course) => {
      const uploaded = library.materials.filter(({ courseId }) => courseId === course.id).flatMap(({ chapters }) => chapters);
      return uploaded.length ? { ...course, chapters: [...uploaded, ...course.chapters] } : course;
    });
    const byId = new Map(courses.map((course) => [course.canvasCourseId, course]));
    return { courses, canvasCourses: enrollments.flatMap(({ id }) => byId.get(id) ?? []) };
  }, [library, enrollments]);

  return <MaterialsContext.Provider value={{
    courses, sampleCourse: courses.find(({ id }) => id === 'CS301'),
    canvasCourses, canvasConfigured, canvasLoading, canvasError, refreshCanvas,
    materials: library.materials, loading, error, refresh, addMaterial, startGeneration,
  }}>
    {children}
  </MaterialsContext.Provider>;
}

export function useMaterials() {
  const value = useContext(MaterialsContext);
  if (!value) throw new Error('Materials provider is missing.');
  return value;
}
