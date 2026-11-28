import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Chapter, Course, Preferences } from '../data/catalog';
import { ProgressContext, readProgress, storageKey, updateChapter, type Attempt } from '../data/progress';

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState(readProgress);
  const [storageAvailable, setStorageAvailable] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      setStorageAvailable(false);
    }
  }, [progress]);

  const visit = useCallback((course: Course, chapter: Chapter, view: 'chapter' | 'lesson') => {
    setProgress((current) => {
      if (current.last?.courseId === course.id && current.last.chapterId === chapter.id && current.last.view === view) {
        return current;
      }
      return {
        ...updateChapter(current, course, chapter, (existing) => ({ ...existing, viewed: true })),
        last: { courseId: course.id, chapterId: chapter.id, view },
      };
    });
  }, []);

  const setPreferences = useCallback((preferences: Preferences) => {
    setProgress((current) => ({ ...current, preferences }));
  }, []);

  const completeLesson = useCallback((course: Course, chapter: Chapter) => {
    setProgress((current) => updateChapter(current, course, chapter, (existing) => ({ ...existing, studied: true })));
  }, []);

  const saveAttempt = useCallback((course: Course, chapter: Chapter, attempt: Attempt) => {
    setProgress((current) => ({
      ...updateChapter(current, course, chapter, (existing) => ({
        ...existing, attempts: [...existing.attempts, attempt],
      })),
      last: { courseId: course.id, chapterId: chapter.id, view: 'chapter' },
    }));
  }, []);

  return (
    <ProgressContext.Provider value={{ progress, storageAvailable, visit, setPreferences, completeLesson, saveAttempt }}>
      {children}
    </ProgressContext.Provider>
  );
}
