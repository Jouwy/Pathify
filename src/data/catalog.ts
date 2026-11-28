import data from './catalog.json';
import { canvasDisplayTitle, splitCanvasLabel } from './canvasDisplay';

export type Format = 'summary' | 'example' | 'steps';
export type Duration = 5 | 10 | 20;
export type FocusReason = 'overload' | 'concept' | 'start';
export type Preferences = { duration: Duration; format: Format };

export interface Question {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  source: string;
}

export interface BinarySearchTrace {
  title: string;
  values: number[];
  target: number;
  steps: { low: number; high: number; mid: number; explanation: string }[];
}

export interface ExampleTable {
  title: string;
  headers: string[];
  rows: string[][];
}

interface ChapterFields {
  id: string;
  title: string;
  description: string;
  minutes: number;
  prerequisites: string[];
  objectives: string[];
  noteSections: { id: string; title: string; body: string }[];
  lesson: { summary: string; example: string; steps: string[] };
  quiz: Question[];
  workedExample?: BinarySearchTrace | ExampleTable;
}

type Evidence = { page: number; quote: string };

export type GeneratedChapter = ChapterFields & {
  generated: {
    materialId: string;
    fileName: string;
    pages: number[];
    roadmapEvidence: Evidence[];
    lessonEvidence: Evidence[];
    explanation: string;
    definitions: { term: string; definition: string }[];
    flaggedQuestions: { prompt: string; reason: string }[];
  };
};

export type DemoChapter = ChapterFields & {
  generated?: undefined;
  exercise: { prompt: string; answer: string };
  focus: Record<FocusReason, { text: string; source: string }>;
};

export type Chapter = DemoChapter | GeneratedChapter;

export function isGenerated(chapter: Chapter): chapter is GeneratedChapter {
  return chapter.generated !== undefined;
}

export interface Course {
  id: string;
  title: string;
  shortTitle: string;
  color: string;
  description: string;
  objectives: string[];
  chapters: Chapter[];
  custom?: boolean;
  canvasCourseId?: string;
  canvasCourseCode?: string;
}

export const courses: Course[] = data;
export const coursePath = (course: Course) => `/courses/${course.id.toLowerCase()}`;
export const courseTitle = (course: Course) => course.canvasCourseId ? canvasDisplayTitle(course.title) : course.title;
export const courseLabel = (course: Course) => course.custom ? courseTitle(course) : course.id;
export const canvasCourseCode = (course: Course) =>
  splitCanvasLabel(course.canvasCourseCode ?? '')?.code ?? splitCanvasLabel(course.title)?.code ?? 'Course code unavailable';
export const canvasMaterialsPath = (course: Course) => `/canvas/${course.canvasCourseId}`;
export const materialPdfPath = (course: Course, materialId: string, page?: number) =>
  `${coursePath(course)}/materials/${materialId}${page ? `?page=${page}` : ''}`;
export const chapterPath = (course: Course, chapter: Chapter) => `${coursePath(course)}/${chapter.id}`;
export const lecturePdf = (course: Course, chapter: Chapter) =>
  course.id === 'CS301' && chapter.workedExample ? `/materials/cs301/${chapter.id}.pdf` : undefined;
export const sampleMaterialsLabel = 'Sample course materials — created for hackathon demonstration.';
export const formats: Record<Format, string> = {
  summary: 'Quick summary',
  example: 'Worked example',
  steps: 'Step-by-step explanation',
};
