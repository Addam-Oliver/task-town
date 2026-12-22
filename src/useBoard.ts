import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { landingPosition } from './logic';
import type { Status } from './columns';
import type { Category, Task } from './types';

const TASK_FIELDS =
  'id,title,size,due_date,category_id,notes,checklist,status,position,completed_at,created_at';

export type Notice = { text: string; action?: { label: string; run: () => void } };

/**
 * All tasks and categories. Changes show on screen at once and are saved in the background.
 * A change that fails to save is kept in `unsaved` and sent again, so nothing you type is lost
 * while the page is open.
 * `onScore` runs after a saved change that can earn or take back XP.
 */
export function useBoard(onScore: () => void) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(0);

  const latest = useRef<Task[]>([]);
  const unsaved = useRef(new Map<string, Partial<Task>>());
  const isNew = useRef(new Set<string>());
  const queue = useRef(new Map<string, Promise<void>>());
  const inFlight = useRef(0);
  const edits = useRef(0);

  const show = useCallback((next: Task[]) => {
    latest.current = next;
    setTasks(next);
  }, []);

  const track = useCallback((n: number) => {
    inFlight.current += n;
    setSaving(inFlight.current);
  }, []);

  const flush = useCallback((id: string) => {
    const send = async () => {
      const patch = unsaved.current.get(id);
      if (!patch) return;
      unsaved.current.delete(id);
      track(1);
      const creating = isNew.current.has(id);
      const { data, error } = creating
        ? await supabase.from('tasks').upsert({ id, ...patch }).select('completed_at').maybeSingle()
        : await supabase.from('tasks').update(patch).eq('id', id).select('completed_at').maybeSingle();
      track(-1);
      if (error) {
        unsaved.current.set(id, { ...patch, ...unsaved.current.get(id) });
        setNotice({ text: 'Not saved yet. Check your connection.', action: { label: 'Try again', run: flushAll } });
        return;
      }
      isNew.current.delete(id);
      if (creating ? patch.status === 'completed' : patch.status || patch.size) onScore();
      if (data && !unsaved.current.has(id)) {
        show(latest.current.map((t) => (t.id === id ? { ...t, completed_at: data.completed_at } : t)));
      }
    };
    const next = (queue.current.get(id) ?? Promise.resolve()).then(send);
    queue.current.set(id, next);
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flushAll = useCallback(async () => {
    setNotice(null);
    await Promise.all([...unsaved.current.keys()].map(flush));
  }, [flush]);

  const load = useCallback(async () => {
    if (unsaved.current.size) await flushAll();
    if (unsaved.current.size || inFlight.current) return;
    const startedAt = edits.current;
    const [t, c] = await Promise.all([
      supabase.from('tasks').select(TASK_FIELDS).limit(5000),
      supabase.from('categories').select('id,name,color').order('created_at'),
    ]);
    if (t.error || c.error) {
      setState((s) => (s === 'ready' ? s : 'failed'));
      return;
    }
    // Something changed here while the answer was on its way: keep the newer version on screen.
    if (edits.current === startedAt) {
      show(t.data as unknown as Task[]);
      setCategories(c.data);
    }
    setState('ready');
  }, [flushAll, show]);

  useEffect(() => {
    load();
    const refresh = () => document.visibilityState === 'visible' && load();
    const warn = (e: BeforeUnloadEvent) => {
      if (unsaved.current.size || inFlight.current) e.preventDefault();
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('beforeunload', warn);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('beforeunload', warn);
    };
  }, [load]);

  const update = useCallback((id: string, patch: Partial<Task>) => {
    edits.current++;
    show(latest.current.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    unsaved.current.set(id, { ...unsaved.current.get(id), ...patch });
    void flush(id);
  }, [flush, show]);

  /** Changes the screen only. Used while a card is being dragged. */
  const preview = useCallback((next: Task[]) => {
    edits.current++;
    show(next);
  }, [show]);

  const insert = useCallback((task: Task) => {
    edits.current++;
    show([...latest.current, task]);
    isNew.current.add(task.id);
    unsaved.current.set(task.id, task);
    void flush(task.id);
  }, [flush, show]);

  const add = useCallback((title: string, categoryId: string | null) => {
    insert({
      id: crypto.randomUUID(), title, size: 'medium', due_date: null, category_id: categoryId,
      notes: '', checklist: [], status: 'not_started',
      position: landingPosition(latest.current, 'not_started'),
      completed_at: null, created_at: new Date().toISOString(),
    });
  }, [insert]);

  const move = useCallback((id: string, status: Status) => {
    update(id, { status, position: landingPosition(latest.current, status) });
  }, [update]);

  const remove = useCallback(async (task: Task) => {
    edits.current++;
    show(latest.current.filter((t) => t.id !== task.id));
    unsaved.current.delete(task.id);
    await queue.current.get(task.id);
    track(1);
    const { error } = await supabase.from('tasks').delete().eq('id', task.id);
    track(-1);
    if (error) {
      edits.current++;
      show([...latest.current, task]);
      setNotice({ text: 'The task could not be deleted. Check your connection.' });
      return;
    }
    setNotice({
      text: `Deleted "${task.title}"`,
      action: { label: 'Undo', run: () => { setNotice(null); insert(task); } },
    });
  }, [insert, show, track]);

  const saveCategory = useCallback(async (category: Category, creating: boolean) => {
    const { id, name, color } = category;
    track(1);
    const { error } = creating
      ? await supabase.from('categories').insert({ id, name, color })
      : await supabase.from('categories').update({ name, color }).eq('id', id);
    track(-1);
    if (error) {
      setNotice({ text: 'The category was not saved. Check your connection.' });
      return false;
    }
    edits.current++;
    setCategories((all) => (creating ? [...all, category] : all.map((c) => (c.id === id ? category : c))));
    return true;
  }, [track]);

  const removeCategory = useCallback(async (id: string) => {
    track(1);
    const { error } = await supabase.from('categories').delete().eq('id', id);
    track(-1);
    if (error) return setNotice({ text: 'The category could not be deleted. Check your connection.' });
    edits.current++;
    setCategories((all) => all.filter((c) => c.id !== id));
    show(latest.current.map((t) => (t.category_id === id ? { ...t, category_id: null } : t)));
  }, [show, track]);

  return {
    tasks, categories, state, notice, setNotice, saving: saving > 0,
    load, add, update, preview, move, remove, saveCategory, removeCategory,
  };
}

export type BoardData = ReturnType<typeof useBoard>;
