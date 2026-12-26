import { useState } from 'react';

export function UpdateGameButton({ bengali }: { bengali: boolean }) {
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);

  async function updateGame() {
    if (checking) return;
    setChecking(true);
    setFailed(false);
    try {
      if (!navigator.onLine) throw new Error('Offline');
      if ('serviceWorker' in navigator && import.meta.env.PROD) {
        const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        await registration.update();
        const worker = registration.installing ?? registration.waiting;
        if (worker && worker.state !== 'activated') {
          await new Promise<void>((resolve, reject) => {
            const timeout = window.setTimeout(() => finish(new Error('Update timed out')), 30000);
            const finish = (error?: Error) => {
              window.clearTimeout(timeout);
              worker.removeEventListener('statechange', changed);
              if (error) reject(error);
              else resolve();
            };
            const changed = () => {
              if (worker.state === 'activated') finish();
              else if (worker.state === 'redundant') finish(new Error('Update failed'));
            };
            worker.addEventListener('statechange', changed);
            changed();
          });
        }
      }
      const url = new URL(window.location.href);
      url.searchParams.set('update', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      setFailed(true);
      setChecking(false);
    }
  }

  return (
    <div className="mb-4">
      <button type="button" onClick={() => void updateGame()} disabled={checking}
        className="rounded-lg border border-cyan-300/50 bg-[#10232c] px-4 py-2 text-sm font-bold text-cyan-100 hover:bg-[#193642] disabled:opacity-60">
        {checking ? (bengali ? 'আপডেট চেক হচ্ছে…' : 'Checking for updates…') : (bengali ? '↻ Update Game · গেম আপডেট' : '↻ Update Game')}
      </button>
      {failed && <p role="status" className="mt-1 text-xs text-amber-200">
        {bengali ? 'আপডেট করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করো।' : 'Update failed. Check your connection and try again.'}
      </p>}
    </div>
  );
}
