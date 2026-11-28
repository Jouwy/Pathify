import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Atom, BookOpen, Brain, Calculator, ChevronRight, Code2, Database, Download, FileText, FlaskConical,
  GraduationCap, Landmark, Languages, Layers3, MessagesSquare, Network, Palette, PenLine, Shield, SquareFunction, Workflow,
  type LucideIcon,
} from 'lucide-react';
import { chapterPath, courseTitle, isGenerated, lecturePdf, materialPdfPath, type Chapter, type Course, type GeneratedChapter } from '../data/catalog';

const courseIcons = { mint: Workflow, blue: Database, purple: Layers3, peach: SquareFunction, pink: Network };
const canvasSubjects: { title: RegExp; icon: LucideIcon; tone: string }[] = [
  { title: /网络安全|信息安全|网络攻防|\b(?:cybersecurity|cyber security|network security|information security)\b/i, icon: Shield, tone: 'mint' },
  { title: /人工智能|机器学习|深度学习|\b(?:artificial intelligence|machine learning|deep learning|ai)\b/i, icon: Brain, tone: 'purple' },
  { title: /量子|\bquantum\b/i, icon: Atom, tone: 'blue' },
  { title: /跨文化|\b(?:intercultural|cross-cultural)\b/i, icon: MessagesSquare, tone: 'pink' },
  { title: /学术写作|写作|\b(?:academic writing|composition|writing)\b/i, icon: PenLine, tone: 'blue' },
  { title: /实验室|\blab(?:oratory)? safety\b/i, icon: FlaskConical, tone: 'mint' },
  { title: /中国文化|中国历史|\b(?:culture|history|civilization|civilisation)\b/i, icon: Landmark, tone: 'peach' },
  { title: /艺术|美术|\b(?:art|arts|visual design)\b/i, icon: Palette, tone: 'pink' },
  { title: /计算机网络|网络技术|通信网络|\b(?:computer networks?|networking|data communications?)\b/i, icon: Network, tone: 'blue' },
  { title: /程序设计|编程|数据结构|算法|\b(?:programming|coding|algorithms?|data structures)\b/i, icon: Code2, tone: 'mint' },
  { title: /数学|代数|微积分|概率|统计|\b(?:math(?:ematics)?|algebra|calculus|statistics|probability)\b/i, icon: Calculator, tone: 'purple' },
  { title: /汉语|中文|英语|法语|日语|语言|\b(?:language|mandarin|chinese|english|french|japanese|linguistics)\b/i, icon: Languages, tone: 'peach' },
];

function appearance(course: Course) {
  if (course.canvasCourseId) {
    const subject = canvasSubjects.find(({ title }) => title.test(courseTitle(course)));
    return subject ?? { icon: GraduationCap, tone: 'blue' };
  }
  return { icon: courseIcons[course.color as keyof typeof courseIcons] ?? BookOpen, tone: course.color };
}

export const courseTone = (course: Course) => appearance(course).tone;

export function CourseIcon({ course, compact = false }: { course: Course; compact?: boolean }) {
  const { icon: Icon, tone } = appearance(course);
  return <span className={`course-icon tone-${tone}${compact ? ' course-icon-compact' : ''}`}>
    <Icon size={compact ? 16 : 23} aria-hidden="true" />
  </span>;
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="breadcrumbs">
      <ol>
        {items.map((item, index) => (
          <li key={item.label}>
            {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="progress-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className="progress-fill" style={{ width: `${value}%` }} />
    </div>
  );
}

export function Status({ value }: { value: string }) {
  return <span className={`status status-${value.toLowerCase().replaceAll(' ', '-')}`}>{value}</span>;
}

export function SourceLink({ course, chapter, id, children }: {
  course: Course; chapter: Chapter; id?: string; children?: ReactNode;
}) {
  const page = isGenerated(chapter) && id ? chapter.generated.pages.find((number) => id === `page-${number}`) : undefined;
  const section = chapter.noteSections.find((item) => item.id === id);
  const destination = isGenerated(chapter)
    ? materialPdfPath(course, chapter.generated.materialId, page ?? chapter.generated.pages[0])
    : `${chapterPath(course, chapter)}/notes${section ? `#${section.id}` : ''}`;
  return (
    <Link className="source-link" to={destination}>
      <BookOpen size={16} aria-hidden="true" />{children ?? (page ? `PDF page ${page}` : section?.title ?? 'View lecture notes')}
    </Link>
  );
}

export function SourceLinks({ course, chapter, pages }: { course: Course; chapter: GeneratedChapter; pages?: number[] }) {
  return (
    <div className="source-stack">
      {[...new Set(pages ?? chapter.generated.pages)].map((page) => <SourceLink key={page} course={course} chapter={chapter} id={`page-${page}`} />)}
    </div>
  );
}

export function LecturePdfLinks({ course, chapter }: { course: Course; chapter: Chapter }) {
  const pdf = lecturePdf(course, chapter);
  if (!pdf) return null;
  return (
    <div className="lecture-pdf-links">
      <a href={pdf} target="_blank" rel="noopener" aria-label={`Open lecture PDF for ${chapter.title} (new tab)`}>
        <FileText size={16} aria-hidden="true" /> Open lecture PDF
      </a>
      <a href={pdf} download={`CS301-${chapter.id}.pdf`} aria-label={`Download PDF for ${chapter.title}`}>
        <Download size={16} aria-hidden="true" /> Download PDF
      </a>
    </div>
  );
}

export function usePageTitle(title: string) {
  useEffect(() => { document.title = `${title} · Pathify`; }, [title]);
}
