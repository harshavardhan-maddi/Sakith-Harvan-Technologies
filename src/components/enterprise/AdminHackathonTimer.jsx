import React, { useEffect, useState } from 'react';
import { Timer, Play, Square, RotateCcw, Plus, Loader2, Save } from 'lucide-react';
import {
  getTimerState,
  formatCountdown,
  serverNow,
  syncServerClock,
  startHackathonTimer,
  extendHackathonTimer,
  endHackathonTimerNow,
  resetHackathonTimer,
  setHackathonDuration
} from '../../lib/hackathonTeamsStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

// Admin sets the completion time, then Start begins one shared countdown for all participants.
export const AdminHackathonTimer = ({ hackathon }) => {
  const [now, setNow] = useState(() => serverNow());
  const [hours, setHours] = useState(() => Math.floor((Number(hackathon.durationMinutes) || 0) / 60));
  const [minutes, setMinutes] = useState(() => (Number(hackathon.durationMinutes) || 0) % 60);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    syncServerClock();
    const t = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setHours(Math.floor((Number(hackathon.durationMinutes) || 0) / 60));
    setMinutes((Number(hackathon.durationMinutes) || 0) % 60);
  }, [hackathon.id, hackathon.durationMinutes]);

  const t = getTimerState(hackathon, now);
  const total = (Number(hours) || 0) * 60 + (Number(minutes) || 0);

  const run = async (label, fn) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      notify(err.message, { title: 'Timer' });
    } finally {
      setBusy('');
    }
  };

  const start = async () => {
    if (!(total > 0)) return notify('Set the completion time first.', { title: 'Timer' });
    const ok = await confirmAction(`Start the ${formatCountdown(total * 60000)} countdown now? All participants will see it immediately.`, { title: 'Start timer', confirmLabel: 'Start' });
    if (ok) run('start', () => startHackathonTimer(hackathon, total));
  };
  const end = async () => {
    if (await confirmAction('End the hackathon now? Submissions close immediately.', { title: 'End timer', confirmLabel: 'End now', danger: true })) run('end', () => endHackathonTimerNow(hackathon));
  };
  const reset = async () => {
    if (await confirmAction('Reset the timer? It goes back to "not started" and submissions close until you start again.', { title: 'Reset timer', confirmLabel: 'Reset', danger: true })) run('reset', () => resetHackathonTimer(hackathon));
  };

  return (
    <div className="p-5 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold flex items-center gap-2"><Timer className="w-4 h-4 text-amber-400" /> Hackathon Timer</h4>
          <p className="text-[11px] text-slate-400">Set the completion time, then press Start. Participants see the countdown after they log in; submissions close when it ends.</p>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full self-start ${t.status === 'running' ? 'bg-emerald-500/20 text-emerald-300' : t.status === 'ended' ? 'bg-red-500/20 text-red-300' : 'bg-white/10 text-slate-300'}`}>
          {t.status === 'running' ? 'Running' : t.status === 'ended' ? 'Ended' : 'Not started'}
        </span>
      </div>

      <p className={`font-mono font-black text-4xl sm:text-5xl text-center ${t.status === 'running' ? 'text-amber-300' : 'text-slate-500'}`}>
        {formatCountdown(t.status === 'not_started' ? total * 60000 : t.remainingMs)}
      </p>

      {t.status === 'not_started' && (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Hours</label>
            <input type="number" min="0" max="240" value={hours} onChange={(e) => setHours(e.target.value)} className="w-24 px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-sm font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Minutes</label>
            <input type="number" min="0" max="59" value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-24 px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-sm font-mono" />
          </div>
          <button type="button" disabled={!!busy || total === Number(hackathon.durationMinutes || 0)} onClick={() => run('save', () => setHackathonDuration(hackathon, total))} className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save time
          </button>
          <button type="button" disabled={!!busy} onClick={start} className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
            {busy === 'start' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start
          </button>
        </div>
      )}

      {t.status !== 'not_started' && (
        <div className="flex flex-wrap gap-2">
          {[10, 30].map((m) => (
            <button key={m} type="button" disabled={!!busy} onClick={() => run(`+${m}`, () => extendHackathonTimer(hackathon, m))} className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
              {busy === `+${m}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {m} min
            </button>
          ))}
          {t.status === 'running' && (
            <button type="button" disabled={!!busy} onClick={end} className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
              <Square className="w-4 h-4" /> End now
            </button>
          )}
          <button type="button" disabled={!!busy} onClick={reset} className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
        </div>
      )}
    </div>
  );
};
