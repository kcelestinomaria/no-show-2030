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
/** Where the tip goes for a trigger: below it, or above when there is no room below. */
function place(trigger: HTMLElement) {
  const r = trigger.getBoundingClientRect();
  const up = r.bottom + 180 > window.innerHeight && r.top > 180;
  const left = Math.min(
    Math.max(MARGIN, r.left + r.width / 2 - WIDTH / 2),
    window.innerWidth - WIDTH - MARGIN,
  );
  return { left: Math.max(MARGIN, left), top: up ? r.top - GAP : r.bottom + GAP, up };
}

const inView = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
};

export function InfoTip({ label, children }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, up: false });
  // The tip renders inside the trigger's landmark (main, header or footer), so screen
  // readers and axe find it in a region. It is position: fixed, so this does not move it.
  const [host, setHost] = useState<Element | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    setPos(place(ref.current));
    setHost(ref.current.closest('main, header, footer') ?? document.body);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    // Tabbing to the trigger scrolls it into view, so a scroll must not close the tip:
    // it follows its trigger, and closes only when the trigger leaves the screen.
    const onScroll = () => {
      const trigger = ref.current;
      if (trigger && inView(trigger)) setPos(place(trigger));
      else setOpen(false);
    };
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
        host &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            className={`${styles.tip} ${pos.up ? styles.up : ''}`}
            style={{ left: pos.left, top: pos.top, width: WIDTH }}
          >
            {children}
          </span>,
          host,
        )}
    </>
  );
}
