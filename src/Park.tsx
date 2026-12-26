import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { findGood, inPark, PARK, type Thing } from './goods';
import { LivePet } from './Pet';
import { sizeOf, ThingPicture } from './ThingPicture';
import type { Progress } from './progress';
import type { ShopData } from './useShop';

const nameOf = (t: Thing) => findGood(t.kind)?.name ?? 'Something';
/** Big things with holes in them: only the painted parts can be grabbed, so the things behind stay reachable. */
const OPEN = new Set(['rainbow', 'wheel', 'lights', 'swing']);

function Land({ night }: { night: boolean }) {
  const c = night
    ? { sky: '#2c2a5e', far: '#2f5a5c', hill: '#2d6a55', grass: '#3a7d55', path: '#8d86a8', cloud: '#454283' }
    : { sky: '#cdeefe', far: '#b5e6c4', hill: '#9bdcab', grass: '#8fd69d', path: '#f3e3c0', cloud: '#fff' };
  return (
    <svg className="park-land" viewBox="0 0 1200 360" aria-hidden="true">
      <rect width="1200" height="360" fill={c.sky} />
      {night
        ? <><path d="M1052 34a34 34 0 1 0 34 50 40 40 0 0 1-34-50Z" fill="#fff3b8" />{[[80, 40], [190, 90], [310, 30], [430, 74], [560, 36], [690, 88], [800, 28], [905, 66], [1150, 40], [250, 56], [980, 24]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.500" fill="#fff" />)}</>
        : <circle cx="1080" cy="62" r="34" fill="#ffd95a" />}
      <g fill={c.cloud}><ellipse cx="210" cy="62" rx="62" ry="16" /><ellipse cx="236" cy="48" rx="34" ry="18" /><ellipse cx="720" cy="46" rx="56" ry="14" /><ellipse cx="694" cy="35" rx="30" ry="15" /></g>
      <path d="M0 150Q150 96 340 140T720 128T1200 140V360H0Z" fill={c.far} /><path d="M0 178Q260 130 520 170T980 160T1200 176V360H0Z" fill={c.hill} /><path d="M0 208Q320 178 640 204T1200 200V360H0Z" fill={c.grass} />
      <path d="M0 330Q240 268 520 306T1010 286T1200 262V292Q1080 322 1010 316T520 338T0 360Z" fill={c.path} />
      <path d="M90 236l4-9 4 9M330 262l4-9 4 9M610 246l4-9 4 9M860 238l4-9 4 9M1090 340l4-9 4 9M250 226l4-9 4 9M720 348l4-9 4 9" fill="none" stroke={c.hill} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const isNight = () => { const h = new Date().getHours(); return h >= 20 || h < 6; };
type Spot = { x: number; y: number };

/** Your own park at the top of the town. Everything you buy can stand wherever you like. */
export function Park({ p, shop, arrange, onArrange, onShop, onPet }: {
  p: Progress; shop: ShopData; arrange: boolean; onArrange: (on: boolean) => void; onShop: () => void; onPet: () => void;
}) {
  const view = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [chosen, setChosen] = useState<string | null>(null);
  const [moving, setMoving] = useState<({ id: string } & Spot) | null>(null);
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ id: string; dx: number; dy: number; px: number; py: number; startX: number; startY: number; moved: boolean } | null>(null);

  const goods = useMemo(() => shop.things.filter((t) => findGood(t.kind)?.place === 'park'), [shop.things]);
  const placed = goods.filter((t) => t.x !== null);
  const box = goods.filter((t) => t.x === null);
  const kinds = [...new Set(box.map((t) => t.kind))];
  const thing = arrange ? placed.find((t) => t.id === chosen) : undefined;

  useEffect(() => {
    const el = view.current!;
    // On a phone the park is wider than the screen. You then look at a part of it and move it sideways.
    const watch = new ResizeObserver(([entry]) => setScale(Math.max(entry.contentRect.width / PARK.width, 300 / PARK.height)));
    watch.observe(el);
    const middle = requestAnimationFrame(() => { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; });
    return () => { watch.disconnect(); cancelAnimationFrame(middle); };
  }, []);

  const at = (px: number, py: number): Spot => {
    const r = world.current!.getBoundingClientRect();
    return { x: (px - r.left) / scale, y: (py - r.top) / scale };
  };
  const follow = () => {
    const d = drag.current;
    if (!d) return;
    const spot = at(d.px, d.py);
    setMoving({ id: d.id, ...inPark(spot.x + d.dx, spot.y + d.dy) });
  };

  function onDown(e: ReactPointerEvent<HTMLButtonElement>, t: Thing) {
    if (!arrange || e.button) return;
    const spot = at(e.clientX, e.clientY);
    drag.current = { id: t.id, dx: t.x! - spot.x, dy: t.y! - spot.y, px: e.clientX, py: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    setChosen(t.id);
    // Near an edge of a phone screen the park moves along.
    const roll = () => {
      const d = drag.current;
      if (!d) return;
      const el = view.current!, r = el.getBoundingClientRect();
      const push = d.moved ? (d.px < r.left + 36 ? -7 : d.px > r.right - 36 ? 7 : 0) : 0;
      if (push) { const was = el.scrollLeft; el.scrollLeft += push; if (el.scrollLeft !== was) follow(); }
      requestAnimationFrame(roll);
    };
    requestAnimationFrame(roll);
  }
  function onMove(e: ReactPointerEvent) {
    const d = drag.current;
    if (!d) return;
    d.px = e.clientX; d.py = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
    d.moved = true;
    follow();
  }
  function onUp(t: Thing, cancelled = false) {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && !cancelled) { const spot = at(d.px, d.py); void shop.place(t, { ...inPark(spot.x + d.dx, spot.y + d.dy), flipped: t.flipped }); }
    setMoving(null);
  }
  function onKey(e: KeyboardEvent, t: Thing) {
    const step = e.shiftKey ? 50 : 10;
    const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key] ?? [0, 0];
    if (!arrange || (!dx && !dy)) return;
    e.preventDefault();
    void shop.place(t, { ...inPark(t.x! + dx, t.y! + dy), flipped: t.flipped });
  }

  /** Something from the box goes to the emptiest place you can see. */
  function putOut(kind: string) {
    const t = box.find((b) => b.kind === kind)!;
    const el = view.current!;
    const from = el.scrollLeft / scale + 70, to = (el.scrollLeft + el.clientWidth) / scale - 70;
    let best: Spot = { x: (from + to) / 2, y: 250 }, room = -1;
    for (const i of [4, 8, 6, 2, 10, 5, 7, 3, 9, 1, 11, 0, 12]) for (const y of [285, 245, 325]) {
      const x = from + ((to - from) * i) / 12;
      const near = Math.min(400, ...placed.map((o) => Math.hypot(o.x! - x, (o.y! - y) * 1.5)));
      if (near > room + 1) { room = near; best = { x, y }; }
    }
    void shop.place(t, { ...inPark(best.x, best.y), flipped: false });
    setChosen(t.id);
  }

  async function sell(t: Thing) {
    setChosen(null);
    setFailed(!(await shop.sell(t)));
  }

  return (
    <section className={`neighborhood park-part${arrange ? ' arranging' : ''}`} aria-label="Your park">
      <h3>Your park
        <span className="park-buttons">
          <button className="link" onClick={onPet}>{p.pet ? <span dir="auto">{p.pet.name}</span> : 'Choose a pet'}</button>
          <button className="link" onClick={onShop}>Shop</button>
          {goods.length > 0 && <button className={arrange ? 'primary' : 'secondary'} onClick={() => { onArrange(!arrange); setChosen(null); }}>{arrange ? 'Done' : box.length ? `Arrange (${box.length} new)` : 'Arrange'}</button>}
        </span>
      </h3>
      <div className="park" ref={view}>
        <div className="park-size" style={{ width: PARK.width * scale, height: PARK.height * scale }}>
          <div className="park-world" ref={world} style={{ width: PARK.width, height: PARK.height, transform: `scale(${scale})` }} onPointerDown={(e) => { if (e.target === e.currentTarget) setChosen(null); }}>
            <Land night={isNight()} />
            {placed.map((t) => {
              const { width, height } = sizeOf(t.kind);
              const spot = moving?.id === t.id ? moving : { x: t.x!, y: t.y! };
              return (
                <button key={t.id} data-thing={t.kind} className={`thing${thing?.id === t.id ? ' chosen' : ''}${OPEN.has(t.kind) ? ' open' : ''}${moving?.id === t.id ? ' moving' : ''}`}
                  style={{ left: spot.x - width / 2, top: spot.y - height, width, height, zIndex: spot.y }} aria-label={nameOf(t)} aria-pressed={arrange ? thing?.id === t.id : undefined} tabIndex={arrange ? 0 : -1}
                  onPointerDown={(e) => onDown(e, t)} onPointerMove={onMove} onPointerUp={() => onUp(t)} onPointerCancel={() => onUp(t, true)}
                  onClick={() => arrange && setChosen(t.id)} onKeyDown={(e) => onKey(e, t)}>
                  <ThingPicture kind={t.kind} flipped={t.flipped} />
                </button>
              );
            })}
            {p.pet && <LivePet p={p} pet={p.pet} unit="px" size={118} still={arrange} area={{ left: 80, right: PARK.width - 80, top: 226, bottom: 344, reach: 190 }} />}
          </div>
        </div>
      </div>
      {arrange ? (
        <div className="park-tools">
          {thing ? (
            <div className="park-chosen">
              <b>{nameOf(thing)}</b>
              <button className="secondary" onClick={() => shop.place(thing, { x: thing.x, y: thing.y, flipped: !thing.flipped })}>Turn around</button>
              <button className="secondary" onClick={() => { void shop.place(thing, { x: null, y: null, flipped: false }); setChosen(null); }}>Put away</button>
              <button className="danger" onClick={() => sell(thing)}>Give back ({thing.price} coins)</button>
            </div>
          ) : <p>{placed.length ? 'Drag anything to a new place, or select it to turn it around or put it away.' : 'Select something in your box to put it in the park.'}</p>}
          {kinds.length > 0 && (
            <div className="park-box" role="group" aria-label="Your box">
              {kinds.map((k) => { const count = box.filter((t) => t.kind === k).length; return (
                <button key={k} data-box={k} onClick={() => putOut(k)}><ThingPicture kind={k} fit={56} /><span>{findGood(k)?.name}{count > 1 && ` (${count})`}</span></button>
              ); })}
            </div>
          )}
          {failed && <p className="error" role="alert">This did not work. Check your connection and try again.</p>}
        </div>
      ) : !goods.length && <div className="park-tools"><p>There is still a lot of room here. You have {(p.coins ?? 0).toLocaleString('en')} coins to spend on trees, lights or a fountain.</p><button className="primary" onClick={onShop}>Go to the shop</button></div>}
    </section>
  );
}
