import { FileText, Upload, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { canvasMaterialsPath, courseLabel, coursePath, courseTitle, materialPdfPath, type Course } from '../data/catalog';
import { uploadMaterial, useMaterials, type GenerationProgress, type Material } from '../data/materials';

export function UploadCourseMaterial({ course }: { course?: Course }) {
  const { courses, canvasCourses, addMaterial } = useMaterials();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [courseId, setCourseId] = useState(course?.id ?? '');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [file, setFile] = useState<File>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState('');
  const [uploaded, setUploaded] = useState<Material>();
  const busy = progress !== undefined;
  const destination = courses.find(({ id }) => id === uploaded?.courseId);
  const uploadCourses = [...new Map([...canvasCourses, ...courses.filter((item) => (item.custom && !item.canvasCourseId) || item.id === course?.id)]
    .map((item) => [item.id, item])).values()];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy || !courseId) return;
    setError('');
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
      setError('Choose a PDF file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Choose a PDF no larger than 10 MB.');
      return;
    }
    setProgress(0);
    try {
      const result = await uploadMaterial(file, courseId, newCourseTitle.trim(), setProgress);
      addMaterial(result);
      setUploaded(result.material);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The PDF could not be uploaded.');
    } finally {
      setProgress(undefined);
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className="button primary" onClick={() => {
        setCourseId(course?.id ?? '');
        setNewCourseTitle('');
        setFile(undefined);
        setError('');
        setUploaded(undefined);
        dialog.current?.showModal();
      }}><Upload size={18} aria-hidden="true" /> Upload Course Material</button>
      <dialog ref={dialog} className="focus-dialog" aria-labelledby={id} onCancel={(event) => { if (busy) event.preventDefault(); }}
        onClose={() => trigger.current?.focus()}>
        <div className="dialog-content">
          <div className="dialog-heading">
            <span className="stat-icon tone-mint"><FileText size={22} aria-hidden="true" /></span>
            <div><h2 id={id}>Upload course material</h2><p>Upload a PDF with selectable text, up to 10 MB.</p></div>
            <button className="icon-button" type="button" disabled={busy} aria-label="Close upload" onClick={() => dialog.current?.close()}><X size={22} /></button>
          </div>
          {uploaded ? (
            <div className="material-form">
              <p role="status"><strong>PDF uploaded and text extracted.</strong> {uploaded.textPageCount} of {uploaded.pageCount} pages contain text. The original PDF is saved with your course.</p>
              {destination && destination.id !== course?.id
                ? <Link className="button primary" to={`${coursePath(destination)}#uploaded-materials`} onClick={() => dialog.current?.close()}>Go to uploaded materials</Link>
                : <button className="button primary" type="button" onClick={() => dialog.current?.close()}>Done</button>}
            </div>
          ) : (
            <form className="material-form" onSubmit={submit}>
              <label>Course
                <select value={courseId} onChange={(event) => setCourseId(event.target.value)} required disabled={busy}>
                  <option value="" disabled>Choose a course</option>
                  {uploadCourses.map((item) => <option key={item.id} value={item.id}>{item.custom ? courseTitle(item) : `${courseLabel(item)} · ${courseTitle(item)}`}</option>)}
                  <option value="new">Create a new course</option>
                </select>
              </label>
              {courseId === 'new' && <label>New course name<input value={newCourseTitle} onChange={(event) => setNewCourseTitle(event.target.value)} maxLength={100} required disabled={busy} /></label>}
              <label>Lecture PDF<input type="file" accept="application/pdf,.pdf" required disabled={busy}
                onChange={(event) => setFile(event.target.files?.[0])} /></label>
              <p className="form-hint">Text is extracted locally. Generating study content later requires your confirmation to share the extracted text with the external AI provider.</p>
              {progress !== undefined && <div role="status">
                <p>{progress === 100 ? 'Upload complete. Extracting text…' : `Uploading PDF… ${progress}%`}</p>
                <progress aria-label="PDF upload progress" value={progress} max={100} />
              </div>}
              {error && <p className="notice" role="alert">{error}</p>}
              <button type="submit" className="button primary" disabled={busy || !file || !courseId}>Upload PDF</button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}

const generationStages: Record<GenerationProgress['stage'], string> = {
  preparing: 'Preparing lecture content',
  roadmap: 'Generating the learning roadmap',
  'lesson-quiz': 'Generating lesson explanations and quiz questions',
  review: 'Reviewing and validating quiz answers',
  saving: 'Saving learning content',
};

function LearningPathProgress({ progress }: { progress?: GenerationProgress }) {
  const headingId = useId();
  const stageId = useId();
  return (
    <div className="learning-path-progress">
      <h4 id={headingId}>Generating your learning path</h4>
      <progress aria-labelledby={headingId} aria-describedby={stageId} />
      <p id={stageId} role="status">
        {generationStages[progress?.stage ?? 'preparing']}
        {progress?.totalTopics !== undefined && progress.completedTopics !== undefined
          && ` · Topic ${progress.completedTopics + 1} of ${progress.totalTopics}`}
      </p>
    </div>
  );
}

function MaterialGeneration({ course, material }: { course: Course; material: Material }) {
  const { startGeneration } = useMaterials();
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent || pending) return;
    setPending(true);
    setError('');
    try {
      await startGeneration(material.id);
      setConsent(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The local Pathify API could not be reached.');
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="panel material-card" id={`material-${material.id}`} tabIndex={-1}>
      <div className="panel-heading"><FileText size={20} aria-hidden="true" /><h3>{material.canvasSource?.title ?? material.fileName}</h3></div>
      {material.canvasSource && <p>SJTU Canvas · {courseTitle(course)}</p>}
      <p>{material.pageCount} {material.pageCount === 1 ? 'page' : 'pages'}</p>
      <div className="material-reader-link">
        <Link className="button secondary" to={materialPdfPath(course, material.id)}>
          {material.hasOriginal ? 'Open PDF' : material.canvasSource ? 'Reimport original PDF' : 'Restore original PDF'}
        </Link>
      </div>
      {material.status === 'ready' ? <p role="status"><strong>AI roadmap ready</strong> · {material.chapters.length} {material.chapters.length === 1 ? 'topic' : 'topics'}</p>
        : material.status === 'generating' ? <LearningPathProgress progress={material.generationProgress} />
        : <form className="material-form" onSubmit={generate}>
          {(error || material.generationError) && <p className="notice" role="alert">{error || material.generationError} Your extracted PDF text is saved.</p>}
          <label className="material-consent">
            <input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={pending} />
            <span>I agree to send this PDF’s extracted text to the external AI provider to generate study material.</span>
          </label>
          <button type="submit" className="button secondary" disabled={!consent || pending}>{pending ? 'Starting…' : material.generationError ? 'Retry AI generation' : material.canvasSource ? 'Generate Learning Path' : 'Generate AI roadmap'}</button>
        </form>}
    </article>
  );
}

export function CourseMaterials({ course }: { course: Course }) {
  const { materials, error, refresh } = useMaterials();
  const uploads = materials.filter(({ courseId }) => courseId === course.id);
  return (
    <section className="course-materials" id="uploaded-materials" tabIndex={-1} aria-labelledby="materials-title">
      <div className="section-head">
        <div><h2 id="materials-title">Uploaded course materials</h2></div>
        <div className="course-actions">
          {course.canvasCourseId && <Link className="button secondary" to={canvasMaterialsPath(course)}>Browse Canvas materials</Link>}
          <UploadCourseMaterial course={course} />
        </div>
      </div>
      {error && <p role="status" className="notice">{error} <button type="button" className="button secondary" onClick={() => void refresh()}>Retry</button></p>}
      {uploads.length > 0 && <div className="materials-grid">{uploads.map((material) => <MaterialGeneration key={material.id} course={course} material={material} />)}</div>}
    </section>
  );
}
