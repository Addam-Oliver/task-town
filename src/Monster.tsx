import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { monsterName, moodOf, type Monster } from './goods';
import { MonsterPicture } from './MonsterPicture';
import { plural, type Progress } from './progress';
import { supabase } from './supabase';
import { Coin } from './ThingPicture';

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });
const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const nextDay = (day: string) => new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10);

export function MonsterChip({ monster: m, onOpen }: { monster?: Monster | null; onOpen: () => void }) {
  const chip = useRef<HTMLButtonElement>(null);
  const before = useRef(m?.hit);
  useEffect(() => {
    // It shakes when it is hit.
    if (m && before.current !== undefined && m.hit > before.current) {
      chip.current?.animate?.([{ transform: 'none' }, { transform: 'translateX(-5px) rotate(-3deg)' }, { transform: 'translateX(5px) rotate(3deg)' }, { transform: 'none' }], { duration: 160, iterations: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 4 });
    }
    before.current = m?.hit;
  }, [m]);
  if (!m) return null;
  const left = m.hp - m.hit;
  return (
    <button ref={chip} className={`chip monster-chip${m.beaten ? ' beaten' : ''}`} onClick={onOpen}
      aria-label={`Monster of the week: ${monsterName(m.kind)}, ${m.beaten ? 'beaten' : `${left} of ${m.hp} HP left`}`}>
      <MonsterPicture kind={m.kind} mood={moodOf(m)} size={30} />
      {m.beaten ? 'Beaten!' : <span className="bar"><i style={{ width: `${(left / m.hp) * 100}%` }} /></span>}
    </button>
  );
}

type Trophy = Pick<Monster, 'week' | 'kind' | 'hp' | 'coins'>;

export function MonsterDialog({ p, monster: m, onClose }: { p: Progress; monster: Monster; onClose: () => void }) {
  const [trophies, setTrophies] = useState<Trophy[] | null | undefined>(undefined);
  useEffect(() => {
    void supabase.from('monsters').select('week,kind,hp,coins').not('beaten_at', 'is', null).order('week', { ascending: false }).limit(200)
      .then(({ data }) => setTrophies(data));
  }, [m.beaten]);
  const left = m.hp - m.hit;
  const days = daysBetween(p.today, m.last_day);
  return (
    <Dialog label="Monster of the week" onClose={onClose} tone="lilac">
      <div className="monster">
        <h2>{monsterName(m.kind)}</h2>
        <MonsterPicture kind={m.kind} mood={moodOf(m)} size={190} />
        {m.beaten ? <p><b>You beat it!</b> A new monster comes on {weekday(nextDay(m.last_day))}.</p> : (
          <>
            <span className="bar" role="progressbar" aria-label="HP left" aria-valuenow={left} aria-valuemin={0} aria-valuemax={m.hp}><i style={{ width: `${(left / m.hp) * 100}%` }} /></span>
            <p><b>{left.toLocaleString('en')} of {m.hp.toLocaleString('en')} HP left</b>, {days <= 0 ? 'and today is the last day' : `${plural(days + 1, 'day')} to go`}</p>
          </>
        )}
        <p className="monster-prize"><Coin size={22} /><b>{m.beaten ? `You got ${m.coins} coins` : `${m.coins} coins and a trophy if you beat it`}</b></p>
      </div>
      <p>{p.xp_blocked_at ? 'Your tasks do not hit it while your XP is blocked.'
        : m.beaten ? 'Its trophy is yours for good.'
          : `Every task you finish hits it: a small one 10, a medium one 25 and a large one 50. If it is still here after ${weekday(m.last_day)}, it just wanders off and you lose nothing.`}</p>
      <section className="trophies" aria-label="Your trophies">
        <h3>Your trophies{!!trophies?.length && <span>{trophies.length}</span>}</h3>
        {trophies === null ? <p className="error" role="alert">Your trophies could not be loaded. Check your connection.</p>
          : trophies?.length === 0 ? <p>Beat your first monster to put its trophy here.</p>
            : <ul>{trophies?.map((t) => <li key={t.week} title={`${monsterName(t.kind)}, ${t.hp} HP`}><MonsterPicture kind={t.kind} mood="beaten" size={68} /><b>{monsterName(t.kind)}</b><small>{shortDate(t.week)}</small></li>)}</ul>}
      </section>
      <footer><span /><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}
