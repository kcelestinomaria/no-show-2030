import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './InfoTip.module.css';

export interface InfoTipProps {
  /** What the tip explains. Used for the button's name: "About {label}". */
  label: string;
  children: ReactNode;
}

const WIDTH = 280;
const GAP = 8;
const MARGIN = 12;

/**
 * A small "i" button that explains a term. Opens on hover, focus or tap, and closes
 * on Escape, blur (tapping elsewhere) or pointer leave. The text is kept out of the layout, so it never
 * crowds the screen it explains.
 */
export function InfoTip({ label, children }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, up: false });
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const up = r.bottom + 180 > window.innerHeight && r.top > 180;
    const left = Math.min(
      Math.max(MARGIN, r.left + r.width / 2 - WIDTH / 2),
      window.innerWidth - WIDTH - MARGIN,
    );
    setPos({ left: Math.max(MARGIN, left), top: up ? r.top - GAP : r.bottom + GAP, up });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = () => setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={styles.trigger}
        aria-label={`About ${label}`}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        // Click only opens: hover and focus fire first, so a toggle would close it again.
        onClick={() => setOpen(true)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <span aria-hidden="true">i</span>
      </button>
      {open &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            className={`${styles.tip} ${pos.up ? styles.up : ''}`}
            style={{ left: pos.left, top: pos.top, width: WIDTH }}
          >
            {children}
          </span>,
          document.body,
        )}
    </>
  );
}
