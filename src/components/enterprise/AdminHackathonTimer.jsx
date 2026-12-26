import React, { useEffect, useState } from 'react';
import { Timer, Play, Square, RotateCcw, Plus, Loader2, Save } from 'lucide-react';
import {
  getTimerState,
  formatCountdown,
  serverNow,
  syncServerClock,
  setSubmissionEndTime,
  startHackathonTimer,
  extendHackathonTimer,
  endHackathonTimerNow,
  resetHackathonTimer
} from '../../lib/hackathonTeamsStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

// ISO -> value for <input type="datetime-local"> in the admin's local time.
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fmt = (iso) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * Admin sets the submission end time after creating the hackathon, then "Start Hackathon"
 * shows the countdown to that end time to this hackathon's registered participants only.
 */
export const AdminHackathonTimer = ({ hackathon }) => {
  const [now, setNow] = useState(() => serverNow());
  const [endInput, setEndInput] = useState(() => toLocalInput(hackathon.timerEndsAt || hackathon.submissionEndsAt));
  const [busy, setBusy] = useState('');

  useEffect(() => {
    syncServerClock();
    const t = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setEndInput(toLocalInput(hackathon.timerEndsAt || hackathon.submissionEndsAt));
  }, [hackathon.id, hackathon.timerEndsAt, hackathon.submissionEndsAt]);

  const t = getTimerState(hackathon, now);
  const savedEnd = hackathon.timerEndsAt || hackathon.submissionEndsAt;
  const changed = endInput && endInput !== toLocalInput(savedEnd);

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      notify(err.message, { title: 'Hackathon timer' });
    } finally {
      setBusy('');
    }
  };

  const saveEnd = () => run('save', () => setSubmissionEndTime(hackathon, endInput));
  const start = async () => {
    if (!hackathon.submissionEndsAt) return notify('Set and save the submission end time first.', { title: 'Start hackathon' });
    const ok = await confirmAction(
      `Start "${hackathon.title}" now? Its registered participants immediately see the countdown to ${fmt(hackathon.submissionEndsAt)} and can submit.`,
      { title: 'Start hackathon', confirmLabel: 'Start hackathon' }
    );
    if (ok) run('start', () => startHackathonTimer(hackathon));
  };
  const end = async () => {
    if (await confirmAction('End the hackathon now? Submissions close immediately.', { title: 'End hackathon', confirmLabel: 'End now', danger: true })) run('end', () => endHackathonTimerNow(hackathon));
  };
  const reset = async () => {
    if (await confirmAction('Reset to "not started"? The countdown disappears and submissions close until you start again.', { title: 'Reset', confirmLabel: 'Reset', danger: true })) run('reset', () => resetHackathonTimer(hackathon));
  };

  const btn = 'px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div className="rounded-2xl bg-slate-900 text-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Timer className="w-4 h-4 text-blue-400" /> Hackathon Countdown
          </p>
          <p className={`font-mono text-4xl sm:text-5xl font-black tabular-nums mt-1 ${t.status === 'running' ? 'text-white' : 'text-slate-400'}`}>
            {t.status === 'not_started' ? '--:--:--' : formatCountdown(t.remainingMs)}
          </p>
          <p className="text-xs text-slate-300 mt-1">
            {t.status === 'not_started' && (savedEnd ? `Not started · ends ${fmt(savedEnd)}` : 'Set the submission end time, then start the hackathon.')}
            {t.status === 'running' && `Running · participants see this countdown · ends ${fmt(t.endsAt)}`}
            {t.status === 'ended' && 'Ended · submissions are closed'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {t.status === 'not_started' && (
            <button type="button" disabled={!!busy || !hackathon.submissionEndsAt || changed} onClick={start} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white px-5`}>
              {busy === 'start' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start Hackathon
            </button>
          )}
          {t.status !== 'not_started' && (
            <>
              <button type="button" disabled={!!busy} onClick={() => run('10', () => extendHackathonTimer(hackathon, 10))} className={`${btn} bg-white/10 hover:bg-white/20`}><Plus className="w-3.5 h-3.5" /> 10 min</button>
              <button type="button" disabled={!!busy} onClick={() => run('30', () => extendHackathonTimer(hackathon, 30))} className={`${btn} bg-white/10 hover:bg-white/20`}><Plus className="w-3.5 h-3.5" /> 30 min</button>
            </>
          )}
          {t.status === 'running' && (
            <button type="button" disabled={!!busy} onClick={end} className={`${btn} bg-red-600 hover:bg-red-500 text-white`}><Square className="w-3.5 h-3.5" /> End now</button>
          )}
          {t.status !== 'not_started' && (
            <button type="button" disabled={!!busy} onClick={reset} className={`${btn} bg-white/10 hover:bg-white/20`}><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 max-w-xs">
          <label htmlFor="hk-end-time" className="block text-xs font-bold text-slate-200 mb-1">Submission end date &amp; time</label>
          <input
            id="hk-end-time"
            type="datetime-local"
            value={endInput}
            onChange={(e) => setEndInput(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-white text-slate-900 border border-slate-300 text-sm [color-scheme:light]"
          />
        </div>
        <button type="button" disabled={!!busy || !changed} onClick={saveEnd} className={`${btn} bg-blue-600 hover:bg-blue-500 text-white py-2.5`}>
          {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save end time
        </button>
        <p className="text-[11px] text-slate-300 sm:pb-2.5">
          {t.status === 'running' ? 'Changing it moves the live countdown for everyone.' : 'The countdown starts only when you press Start Hackathon.'}
        </p>
      </div>
    </div>
  );
};
