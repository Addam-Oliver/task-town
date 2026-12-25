import { useState } from 'react';
import { Dialog } from './Dialog';
import { plural } from './progress';
import { understand } from './quickAdd';
import type { BoardData } from './useBoard';
import type { List } from './types';

const LINES = 50;
const lines = (text: string) => text.split('\n').map((l) => l.trim().slice(0, 300)).filter(Boolean);

type Props = { board: BoardData; category: string | null; weekStart: number; onClose: () => void };

/** Lists you use often, such as "Packing". One click puts them on the board. */
export function ListsDialog({ board, category, weekStart, onClose }: Props) {
  const [editing, setEditing] = useState<List | null>(null);
  const [using, setUsing] = useState<string | null>(null);

  function separate(list: List) {
    const now = new Date();
    for (const item of list.items) {
      const { parts: _, ...task } = understand(item, { now, weekStart, categories: board.categories, category });
      board.add(task);
    }
    done(`${plural(list.items.length, 'task')} added from "${list.name}"`);
  }
  function together(list: List) {
    board.add({ title: list.name, category_id: category, checklist: list.items.map((text) => ({ id: crypto.randomUUID(), text, done: false })) });
    done(`"${list.name}" is on your board, with a checklist`);
  }
  function done(text: string) {
    board.setNotice({ text });
    onClose();
  }

  if (editing) return <Editor list={editing} isNew={!board.lists.some((l) => l.id === editing.id)} board={board} onBack={() => setEditing(null)} onClose={onClose} />;
  return (
    <Dialog label="My lists" onClose={onClose}>
      <h2>My lists</h2>
      {board.lists.length === 0 && <p>Save things you do again and again, for example what to pack for a trip. Later, one click puts them on your board.</p>}
      <ul className="lists">
        {board.lists.map((list) => (
          <li key={list.id}>
            <div className="row">
              <div><b dir="auto">{list.name}</b><small>{plural(list.items.length, 'thing')}</small></div>
              <button className="link" onClick={() => setEditing(list)} aria-label={`Change ${list.name}`}>Change</button>
              <button className="secondary" aria-expanded={using === list.id} aria-label={`Use ${list.name}`} onClick={() => setUsing(using === list.id ? null : list.id)}>Use</button>
            </div>
            {using === list.id && (
              <div className="ways-to-use">
                <button className="primary" onClick={() => together(list)}>One task with a checklist</button>
                <button className="secondary" onClick={() => separate(list)}>{list.items.length === 1 ? 'A task' : `${list.items.length} separate tasks`}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <footer>
        <button className={board.lists.length ? 'secondary' : 'primary'} onClick={() => setEditing({ id: crypto.randomUUID(), name: '', items: [] })}>New list</button>
        <button className="secondary" onClick={onClose}>Close</button>
      </footer>
    </Dialog>
  );
}

function Editor({ list, isNew, board, onBack, onClose }: { list: List; isNew: boolean; board: BoardData; onBack: () => void; onClose: () => void }) {
  const [name, setName] = useState(list.name);
  const [text, setText] = useState(list.items.join('\n'));
  const [state, setState] = useState<'' | 'saving' | 'failed'>('');
  const [sure, setSure] = useState(false);
  const items = lines(text);
  const tooLong = items.length > LINES || items.join('').length > 6000;

  async function run(action: Promise<boolean>) {
    setState('saving');
    if (await action) onBack();
    else setState('failed');
  }

  return (
    <Dialog label={isNew ? 'New list' : 'Change list'} onClose={onClose}>
      <h2>{isNew ? 'New list' : 'Change list'}</h2>
      <label className="field">Name
        <input className="big" dir="auto" maxLength={60} placeholder="Packing" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">One thing per line
        <textarea dir="auto" rows={7} placeholder={'Passport\nToothbrush\nBuy snacks tomorrow'} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {tooLong && <p className="error" role="alert">This list is too long. {LINES} things is the most.</p>}
      {state === 'failed' && <p className="error" role="alert">That was not saved. Check your connection and try again.</p>}
      <footer>
        {isNew ? <button className="secondary" onClick={onBack}>Back</button>
          : <button className="danger" onClick={() => (sure ? run(board.removeList(list.id)) : setSure(true))}>{sure ? 'Yes, delete it' : 'Delete list'}</button>}
        <button className="primary" disabled={!name.trim() || !items.length || tooLong || state === 'saving'} onClick={() => run(board.saveList({ id: list.id, name: name.trim(), items }))}>Save</button>
      </footer>
    </Dialog>
  );
}
