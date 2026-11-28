import { Link } from 'react-router-dom';
import { chapterPath, formats, type Course, type Format, type GeneratedChapter, type Preferences } from '../data/catalog';
import { SourceLinks } from './common';

const lessonFormats: Format[] = ['summary', 'example', 'steps'];

export function GeneratedLessonContent({ course, chapter, preferences, setPreferences }: {
  course: Course;
  chapter: GeneratedChapter;
  preferences: Preferences;
  setPreferences: (preferences: Preferences) => void;
}) {
  const { duration, format } = preferences;
  const { explanation, definitions, lessonEvidence } = chapter.generated;
  const definitionsList = <dl className="lesson-definitions">
    {definitions.map(({ term, definition }, index) => <div key={index}><dt>{term}</dt><dd>{definition}</dd></div>)}
  </dl>;
  const steps = <ol className="step-list">{chapter.lesson.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>;

  return (
    <>
      <section className="note-section">
        <h2>Overview</h2>
        <p>{explanation}</p>
        <div className="lesson-format-controls" role="group" aria-label="Lesson format">
          {lessonFormats.map((item) => <button key={item} type="button" className="button secondary" aria-pressed={format === item}
            onClick={() => setPreferences({ duration, format: item })}>{formats[item]}</button>)}
        </div>
        <SourceLinks course={course} chapter={chapter} pages={lessonEvidence.map(({ page }) => page)} />
      </section>
      {format === 'summary' && <section className="note-section"><h2>5-minute summary</h2><p>{chapter.lesson.summary}</p></section>}
      {format === 'example' && <section className="note-section"><h2>Worked example</h2>
        <p>{chapter.lesson.example || 'The lecture PDF has no worked example for this topic. Try the step-by-step explanation.'}</p>
      </section>}
      {format === 'steps' && <section className="note-section"><h2>Step-by-step explanation</h2>{steps}</section>}
      <section className="note-section">
        {duration === 5 ? <details><summary>Key concepts and definitions</summary>{definitionsList}</details>
          : <><h2>Key concepts and definitions</h2>{definitionsList}</>}
      </section>
      {duration === 20 && (
        <section className="note-section">
          <h2>Read the source</h2>
          {lessonEvidence.map(({ page, quote }, index) => (
            <div key={index} className="lesson-reading">
              <blockquote>{quote}</blockquote>
              <SourceLinks course={course} chapter={chapter} pages={[page]} />
            </div>
          ))}
          <Link className="source-link" to={`${chapterPath(course, chapter)}/notes`}>Open the lecture PDF</Link>
        </section>
      )}
    </>
  );
}
