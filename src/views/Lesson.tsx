import { BookOpen, ClipboardCheck, Clock3, FileText, Lightbulb, SlidersHorizontal } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { chapterPath, courseLabel, courseTitle, formats, isGenerated, lecturePdf, sampleMaterialsLabel, type Chapter, type Course } from '../data/catalog';
import { useProgress } from '../data/progress';
import { LecturePdfLinks, SourceLink, SourceLinks, usePageTitle } from '../components/common';
import { FocusAssist } from '../components/FocusAssist';
import { GeneratedLessonContent } from '../components/GeneratedLessonContent';
import { WorkedExample } from '../components/WorkedExample';
import { ChapterCrumbs, Objectives } from './Chapter';

export function Lesson({ course, chapter }: { course: Course; chapter: Chapter }) {
  const { progress, visit, completeLesson, setPreferences } = useProgress();
  const { duration, format } = progress.preferences;
  const base = chapterPath(course, chapter);
  const generated = isGenerated(chapter);
  const canTakeQuiz = !generated || chapter.quiz.length >= 3;
  const exerciseSource = chapter.noteSections.at(-1)?.id;
  usePageTitle(`${chapter.title} study session`);
  useEffect(() => { visit(course, chapter, 'lesson'); }, [course, chapter, visit]);

  return (
    <>
      <ChapterCrumbs course={course} chapter={chapter} page="Study session" />
      <div className="page-head lesson-head">
        <div>
          <div className="chapter-meta"><span><Clock3 size={16} aria-hidden="true" /> {duration} minutes</span><span><BookOpen size={16} aria-hidden="true" /> {formats[format]}</span></div>
          <h1>{chapter.title}</h1><p>{generated ? `AI-generated lesson · ${chapter.generated.fileName}` : `${courseLabel(course)} · ${courseTitle(course)}`}</p>
        </div>
        <FocusAssist course={course} chapter={chapter} />
      </div>
      <div className="detail-grid lesson-grid">
        <article className="panel reading-panel">
          {generated ? <GeneratedLessonContent course={course} chapter={chapter} preferences={progress.preferences} setPreferences={setPreferences} /> : <>
            {format === 'summary' && (
              <section className="note-section"><h2>Quick summary</h2><p>{chapter.lesson.summary}</p><SourceLink course={course} chapter={chapter} id="concept" /></section>
            )}
            {format === 'example' && (
              <section className="note-section">
                <h2>Worked example</h2>
                <WorkedExample chapter={chapter} />
                <SourceLink course={course} chapter={chapter} id="example" />
              </section>
            )}
            {format === 'steps' && (
              <section className="note-section">
                <h2>Step-by-step explanation</h2>
                <ol className="step-list">{chapter.lesson.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                <SourceLink course={course} chapter={chapter} id="concept" />
                <SourceLink course={course} chapter={chapter} id="example" />
              </section>
            )}
            {duration >= 10 && (
              <section className="note-section">
                <h2><Lightbulb size={20} aria-hidden="true" /> Try it yourself</h2>
                <p>{chapter.exercise.prompt}</p>
                <details><summary>Reveal worked answer</summary><p>{chapter.exercise.answer}</p></details>
                <SourceLink course={course} chapter={chapter} id={exerciseSource} />
              </section>
            )}
            {duration === 20 && (
              <>
                {format !== 'example' && (
                  <section className="note-section">
                    <h2>Apply the idea</h2>
                    <WorkedExample chapter={chapter} />
                    <SourceLink course={course} chapter={chapter} id="example" />
                  </section>
                )}
                <section className="note-section">
                  <h2>Read the reasoning</h2>
                  {chapter.noteSections.filter((section) => section.id !== 'example').map((section) => (
                    <div key={section.id} className="lesson-reading"><h3>{section.title}</h3><p>{section.body}</p><SourceLink course={course} chapter={chapter} id={section.id} /></div>
                  ))}
                </section>
              </>
            )}
          </>}
          <section className="note-section lesson-next">
            {canTakeQuiz ? <>
              <h2>Ready to check understanding?</h2>
              <p>Finishing this lesson records study activity. A passing quiz score marks the chapter as assessed.</p>
              <Link to={`${base}/quiz?mode=lesson`} className="button primary" onClick={() => completeLesson(course, chapter)}>
                <ClipboardCheck size={19} aria-hidden="true" /> Finish lesson &amp; check understanding
              </Link>
            </> : <>
              <h2>Finish this lesson</h2>
              <p>Fewer than three quiz questions passed review for this topic.</p>
              <Link to={`${base}/quiz?mode=lesson`} className="button primary" onClick={() => completeLesson(course, chapter)}>
                <ClipboardCheck size={19} aria-hidden="true" /> Finish lesson &amp; see quiz review
              </Link>
            </>}
          </section>
        </article>
        <aside className="aside-stack">
          <Objectives chapter={chapter} />
          <section className="panel">
            <div className="panel-heading"><FileText size={21} aria-hidden="true" /><h2>Course source</h2></div>
            <p>{generated ? chapter.generated.fileName : lecturePdf(course, chapter) ? sampleMaterialsLabel : 'Authored demo lecture notes'}</p>
            {generated ? <SourceLinks course={course} chapter={chapter} /> : <>
              <SourceLink course={course} chapter={chapter} />
              <LecturePdfLinks course={course} chapter={chapter} />
            </>}
          </section>
          <Link className="button secondary" to={`${base}/setup`}><SlidersHorizontal size={17} aria-hidden="true" /> Change study preferences</Link>
        </aside>
      </div>
    </>
  );
}
