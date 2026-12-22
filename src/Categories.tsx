import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import type { BoardData } from './useBoard';
import type { Category } from './types';

const COLORS = ['#3a86d6', '#ff7a59', '#35b36b', '#7a5cf0', '#ff6b9a', '#e0a100', '#17a7a0', '#8a7560'];

export function Categories({ board, onClose }: { board: BoardData; onClose: () => void }) {
  const { categories } = board;
  const unused = COLORS.find((c) => !categories.some((x) => x.color === c)) ?? COLORS[0];
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const color = picked ?? unused;

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (await board.saveCategory({ id: crypto.randomUUID(), name: name.trim(), color }, true)) {
      setName('');
      setPicked(null);
    }
  }

  return (
    <Dialog label="Categories" onClose={onClose}>
      <h2>Categories</h2>
      {categories.length === 0 && <p>Group your tasks, for example Work, Home or Studies.</p>}
      <ul className="cats">
        {categories.map((c) => <Row key={c.id} category={c} board={board} />)}
      </ul>
      <form className="new-cat" onSubmit={add}>
        <label className="field">New category
          <input dir="auto" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        </label>
        <div className="colors" role="radiogroup" aria-label="Color">
          {COLORS.map((c, i) => (
            <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Color ${i + 1}`}
              style={{ background: c }} onClick={() => setPicked(c)} />
          ))}
        </div>
        <button className="primary">Add category</button>
      </form>
      <footer><span /><button className="secondary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}

function Row({ category, board }: { category: Category; board: BoardData }) {
  const [name, setName] = useState(category.name);
  const [confirming, setConfirming] = useState(false);
  const timer = useRef<number>(undefined);
  const count = board.tasks.filter((t) => t.category_id === category.id).length;

  const atFocus = useRef<string | null>(null);
  // Renamed on another screen: show it here too, unless you are typing in it.
  useEffect(() => { if (atFocus.current === null) setName(category.name); }, [category.name]);

  async function rename() {
    const next = name.trim();
    const untouched = name === atFocus.current;
    atFocus.current = null;
    if (!next || untouched) return setName(category.name);
    if (next !== category.name && !(await board.saveCategory({ ...category, name: next }, false))) setName(category.name);
  }

  return (
    <li>
      <input type="color" value={category.color} aria-label={`Color of ${category.name}`}
        onChange={(e) => { clearTimeout(timer.current); const color = e.target.value;
          timer.current = window.setTimeout(() => board.saveCategory({ ...category, color }, false), 300); }} />
      <input dir="auto" maxLength={40} value={name} aria-label="Category name"
        onFocus={() => { atFocus.current = name; }}
        onChange={(e) => setName(e.target.value)} onBlur={rename}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {confirming ? (
        <span className="confirm">
          {count ? `${count} ${count === 1 ? 'task stays' : 'tasks stay'}, without a category.` : 'Delete?'}
          <button className="danger" onClick={() => board.removeCategory(category.id)}>Delete</button>
          <button className="secondary" onClick={() => setConfirming(false)}>Keep</button>
        </span>
      ) : (
        <button aria-label={`Delete ${category.name}`} onClick={() => setConfirming(true)}>✕</button>
      )}
    </li>
  );
}
