import { BookOpen, FileText } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Breadcrumbs, usePageTitle } from '../components/common';
import { canvasCourseCode, coursePath, courseTitle, materialPdfPath, type Course } from '../data/catalog';
import { readApi, useMaterials } from '../data/materials';

type CanvasFile = { id: string; title: string; bytes: number | null };
type CanvasGroup = { id: string; title: string; files: CanvasFile[]; pages: { id: string; title: string }[] };
type CanvasInventory = { groups: CanvasGroup[]; restricted: string[] };
type ImportResult = { materialId: string; imported: boolean };

function canvasRequest<T>(path = '', data?: object) {
  return fetch(`/api/canvas${path}`, {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(100_000),
  }).then(readApi<T>);
}

function errorText(error: unknown) {
  if (error instanceof TypeError || !(error instanceof Error)) return 'The local Canvas API could not be reached.';
  if (error.name === 'TimeoutError') return 'The Canvas request took too long. Try again.';
  return error.message;
}

function CanvasMaterials({ course }: { course: Course }) {
  const { materials, refresh } = useMaterials();
  const [inventory, setInventory] = useState<CanvasInventory>();
  const [fileId, setFileId] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [result, setResult] = useState<ImportResult>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const importedFiles = new Map(materials.filter(({ courseId, canvasSource }) => courseId === course.id && canvasSource)
    .map((material) => [material.canvasSource?.fileId, material]));

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setInventory(await canvasRequest<CanvasInventory>(`/materials?courseId=${course.canvasCourseId}`));
    } catch (error) {
      setError(errorText(error));
    } finally {
      setLoading(false);
    }
  }, [course.canvasCourseId]);

  useEffect(() => { void load(); }, [load]);

  async function importPdf(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fileId || importing) return;
    setImporting(true);
    setResult(undefined);
    setError('');
    try {
      const saved = await canvasRequest<ImportResult>('/import', { courseId: course.canvasCourseId, fileId });
      setResult(saved);
      await refresh();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setImporting(false);
    }
  }

  const groups = inventory?.groups ?? [];
  const selectedImport = importedFiles.get(fileId);
  const hasPdfs = groups.some(({ files }) => files.length > 0);
  const pdfListingRestricted = inventory?.restricted.some((part) => part === 'modules' || part === 'the course files list');
  return (
    <>
      <div className="section-head">
        <div><h2>Course materials</h2><p>Choose a lecture PDF to import and read in Pathify.</p></div>
        <Link to={coursePath(course)} className="button secondary">Open Canvas course in Pathify</Link>
      </div>
      {loading && <p role="status">Loading materials for {courseTitle(course)}…</p>}
      {error && <p className="notice" role="alert">{error} {!inventory && <button className="button secondary" type="button" onClick={() => void load()}>Retry Canvas</button>}</p>}
      {inventory && (
        <form className="canvas-inventory" onSubmit={importPdf}>
          {groups.map((group) => (
            <section className="panel canvas-module" key={group.id}>
              <div className="panel-heading"><BookOpen size={19} aria-hidden="true" /><h3>{group.title}</h3></div>
              <div className="canvas-files">
                {group.files.map((file) => {
                  const imported = importedFiles.get(file.id);
                  const oversized = file.bytes !== null && file.bytes > 10 * 1024 * 1024;
                  const label = imported ? (imported.hasOriginal ? 'Imported' : 'Original PDF needs reimport') : oversized ? 'Exceeds 10 MB' : 'PDF';
                  return (
                    <label className="radio-card canvas-file" key={file.id}>
                      <input type="radio" name="canvas-pdf" value={file.id} disabled={importing || oversized}
                        checked={file.id === fileId && group.id === selectedGroup} onChange={() => {
                          setFileId(file.id);
                          setSelectedGroup(group.id);
                          setResult(undefined);
                        }} />
                      <span><strong>{file.title}</strong><small>{label}</small></span>
                    </label>
                  );
                })}
                {group.pages.map(({ id, title }) => <p className="canvas-page" key={id}><FileText size={16} aria-hidden="true" /> <span>{title} <small>Canvas page</small></span></p>)}
                {!group.files.length && !group.pages.length && <p>No accessible lecture PDFs or pages were listed in this module.</p>}
              </div>
            </section>
          ))}
          {!hasPdfs && (pdfListingRestricted
            ? <div className="notice course-list-error" role="alert">
              <p>Pathify could not load this course’s PDF list from Canvas.</p>
              <button className="button secondary" type="button" onClick={() => void load()}>Retry Canvas</button>
            </div>
            : <p>Canvas listed no accessible PDFs for this course.</p>)}
          {selectedImport ? (
            <Link className="button primary" to={materialPdfPath(course, selectedImport.id)}>
              {selectedImport.hasOriginal ? 'Open PDF' : 'Reimport original PDF'}
            </Link>
          ) : hasPdfs && <button className="button primary" type="submit" disabled={!fileId || importing}>
            {importing ? 'Downloading and extracting…' : 'Import to Pathify'}
          </button>}
          {importing && <p role="status">Importing the selected PDF from SJTU Canvas…</p>}
        </form>
      )}
      {result && (
        <p className="canvas-import-status" role="status">{result.imported ? 'PDF imported and saved locally.' : 'This PDF is already saved in Pathify.'}</p>
      )}
    </>
  );
}

export function Canvas() {
  const { canvasCourseId } = useParams();
  const { canvasCourses, canvasConfigured, canvasLoading, canvasError, refreshCanvas } = useMaterials();
  const course = canvasCourses.find((item) => item.canvasCourseId === canvasCourseId);
  usePageTitle('SJTU Canvas');

  if (!canvasCourseId) return <Navigate to="/#enrolled" replace />;
  return (
    <>
      <Breadcrumbs items={[
        { label: 'My Semester', to: '/' },
        ...(course ? [{ label: courseTitle(course), to: coursePath(course) }] : []),
        { label: 'Canvas materials' },
      ]} />
      <div className="page-head">
        <h1>{course ? courseTitle(course) : 'SJTU Canvas'}</h1>
        {course && <p className="canvas-code">{canvasCourseCode(course)}</p>}
      </div>
      {course ? <CanvasMaterials key={course.id} course={course} />
        : canvasLoading ? <p role="status">Loading your Canvas courses…</p>
        : canvasError ? <div className="notice course-list-error" role="alert">
          <p>{canvasError}</p><button className="button secondary" type="button" onClick={() => void refreshCanvas()}>Retry Canvas</button>
        </div>
        : !canvasConfigured ? <p><Link to="/#enrolled">Set up SJTU Canvas</Link> to open this course.</p>
        : <p>This course is unavailable in your current Canvas enrollments.</p>}
    </>
  );
}
