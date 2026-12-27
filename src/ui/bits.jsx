import { useEffect, useRef, useState } from 'preact/hooks';
import { NAME } from '../config.js';

export const Logo = ({ size }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="60 60 904 924" class="logo">
    <rect x="100" y="114" width="824" height="824" rx="185" fill="#000" opacity=".18" />
    <rect x="100" y="100" width="824" height="824" rx="185" fill="#fff" />
    <path fill="#ff914d" d="M250 185H610Q650 185 650 225V455Q650 495 610 495H390L285 590V495H250Q210 495 210 455V225Q210 185 250 185Z" />
    <path d="M285 272H470M530 272H575M285 348H345" stroke="#fff" stroke-width="34" stroke-linecap="round" />
    <path d="M690 690L828 828" stroke="#737373" stroke-width="92" stroke-linecap="round" />
    <circle cx="556" cy="556" r="206" fill="#fff" />
    <circle cx="556" cy="556" r="150" fill="#fff" stroke="#737373" stroke-width="52" />
    <g fill="#ff914d">
      <rect x="452" y="490" width="92" height="52" rx="14" />
      <rect x="560" y="490" width="66" height="52" rx="14" />
      <rect x="452" y="560" width="52" height="52" rx="14" />
    </g>
    <rect x="520" y="560" width="106" height="52" rx="14" fill="#737373" />
  </svg>
);

export const Brand = () => (
  <span class="brand">
    <span class="accent">{NAME[0]}</span> {NAME[1]}
  </span>
);

export const Icon = ({ d, size = 17, box = 17, width = 1.6 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${box} ${box}`} fill="none" stroke="currentColor" stroke-width={width} stroke-linecap="round" stroke-linejoin="round" class="icon">
    <path d={d} />
  </svg>
);
export const ICONS = {
  folder: 'M1.5 13.5v-10h4.6l1.6 2h7.8v8z',
  clip: 'M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9',
  down: 'M2 4.5l5 5 5-5',
  again: 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  talk: 'M3 3h13v8H8l-3 3v-3H3zM10 15v1h6l3 4v-4h2V8h-1',
  check: 'M4 12.5l5.5 5.5L20 7',
  next: 'M1 6h11M8 2l4 4-4 4',
};

export const Switch = ({ on, onChange, children, disabled, title }) => (
  <button type="button" role="switch" title={title} aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} class="switch">
    <span aria-hidden="true" class="track" />
    {children}
  </button>
);

/** Fragezeichen mit einer kurzen Erklärung. Sie erscheint beim Klick und verschwindet beim nächsten Klick daneben. */
export function Help({ label, text, link, onLink }) {
  const [open, setOpen] = useState(false);
  const box = useRef();
  useEffect(() => {
    if (!open) return;
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !box.current.contains(e.target)) && setOpen(false);
    addEventListener('pointerdown', close);
    addEventListener('keydown', close);
    return () => {
      removeEventListener('pointerdown', close);
      removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <span class="help" ref={box}>
      <button type="button" title={text} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>?</span>
      </button>
      {open && (
        <span class="help-box">
          {text}
          <button type="button" class="link" onClick={onLink}>
            {link}
          </button>
        </span>
      )}
    </span>
  );
}

export const Spinner = ({ size = 18 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 74 74" fill="none" stroke="var(--cta)" stroke-width="9" stroke-linecap="round" class="spinner">
    <path d="M65 37A28 28 0 1 1 37 9" />
  </svg>
);

// Fünf Blautöne, scheinbar zufällig verteilt, aber bei jedem Zeichnen gleich.
const BLUES = ['#1e40af', '#2563eb', '#4f8ff7', '#7db4ff', '#b6d4ff'];
const mix = (i, prime, size) => ((i + 1) * prime) % size;

/** Kleine blaue Quadrate, die flackern, solange das Modell rechnet. */
export const Sparks = ({ on, cols, rows, size = 7 }) => (
  <span aria-hidden="true" class={`sparks ${on ? 'on' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, ${size}px)`, gridAutoRows: `${size}px`, gap: `${Math.max(2, Math.round(size / 4))}px` }}>
    {Array.from({ length: cols * rows }, (_, i) => (
      <i key={i} style={{ background: BLUES[mix(i, 7919, 101) % 5], animationDuration: `${0.45 + mix(i, 6007, 83) / 95}s`, animationDelay: `-${mix(i, 4793, 97) / 60}s` }} />
    ))}
  </span>
);
