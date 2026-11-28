import { BookOpen, CheckCircle2, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { canvasCourseCode, chapterPath, courseLabel, courseTitle, coursePath } from '../data/catalog';
import { useMaterials } from '../data/materials';
import { chapterProgress, courseStats, lastChapter, nextChapter, statusOf, useProgress } from '../data/progress';
import { CourseIcon, courseTone, ProgressBar, Status, usePageTitle } from '../components/common';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function Dashboard() {
  usePageTitle('My Progress');
  const { courses: allCourses, canvasCourses } = useMaterials();
  const { progress } = useProgress();
  const enrolledIds = new Set(canvasCourses.map(({ id }) => id));
  const courses = [...canvasCourses, ...allCourses.filter((course) => !enrolledIds.has(course.id) && (
    course.custom || course.chapters.some((chapter) => statusOf(chapterProgress(progress, course, chapter)) !== 'Not Started')
  ))];
  const recent = lastChapter(progress, courses);
  const stats = courses.map((course) => ({ course, ...courseStats(progress, course) }));
  const count = stats.reduce((sum, item) => sum + item.total, 0);
  const assessed = stats.reduce((sum, item) => sum + item.assessed, 0);
  const attempts = courses.flatMap((course) => course.chapters.flatMap((chapter) =>
    chapterProgress(progress, course, chapter).attempts.map((attempt) => ({ course, chapter, attempt })),
  )).sort((a, b) => b.attempt.date.localeCompare(a.attempt.date));

  return (
    <>
      <div className="page-head">
        <h1>My Progress</h1>
        <p>See what you’ve studied and where to pick up next.</p>
      </div>
      <section className="continue-card dashboard-summary">
        <span className="stat-icon tone-mint"><CheckCircle2 size={23} aria-hidden="true" /></span>
        <div><h2>{assessed} of {count} chapters assessed</h2><p>Assessment progress counts chapters with a passing quiz score.</p></div>
        <Link className="button primary" to={recent ? chapterPath(recent.course, recent.chapter) + (recent.view === 'lesson' ? '/lesson' : '') : '/'}>
          {recent ? 'Continue learning' : 'Start learning'}
        </Link>
      </section>
      <section className="dashboard-panel" aria-labelledby="course-progress">
        <h2 id="course-progress">Course progress</h2>
        <div className="dashboard-courses">
          {stats.map(({ course, total, studied, assessed: passed, attempted, percent }) => {
            const next = nextChapter(progress, course);
            return (
              <article className={`dashboard-course tone-${courseTone(course)}`} key={course.id}>
                <CourseIcon course={course} />
                <div className="dashboard-course-body">
                  <h3><Link to={coursePath(course)}>{courseTitle(course)}</Link> {!course.custom && <span className="course-code">{course.id}</span>}</h3>
                  {course.canvasCourseId && <p className="canvas-code">{canvasCourseCode(course)}</p>}
                  <div className="dashboard-meta">{studied} studied · {attempted} attempted · {passed} of {total} assessed</div>
                  <ProgressBar value={percent} label={`${courseLabel(course)} assessment progress`} />
                  <details className="chapter-statuses">
                    <summary>Chapter activity</summary>
                    <ul>
                      {course.chapters.map((chapter) => {
                        const activity = chapterProgress(progress, course, chapter);
                        return (
                          <li key={chapter.id}>
                            <div>
                              <Link to={chapterPath(course, chapter)}>{chapter.title}</Link>
                              <small>{activity.viewed ? 'Viewed' : 'Unviewed'} · {activity.studied ? 'Lesson completed' : 'Lesson pending'} · {activity.attempts.length} {activity.attempts.length === 1 ? 'attempt' : 'attempts'}</small>
                            </div>
                            <Status value={statusOf(activity)} />
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                </div>
                <div className="dashboard-next">
                  <strong>{percent}%</strong>
                  {next ? <Link to={chapterPath(course, next)}>Next · {next.title}</Link> : <span>{total ? 'Course assessed' : 'Waiting for course material'}</span>}
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section className="dashboard-panel" aria-labelledby="results">
        <h2 id="results"><History size={21} aria-hidden="true" /> Quiz results</h2>
        {attempts.length ? (
          <ul className="attempt-list">
            {attempts.map(({ course, chapter, attempt }) => (
              <li key={attempt.id}>
                <div><Link to={`${chapterPath(course, chapter)}/quiz?attempt=${encodeURIComponent(attempt.id)}`}>{chapter.title}</Link><span>{courseLabel(course)} · {dateFormat.format(new Date(attempt.date))}</span></div>
                <strong>{attempt.percent}% <small>({attempt.correct}/{attempt.total})</small></strong>
                <Status value={attempt.passed ? 'Passed' : 'Needs review'} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-state"><BookOpen size={27} aria-hidden="true" /><p>Complete a chapter quiz to see your results here.</p></div>
        )}
      </section>
    </>
  );
}
