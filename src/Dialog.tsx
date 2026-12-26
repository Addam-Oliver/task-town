import { useEffect, useRef, type ReactNode } from 'react';

type Props = { label: string; onClose: () => void; children: ReactNode; tone?: 'sunny' | 'lilac' | 'sky' };

export function Dialog({ label, onClose, children, tone }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0; // the first button can be at the end of a long window
  }, []);
  return (
    <dialog ref={ref} className={tone} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { pressedOutside.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && pressedOutside.current) onClose(); }}>
      <div className="sheet">{children}</div>
    </dialog>
  );
}
