import type { Status } from './columns';

export type Size = 'small' | 'medium' | 'large';
export type Step = { id: string; text: string; done: boolean };

export type Task = {
  id: string;
  title: string;
  size: Size;
  due_date: string | null;
  /** Optional, as HH:MM. Without it, the task is due by the end of the day. */
  due_time: string | null;
  /** When it comes back after it is finished. See `repeat.ts`. */
  repeats: string | null;
  /** The finished task that this one follows. */
  previous_id: string | null;
  category_id: string | null;
  notes: string;
  checklist: Step[];
  status: Status;
  position: number;
  completed_at: string | null;
  /** How long you worked on it with the focus timer. */
  focus_seconds: number;
  /** The first name of the friend who gave it to you. */
  given_by?: string | null;
  created_at: string;
};

export type Category = { id: string; name: string; color: string };

/** A saved list, such as "Packing". Every item is one line of text. */
export type List = { id: string; name: string; items: string[] };
