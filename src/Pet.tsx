import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { Coin } from './ThingPicture';
import { ANIMALS, findGood, STAGES, stageOf, tricksOf, type Animal, type Pet, type Thing, type Trick } from './goods';
import { PetPicture, SCALE, WearPicture } from './PetPicture';
import { petTalk } from './petTalk';
import type { Progress } from './progress';
import type { ShopData } from './useShop';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNight = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
export const TRICKS: Record<Trick, string> = { hop: 'Hop', spin: 'Spin', flip: 'Somersault', dance: 'Dance', fly: 'Fly a round' };

type Area = { left: number; right: number; top: number; bottom: number; reach: number };

/** Goes for a little walk every few seconds. */
function useWalk({ left, right, top, bottom, reach }: Area) {
  const [spot, setSpot] = useState(() => ({ x: (left + right) / 2, y: (top + bottom) / 2, back: false, seconds: 0, walking: false }));
  useEffect(() => {
    if (calm()) return;
    let timer = 0;
    const rest = () => { setSpot((s) => ({ ...s, walking: false })); timer = window.setTimeout(go, 3500 + Math.random() * 6000); };
    const go = () => {
      if (document.hidden) return rest();
      setSpot((s) => {
        const x = Math.min(right, Math.max(left, s.x + (Math.random() * 2 - 1) * reach));
        const y = top + Math.random() * (bottom - top);
        const seconds = Math.max(0.8, (Math.abs(x - s.x) / reach) * 4);
        timer = window.setTimeout(rest, seconds * 1000);
        return { x, y, back: x < s.x, seconds, walking: true };
      });
    };
    timer = window.setTimeout(go, 2500);
    return () => clearTimeout(timer);
  }, [left, right, top, bottom, reach]);
  return spot;
}

/** The pet itself: walks around, talks and does a trick when you touch it or finish a task. */
export function LivePet({ p, pet, area, unit, size, still }: { p: Progress; pet: Pet; area: Area; unit: 'px' | '%'; size: number; still?: boolean }) {
  const spot = useWalk(area);
  const [act, setAct] = useState<{ trick: Trick; text: string; n: number } | null>(null);
  const [awake, setAwake] = useState(false);
  const count = useRef(0);
  const perform = (text?: string) => {
    const n = count.current++;
    const tricks = tricksOf(pet.grown);
    const lines = petTalk(p, new Date().getHours());
    setAwake(true);
    setAct({ trick: tricks[(tricks.length - 1 + n) % tricks.length], text: text ?? lines[n % lines.length], n });
  };
  useEffect(() => {
    if (!act) return;
    const timer = setTimeout(() => setAct(null), 3400);
    return () => clearTimeout(timer);
  }, [act]);

  // It is happy about every task you finish while it can see you.
  const finished = useRef(p.finished);
  useEffect(() => {
    if (p.finished > finished.current) perform('Yay! You did it!');
    finished.current = p.finished;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.finished]);

  const asleep = isNight() && !awake;
  const style = { left: `${spot.x}${unit}`, ...(unit === 'px' ? { top: spot.y, zIndex: Math.round(spot.y) } : { bottom: 0 }), transitionDuration: `${spot.seconds}s` } as CSSProperties;
  return (
    <div className={`live-pet${spot.walking && !asleep ? ' walking' : ''}${spot.x > (area.left + area.right) / 2 ? ' east' : ''}`} style={style}>
      {act && <span className="pet-bubble" role="status" style={unit === 'px' ? { bottom: `calc(100% + ${Math.round(size * 0.93 * SCALE[stageOf(pet.grown)])}px)` } : undefined}>{act.text}</span>}
      <button aria-label={`${pet.name}, your ${ANIMALS[pet.kind].toLowerCase()}. Play`} title={pet.name} disabled={still} onClick={() => perform()}>
        <span key={act?.n ?? 'rest'} className={act ? `trick-${act.trick}` : undefined}>
          <span className={spot.back ? 'mirrored' : undefined}><PetPicture kind={pet.kind} grown={pet.grown} wears={pet.wears} size={size} asleep={asleep} /></span>
        </span>
      </button>
    </div>
  );
}

const PROPOSALS: Record<Animal, string> = { cat: 'Mimi', dog: 'Biscuit', bunny: 'Clover', fox: 'Rusty', panda: 'Bamboo', penguin: 'Waddles', dragon: 'Sparky', unicorn: 'Stardust' };

/** Choose the animal and its name, the first time and whenever you like. */
function ChoosePet({ pet, onChoose, onCancel }: { pet?: Pet | null; onChoose: (kind: Animal, name: string) => Promise<boolean>; onCancel: () => void }) {
  const [kind, setKind] = useState<Animal>(pet?.kind ?? 'cat');
  const [name, setName] = useState(pet?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    if (!(await onChoose(kind, name.trim() || PROPOSALS[kind]))) setError('This was not saved. Check your connection and try again.');
    setBusy(false);
  }
  return (
    <form className="choose-pet" onSubmit={save}>
      <h2>{pet ? 'Another animal or name' : 'Choose your pet'}</h2>
      <p>{pet ? `${pet.name} stays as big as now.` : 'It lives in your town and grows when you finish tasks. It never gets hungry or sick, so there is nothing to worry about.'}</p>
      <div className="animals" role="group" aria-label="Animal">
        {(Object.keys(ANIMALS) as Animal[]).map((a) => (
          <button type="button" key={a} aria-pressed={kind === a} onClick={() => setKind(a)}><PetPicture kind={a} grown={700} size={84} />{ANIMALS[a]}</button>
        ))}
      </div>
      <label className="field">Its name<input value={name} maxLength={20} dir="auto" placeholder={PROPOSALS[kind]} onChange={(e) => setName(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <footer><button type="button" className="secondary" onClick={onCancel}>{pet ? 'Back' : 'Not now'}</button><button className="primary" disabled={busy}>{pet ? 'Save' : 'Welcome home!'}</button></footer>
    </form>
  );
}

/** Everything about your pet. */
export function PetDialog({ p, shop, onChoose, onShop, onClose }: {
  p: Progress; shop: ShopData; onChoose: (kind: Animal, name: string) => Promise<boolean>; onShop: () => void; onClose: () => void;
}) {
  const pet = p.pet;
  const [choosing, setChoosing] = useState(!pet);
  const [failed, setFailed] = useState(false);
  if (choosing || !pet) {
    return (
      <Dialog label="Your pet" onClose={onClose} tone="sky">
        <ChoosePet pet={pet} onCancel={pet ? () => setChoosing(false) : onClose}
          onChoose={async (kind, name) => { const done = await onChoose(kind, name); if (done) setChoosing(false); return done; }} />
      </Dialog>
    );
  }
  const stage = stageOf(pet.grown);
  const next = STAGES[stage + 1];
  const clothes = shop.things.filter((t) => { const place = findGood(t.kind)?.place; return place && place !== 'park'; });
  const toggle = async (thing: Thing) => setFailed(!(await shop.wear(thing, !thing.worn)));
  return (
    <Dialog label={pet.name} onClose={onClose} tone="sky">
      <div className="about-pet">
        <PetPicture kind={pet.kind} grown={pet.grown} wears={pet.wears} size={170} />
        <h2 dir="auto">{pet.name}</h2>
        <p>{STAGES[stage].name} {ANIMALS[pet.kind].toLowerCase()}</p>
        {next ? (
          <>
            <span className="bar" role="progressbar" aria-label="Growing" aria-valuenow={pet.grown - STAGES[stage].from} aria-valuemin={0} aria-valuemax={next.from - STAGES[stage].from}>
              <i style={{ width: `${((pet.grown - STAGES[stage].from) / (next.from - STAGES[stage].from)) * 100}%` }} />
            </span>
            <p className="hint">{(next.from - pet.grown).toLocaleString('en')} more XP until it grows and learns a new trick</p>
          </>
        ) : <p className="hint">As big as a pet can get. A true legend!</p>}
      </div>
      <section aria-label="Tricks"><h3>Tricks</h3><ul className="tricks">{STAGES.map((s, i) => <li key={s.trick} className={i <= stage ? 'known' : undefined}>{i <= stage ? TRICKS[s.trick] : '?'}</li>)}</ul></section>
      <section aria-label="Clothes">
        <h3>Clothes</h3>
        {clothes.length > 0 && (
          <div className="wardrobe">
            {clothes.map((t) => <button key={t.id} aria-pressed={t.worn} onClick={() => toggle(t)}><WearPicture kind={t.kind} size={56} />{findGood(t.kind)!.name}</button>)}
          </div>
        )}
        <button className="link" onClick={onShop}><Coin /> {clothes.length ? 'Buy more clothes' : 'Buy the first hat or scarf'}</button>
        {failed && <p className="error" role="alert">This was not saved. Check your connection and try again.</p>}
      </section>
      <footer><button className="secondary" onClick={() => setChoosing(true)}>Change animal or name</button><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}
