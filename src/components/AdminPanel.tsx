import {FormEvent, useCallback, useEffect, useMemo, useState} from 'react';
import {ArrowLeft, Bell, LogOut, RefreshCw, Save, ShieldCheck, Users} from 'lucide-react';
import {fetchGameApi, readGameApiJson} from '../game/apiRequest';

type DailyCount = {day: string; players: number};
type AdminNotice = {title: string; message: string; active: boolean; updated_at?: string};
type Dashboard = {
  summary: {dailyPlayers: DailyCount[]; leaderboardEntries: number; feedbackMessages: number};
  leaderboard: Array<{display_name: string; score: number; subjects: number; created_at: string}>;
  feedback: Array<{id: string; category: string; message: string; created_at: string}>;
  notice: AdminNotice | null;
};

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetchGameApi(url, {...init, credentials: 'same-origin', headers: {'Content-Type': 'application/json', ...init?.headers}});
  const result = await readGameApiJson<T & {error?: string}>(response);
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
}

const dateLabel = (value: string) => new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric'}).format(new Date(`${value}T00:00:00Z`));

export default function AdminPanel() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [noticeActive, setNoticeActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const loadDashboard = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<Dashboard>('/api/admin');
      setDashboard(result);
      setTitle(result.notice?.title ?? '');
      setMessage(result.notice?.message ?? '');
      setNoticeActive(result.notice?.active ?? false);
      setAuthenticated(true);
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : 'Could not load admin dashboard.';
      if (text === 'Admin login required.') {
        setAuthenticated(false);
        setError('');
      }
      else setError(text);
    } finally {
      setChecking(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Admin · Sir Ghurlei Shesh!';
    void loadDashboard();
  }, [loadDashboard]);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/api/admin', {method: 'POST', body: JSON.stringify({action: 'login', password})});
      setPassword('');
      await loadDashboard();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Login failed.');
      setBusy(false);
    }
  };

  const saveNotice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setBusy(true);
    setError('');
    setToast('');
    try {
      await apiRequest('/api/admin', {method: 'PATCH', body: JSON.stringify({title, message, active: true})});
      setNoticeActive(true);
      const publicResult = await apiRequest<{notice: AdminNotice | null}>('/api/notice');
      if (!publicResult.notice?.active) throw new Error('Saved, but the public notice could not be verified. Try Refresh.');
      setToast('Notice published on the game home screen.');
      await loadDashboard();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save notice.');
      setBusy(false);
    }
  };

  const hideNotice = async () => {
    setBusy(true);
    setError('');
    setToast('');
    try {
      await apiRequest('/api/admin', {method: 'PATCH', body: JSON.stringify({title, message, active: false})});
      setNoticeActive(false);
      setToast('Notice hidden from the game home screen.');
      await loadDashboard();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not hide notice.');
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/admin', {method: 'POST', body: JSON.stringify({action: 'logout'})});
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not sign out cleanly.');
    } finally {
      setAuthenticated(false);
      setDashboard(null);
      setBusy(false);
    }
  };

  const dailySeries = useMemo(() => {
    const byDay = new Map((dashboard?.summary.dailyPlayers ?? []).map((row) => [row.day, row.players]));
    const today = new Date();
    const days: DailyCount[] = [];
    for (let offset = 29; offset >= 0; offset--) {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
      const day = date.toISOString().slice(0, 10);
      days.push({day, players: byDay.get(day) ?? 0});
    }
    return days;
  }, [dashboard?.summary.dailyPlayers]);
  const peakPlayers = Math.max(0, ...dailySeries.map((row) => row.players));
  const maxPlayers = Math.max(1, peakPlayers);
  const totalPlayers = dailySeries.reduce((total, row) => total + row.players, 0);
  const page = 'min-h-screen bg-[#070b0a] text-[#ecfdf5]';

  if (checking) return <main className={`${page} grid place-items-center`}><p className="text-sm text-emerald-200">Securing admin session…</p></main>;

  if (!authenticated) return (
    <main className={`${page} grid place-items-center px-4 py-10`}>
      <form onSubmit={login} className="w-full max-w-sm rounded-2xl border border-emerald-400/20 bg-[#121820] p-6 shadow-2xl shadow-black/40">
        <a href="/" className="mb-7 inline-flex items-center gap-2 text-xs font-bold text-amber-100/60 hover:text-amber-100"><ArrowLeft className="h-4 w-4" /> Back to game</a>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300"><ShieldCheck /></div>
        <h1 className="text-2xl font-black">Game Admin</h1>
        <p className="mt-1 text-sm text-white/55">Secure sign-in · server-side session</p>
        <label className="mt-6 block text-xs font-bold uppercase tracking-wider text-amber-100/70" htmlFor="admin-password">Admin password</label>
        <input id="admin-password" type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-black/25 px-3 text-base outline-none focus:border-emerald-300" />
        {error && <p role="alert" className="mt-3 rounded-lg border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        <button disabled={busy} className="mt-5 min-h-12 w-full rounded-lg bg-emerald-300 px-4 font-black text-[#08130e] disabled:opacity-50">{busy ? 'Checking…' : 'Sign in'}</button>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-white/35">Admin password is sent only to this site’s secure API and is never saved in the browser.</p>
      </form>
    </main>
  );

  return (
    <main className={`${page} px-3 py-4 sm:px-6 sm:py-6`}>
      <div className="mx-auto max-w-7xl">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/15 bg-[#0d1411] px-4 py-3 sm:px-5">
          <div>
            <a href="/" className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-200/60 hover:text-emerald-100"><ArrowLeft className="h-3.5 w-3.5" /> Game</a>
            <h1 className="text-xl font-black sm:text-2xl">Sir Ghurlei Shesh! <span className="text-emerald-300">Admin</span></h1>
            <p className="mt-0.5 text-[11px] text-emerald-50/40">Players · scores · feedback · notice</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void loadDashboard()} disabled={busy} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-300/15 bg-emerald-300/5 px-3 text-xs font-bold text-emerald-50/80 hover:bg-emerald-300/10"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh</button>
            <button type="button" onClick={() => void logout()} disabled={busy} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-emerald-300/15 px-3 text-xs font-bold text-emerald-100/60 hover:bg-emerald-300/5"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
          </div>
        </header>

        {error && <p role="alert" className="mb-5 rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {toast && <p role="status" className="mb-5 rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{toast}</p>}

        <section className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[
            {label: 'Players today', value: dashboard?.summary.dailyPlayers.find((row) => row.day === new Date().toISOString().slice(0, 10))?.players ?? 0, icon: <Users className="h-4 w-4" />},
            {label: 'Leaderboard entries', value: dashboard?.summary.leaderboardEntries ?? 0, icon: <ShieldCheck className="h-4 w-4" />},
            {label: 'Feedback received', value: dashboard?.summary.feedbackMessages ?? 0, icon: <Bell className="h-4 w-4" />},
          ].map((metric) => <article key={metric.label} className="rounded-xl border border-emerald-300/12 bg-[#0d1411] p-3 sm:p-4"><div className="flex items-center justify-between gap-1 text-[10px] font-bold leading-tight text-emerald-50/50 sm:text-xs"><span>{metric.label}</span><span className="hidden text-emerald-300 sm:inline">{metric.icon}</span></div><p className="mt-1.5 text-xl font-black tabular-nums text-emerald-100 sm:text-2xl">{metric.value.toLocaleString()}</p></article>)}
        </section>

        <section className="mb-4 grid gap-3 lg:grid-cols-2">
          <article className="order-2 rounded-xl border border-emerald-300/15 bg-[#0d1411] p-3 sm:p-4 lg:order-1">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div><h2 className="text-sm font-black sm:text-base">Daily players · 30 days</h2><p className="mt-0.5 text-[10px] text-emerald-50/40">Unique browsers · UTC</p></div>
              <div className="shrink-0 text-right"><p className="text-xs font-bold text-emerald-200">Peak {peakPlayers.toLocaleString()}</p><p className="text-[10px] text-emerald-50/40">Total {totalPlayers.toLocaleString()}</p></div>
            </div>
            <div role="img" aria-label="Daily unique players over the last 30 days" className="relative h-28 overflow-hidden rounded-lg bg-black/25 px-1.5 pb-1 pt-2 sm:h-32">
              <div className="pointer-events-none absolute inset-x-2 inset-y-2 flex flex-col justify-between" aria-hidden="true"><span className="border-t border-emerald-100/[0.07]" /><span className="border-t border-emerald-100/[0.07]" /><span className="border-t border-emerald-100/[0.07]" /><span className="border-t border-emerald-100/[0.1]" /></div>
              <div className="relative z-10 flex h-full items-end gap-[3px]">
                {dailySeries.map((row) => <div key={row.day} title={`${dateLabel(row.day)} · ${row.players} players`} className="flex h-full min-w-0 flex-1 items-end">
                  <div className={`w-full rounded-t-[3px] transition-[height] ${row.players ? 'bg-gradient-to-t from-emerald-700 to-emerald-300' : 'bg-emerald-300/10'}`} style={{height: row.players ? `${Math.max(8, row.players / maxPlayers * 100)}%` : '3px'}} />
                </div>)}
              </div>
            </div>
            <div className="mt-1.5 flex justify-between text-[9px] text-emerald-50/40"><span>{dateLabel(dailySeries[0].day)}</span><span>30 days</span><span>{dateLabel(dailySeries.at(-1)!.day)}</span></div>
          </article>

          <article className="order-1 overflow-hidden rounded-xl border border-emerald-300/15 bg-[#0d1411] lg:order-2">
            <div className="flex items-center justify-between border-b border-emerald-100/10 px-3 py-2.5 sm:px-4"><div><h2 className="text-sm font-black sm:text-base">Recent feedback</h2><p className="mt-0.5 text-[10px] text-emerald-50/40">Latest 20 messages</p></div><Bell className="h-4 w-4 text-emerald-300" /></div>
            <div className="max-h-48 divide-y divide-emerald-100/[0.06] overflow-auto sm:max-h-56">{dashboard?.feedback.length ? dashboard.feedback.map((item) => <div key={item.id} className="px-3 py-2 sm:px-4"><div className="flex justify-between gap-2 text-[9px] font-bold uppercase tracking-wider text-emerald-200/65"><span>{item.category}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div><p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/75">{item.message}</p></div>) : <p className="p-3 text-xs text-emerald-50/40">No feedback yet.</p>}</div>
          </article>
        </section>

        <section className="grid gap-3 lg:grid-cols-2">
          <article className="overflow-hidden rounded-xl border border-emerald-300/15 bg-[#0d1411]">
            <div className="border-b border-emerald-100/10 px-3 py-2.5 sm:px-4"><h2 className="text-sm font-black sm:text-base">Recent leaderboard</h2><p className="mt-0.5 text-[10px] text-emerald-50/40">Latest 20 submissions</p></div>
            <div className="max-h-56 divide-y divide-emerald-100/[0.06] overflow-auto">{dashboard?.leaderboard.length ? dashboard.leaderboard.map((entry, index) => <div key={`${entry.display_name}-${entry.created_at}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs sm:px-4"><span className="truncate font-bold">{entry.display_name}</span><span className="shrink-0 text-right tabular-nums text-emerald-200">{entry.score.toLocaleString()} pts <span className="text-emerald-50/45">· {entry.subjects}/6 reached</span></span></div>) : <p className="p-3 text-xs text-emerald-50/40">No entries yet.</p>}</div>
          </article>

          <form onSubmit={saveNotice} className="rounded-xl border border-emerald-300/15 bg-[#0d1411] p-3 sm:p-4">
            <div className="mb-3 flex items-center gap-2"><Bell className="h-4 w-4 text-emerald-300" /><h2 className="text-sm font-black sm:text-base">Game notice board</h2></div>
            <label htmlFor="notice-title" className="text-[11px] font-bold text-emerald-50/55">Notice title · max 90</label>
            <input id="notice-title" maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-emerald-100/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-emerald-300/60" />
            <label htmlFor="notice-message" className="mt-2 block text-[11px] font-bold text-emerald-50/55">Message · max 500</label>
            <textarea id="notice-message" maxLength={500} rows={3} value={message} onChange={(event) => setMessage(event.target.value)} className="mt-1 w-full resize-y rounded-lg border border-emerald-100/10 bg-black/30 p-2.5 text-sm leading-relaxed outline-none focus:border-emerald-300/60" />
            <p className="mt-2 text-[10px] text-emerald-50/45">Publishing shows this message on the game home screen.</p>
            <div className="mt-2 flex gap-2">
              <button disabled={busy || !title.trim() || !message.trim()} className="inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-300 px-3 text-xs font-black text-[#07110c] disabled:opacity-50"><Save className="h-4 w-4" /> Publish notice</button>
              {noticeActive && <button type="button" onClick={() => void hideNotice()} disabled={busy} className="min-h-9 rounded-lg border border-emerald-100/15 px-3 text-xs font-bold text-emerald-50/70 hover:bg-emerald-300/5 disabled:opacity-50">Hide</button>}
            </div>
          </form>
        </section>
        <p className="mt-4 text-center text-[10px] text-emerald-50/25">Admin access is server-authorized. Never share the password or service-role key.</p>
      </div>
    </main>
  );
}
