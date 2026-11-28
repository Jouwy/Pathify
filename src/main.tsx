import '@fontsource-variable/dm-sans';
import './styles.css';
import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router-dom';
import { Shell } from './components/Shell';
import { ProgressProvider } from './components/ProgressProvider';
import { usePageTitle } from './components/common';
import type { Chapter, Course } from './data/catalog';
import { MaterialsProvider, useMaterials } from './data/materials';
import { CourseOverview, Semester } from './views/Overview';
import { Canvas } from './views/Canvas';
import { Dashboard } from './views/Dashboard';
import { ChapterEntry, Notes, Setup } from './views/Chapter';
import { PdfViewer } from './views/PdfViewer';
import { Lesson } from './views/Lesson';
import { Quiz } from './views/Quiz';

function NotFound() {
  usePageTitle('Page not found');
  return <div className="page-head"><h1>Page not found</h1><p>Return to your semester to choose a course.</p><Link className="button primary" to="/">My Semester</Link></div>;
}

function CourseRoute() {
  const { courseId } = useParams();
  const { courses, loading, error, canvasLoading, canvasError } = useMaterials();
  const course = courses.find((item) => item.id.toLowerCase() === courseId);
  return course ? <CourseOverview key={course.id} course={course} /> : <MaterialRouteFallback loading={loading || canvasLoading} error={error || canvasError} />;
}

function MaterialRouteFallback({ loading, error }: { loading: boolean; error: string }) {
  if (loading) return <p role="status">Loading course materials…</p>;
  if (error) return <p role="alert" className="notice">{error}</p>;
  return <NotFound />;
}

function ChapterRoute({ view: View }: { view: ComponentType<{ course: Course; chapter: Chapter }> }) {
  const { courseId, chapterId } = useParams();
  const { courses, loading, error, canvasLoading, canvasError } = useMaterials();
  const course = courses.find((item) => item.id.toLowerCase() === courseId);
  const chapter = course?.chapters.find((item) => item.id === chapterId);
  return course && chapter ? <View key={`${course.id}/${chapter.id}`} course={course} chapter={chapter} /> : <MaterialRouteFallback loading={loading || canvasLoading} error={error || canvasError} />;
}

function PdfRoute() {
  const { courseId, materialId } = useParams();
  const { courses, materials, loading, error, canvasLoading } = useMaterials();
  const course = courses.find((item) => item.id.toLowerCase() === courseId);
  const material = materials.find((item) => item.courseId === course?.id && item.id === materialId);
  return course && material ? <PdfViewer course={course} material={material} />
    : <MaterialRouteFallback loading={loading || canvasLoading} error={error} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProgressProvider>
        <MaterialsProvider>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<Semester />} />
              <Route path="progress" element={<Dashboard />} />
              <Route path="canvas/:canvasCourseId?" element={<Canvas />} />
              <Route path="courses/:courseId" element={<CourseRoute />} />
              <Route path="courses/:courseId/materials/:materialId" element={<PdfRoute />} />
              <Route path="courses/:courseId/:chapterId" element={<ChapterRoute view={ChapterEntry} />} />
              <Route path="courses/:courseId/:chapterId/setup" element={<ChapterRoute view={Setup} />} />
              <Route path="courses/:courseId/:chapterId/notes" element={<ChapterRoute view={Notes} />} />
              <Route path="courses/:courseId/:chapterId/lesson" element={<ChapterRoute view={Lesson} />} />
              <Route path="courses/:courseId/:chapterId/quiz" element={<ChapterRoute view={Quiz} />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </MaterialsProvider>
      </ProgressProvider>
    </BrowserRouter>
  </StrictMode>,
);
