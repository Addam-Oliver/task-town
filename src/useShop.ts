import { useCallback, useRef } from 'react';
import { findGood, type Thing } from './goods';
import type { BoardData } from './useBoard';
import type { ProgressData } from './useProgress';

/** Buying, selling and wearing. The database checks the coins, this keeps the screen in step. */
export function useShop(score: ProgressData, board: BoardData) {
  const { things, changeThings, placeThing } = board;
  const { buy: pay, sell: giveBack, wear: putOn } = score;
  /** If the answer to a purchase gets lost, the next try uses the same id, so nothing is paid twice. */
  const trying = useRef(new Map<string, string>());

  const dress = useCallback((id: string, on: boolean) => changeThings((all) => {
    const place = findGood(all.find((t) => t.id === id)?.kind ?? '')?.place;
    return all.map((t) => (t.id === id ? { ...t, worn: on } : findGood(t.kind)?.place === place ? { ...t, worn: false } : t));
  }), [changeThings]);

  /** The new thing, or null when it did not work. */
  const buy = useCallback(async (kind: string): Promise<Thing | null> => {
    const good = findGood(kind)!;
    const id = trying.current.get(kind) ?? crypto.randomUUID();
    trying.current.set(kind, id);
    if (!(await pay(id, kind))) return null;
    trying.current.delete(kind);
    const thing: Thing = { id, kind, price: good.price, x: null, y: null, flipped: false, worn: false };
    changeThings((all) => [...all.filter((t) => t.id !== id), thing]);
    if (good.place !== 'park') dress(id, true);
    return thing;
  }, [pay, changeThings, dress]);

  const sell = useCallback(async (thing: Thing) => {
    if (!(await giveBack(thing.id))) return false;
    changeThings((all) => all.filter((t) => t.id !== thing.id));
    return true;
  }, [giveBack, changeThings]);

  const wear = useCallback(async (thing: Thing, on: boolean) => {
    if (!(await putOn(thing.id, on))) return false;
    dress(thing.id, on);
    return true;
  }, [putOn, dress]);

  return { things, buy, sell, wear, place: placeThing };
}
export type ShopData = ReturnType<typeof useShop>;
