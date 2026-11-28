import { BookOpen, CheckCircle2, ChevronDown, Clock3, Compass, GraduationCap, Layers3, Route, Target } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { canvasCourseCode, chapterPath, courseLabel, coursePath, courseTitle, isGenerated, sampleMaterialsLabel, type Chapter, type Course, type GeneratedChapter } from '../data/catalog';
import { useMaterials } from '../data/materials';
import { chapterProgress, courseStats, lastChapter, nextChapter, statusOf, useProgress } from '../data/progress';
import { Breadcrumbs, CourseIcon, courseTone, LecturePdfLinks, ProgressBar, SourceLinks, Status, usePageTitle } from '../components/common';

import { CourseMaterials, UploadCourseMaterial } from '../components/CourseMaterials';

export function Semester() {
  usePageTitle('My Semester');
  const { courses, sampleCourse, canvasCourses, canvasConfigured, canvasLoading, canvasError, refreshCanvas } = useMaterials();
  const { progress } = useProgress();
  const canvasStats = canvasCourses.map((course) => courseStats(progress, course));
  const sampleStats = sampleCourse ? courseStats(progress, sampleCourse) : undefined;
  const useSampleStats = canvasCourses.length === 0 && Boolean(sampleStats);
  const stats = !canvasCourses.length && sampleStats ? [sampleStats] : canvasStats;
  const total = stats.reduce((sum, item) => sum + item.total, 0);
  const studied = stats.reduce((sum, item) => sum + item.studied, 0);
  const assessed = stats.reduce((sum, item) => sum + item.assessed, 0);
  const recent = lastChapter(progress, courses);

  return (
    <>
      <div className="page-kicker"><GraduationCap size={17} aria-hidden="true" /> Fall 2026 semester</div>
      <section className="hero" aria-labelledby="welcome">
        <div className="hero-copy">
          <h1 id="welcome">Welcome to Pathify</h1>
          <p>Your courses. Your pace. Your learning path.</p>
          <div className="course-actions">
            {sampleCourse && <Link to={coursePath(sampleCourse)} className="button primary"><BookOpen size={17} aria-hidden="true" /> Try the sample course</Link>}
            <a href="#enrolled" className="button secondary"><Compass size={17} aria-hidden="true" /> SJTU Canvas</a>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="art-orbit orbit-large" /><span className="art-orbit orbit-small" />
          <span className="art-spark spark-one">✦</span><span className="art-spark spark-two">✧</span>
          <span className="art-tile art-source"><BookOpen size={30} /></span>
          <span className="art-tile art-path"><Route size={47} /></span>
          <span className="art-tile art-check"><CheckCircle2 size={27} /></span>
        </div>
      </section>

      <section className="stat-grid" aria-label="Semester summary">
        <div className="stat-card"><span className="stat-icon tone-mint"><Layers3 size={22} aria-hidden="true" /></span><div><span>Canvas enrollments</span><strong>{canvasLoading || canvasError || !canvasConfigured ? '—' : canvasCourses.length}</strong></div></div>
        <div className="stat-card"><span className="stat-icon tone-blue"><BookOpen size={22} aria-hidden="true" /></span><div><span>{useSampleStats ? 'Sample chapters studied' : 'Chapters studied'}</span><strong>{studied} <small>/ {total}</small></strong></div></div>
        <div className="stat-card"><span className="stat-icon tone-purple"><Target size={22} aria-hidden="true" /></span><div><span>{useSampleStats ? 'Sample assessments passed' : 'Assessments passed'}</span><strong>{assessed} <small>/ {total}</small></strong></div></div>
      </section>

      {recent && (
        <section className="continue-card" aria-labelledby="continue-title">
          <CourseIcon course={recent.course} />
          <div><h2 id="continue-title">Continue learning</h2><p>{courseLabel(recent.course)} · {recent.chapter.title}</p></div>
          <Link className="button primary" to={chapterPath(recent.course, recent.chapter) + (recent.view === 'lesson' ? '/lesson' : '')}>Resume chapter</Link>
        </section>
      )}

      {sampleCourse && (
        <section className="course-section sample-section" aria-labelledby="sample-course">
          <div className="section-head"><div><h2 id="sample-course">Built-in sample course</h2><p>Prewritten lessons and quizzes. No account or API key required.</p></div></div>
          <article className="panel sample-course-card">
            <CourseIcon course={sampleCourse} />
            <div><h3>{courseTitle(sampleCourse)}</h3><p className="canvas-code">{sampleCourse.id} · {sampleCourse.chapters.filter((chapter) => !isGenerated(chapter)).length} sample chapters</p></div>
            <Link to={coursePath(sampleCourse)} className="button secondary">Open sample course</Link>
          </article>
        </section>
      )}

      <section className="course-section" aria-labelledby="enrolled">
        <div className="section-head"><div><h2 id="enrolled" tabIndex={-1}>SJTU Canvas courses</h2><p>Import lecture PDFs from your enrolled courses.</p></div><div className="course-actions"><UploadCourseMaterial /></div></div>
        {canvasLoading && <p role="status">Loading your Canvas courses…</p>}
        {canvasError && <div className="notice course-list-error" role="alert">
          <p>{canvasError}</p><button className="button secondary" type="button" onClick={() => void refreshCanvas()}>Retry Canvas</button>
        </div>}
        {!canvasLoading && !canvasError && !canvasConfigured && <p className="panel">Canvas is optional. Add your SJTU Canvas details to the project’s <code>.env</code> file and restart Pathify to connect.</p>}
        {!canvasLoading && !canvasError && canvasConfigured && canvasCourses.length === 0 && <p>Canvas returned no enrolled courses.</p>}
        <div className="course-grid">
          {canvasCourses.map((course, index) => {
            const { percent, assessed: passed, total: count } = canvasStats[index];
            return (
              <article className={`course-card tone-${courseTone(course)}`} key={course.id}>
                <div className="course-card-top"><CourseIcon course={course} /></div>
                <h3>{courseTitle(course)}</h3>
                <p className="canvas-code">{canvasCourseCode(course)}</p>
                {count > 0 && <div className="course-card-progress">
                  <div><span>{passed} of {count} assessed</span><strong>{percent}%</strong></div>
                  <ProgressBar value={percent} label={`${courseLabel(course)} assessment progress`} />
                </div>}
                <Link to={coursePath(course)} className="button course-button" aria-label={`Open course ${course.custom ? courseTitle(course) : `${course.id} ${courseTitle(course)}`}`}>Open course</Link>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}

function ChapterDetails({ course, chapter }: { course: Course; chapter: Chapter }) {
  const prerequisites = chapter.prerequisites.map((id) => course.chapters.find((item) => item.id === id)?.title);
  const generated = isGenerated(chapter);
  const path = chapterPath(course, chapter);

  return (
    <>
      <p>{chapter.description}</p>
      {generated && <ul className="objective-list">{chapter.objectives.map((objective, index) => <li key={index}>{objective}</li>)}</ul>}
      <div className="chapter-meta"><span><Clock3 size={15} aria-hidden="true" />{chapter.minutes} min</span><span><BookOpen size={15} aria-hidden="true" />{generated ? 'AI-generated topic' : 'Lecture notes'}</span></div>
      {prerequisites.length > 0 && <p className="prerequisite">Recommended first · {prerequisites.join(', ')}</p>}
      <div className="roadmap-actions">
        <Link className="button secondary" to={path} aria-label={`Open ${generated ? 'topic' : 'chapter'} ${chapter.title}`}>
          {generated ? 'Open topic' : 'Open chapter'}
        </Link>
        {generated && <Link className="button secondary" to={`${path}/setup`}>Study lesson</Link>}
        {generated && chapter.quiz.length >= 3 && <Link className="button secondary" to={`${path}/quiz`}>Take quiz</Link>}
      </div>
      {generated ? <SourceLinks course={course} chapter={chapter} pages={chapter.generated.roadmapEvidence.map(({ page }) => page)} />
        : <LecturePdfLinks course={course} chapter={chapter} />}
    </>
  );
}

function GeneratedRoadmap({ course, chapters }: { course: Course; chapters: GeneratedChapter[] }) {
  const { progress } = useProgress();
  const groupId = useId();
  const [expanded, setExpanded] = useState(() => new Set(chapters.slice(0, 1).map(({ id }) => id)));

  function toggle(chapterId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  }

  return (
    <>
      {chapters.length > 1 && <div className="roadmap-disclosure-actions">
        <button className="button secondary" type="button" disabled={expanded.size === chapters.length}
          onClick={() => setExpanded(new Set(chapters.map(({ id }) => id)))}>Expand all</button>
        <button className="button secondary" type="button" disabled={!expanded.size}
          onClick={() => setExpanded(new Set())}>Collapse all</button>
      </div>}
      <ol className="roadmap">
        {chapters.map((chapter, index) => {
          const status = statusOf(chapterProgress(progress, course, chapter));
          const open = expanded.has(chapter.id);
          const panelId = `${groupId}-${index}`;
          return (
            <li key={chapter.id} className="roadmap-item">
              <span className={`roadmap-marker ${status === 'Assessed' ? 'marker-done' : ''}`} aria-hidden="true">{index + 1}</span>
              <article className="roadmap-card roadmap-disclosure">
                <h4>
                  <button className="roadmap-toggle" type="button" aria-expanded={open} aria-controls={panelId}
                    onClick={() => toggle(chapter.id)}>
                    <span className="visually-hidden">Chapter {index + 1} </span>
                    <span className="roadmap-toggle-title">{chapter.title}</span>
                    <Status value={status} />
                    <ChevronDown className="roadmap-chevron" size={18} aria-hidden="true" />
                  </button>
                </h4>
                <div className="roadmap-disclosure-body" id={panelId} hidden={!open}>
                  <ChapterDetails course={course} chapter={chapter} />
                </div>
              </article>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Roadmap({ course, chapters }: { course: Course; chapters: Chapter[] }) {
  const { progress } = useProgress();
  return (
    <ol className="roadmap">
      {chapters.map((chapter, index) => {
        const status = statusOf(chapterProgress(progress, course, chapter));
        return (
          <li key={chapter.id} className="roadmap-item">
            <span className={`roadmap-marker ${status === 'Assessed' ? 'marker-done' : ''}`} aria-hidden="true">
              {status === 'Assessed' ? <CheckCircle2 size={19} /> : index + 1}
            </span>
            <article className="roadmap-card">
              <div className="roadmap-heading"><h3><Link to={chapterPath(course, chapter)}>{chapter.title}</Link></h3><Status value={status} /></div>
              <ChapterDetails course={course} chapter={chapter} />
            </article>
          </li>
        );
      })}
    </ol>
  );
}

export function CourseOverview({ course }: { course: Course }) {
  const { progress } = useProgress();
  const { materials } = useMaterials();
  const stats = courseStats(progress, course);
  const next = nextChapter(progress, course);
  const generatedMaterials = materials.filter(({ courseId, status }) => courseId === course.id && status === 'ready');
  const demo = course.chapters.filter((chapter) => !isGenerated(chapter));
  usePageTitle(courseTitle(course));

  return (
    <>
      <Breadcrumbs items={[{ label: 'My Semester', to: '/' }, { label: courseLabel(course) }]} />
      <section className={`course-hero tone-${courseTone(course)}`}>
        <div>
          <div className="course-heading"><CourseIcon course={course} />{!course.custom && <span className="course-code">{course.id} · Built-in sample</span>}</div>
          <h1>{courseTitle(course)}</h1>
          {course.canvasCourseId && <p className="canvas-code">{canvasCourseCode(course)}</p>}
          <p>{course.description}</p>
        </div>
        <div className="course-overview-progress">
          <span>Course progress</span>
          <strong>{stats.percent}%</strong>
          <ProgressBar value={stats.percent} label="Course progress" />
          <span>{stats.assessed} of {stats.total} chapters assessed</span>
        </div>
      </section>

      <CourseMaterials course={course} />

      <div className="detail-grid roadmap-grid">
        <section aria-labelledby="roadmap">
          <div className="section-head"><div><h2 id="roadmap">Learning roadmap</h2><p>{course.chapters.length ? `${course.chapters.length} chapters and topics · Work through them at your own pace.` : 'Generate a roadmap from your uploaded course materials.'}</p></div></div>
          {generatedMaterials.map((material) => (
            <section className="material-roadmap" key={material.id}>
              <h3>{material.fileName}</h3>
              <GeneratedRoadmap course={course} chapters={material.chapters} />
            </section>
          ))}
          {demo.length > 0 && (
            <section className="material-roadmap">
              {generatedMaterials.length > 0 && <h3>Demo chapters</h3>}
              <Roadmap course={course} chapters={demo} />
            </section>
          )}
        </section>
        <aside className="aside-stack">
          {course.id === 'CS301' && (
            <section className="panel">
              <div className="panel-heading"><BookOpen size={21} aria-hidden="true" /><h2>Lecture materials</h2></div>
              <p>{sampleMaterialsLabel}</p>
            </section>
          )}
          {course.objectives.length > 0 && <section className="panel">
            <div className="panel-heading"><Target size={21} aria-hidden="true" /><h2>Course objectives</h2></div>
            <ul className="objective-list">{course.objectives.map((objective) => <li key={objective}>{objective}</li>)}</ul>
          </section>}
          {next && (
            <section className="panel next-panel">
              <div className="panel-heading"><Compass size={21} aria-hidden="true" /><h2>Recommended next</h2></div>
              <p>{next.title}</p><Link className="button primary" to={chapterPath(course, next)}>{isGenerated(next) ? 'Open recommended topic' : 'Open recommended chapter'}</Link>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
