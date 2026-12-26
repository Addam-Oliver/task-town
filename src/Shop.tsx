import { useState } from 'react';
import { Dialog } from './Dialog';
import { play } from './celebrate';
import { GOODS, type Good, type Thing } from './goods';
import { WearPicture } from './PetPicture';
import { Coin, ThingPicture } from './ThingPicture';
import type { Progress } from './progress';
import type { ShopData } from './useShop';

const number = (n: number) => n.toLocaleString('en');

export function CoinChip({ coins, onOpen }: { coins?: number; onOpen: () => void }) {
  if (coins === undefined) return null;
  return <button className="chip coin-chip" onClick={onOpen} aria-label={`Shop. You have ${number(coins)} coins`}><Coin size={19} /><b>{number(coins)}</b></button>;
}

export type Shelf = 'park' | 'pet';

export function ShopDialog({ p, shop, shelf: first, onPark, onPet, onClose }: {
  p: Progress; shop: ShopData; shelf: Shelf; onPark: () => void; onPet: () => void; onClose: () => void;
}) {
  const [shelf, setShelf] = useState(first);
  const [busy, setBusy] = useState(false);
  const [bought, setBought] = useState<Thing | null>(null);
  const [failed, setFailed] = useState(false);
  const coins = p.coins ?? 0;
  const goods = GOODS.filter((g) => (g.place === 'park') === (shelf === 'park'));
  const nameOf = (kind: string) => GOODS.find((g) => g.kind === kind)?.name ?? 'It';

  async function run(job: () => Promise<Thing | null | boolean>) {
    setBusy(true);
    const result = await job();
    setBusy(false);
    setFailed(!result);
    setBought(result && result !== true ? result : null);
    if (result && result !== true) play('goal');
  }

  function button(g: Good) {
    const mine = shop.things.find((t) => t.kind === g.kind);
    if (g.place !== 'park' && mine) return <button className="secondary" aria-pressed={mine.worn} disabled={busy || !p.pet} onClick={() => run(() => shop.wear(mine, !mine.worn))}>{mine.worn ? 'Take it off' : 'Wear it'}</button>;
    if (coins < g.price) return <span className="missing">{number(g.price - coins)} coins more</span>;
    return <button className="primary" disabled={busy} aria-label={`Buy ${g.name} for ${g.price} coins`} onClick={() => run(() => shop.buy(g.kind))}>Buy</button>;
  }

  return (
    <Dialog label="Shop" onClose={onClose}>
      <div className="shop">
        <div className="shop-top"><h2>Shop</h2><span className="purse"><Coin size={24} /><b>{number(coins)}</b></span></div>
        <p>Every XP is also a coin, and beating the monster of the week gives a prize. Buying never lowers your XP or your level.</p>
        <div className="switch" role="group" aria-label="What to buy">
          <button aria-pressed={shelf === 'park'} onClick={() => { setShelf('park'); setBought(null); }}>For your park</button>
          <button aria-pressed={shelf === 'pet'} onClick={() => { setShelf('pet'); setBought(null); }}>For your pet</button>
        </div>
        {shelf === 'pet' && !p.pet && <p className="info">You have no pet yet. <button className="link" onClick={onPet}>Choose your pet</button></p>}
        <ul className="goods">
          {goods.map((g) => {
            const owned = shop.things.filter((t) => t.kind === g.kind).length;
            return (
              <li key={g.kind} data-good={g.kind} className={coins < g.price && !owned ? 'far' : undefined}>
                <span className="show">{g.place === 'park' ? <ThingPicture kind={g.kind} fit={84} /> : <WearPicture kind={g.kind} size={72} />}{g.place === 'park' && owned > 0 && <small>You have {owned}</small>}</span>
                <b>{g.name}</b>
                <span className="price"><Coin size={16} />{number(g.price)}</span>
                {button(g)}
              </li>
            );
          })}
        </ul>
      </div>
      <footer className="shop-end">
        <div role="status">
          {failed ? <span className="error">This did not work. Check your connection and try again.</span>
            : bought ? <><b>{nameOf(bought.kind)} is yours!</b> <button className="link" disabled={busy} onClick={() => run(() => shop.sell(bought))}>Undo</button></>
              : null}
        </div>
        {bought && (shelf === 'park' ? <button className="primary" onClick={onPark}>Put it in my park</button> : p.pet && <button className="primary" onClick={onPet}>See {p.pet.name}</button>)}
        <button className="secondary" onClick={onClose}>Close</button>
      </footer>
    </Dialog>
  );
}
