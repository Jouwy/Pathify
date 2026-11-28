import { CheckCircle2, ClipboardCheck, RotateCcw, XCircle } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { chapterPath, isGenerated, type Chapter, type Course } from '../data/catalog';
import { chapterProgress, grade, passingPercent, useProgress } from '../data/progress';
import { SourceLink, Status, usePageTitle } from '../components/common';
import { ChapterCrumbs } from './Chapter';

const labels = { check: 'Understanding check', quiz: 'Chapter quiz', lesson: 'Check understanding' };

export function Quiz({ course, chapter }: { course: Course; chapter: Chapter }) {
  const [params, setParams] = useSearchParams();
  const { progress, saveAttempt } = useProgress();
  const resultRef = useRef<HTMLHeadingElement>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const mode = params.get('mode');
  const label = mode === 'check' || mode === 'lesson' ? labels[mode] : labels.quiz;
  const result = chapterProgress(progress, course, chapter).attempts.find((attempt) => attempt.id === params.get('attempt'));
  const answered = Object.keys(answers).length;
  const generated = isGenerated(chapter);
  const canTakeQuiz = !generated || chapter.quiz.length >= 3;
  const flagged = chapter.generated?.flaggedQuestions ?? [];
  usePageTitle(`${label} · ${chapter.title}`);

  useEffect(() => {
    if (result) {
      window.scrollTo(0, 0);
      resultRef.current?.focus({ preventScroll: true });
    }
  }, [result]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canTakeQuiz || answered !== chapter.quiz.length) return;
    const attempt = grade(chapter, chapter.quiz.map((_, index) => answers[index]));
    saveAttempt(course, chapter, attempt);
    setParams({ mode: mode ?? 'quiz', attempt: attempt.id }, { replace: true });
  }

  function retry() {
    setAnswers({});
    setParams({ mode: mode ?? 'quiz' }, { replace: true });
  }

  return (
    <>
      <ChapterCrumbs course={course} chapter={chapter} page={label} />
      <div className="page-head">
        <div className="page-kicker"><ClipboardCheck size={17} aria-hidden="true" /> {label}</div>
        <h1>{chapter.title}</h1>
        {canTakeQuiz && <p>{chapter.quiz.length} {chapter.quiz.length === 1 ? 'question' : 'questions'} · {passingPercent}% to pass</p>}
        {generated && <p>AI-generated quiz · {chapter.generated.fileName}</p>}
      </div>
      {flagged.length > 0 && <details className="panel quiz-flags">
        <summary>{flagged.length} {flagged.length === 1 ? 'question excluded' : 'questions excluded'} after quiz review</summary>
        <ul className="objective-list">{flagged.map(({ prompt, reason }, index) => <li key={index}><strong>{prompt}</strong><br />{reason}</li>)}</ul>
      </details>}
      {!canTakeQuiz ? <section className="panel">
        <h2>Quiz unavailable for this topic</h2>
        <p>Fewer than three questions passed review.</p>
        <SourceLink course={course} chapter={chapter} />
      </section> : result ? (
        <div className="quiz-layout">
          <section className="result-card">
            <span className="stat-icon tone-mint">{result.passed ? <CheckCircle2 size={25} aria-hidden="true" /> : <ClipboardCheck size={25} aria-hidden="true" />}</span>
            <div><h2 ref={resultRef} tabIndex={-1}>You scored {result.percent}%</h2><p>{result.correct} of {result.total} correct · Attempt saved</p></div>
            <Status value={result.passed ? 'Passed' : 'Needs review'} />
          </section>
          <section className="quiz-feedback" aria-label="Answer feedback">
            {chapter.quiz.map((question, index) => {
              const selected = result.answers[index];
              const correct = selected === question.correct;
              return (
                <article className="panel feedback-card" key={question.prompt}>
                  <div className={`answer-label ${correct ? 'answer-correct' : 'answer-incorrect'}`}>
                    {correct ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />} {correct ? 'Correct' : 'Incorrect'}
                  </div>
                  <h3>{index + 1}. {question.prompt}</h3>
                  <p><strong>Your answer</strong> · {question.options[selected]}</p>
                  {!correct && <p><strong>Correct answer</strong> · {question.options[question.correct]}</p>}
                  <p>{question.explanation}</p>
                  <SourceLink course={course} chapter={chapter} id={question.source} />
                </article>
              );
            })}
          </section>
          <div className="quiz-actions">
            <button className="button secondary" type="button" onClick={retry}><RotateCcw size={17} aria-hidden="true" /> Retry quiz</button>
            {!result.passed && <Link className="button secondary" to={`${chapterPath(course, chapter)}/notes`}>Review lecture notes</Link>}
            <Link className="button primary" to="/progress">View my progress</Link>
          </div>
        </div>
      ) : (
        <form className="quiz-layout" onSubmit={submit}>
          {chapter.quiz.map((question, index) => (
            <fieldset key={question.prompt} className="panel quiz-question">
              <legend className="visually-hidden">Question {index + 1}. {question.prompt}</legend>
              <div className="question-heading" aria-hidden="true"><span>{index + 1}</span><h2>{question.prompt}</h2></div>
              <div className="quiz-options">
                {question.options.map((option, optionIndex) => (
                  <label className="radio-card" key={option}>
                    <input type="radio" name={`question-${index}`} checked={answers[index] === optionIndex}
                      onChange={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))} required />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="quiz-actions"><span aria-live="polite">{answered} of {chapter.quiz.length} answered</span><button type="submit" className="button primary" disabled={answered !== chapter.quiz.length}>Submit answers</button></div>
        </form>
      )}
    </>
  );
}
