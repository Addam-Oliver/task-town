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
  category_id: string | null;
  notes: string;
  checklist: Step[];
  status: Status;
  position: number;
  completed_at: string | null;
  created_at: string;
};

export type Category = { id: string; name: string; color: string };
