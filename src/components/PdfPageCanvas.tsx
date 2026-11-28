/// <reference types="vite/client" />
import { getDocument, GlobalWorkerOptions, VerbosityLevel, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';

GlobalWorkerOptions.workerSrc = workerUrl;
const assets = '/api/materials/pdf-assets';

export default function PdfPageCanvas({ materialId, pageNumber, zoom }: {
  materialId: string;
  pageNumber: number;
  zoom: number;
}) {
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [downloadError, setDownloadError] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [rendering, setRendering] = useState(true);
  const [width, setWidth] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const task = getDocument({
      url: `/api/materials/${materialId}/original`,
      cMapUrl: `${assets}/cmaps/`,
      standardFontDataUrl: `${assets}/standard_fonts/`,
      wasmUrl: `${assets}/wasm/`,
      iccUrl: `${assets}/iccs/`,
      cMapPacked: true,
      enableXfa: false,
      maxImageSize: 32_000_000,
      verbosity: VerbosityLevel.ERRORS,
    });
    let active = true;
    task.promise.then((pdf) => {
      if (active) setDocument(pdf);
    }).catch(() => {
      if (active) setDownloadError(true);
    });
    return () => {
      active = false;
      void task.destroy().catch(() => {});
    };
  }, [materialId]);

  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    stage.current?.scrollTo({ top: 0, left: 0 });
  }, [pageNumber]);

  useEffect(() => {
    if (!document || !width) return;
    let active = true;
    let render: RenderTask | undefined;
    setRendering(true);
    setRenderError(false);

    document.getPage(pageNumber).then((page) => {
      if (!active || !canvas.current) return;
      const bounds = page.getViewport({ scale: 1 });
      const fit = Math.min(width / bounds.width, 1.35);
      const viewport = page.getViewport({ scale: fit * zoom });
      // Cap bitmap allocation independently of the page's displayed zoom.
      const density = Math.min(window.devicePixelRatio || 1, 2,
        8192 / viewport.width, 8192 / viewport.height, Math.sqrt(16_000_000 / (viewport.width * viewport.height)));
      if (!Number.isFinite(density) || density <= 0) throw new Error('Invalid PDF page dimensions.');
      const element = canvas.current;
      element.width = Math.max(1, Math.floor(viewport.width * density));
      element.height = Math.max(1, Math.floor(viewport.height * density));
      element.style.width = `${Math.round(viewport.width)}px`;
      element.style.height = `${Math.round(viewport.height)}px`;
      render = page.render({ canvas: element, viewport, transform: [density, 0, 0, density, 0, 0] });
      return render.promise;
    }).then(() => {
      if (active) setRendering(false);
    }).catch(() => {
      if (active) {
        setRendering(false);
        setRenderError(true);
      }
    });

    return () => {
      active = false;
      render?.cancel();
    };
  }, [document, pageNumber, width, zoom]);

  return (
    <div className="pdf-stage" ref={stage} aria-busy={!downloadError && rendering}>
      {!downloadError && rendering && <p role="status">{document ? 'Rendering page…' : 'Loading original PDF…'}</p>}
      {downloadError && <p className="notice" role="alert">The saved PDF could not be opened. Reload this page to try again.</p>}
      {renderError && <p className="notice" role="alert">This PDF page could not be rendered.</p>}
      <canvas ref={canvas} role="img" aria-label={`Original PDF page ${pageNumber}`}
        hidden={downloadError || renderError || rendering} />
    </div>
  );
}
