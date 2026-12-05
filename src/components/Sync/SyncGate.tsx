import { ReactNode, useEffect, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { android } from '../../sync/android';
import { offline } from '../../sync/store';
import { localDay, startAutoRefresh } from '../../sync/autoRefresh';
import { LocalDayContext } from '../../hooks/useLocalDay';

export default function SyncGate({ children }: { children: ReactNode }) {
  const status = useSyncExternalStore(offline.subscribe, offline.getStatus);
  const query = useQueryClient();
  const [day, setDay] = useState(localDay);
  const [username, setUsername] = useState(android ? '' : 'motordida'), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    void offline.initialize().catch(e => setError(String(e)));
    const update = () => { if (!offline.getStatus().authorized) query.clear(); else void query.invalidateQueries(); };
    window.addEventListener('dida-data-changed', update);
    const stopRefresh = startAutoRefresh(status.native && !android, () => { void offline.sync(); }, day => {
      setDay(day);
      void query.invalidateQueries({ queryKey: ['tasks'] });
    });
    return () => {
      stopRefresh();
      window.removeEventListener('dida-data-changed', update);
    };
  }, [query, status.native]);
  if (!status.ready || !status.authorized) return (
    <div className={android ? "h-dvh overflow-y-auto flex flex-col items-center bg-slate-50 p-6" : "min-h-screen flex items-center justify-center bg-slate-50 p-6"}>
      <form className="my-auto w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm border border-slate-200 space-y-5" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setError('');
        try { await offline.login(username, password); setPassword(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
      }}>
        <div><h1 className="text-2xl font-semibold text-slate-900">DIDA</h1><p className="mt-2 text-sm text-slate-500">登录后同步你的任务与清单</p></div>
        <label className="block text-sm">账号<input autoComplete="username" className="mt-2 w-full rounded-lg border p-3" value={username} onChange={e => setUsername(e.target.value)} required /></label>
        <label className="block text-sm">密码<input type="password" autoComplete="current-password" className="mt-2 w-full rounded-lg border p-3" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {(error || status.error) && <p role="alert" className="text-sm text-red-600">{error || status.error}</p>}
        <button disabled={busy || !status.ready} className="w-full rounded-lg bg-blue-600 p-3 text-white disabled:opacity-50">{busy ? '正在登录…' : '登录'}</button>
        {status.native && <button type="button" className="w-full text-sm text-slate-500" onClick={() => { void offline.useOffline(); }}>先离线使用，稍后登录同步</button>}
        <p className="text-xs text-slate-400">使用自建 Dida 服务的账号，可在多个设备间同步。</p>
      </form>
    </div>
  );
  return <LocalDayContext.Provider value={day}><div className={android ? "h-dvh" : "h-screen"}>{children}</div></LocalDayContext.Provider>;
}
