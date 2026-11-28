import { BookOpen, Focus, Lightbulb, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { isGenerated, type BinarySearchTrace, type Chapter, type Course, type FocusReason } from '../data/catalog';
import { readApi } from '../data/materials';
import { SourceLink } from './common';

const reasons: Record<FocusReason, string> = {
  overload: 'There’s too much information.',
  concept: 'I don’t understand this concept.',
  start: 'I don’t know where to start.',
};
const suggestionIds = Object.keys(reasons) as FocusReason[];

function MiddleStep({ example }: { example: BinarySearchTrace }) {
  const [choice, setChoice] = useState<number>();
  const { low, high, mid } = example.steps[0];
  return (
    <div className="middle-step">
      <p>Which index is in the middle?</p>
      <div className="array-row">
        {example.values.map((value, index) => (
          <button type="button" key={value} className={`array-cell ${choice === index ? 'array-selected' : ''}`}
            onClick={() => setChoice(index)} aria-pressed={choice === index}>
            <span className="visually-hidden">Index </span><small>{index}</small>
            <span className="visually-hidden">, value </span><strong>{value}</strong>
          </button>
        ))}
      </div>
      <p className="inline-feedback" aria-live="polite">
        {choice === undefined ? '' : choice === mid
          ? `Correct. Index ${mid} holds ${example.values[mid]}. Compare your target with ${example.values[mid]} first.`
          : `Try again. Calculate ${low} + floor((${high} - ${low}) / 2) to find the middle index.`}
      </p>
    </div>
  );
}

type Prompt = { kind: 'question'; text: string } | { kind: 'suggestion'; id: FocusReason };
type Reply = { answer: string; basis: 'general' | 'summary' | 'mixed'; sharedLessonContext: boolean };
type Turn = Reply & { prompt: Prompt };

const retainedTurns = 20;
const replyLabels: Record<Reply['basis'], string> = {
  general: 'General explanation',
  summary: 'Uses the lesson summary',
  mixed: 'Lesson context and general knowledge',
};

function readChat(key: string): Turn[] {
  try {
    const saved: Turn[] = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved.filter((turn) => turn && typeof turn.answer === 'string'
      && Object.hasOwn(replyLabels, turn.basis) && typeof turn.sharedLessonContext === 'boolean'
      && (turn.prompt?.kind === 'question' ? typeof turn.prompt.text === 'string'
        : turn.prompt?.kind === 'suggestion' && Object.hasOwn(reasons, turn.prompt.id))).slice(-retainedTurns) : [];
  } catch {
    return [];
  }
}

function promptLabel(prompt: Prompt) {
  return prompt.kind === 'question' ? prompt.text : reasons[prompt.id];
}

function inlineText(text: string) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

function ReplyBody({ text }: { text: string }) {
  return <div className="focus-chat-reply">{text.trim().split(/(^```[^\n]*\n[\s\S]*?^```[ \t]*$)/m).filter((part) => part.trim())
    .map((part, index) => {
      if (part.startsWith('```')) return <pre key={index}><code>{part.replace(/^```[^\n]*\n|\n```[ \t]*$/g, '')}</code></pre>;
      return <div key={index}>{part.trim().split(/\n\s*\n/u).map((paragraph, paragraphIndex) => {
        const lines = paragraph.split('\n');
        if (lines.every((line) => /^\s*[-*•]\s+/.test(line))) {
          return <ul key={paragraphIndex}>{lines.map((line, i) => <li key={i}>{inlineText(line.replace(/^\s*[-*•]\s+/, ''))}</li>)}</ul>;
        }
        if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line))) {
          return <ol key={paragraphIndex}>{lines.map((line, i) => <li key={i}>{inlineText(line.replace(/^\s*\d+[.)]\s+/, ''))}</li>)}</ol>;
        }
        return <p key={paragraphIndex}>{inlineText(paragraph)}</p>;
      })}</div>;
    })}</div>;
}

function SavedLessonTip({ course, chapter, reason }: { course: Course; chapter: Chapter; reason: FocusReason }) {
  const example = chapter.workedExample;
  if (!isGenerated(chapter)) {
    const tip = chapter.focus[reason];
    return <section className="guidance-answer">
      <h3><Lightbulb size={17} aria-hidden="true" /> Saved lesson guidance</h3>
      <p>{tip.text}</p>
      {reason === 'start' && example && 'steps' in example && <MiddleStep example={example} />}
      <SourceLink course={course} chapter={chapter} id={tip.source} />
    </section>;
  }
  const concept = chapter.generated.definitions[0];
  const tip = {
    overload: chapter.lesson.summary,
    concept: concept ? `${concept.term} · ${concept.definition}` : chapter.lesson.summary,
    start: chapter.lesson.steps[0] ?? chapter.lesson.summary,
  }[reason];
  const sourcePage = chapter.generated.lessonEvidence[0]?.page;
  return <section className="guidance-answer">
    <h3><Lightbulb size={17} aria-hidden="true" /> Saved lesson guidance</h3>
    <p>{tip}</p>
    <SourceLink course={course} chapter={chapter} id={sourcePage ? `page-${sourcePage}` : undefined} />
  </section>;
}

export function FocusAssist({ course, chapter }: { course: Course; chapter: Chapter }) {
  const key = `coursepath-focus-chat-v1/${course.id}/${chapter.id}`;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const [turns, setTurns] = useState(() => readChat(key));
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [outgoing, setOutgoing] = useState<Prompt>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const generated = isGenerated(chapter);

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(turns));
    } catch {
      // Keep the current conversation in memory when tab storage is unavailable.
    }
  }, [key, turns]);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, outgoing, pending, error]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  async function send(prompt: Prompt) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setOutgoing(prompt);
    setPending(true);
    setError('');
    const includeLessonSummary = generated && consent;
    const history = turns.filter((turn) => includeLessonSummary || !turn.sharedLessonContext)
      .slice(-4).map(({ prompt, answer, sharedLessonContext }) => ({ prompt, answer, sharedLessonContext }));
    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: course.id,
          chapterId: chapter.id,
          materialId: chapter.generated?.materialId,
          prompt,
          history,
          includeLessonSummary,
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(42_000)]),
      });
      const reply = await readApi<Reply>(response);
      setTurns((current) => [...current, { prompt, ...reply }].slice(-retainedTurns));
      setOutgoing(undefined);
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error instanceof Error && !(error instanceof TypeError) && error.name !== 'TimeoutError'
          ? error.message : 'Could not get a reply. Try sending your message again.');
      }
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || activeRequest.current) return;
    setDraft('');
    void send({ kind: 'question', text });
  }

  function onInputKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  }

  return (
    <>
      <button ref={trigger} className="button focus-button" type="button" onClick={() => {
        setOpen(true);
        dialog.current?.showModal();
        input.current?.focus();
      }}><Focus size={19} aria-hidden="true" /> I’m Stuck</button>
      <dialog ref={dialog} className="focus-dialog" aria-labelledby="focus-title" onClose={() => {
        setOpen(false);
        setConsent(false);
        trigger.current?.focus();
      }}>
        <div className="dialog-content focus-chat-content">
          <div className="dialog-heading">
            <span className="stat-icon tone-mint"><Focus size={22} aria-hidden="true" /></span>
            <div><h2 id="focus-title">Focus Assist</h2><p>What would help you move forward?</p></div>
            <button className="icon-button" aria-label="Close Focus Assist" type="button" onClick={() => dialog.current?.close()}><X size={22} /></button>
          </div>
          <p className="form-hint" id="focus-privacy">Sending shares your message, recent replies, and course and topic names with the external AI provider. Keep personal information out of the chat.</p>
          {generated && <label className="focus-chat-consent">
            <input type="checkbox" checked={consent} disabled={pending} onChange={(event) => setConsent(event.target.checked)} />
            <span>I agree to share the saved lesson objectives and summary with the AI provider while this chat is open.</span>
          </label>}
          <div className="focus-reasons" role="group" aria-label="Suggested prompts">
            {suggestionIds.map((id) => (
              <button type="button" key={id} className="focus-reason" disabled={pending} onClick={() => void send({ kind: 'suggestion', id })}>
                {reasons[id]}
              </button>
            ))}
          </div>

          <div className="focus-chat-log" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
            {!turns.length && !outgoing && <p className="focus-chat-empty">Start with a suggestion or ask your own question.</p>}
            {turns.map((turn, index) => (
              <div className="focus-chat-turn" key={index}>
                <div className="focus-chat-user focus-chat-message"><strong>You</strong><p>{promptLabel(turn.prompt)}</p></div>
                <div className="focus-chat-ai focus-chat-message">
                  <div className="focus-chat-attribution"><strong>Pathify AI</strong><span>{replyLabels[turn.basis]}</span></div>
                  <ReplyBody text={turn.answer} />
                </div>
              </div>
            ))}
            {outgoing && <div className="focus-chat-user focus-chat-message"><strong>You</strong><p>{promptLabel(outgoing)}</p></div>}
            {pending && <div className="focus-chat-ai focus-chat-message" role="status"><strong>Pathify AI</strong><p>Preparing a reply…</p></div>}
            {error && outgoing && (
              <div className="focus-chat-error">
                <p className="notice" role="alert">{error}</p>
                <button type="button" className="button secondary" onClick={() => void send(outgoing)}>Retry message</button>
                {outgoing.kind === 'suggestion' && <SavedLessonTip course={course} chapter={chapter} reason={outgoing.id} />}
              </div>
            )}
          </div>

          <form className="focus-chat-composer" onSubmit={submit}>
            <label className="visually-hidden" htmlFor="focus-question">Your question</label>
            <textarea id="focus-question" ref={input} value={draft} maxLength={1000} rows={2}
              aria-describedby="focus-privacy" placeholder="Ask anything about this lesson..."
              onChange={(event) => setDraft(event.target.value)} onKeyDown={onInputKey} />
            <button className="button primary" type="submit" disabled={pending || !draft.trim()}>
              <Send size={16} aria-hidden="true" /> Send
            </button>
          </form>
          <div className="dialog-footer"><button className="button secondary" type="button" onClick={() => dialog.current?.close()}>
            <BookOpen size={17} aria-hidden="true" /> Back to lesson
          </button></div>
        </div>
      </dialog>
    </>
  );
}
