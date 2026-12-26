import { useEffect, useRef, useState } from 'react';
import { getNewYearEvent } from '../game/newYearEvent';

function FireworkArt({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 360 110" aria-hidden="true">
      {[
        { x: 80, y: 47, r: 35, color: '#fbbf24' },
        { x: 253, y: 42, r: 37, color: '#67e8f9' },
        { x: 174, y: 67, r: 21, color: '#f9a8d4' },
      ].map(({ x, y, r, color }) => (
        <g key={x} stroke={color} strokeLinecap="round">
          {Array.from({ length: 18 }, (_, i) => {
            const a = i * Math.PI / 9;
            const dx = Math.cos(a);
            const dy = Math.sin(a);
            return <g key={i}>
              <line x1={x + dx * r * 0.35} y1={y + dy * r * 0.35}
                x2={x + dx * r} y2={y + dy * r} strokeWidth={i % 2 ? 1.5 : 2.5} />
              <circle cx={x + dx * (r + 5)} cy={y + dy * (r + 5)} r="1.4" fill={color} stroke="none" />
            </g>;
          })}
        </g>
      ))}
      <path d="M0 103 L0 91 20 91 20 78 34 78 34 94 52 94 52 84 70 84 70 99 100 99 100 90 122 90 122 104 150 104 150 94 166 94 166 105 199 105 199 93 218 93 218 101 238 101 238 84 255 84 255 95 279 95 279 79 295 79 295 96 317 96 317 87 340 87 340 98 360 98 360 110 0 110Z" fill="#101827" />
    </svg>
  );
}

export function NewYearWelcome({ bengali }: { bengali: boolean }) {
  const event = getNewYearEvent(Date.now());
  const [open, setOpen] = useState(() => {
    if (!event.active) return false;
    try {
      return sessionStorage.getItem(`new-year-welcome-${event.year}`) !== 'seen';
    } catch {
      return true;
    }
  });
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);
  function dismiss() {
    try {
      sessionStorage.setItem(`new-year-welcome-${event.year}`, 'seen');
    } catch {
      // The popup can still be dismissed when storage is unavailable.
    }
    setOpen(false);
  }
  if (!open) return null;
  return (
    <dialog ref={dialogRef} className="new-year-dialog" onCancel={dismiss}
      aria-labelledby="new-year-welcome-title">
      <FireworkArt className="new-year-art" />
      <div className="p-5 text-center sm:p-7">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-cyan-200">Sir Ghurlei Shesh!</p>
        <h2 id="new-year-welcome-title" className="text-3xl font-black text-amber-200 sm:text-4xl">
          Happy New Year {event.year}!
        </h2>
        <p className="mt-3 text-sm text-white/80">
          {bengali ? 'নতুন বছরের শুভেচ্ছা! উৎসবের পরীক্ষায় সবাইকে স্বাগতম।' : 'Welcome to the New Year celebration. Ready for the exam?'}
        </p>
        <button autoFocus type="button" onClick={dismiss}
          className="mt-5 rounded-lg bg-amber-300 px-6 py-2.5 font-black text-slate-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-white">
          {bengali ? 'চলো শুরু করি' : 'Continue to game'}
        </button>
      </div>
    </dialog>
  );
}

export function NewYearBanner({ bengali }: { bengali: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const event = getNewYearEvent(now);
  if (!event.active) return null;
  const seconds = Math.ceil(event.remaining / 1000);
  const countdown = [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ].map(n => String(n).padStart(2, '0'));
  return (
    <aside className="new-year-banner mb-4 max-w-xl overflow-hidden rounded-xl" aria-label="New Year event">
      <FireworkArt className="new-year-art" />
      <div className="px-4 pb-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-lg font-black tracking-wide text-amber-200">✦ {bengali ? 'নববর্ষ স্পেশাল' : 'New Year Special'} {event.year}</strong>
        <span className="text-xs font-bold tabular-nums text-cyan-100">
          {seconds > 0
            ? `${countdown[0]}d ${countdown[1]}h ${countdown[2]}m ${countdown[3]}s`
            : bengali ? 'শুভ নববর্ষ!' : 'Happy New Year!'}
        </span>
      </div>
      <p className="mt-1 text-xs text-white/75">
        {bengali ? 'সব বিষয় শেষ করে উৎসবের আতশবাজি দেখো।' : 'Clear all subjects to celebrate with fireworks.'}
      </p>
      </div>
    </aside>
  );
}

export function NewYearVictory() {
  if (!getNewYearEvent(Date.now()).active) return null;
  return (
    <div className="new-year-victory" aria-hidden="true">
      {[0, 1, 2].map(burst => <div className={`new-year-burst burst-${burst}`} key={burst}>
      {Array.from({ length: 20 }, (_, i) => (
        <i key={i} style={{
          '--angle': `${i * 18}deg`,
          '--spark-color': ['#fbbf24', '#67e8f9', '#f9a8d4'][burst],
        } as React.CSSProperties} />
      ))}
      </div>)}
    </div>
  );
}
