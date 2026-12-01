import {FormEvent, useCallback, useEffect, useState} from 'react';
import {ArrowLeft, Bell, LogOut, RefreshCw, Save, ShieldCheck, Users} from 'lucide-react';
import {fetchGameApi} from '../game/apiRequest';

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
  const result = await response.json().catch(() => ({})) as T & {error?: string};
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
    setBusy(true);
    setError('');
    setToast('');
    try {
      await apiRequest('/api/admin', {method: 'PATCH', body: JSON.stringify({title, message, active: noticeActive})});
      setToast('Notice board updated.');
      await loadDashboard();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save notice.');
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

  const maxPlayers = Math.max(1, ...(dashboard?.summary.dailyPlayers.map((row) => row.players) ?? []));
  const page = 'min-h-screen bg-[#090d12] text-[#f5efe6]';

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
    <main className={`${page} px-4 py-6 sm:px-8 sm:py-10`}>
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <a href="/" className="mb-2 inline-flex items-center gap-1 text-xs font-bold text-amber-100/55 hover:text-amber-100"><ArrowLeft className="h-3.5 w-3.5" /> Game</a>
            <h1 className="text-2xl font-black sm:text-3xl">Sir Ghurlei Shesh! <span className="text-emerald-300">Admin</span></h1>
            <p className="mt-1 text-xs text-white/45">Anonymous daily browser activity, game stats, feedback, and notice controls.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void loadDashboard()} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-bold hover:bg-white/5"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh</button>
            <button type="button" onClick={() => void logout()} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-bold text-red-200 hover:bg-red-500/10"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
          </div>
        </header>

        {error && <p role="alert" className="mb-5 rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {toast && <p role="status" className="mb-5 rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{toast}</p>}

        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            {label: 'Players today', value: dashboard?.summary.dailyPlayers.find((row) => row.day === new Date().toISOString().slice(0, 10))?.players ?? 0, icon: <Users className="h-4 w-4" />},
            {label: 'Leaderboard entries', value: dashboard?.summary.leaderboardEntries ?? 0, icon: <ShieldCheck className="h-4 w-4" />},
            {label: 'Feedback received', value: dashboard?.summary.feedbackMessages ?? 0, icon: <Bell className="h-4 w-4" />},
          ].map((metric) => <article key={metric.label} className="rounded-xl border border-white/10 bg-[#121820] p-4"><div className="flex items-center justify-between text-xs font-bold text-white/50"><span>{metric.label}</span><span className="text-emerald-300">{metric.icon}</span></div><p className="mt-2 text-3xl font-black tabular-nums">{metric.value.toLocaleString()}</p></article>)}
        </section>

        <section className="mb-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <article className="rounded-xl border border-white/10 bg-[#121820] p-4 sm:p-5">
            <h2 className="text-lg font-black">Daily players · last 30 days</h2>
            <p className="mb-5 mt-1 text-xs text-white/40">Unique browser IDs per UTC date; this is an estimate, not verified human accounts.</p>
            <div className="flex h-40 items-end gap-1.5 overflow-x-auto pb-1">
              {(dashboard?.summary.dailyPlayers ?? []).slice().reverse().map((row) => <div key={row.day} title={`${dateLabel(row.day)} · ${row.players} browsers`} className="flex h-full min-w-3 flex-1 flex-col items-center justify-end gap-1"><span className="text-[9px] tabular-nums text-emerald-100/55">{row.players}</span><div className="w-full min-w-2 rounded-t bg-gradient-to-t from-emerald-700 to-emerald-300" style={{height: `${Math.max(3, row.players / maxPlayers * 100)}%`}} /></div>)}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-white/35"><span>{dashboard?.summary.dailyPlayers.length ? dateLabel(dashboard.summary.dailyPlayers.at(-1)!.day) : 'No data yet'}</span><span>UTC</span><span>{dashboard?.summary.dailyPlayers.length ? dateLabel(dashboard.summary.dailyPlayers[0].day) : ''}</span></div>
          </article>

          <form onSubmit={saveNotice} className="rounded-xl border border-amber-300/15 bg-[#121820] p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2"><Bell className="h-4 w-4 text-amber-300" /><h2 className="text-lg font-black">Game notice board</h2></div>
            <label htmlFor="notice-title" className="text-xs font-bold text-white/55">Notice title · max 90</label>
            <input id="notice-title" maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-white/10 bg-black/20 px-3 text-sm outline-none focus:border-amber-300/60" />
            <label htmlFor="notice-message" className="mt-3 block text-xs font-bold text-white/55">Message · max 500</label>
            <textarea id="notice-message" maxLength={500} rows={4} value={message} onChange={(event) => setMessage(event.target.value)} className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-black/20 p-3 text-sm leading-relaxed outline-none focus:border-amber-300/60" />
            <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 text-xs font-bold text-white/75"><input type="checkbox" checked={noticeActive} onChange={(event) => setNoticeActive(event.target.checked)} className="h-4 w-4 accent-emerald-400" /> Show on game home screen</label>
            <button disabled={busy || (noticeActive && (!title.trim() || !message.trim()))} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-black text-[#191106] disabled:opacity-50"><Save className="h-4 w-4" /> Save notice</button>
          </form>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="overflow-hidden rounded-xl border border-white/10 bg-[#121820]">
            <div className="border-b border-white/10 p-4"><h2 className="font-black">Recent leaderboard</h2><p className="mt-1 text-[11px] text-white/40">Latest 20 submissions</p></div>
            <div className="max-h-80 overflow-auto divide-y divide-white/5">{dashboard?.leaderboard.length ? dashboard.leaderboard.map((entry, index) => <div key={`${entry.display_name}-${entry.created_at}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3 text-xs"><span className="truncate font-bold">{entry.display_name}</span><span className="shrink-0 tabular-nums text-amber-200">{entry.score.toLocaleString()} pts · {entry.subjects}/6</span></div>) : <p className="p-4 text-xs text-white/40">No entries yet.</p>}</div>
          </article>
          <article className="overflow-hidden rounded-xl border border-white/10 bg-[#121820]">
            <div className="border-b border-white/10 p-4"><h2 className="font-black">Recent feedback</h2><p className="mt-1 text-[11px] text-white/40">Latest 20 messages · treat all text as untrusted player input</p></div>
            <div className="max-h-80 overflow-auto divide-y divide-white/5">{dashboard?.feedback.length ? dashboard.feedback.map((item) => <div key={item.id} className="px-4 py-3"><div className="flex justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-emerald-200/70"><span>{item.category}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div><p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white/75">{item.message}</p></div>) : <p className="p-4 text-xs text-white/40">No feedback yet.</p>}</div>
          </article>
        </section>
        <p className="mt-6 text-center text-[10px] text-white/25">Admin access is server-authorized. Never share the password or service-role key.</p>
      </div>
    </main>
  );
}
