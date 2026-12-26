import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Users, Shuffle, Download, Trash2, KeyRound, Loader2, AlertCircle, Crown, ClipboardList } from 'lucide-react';
import {
  fetchParticipants,
  addParticipant,
  deleteParticipant,
  resetParticipantPassword,
  parseParticipantLines,
  validateParticipant,
  formRandomTeams,
  planTeamSizes,
  getTimerState,
  downloadCredentialsCSV,
  memberRole
} from '../../lib/hackathonTeamsStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

const EMPTY = { name: '', rollNumber: '', branch: '', section: '', email: '', mobile: '' };
const FIELDS = [
  ['name', 'Full Name *'],
  ['rollNumber', 'Roll Number *'],
  ['branch', 'Branch *'],
  ['section', 'Section *'],
  ['email', 'Email *'],
  ['mobile', 'Mobile *']
];

// Admin registers every participant, then forms random teams. Each participant gets a login.
export const AdminHackathonParticipants = ({ hackathon, teams }) => {
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [bulk, setBulk] = useState('');
  const [mode, setMode] = useState('single');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [newCreds, setNewCreds] = useState([]); // passwords are visible only right after creation/reset

  const adminTeams = teams.filter((t) => t.formation === 'admin');
  const timerStarted = getTimerState(hackathon).status !== 'not_started';
  const teamName = (teamId) => adminTeams.find((t) => t.id === teamId)?.teamName || '';

  const load = useCallback(async () => {
    try {
      setParticipants(await fetchParticipants(hackathon.id));
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [hackathon.id]);

  useEffect(() => {
    setLoading(true);
    setNewCreds([]);
    load();
  }, [load]);

  // Teams changed on another device → participant team/role may have changed too.
  useEffect(() => {
    load();
  }, [teams.length, load]);

  // Students registering through the QR code show up without a refresh.
  useEffect(() => {
    const poll = setInterval(() => document.visibilityState === 'visible' && load(), 15000);
    return () => clearInterval(poll);
  }, [load]);

  const addOne = async (e) => {
    e.preventDefault();
    setError('');
    setBusy('add');
    try {
      const cred = await addParticipant(hackathon.id, form);
      setNewCreds((c) => [cred, ...c]);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const addBulk = async () => {
    setError('');
    const rows = parseParticipantLines(bulk);
    if (rows.length === 0) return setError('Paste at least one line: Name, Roll Number, Branch, Section, Email, Mobile');
    const invalid = rows.map((r, i) => [i + 1, validateParticipant(r)]).filter(([, msg]) => msg);
    if (invalid.length) return setError(`Line ${invalid[0][0]}: ${invalid[0][1]}`);
    setBusy('bulk');
    const created = [];
    const failed = [];
    for (const r of rows) {
      try {
        created.push(await addParticipant(hackathon.id, r));
      } catch (err) {
        failed.push(`${r.name}: ${err.message}`);
      }
    }
    setNewCreds((c) => [...created, ...c]);
    setBusy('');
    if (failed.length) {
      setError(`${created.length} added, ${failed.length} skipped — ${failed.slice(0, 3).join('; ')}${failed.length > 3 ? '…' : ''}`);
      setBulk(rows.filter((r) => failed.some((f) => f.startsWith(`${r.name}:`))).map((r) => [r.name, r.rollNumber, r.branch, r.section, r.email, r.mobile].join(', ')).join('\n'));
    } else {
      setBulk('');
    }
    await load();
  };

  const remove = async (p) => {
    if (p.teamId && !(await confirmAction(`${p.name} is already in ${teamName(p.teamId) || 'a team'}. Removing them won't change the formed teams until you re-form. Remove anyway?`, { title: 'Remove participant', confirmLabel: 'Remove', danger: true }))) return;
    if (!p.teamId && !(await confirmAction(`Remove ${p.name} (${p.id})? Their login stops working.`, { title: 'Remove participant', confirmLabel: 'Remove', danger: true }))) return;
    try {
      await deleteParticipant(p.id);
      await load();
    } catch (err) {
      notify(err.message, { title: 'Not removed' });
    }
  };

  const reset = async (p) => {
    if (!(await confirmAction(`Create a new password for ${p.name} (${p.id})? The old password stops working.`, { title: 'Reset password', confirmLabel: 'Reset' }))) return;
    try {
      const password = await resetParticipantPassword(p.id);
      setNewCreds((c) => [{ id: p.id, password, name: p.name }, ...c.filter((x) => x.id !== p.id)]);
    } catch (err) {
      notify(err.message, { title: 'Not reset' });
    }
  };

  const formTeams = async () => {
    const sizes = planTeamSizes(participants.length, hackathon.minTeamSize, hackathon.maxTeamSize);
    if (sizes.length === 0) return notify(`Register at least ${hackathon.minTeamSize || 2} participants first.`, { title: 'Form teams' });
    const progress = adminTeams.some((t) => t.teamNameLocked || t.problemStatementId || t.submission);
    const msg = `Shuffle ${participants.length} participants into ${sizes.length} random team(s) of ${[...new Set(sizes)].join(' / ')} members?` +
      (adminTeams.length ? `\n\nThe current ${adminTeams.length} team(s) will be replaced${progress ? ' — including team names, selected problem statements and submissions' : ''}.` : '');
    if (!(await confirmAction(msg, { title: adminTeams.length ? 'Re-form teams' : 'Form random teams', confirmLabel: adminTeams.length ? 'Re-form' : 'Form teams', danger: progress }))) return;
    setBusy('teams');
    try {
      const created = await formRandomTeams(hackathon, participants, teams);
      await load();
      notify(`${created.length} teams formed. Participants can now log in and see their teammates.`, { title: 'Teams formed' });
    } catch (err) {
      notify(err.message, { title: 'Teams not formed' });
    } finally {
      setBusy('');
    }
  };

  if (loading) return <p className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading participants…</p>;
  if (loadError) return <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {loadError}</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-slate-900">Participants &amp; Random Teams</h4>
          <p className="text-xs text-slate-500">Register every participant, then form random teams of {hackathon.minTeamSize}–{hackathon.maxTeamSize}. Each participant logs in on the Hackathons page with their own ID and password.</p>
        </div>
        <button type="button" onClick={formTeams} disabled={!!busy || timerStarted} className="btn-primary text-xs px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50" title={timerStarted ? 'Teams cannot change after the timer starts' : ''}>
          {busy === 'teams' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shuffle className="w-4 h-4" />}
          {adminTeams.length ? 'Re-form random teams' : 'Submit & form random teams'}
        </button>
      </div>

      {/* New credentials (shown once) */}
      {newCreds.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5"><KeyRound className="w-4 h-4" /> New login credentials — download or copy them now. Passwords can't be shown again (you can reset them).</p>
            <button type="button" onClick={() => downloadCredentialsCSV(newCreds.map((c) => ({ ...c, team: teamName(participants.find((p) => p.id === c.id)?.teamId) })), `${hackathon.id}-logins.csv`)} className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start">
              <Download className="w-3.5 h-3.5" /> Download CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-amber-900 text-left"><tr><th className="py-1 pr-4">Name</th><th className="py-1 pr-4">Login ID</th><th className="py-1">Password</th></tr></thead>
              <tbody>
                {newCreds.map((c) => (
                  <tr key={c.id} className="border-t border-amber-200">
                    <td className="py-1.5 pr-4">{c.name}</td>
                    <td className="py-1.5 pr-4 font-mono font-bold">{c.id}</td>
                    <td className="py-1.5 font-mono font-bold">{c.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add participants */}
      {!timerStarted && (
        <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-sm font-bold text-slate-900 flex items-center gap-2"><UserPlus className="w-4 h-4 text-blue-600" /> Register participants</h5>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 text-[11px] font-bold">
              {[['single', 'One by one'], ['bulk', 'Paste a list']].map(([id, label]) => (
                <button key={id} type="button" onClick={() => { setMode(id); setError(''); }} className={`px-3 py-1 rounded-md cursor-pointer ${mode === id ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'}`}>{label}</button>
              ))}
            </div>
          </div>
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</p>}

          {mode === 'single' ? (
            <form onSubmit={addOne} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end" noValidate>
              {FIELDS.map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">{label}</label>
                  <input
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    type={key === 'email' ? 'email' : key === 'mobile' ? 'tel' : 'text'}
                    inputMode={key === 'mobile' ? 'numeric' : undefined}
                    className="form-input text-xs"
                  />
                </div>
              ))}
              <button type="submit" disabled={!!busy} className="btn-primary text-xs py-2.5 rounded-xl font-bold cursor-pointer lg:col-span-6 sm:col-span-2 inline-flex items-center justify-center gap-2 disabled:opacity-60">
                {busy === 'add' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />} Add participant
              </button>
            </form>
          ) : (
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-700">One participant per line: Name, Roll Number, Branch, Section, Email, Mobile (you can paste from Excel)</label>
              <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} className="form-input text-xs font-mono" />
              <button type="button" onClick={addBulk} disabled={!!busy} className="btn-primary text-xs px-5 py-2.5 rounded-xl font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60">
                {busy === 'bulk' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />} Add all
              </button>
            </div>
          )}
        </div>
      )}

      {/* Teams (visible to admin as teams with members) */}
      {adminTeams.length > 0 && (
        <div className="space-y-3">
          <h5 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Users className="w-4 h-4 text-blue-600" /> Formed Teams ({adminTeams.length})</h5>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {adminTeams.map((t) => (
              <div key={t.id} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">{t.id}</span>
                  {t.problemStatementId && <span className="text-[10px] font-bold text-emerald-700">{t.problemStatementId}</span>}
                </div>
                <p className="text-sm font-bold text-slate-900">{t.teamName}{t.teamNameLocked ? '' : <span className="text-[10px] font-normal text-slate-400"> (name not fixed yet)</span>}</p>
                <ul className="space-y-1">
                  {(t.members || []).map((m) => (
                    <li key={m.participantId} className="text-xs text-slate-700 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1">{memberRole(m) === 'Primary' && <Crown className="w-3 h-3 text-amber-500" />}{m.name}</span>
                      <span className="text-[10px] font-mono text-slate-400">{m.participantId} · {memberRole(m)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Participants list */}
      <div className="space-y-2">
        <h5 className="text-sm font-bold text-slate-900">Registered Participants ({participants.length})</h5>
        {participants.length === 0 ? (
          <p className="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-500">No participants yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="py-2.5 px-3">Login ID</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3">Roll / Branch</th>
                  <th className="py-2.5 px-3">Team</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {participants.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 font-mono font-bold">{p.id}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{p.name}</td>
                    <td className="py-2.5 px-3 text-slate-500">{p.email}<br />{p.mobile}</td>
                    <td className="py-2.5 px-3 text-slate-500">{[p.rollNumber, [p.branch, p.section].filter(Boolean).join(' - '), p.college].filter(Boolean).join(' · ')}</td>
                    <td className="py-2.5 px-3">{p.teamId ? <span>{teamName(p.teamId) || p.teamId} <span className="text-slate-400">({p.role || 'Member'})</span></span> : <span className="text-slate-400">—</span>}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => reset(p)} title="Reset password" aria-label={`Reset password for ${p.name}`} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 cursor-pointer"><KeyRound className="w-3.5 h-3.5" /></button>
                        {!timerStarted && (
                          <button type="button" onClick={() => remove(p)} title="Remove participant" aria-label={`Remove ${p.name}`} className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
