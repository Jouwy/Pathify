import { createContext, useContext } from 'react';
import type { Chapter, Course, Preferences } from './catalog';

export interface Attempt {
  id: string;
  date: string;
  answers: number[];
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
}

export interface ChapterProgress {
  viewed: boolean;
  studied: boolean;
  attempts: Attempt[];
}

type Session = { courseId: string; chapterId: string; view: 'chapter' | 'lesson' };
export interface Progress {
  chapters: Record<string, ChapterProgress>;
  last: Session | null;
  preferences: Preferences;
}

export const storageKey = 'coursepath-progress-v1';
export const passingPercent = 70;
export const emptyProgress: Progress = { chapters: {}, last: null, preferences: { duration: 10, format: 'example' } };
const emptyChapter: ChapterProgress = { viewed: false, studied: false, attempts: [] };
const keyFor = (course: Course, chapter: Chapter) => `${course.id}/${chapter.id}`;

export function readProgress(): Progress {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null') as Progress | null;
    if (stored && stored.chapters && stored.preferences) return stored;
  } catch {
    // The demo remains usable in memory if browser storage is unavailable.
  }
  return emptyProgress;
}

export function chapterProgress(progress: Progress, course: Course, chapter: Chapter): ChapterProgress {
  return progress.chapters[keyFor(course, chapter)] ?? emptyChapter;
}

export function statusOf(progress: ChapterProgress) {
  if (progress.attempts.some((attempt) => attempt.passed)) return 'Assessed';
  if (progress.studied || progress.attempts.length > 0) return 'Practised';
  return progress.viewed ? 'In Progress' : 'Not Started';
}

export function courseStats(progress: Progress, course: Course) {
  const total = course.chapters.length;
  const chapters = course.chapters.map((chapter) => chapterProgress(progress, course, chapter));
  const assessed = chapters.filter((chapter) => statusOf(chapter) === 'Assessed').length;
  const studied = chapters.filter((chapter) => chapter.studied).length;
  const attempted = chapters.filter((chapter) => chapter.attempts.length > 0).length;
  return { total, assessed, studied, attempted, percent: total ? Math.round(assessed / total * 100) : 0 };
}

export function nextChapter(progress: Progress, course: Course): Chapter | undefined {
  return course.chapters.find((chapter) => statusOf(chapterProgress(progress, course, chapter)) !== 'Assessed');
}

export function lastChapter(progress: Progress, courses: Course[]) {
  const course = courses.find((item) => item.id === progress.last?.courseId);
  const chapter = course?.chapters.find((item) => item.id === progress.last?.chapterId);
  if (course && chapter) return { course, chapter, view: progress.last?.view ?? 'chapter' };
}

export function updateChapter(
  progress: Progress, course: Course, chapter: Chapter,
  update: (existing: ChapterProgress) => ChapterProgress,
): Progress {
  const key = keyFor(course, chapter);
  return { ...progress, chapters: { ...progress.chapters, [key]: update(chapterProgress(progress, course, chapter)) } };
}

export function grade(chapter: Chapter, answers: number[]): Attempt {
  const total = chapter.quiz.length;
  const correct = chapter.quiz.filter((question, index) => question.correct === answers[index]).length;
  const percent = Math.round(correct / total * 100);
  return {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    answers,
    correct,
    total,
    percent,
    passed: correct * 100 >= total * passingPercent,
  };
}

export const ProgressContext = createContext<{
  progress: Progress;
  storageAvailable: boolean;
  visit: (course: Course, chapter: Chapter, view: Session['view']) => void;
  setPreferences: (preferences: Preferences) => void;
  completeLesson: (course: Course, chapter: Chapter) => void;
  saveAttempt: (course: Course, chapter: Chapter, attempt: Attempt) => void;
} | null>(null);

export function useProgress() {
  const value = useContext(ProgressContext);
  if (!value) throw new Error('Progress provider is missing.');
  return value;
}
