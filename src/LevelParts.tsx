import { Component, createContext, useContext, type ReactNode } from 'react';
import type { Level, LevelView } from './levels/api';
import type { Task } from './types';

/** If part of a level breaks, that part disappears and the board keeps working. */
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? null : this.props.children; }
}

export const ActiveLevel = createContext<Level | undefined>(undefined);

/** Adding ?safe to the address opens the app without any level, in case a look makes it unusable. */
export const safeMode = new URLSearchParams(location.search).has('safe');

export function LevelScene({ view }: { view: LevelView }) {
  const level = useContext(ActiveLevel);
  if (!level) return null;
  return (
    <>
      <style>{level.css}</style>
      {level.Scene && <Safe key={level.number}><section className="scene"><level.Scene {...view} /></section></Safe>}
    </>
  );
}

export function LevelOverlay({ view }: { view: LevelView }) {
  const level = useContext(ActiveLevel);
  if (!level?.Overlay) return null;
  return <Safe key={level.number}><div className="overlay"><level.Overlay {...view} /></div></Safe>;
}

export function LevelCardExtra({ task }: { task: Task }) {
  const level = useContext(ActiveLevel);
  if (!level?.CardExtra) return null;
  return <Safe key={level.number}><level.CardExtra task={task} /></Safe>;
}
