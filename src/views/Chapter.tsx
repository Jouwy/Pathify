import { BookOpen, ClipboardCheck, Clock3, Compass, FileText, ListChecks, ListOrdered, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { chapterPath, courseLabel, coursePath, formats, isGenerated, lecturePdf, materialPdfPath, sampleMaterialsLabel, type Chapter, type Course, type Duration, type Format } from '../data/catalog';
import { chapterProgress, statusOf, useProgress } from '../data/progress';
import { Breadcrumbs, LecturePdfLinks, SourceLink, Status, usePageTitle } from '../components/common';
import { WorkedExample } from '../components/WorkedExample';

export function ChapterCrumbs({ course, chapter, page }: { course: Course; chapter: Chapter; page?: string }) {
  return <Breadcrumbs items={[
    { label: 'My Semester', to: '/' },
    { label: courseLabel(course), to: coursePath(course) },
    { label: chapter.title, to: page ? chapterPath(course, chapter) : undefined },
    ...(page ? [{ label: page }] : []),
  ]} />;
}

export function Objectives({ chapter }: { chapter: Chapter }) {
  return (
    <section className="panel">
      <div className="panel-heading"><Target size={21} aria-hidden="true" /><h2>Learning objectives</h2></div>
      <ul className="objective-list">{chapter.objectives.map((objective) => <li key={objective}>{objective}</li>)}</ul>
    </section>
  );
}

export function ChapterEntry({ course, chapter }: { course: Course; chapter: Chapter }) {
  const { progress, visit } = useProgress();
  const base = chapterPath(course, chapter);
  usePageTitle(chapter.title);
  useEffect(() => { visit(course, chapter, 'chapter'); }, [course, chapter, visit]);
  const generated = isGenerated(chapter);
  const paths = [
    { href: `${base}/setup`, icon: BookOpen, name: 'Teach me from the beginning', detail: 'Choose a study format and learn from the course notes.' },
    { href: `${base}/quiz?mode=check`, icon: ListChecks, name: 'Check what I already know', detail: 'Answer a few questions and find out what to review.' },
    { href: `${base}/quiz?mode=quiz`, icon: ClipboardCheck, name: 'I’m confident — take the chapter quiz', detail: 'Take the assessment and get a score with feedback.' },
  ];
  if (generated && chapter.quiz.length < 3) paths.splice(1);

  return (
    <>
      <ChapterCrumbs course={course} chapter={chapter} />
      <div className="page-head">
        <div className="chapter-meta"><span><Clock3 size={16} aria-hidden="true" /> About {chapter.minutes} min</span><Status value={statusOf(chapterProgress(progress, course, chapter))} /></div>
        <h1>{chapter.title}</h1><p>{chapter.description}</p>
        {generated && <p>AI-generated topic · {chapter.generated.fileName}</p>}
      </div>
      <div className="detail-grid">
        <section aria-labelledby="choose-study">
          <div className="section-head"><div><h2 id="choose-study">How would you like to start?</h2></div></div>
          <div className="entry-options">
            {paths.map(({ href, icon: Icon, name, detail }, index) => (
              <Link className={`entry-option ${index === 0 ? 'entry-primary' : ''}`} to={href} key={href}>
                <span className="stat-icon tone-mint"><Icon size={22} aria-hidden="true" /></span>
                <span><strong>{name}</strong><span>{detail}</span></span>
              </Link>
            ))}
          </div>
        </section>
        <aside className="aside-stack">
          <Objectives chapter={chapter} />
          <section className="panel">
            <div className="panel-heading"><FileText size={21} aria-hidden="true" /><h2>Course material</h2></div>
            <p>{generated ? chapter.generated.fileName : lecturePdf(course, chapter) ? sampleMaterialsLabel : 'Authored demo lecture notes and practice exercise.'}</p>
            <SourceLink course={course} chapter={chapter} />
            <LecturePdfLinks course={course} chapter={chapter} />
          </section>
          {chapter.prerequisites.length > 0 && (
            <section className="panel">
              <div className="panel-heading"><Compass size={21} aria-hidden="true" /><h2>Recommended first</h2></div>
              <ul className="objective-list">
                {course.chapters.filter((item) => chapter.prerequisites.includes(item.id)).map((item) => (
                  <li key={item.id}><Link to={chapterPath(course, item)}>{item.title}</Link></li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

const durations: Duration[] = [5, 10, 20];
const formatChoices = [
  { id: 'summary', icon: FileText, detail: 'Get the essential ideas.' },
  { id: 'example', icon: BookOpen, detail: 'See the concept applied.' },
  { id: 'steps', icon: ListOrdered, detail: 'Follow the process in order.' },
] satisfies { id: Format; icon: typeof FileText; detail: string }[];

export function Setup({ course, chapter }: { course: Course; chapter: Chapter }) {
  const { progress, setPreferences } = useProgress();
  const [duration, setDuration] = useState(progress.preferences.duration);
  const [format, setFormat] = useState(progress.preferences.format);
  const navigate = useNavigate();
  usePageTitle('Set up your study session');

  return (
    <>
      <ChapterCrumbs course={course} chapter={chapter} page="Study setup" />
      <div className="page-head"><h1>Set up your study session</h1><p>Choose how you want to study {chapter.title}.</p></div>
      <form className="panel setup-panel" onSubmit={(event) => {
        event.preventDefault();
        setPreferences({ duration, format });
        navigate(`${chapterPath(course, chapter)}/lesson`);
      }}>
        <fieldset>
          <legend>How much time do you have?</legend>
          <div className="choice-grid">
            {durations.map((value) => (
              <label className="radio-card" key={value}><input type="radio" name="duration" checked={duration === value} onChange={() => setDuration(value)} />
                <span>{value} minutes</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>What format works for you?</legend>
          <div className="choice-grid format-grid">
            {formatChoices.map(({ id, icon: Icon, detail }) => (
              <label className="radio-card format-choice" key={id}>
                <input type="radio" name="format" checked={format === id} onChange={() => setFormat(id)} />
                <Icon size={20} aria-hidden="true" />
                <span><strong>{formats[id]}</strong><small>{detail}</small></span>
              </label>
            ))}
          </div>
        </fieldset>
        <button className="button primary" type="submit">Start study session</button>
      </form>
    </>
  );
}

export function Notes({ course, chapter }: { course: Course; chapter: Chapter }) {
  const { visit } = useProgress();
  useEffect(() => { visit(course, chapter, 'chapter'); }, [course, chapter, visit]);
  usePageTitle(`${chapter.title} lecture notes`);
  const { hash } = useLocation();
  if (isGenerated(chapter)) {
    const page = chapter.generated.pages.find((number) => hash === `#page-${number}`);
    return <Navigate replace to={materialPdfPath(course, chapter.generated.materialId, page ?? chapter.generated.pages[0])} />;
  }
  return (
    <>
      <ChapterCrumbs course={course} chapter={chapter} page="Lecture notes" />
      <div className="page-head"><div className="page-kicker"><FileText size={17} aria-hidden="true" /> Authored demo material</div><h1>{chapter.title} lecture notes</h1><p>{course.id} · {course.title}</p></div>
      <article className="panel reading-panel">
        {lecturePdf(course, chapter) && (
          <section className="note-section">
            <p>{sampleMaterialsLabel}</p>
            <LecturePdfLinks course={course} chapter={chapter} />
          </section>
        )}
        {chapter.noteSections.map((section) => (
          <section className="note-section" key={section.id} id={section.id} tabIndex={-1}>
            <h2>{section.title}</h2><p>{section.body}</p>
            {section.id === 'example' && chapter.workedExample && <WorkedExample chapter={chapter} />}
          </section>
        ))}
        <section className="note-section"><h2>Practice exercise</h2><p>{chapter.exercise.prompt}</p><details><summary>Reveal worked answer</summary><p>{chapter.exercise.answer}</p></details></section>
      </article>
    </>
  );
}
