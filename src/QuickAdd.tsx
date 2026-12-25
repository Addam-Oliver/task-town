import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { deviceDayFirst, understand, type Understood } from './quickAdd';
import type { Category } from './types';

type Speech = {
  lang: string; interimResults: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};
const Recognition = (globalThis as { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech });
const SpeechRecognition = Recognition.SpeechRecognition ?? Recognition.webkitSpeechRecognition;
const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is not allowed. You can allow it next to the address of this page.',
  'service-not-allowed': 'The microphone is not allowed. You can allow it next to the address of this page.',
  'audio-capture': 'No microphone was found.', network: 'Speaking needs an internet connection.', 'no-speech': 'I heard nothing. Try again.',
};

/** Turns speech into text, where the browser can do that. */
function useSpeech(onText: (text: string) => void) {
  const running = useRef<Speech | null>(null);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  function toggle() {
    if (running.current) return running.current.stop();
    const speech = new SpeechRecognition!();
    speech.lang = navigator.language || 'en-US';
    speech.interimResults = true;
    speech.onresult = ({ results }) => onText(Array.from(results, (r) => r[0].transcript).join(' ').trim());
    speech.onerror = ({ error }) => { if (error !== 'aborted') setProblem(PROBLEMS[error] ?? 'That did not work. Try again.'); };
    speech.onend = () => { running.current = null; setListening(false); };
    setProblem(null);
    try { speech.start(); running.current = speech; setListening(true); } catch { setProblem('That did not work. Try again.'); }
  }
  return { can: !!SpeechRecognition, listening, problem, toggle, stop: () => running.current?.abort() };
}

const dayFirst = deviceDayFirst();

type Props = {
  onAdd: (task: Omit<Understood, 'parts'>) => void;
  categories: readonly Category[]; weekStart: number; category?: string | null;
  /** Tasks go to this day, unless the text names another one. */
  day?: string; label?: string; placeholder?: string; onLists?: () => void;
};

/** One line for a new task. It understands "gym tomorrow 5pm" and shows what it understood. */
export function QuickAdd({ onAdd, categories, weekStart, category = null, day, label = 'New task', placeholder = 'Try: gym tomorrow 5pm', onLists }: Props) {
  const [text, setText] = useState('');
  const [keep, setKeep] = useState<ReadonlySet<string>>(new Set());
  const speech = useSpeech(setText);
  const input = useRef<HTMLInputElement>(null);
  const read = (now: Date) => understand(text, { now, weekStart, categories, category, day, dayFirst }, keep);
  const { parts, title } = useMemo(() => read(new Date()), [text, keep, categories, weekStart, category, day]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    speech.stop();
    const { parts: _, ...task } = read(new Date());
    onAdd(task);
    setText('');
    setKeep(new Set());
  }

  return (
    <div className="quick-add">
      <form className="add" onSubmit={submit}>
        <span className="line">
          <input ref={input} aria-label={label} placeholder={speech.listening ? 'Listening...' : placeholder} dir="auto" maxLength={300}
            value={text} onChange={(e) => setText(e.target.value)} />
          {speech.can && (
            <button type="button" className={`mic${speech.listening ? ' on' : ''}`} aria-label={speech.listening ? 'Stop listening' : 'Speak your task'} title={speech.listening ? 'Stop listening' : 'Speak your task'} onClick={speech.toggle}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </button>
          )}
        </span>
        <button aria-label="Add task">+</button>
      </form>
      {parts.length > 0 && (
        <div className="understood" role="status">
          <b dir="auto">{title}</b>
          {parts.map((p) => (
            <button key={p.kind} className={p.kind} aria-label={`${p.label}. Not meant? Keep "${p.text}" in the title`} title={`Keep "${p.text}" in the title`}
              onClick={() => { setKeep(new Set([...keep, p.text.toLowerCase()])); input.current?.focus(); }}>{p.label}<span aria-hidden="true">✕</span></button>
          ))}
        </div>
      )}
      {speech.problem && <p className="error" role="alert">{speech.problem}</p>}
      {onLists && !parts.length && <button className="link" onClick={onLists}>My lists</button>}
    </div>
  );
}
