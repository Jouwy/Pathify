import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Minus, Plus } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Breadcrumbs, usePageTitle } from '../components/common';
import { coursePath, courseTitle, materialPdfPath, type Course } from '../data/catalog';
import { readApi, useMaterials, type Material } from '../data/materials';

const PdfPageCanvas = lazy(() => import('../components/PdfPageCanvas'));

function RestorePdf({ material }: { material: Material }) {
  const { refresh } = useMaterials();
  const [file, setFile] = useState<File>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const canvas = material.canvasSource;

  async function restore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (!canvas && !file)) return;
    setPending(true);
    setError('');
    try {
      const response = await fetch(canvas ? '/api/canvas/import' : `/api/materials/${material.id}/original`, {
        method: 'POST',
        headers: { 'Content-Type': canvas ? 'application/json' : 'application/pdf' },
        body: canvas ? JSON.stringify({ courseId: canvas.courseId, fileId: canvas.fileId, restoreOriginal: true }) : file,
        signal: AbortSignal.timeout(100_000),
      });
      await readApi<{ restored: boolean }>(response);
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not restore the original PDF.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel reading-panel">
      <h2>Original PDF unavailable</h2>
      <p>Your existing lesson material is saved. {canvas ? 'Reimport this PDF from Canvas to read the original.' : 'Choose the original PDF from your computer to restore it.'}</p>
      <form className="material-form" onSubmit={restore}>
        {!canvas && <label>Original PDF<input type="file" accept="application/pdf,.pdf" required
          onChange={(event) => setFile(event.target.files?.[0])} disabled={pending} /></label>}
        {error && <p className="notice" role="alert">{error}</p>}
        <button className="button primary" type="submit" disabled={pending || (!canvas && !file)}>
          {pending ? 'Restoring PDF…' : canvas ? 'Reimport original PDF' : 'Restore original PDF'}
        </button>
      </form>
    </section>
  );
}

export function PdfViewer({ course, material }: { course: Course; material: Material }) {
  const title = material.canvasSource?.title ?? material.fileName;
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get('page'));
  const page = Number.isInteger(requested) && requested > 0 ? Math.min(requested, material.pageCount) : 1;
  const [pageInput, setPageInput] = useState(String(page));
  const [zoom, setZoom] = useState(1);
  usePageTitle(title);
  useEffect(() => { setPageInput(String(page)); }, [page]);

  function setPage(value: number) {
    if (!Number.isInteger(value) || value < 1 || value > material.pageCount) {
      setPageInput(String(page));
      return;
    }
    setParams(value === 1 ? {} : { page: String(value) }, { replace: true });
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'My Semester', to: '/' }, { label: courseTitle(course), to: coursePath(course) }, { label: 'PDF viewer' }]} />
      <div className="page-head pdf-heading">
        <h1>{title}</h1>
        <Link className="button secondary" to={`${coursePath(course)}#material-${material.id}`}>
          <ArrowLeft size={17} aria-hidden="true" /> Back to course
        </Link>
      </div>
      {material.hasOriginal ? (
        <section className="pdf-reader" aria-label="PDF viewer">
          <div className="pdf-toolbar">
            <div className="pdf-toolbar-group" role="group" aria-label="Page navigation">
              <button type="button" className="icon-button" aria-label="Previous page" disabled={page === 1}
                onClick={() => setPage(page - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
              <form className="pdf-page-number" onSubmit={(event) => { event.preventDefault(); setPage(Number(pageInput)); }}>
                <label>Page <input type="number" min={1} max={material.pageCount} value={pageInput} aria-label="PDF page number"
                  onChange={(event) => setPageInput(event.target.value)} onBlur={() => setPage(Number(pageInput))} /></label>
                <span>of {material.pageCount}</span>
              </form>
              <button type="button" className="icon-button" aria-label="Next page" disabled={page === material.pageCount}
                onClick={() => setPage(page + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
            <div className="pdf-toolbar-group" role="group" aria-label="Zoom controls">
              <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom === 0.5}
                onClick={() => setZoom(zoom - 0.25)}><Minus size={19} aria-hidden="true" /></button>
              <button type="button" className="pdf-zoom-reset" aria-label="Reset zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
              <button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom === 2.5}
                onClick={() => setZoom(zoom + 0.25)}><Plus size={19} aria-hidden="true" /></button>
            </div>
            <a className="button secondary pdf-new-tab" href={materialPdfPath(course, material.id, page)} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open in new tab
            </a>
          </div>
          <Suspense fallback={<p className="pdf-stage" role="status">Loading PDF viewer…</p>}>
            <PdfPageCanvas key={material.id} materialId={material.id} pageNumber={page} zoom={zoom} />
          </Suspense>
        </section>
      ) : <RestorePdf key={material.id} material={material} />}
    </>
  );
}
