import React, { useCallback, useEffect, useState } from 'react';
import {
  X, LogOut, KeyRound, Loader2, AlertCircle, Users, Crown, Timer, CheckCircle2, Github, ExternalLink,
  Lightbulb, Lock, Send, ShieldCheck, Pencil, EyeOff, Code2
} from 'lucide-react';
import {
  getSavedHackathonSession,
  clearHackathonSession,
  loginToHackathon,
  loadWorkspace,
  watchHackathonWorkspace,
  syncServerClock,
  serverNow,
  getTimerState,
  formatCountdown,
  submissionWindow,
  canRenameTeam,
  setTeamName,
  selectTeamStatement,
  submitTeamSolution,
  verifyRepoUrl,
  verifyDeployedUrl,
  memberRole,
  isAdminFormed
} from '../../lib/hackathonTeamsStore';
import { confirmAction } from '../../lib/uiDialogs';
import { SuccessScreen } from './SuccessTick';

const card = 'rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6';
const label = 'block text-xs font-bold text-slate-800 mb-1.5';
const hint = 'text-[11px] text-slate-600 mt-1';
const input =
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';
const btnGhost =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer';
const errorBox = 'text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-2.5 flex gap-2';

const splitLines = (text) => (text || '').split(/\r?\n/).map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);

/* ---------------------------------------------------------------- */
const LoginView = ({ initialCredentials, onLoggedIn }) => {
  const [loginId, setLoginId] = useState(initialCredentials?.id || '');
  const [password, setPassword] = useState(initialCredentials?.password || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLoggedIn(await loginToHackathon(loginId, password));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialCredentials?.id && initialCredentials?.password) submit();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form onSubmit={submit} className={`${card} max-w-md w-full mx-auto space-y-5`}>
      <div className="space-y-1.5">
        <span className="inline-flex w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 items-center justify-center">
          <KeyRound className="w-5 h-5 text-blue-700" />
        </span>
        <h2 className="text-xl font-extrabold text-slate-900">Squad Login</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Team leaders sign in with the <strong className="text-slate-900">Team ID</strong> from squad registration.
          Participants placed in teams by the organiser sign in with their <strong className="text-slate-900">Participant ID</strong>.
        </p>
      </div>
      {error && <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}
      <div>
        <label htmlFor="hk-login" className={label}>Team ID / Participant ID</label>
        <input id="hk-login" className={`${input} font-mono uppercase`} value={loginId} onChange={(e) => setLoginId(e.target.value)} autoComplete="username" />
      </div>
      <div>
        <label htmlFor="hk-pass" className={label}>Password</label>
        <input id="hk-pass" type="password" className={`${input} font-mono`} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </div>
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-3`}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Sign in
      </button>
    </form>
  );
};

/* ---------------------------------------------------------------- */
const TimerBanner = ({ hackathon, now }) => {
  const t = getTimerState(hackathon, now);
  const plannedEnd = hackathon.submissionEndsAt ? new Date(hackathon.submissionEndsAt) : null;
  if (t.status === 'not_started' && !plannedEnd) return null;
  const progress = t.status === 'running' && t.durationMs ? Math.min(100, 100 - (t.remainingMs / t.durationMs) * 100) : t.status === 'ended' ? 100 : 0;
  const urgent = t.status === 'running' && t.remainingMs < 10 * 60000;
  const endLabel = (t.endsAt ? new Date(t.endsAt) : plannedEnd)?.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section className="rounded-2xl bg-slate-900 text-white p-6 sm:p-8 text-center space-y-4 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-300 flex items-center justify-center gap-2">
        <Timer className="w-4 h-4 text-blue-400" />
        {t.status === 'not_started' ? 'Hackathon not started yet' : t.status === 'running' ? 'Time remaining to submit' : 'Time is up'}
      </p>
      {t.status === 'not_started' ? (
        <p className="text-sm text-slate-200">The countdown starts when the organiser starts the hackathon.</p>
      ) : (
        <p className={`font-mono font-black tracking-wider text-5xl sm:text-7xl tabular-nums ${urgent ? 'text-red-400' : t.status === 'ended' ? 'text-slate-400' : 'text-white'}`}>
          {formatCountdown(t.remainingMs)}
        </p>
      )}
      {t.status !== 'not_started' && (
        <div className="h-1.5 rounded-full bg-white/15 overflow-hidden max-w-xl mx-auto">
          <div className={`h-full transition-all ${urgent ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${progress}%` }} />
        </div>
      )}
      {endLabel && <p className="text-xs text-slate-300">Submission deadline: <strong className="text-white">{endLabel}</strong></p>}
    </section>
  );
};

/* ---------------------------------------------------------------- */
const TeamCard = ({ team, participant, byName, onUpdated }) => {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const saveName = async (e) => {
    e.preventDefault();
    setError('');
    const clean = name.trim();
    if (!clean) return setError('Enter a team name.');
    if (!(await confirmAction(`Fix the team name as "${clean}"? It can't be changed later and your whole team will see it.`, { title: 'Team name', confirmLabel: 'Fix name' }))) return;
    setBusy(true);
    try {
      onUpdated(await setTeamName(team, clean, byName));
      setName('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono font-bold text-blue-700">{team.id}</p>
          <h3 className="text-lg font-extrabold text-slate-900">{team.teamName}</h3>
          {team.teamNameLocked && team.teamNameSetBy && <p className="text-[11px] text-slate-600">Name fixed by {team.teamNameSetBy}</p>}
        </div>
        <span className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-full px-2.5 py-1 flex items-center gap-1">
          <Users className="w-3.5 h-3.5" /> {team.members?.length || 0}
        </span>
      </div>

      {canRenameTeam(team) && (
        <form onSubmit={saveName} className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <label htmlFor="hk-team-name" className={label}>Set your team name (any one member, only once)</label>
          <div className="flex gap-2">
            <input id="hk-team-name" className={input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />} Fix
            </button>
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </form>
      )}

      <ul className="space-y-2">
        {(team.members || []).map((m, i) => {
          const role = memberRole(m);
          const lead = role === 'Primary' || role === 'Team Leader';
          const isYou = participant && m.participantId === participant.id;
          return (
            <li key={m.participantId || i} className={`p-3 rounded-xl border ${isYou ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  {lead && <Crown className="w-3.5 h-3.5 text-amber-600" />}
                  {m.name}
                  {isYou && <span className="text-[10px] font-bold text-blue-700">(You)</span>}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${lead ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>{role}</span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {[m.rollNumber, [m.branch, m.section].filter(Boolean).join(' - '), m.email].filter(Boolean).join(' · ')}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/* ---------------------------------------------------------------- */
const StatementsCard = ({ hackathon, team, byName, now, canLock, onUpdated }) => {
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const statements = hackathon.problemStatements || [];
  const selectedId = team?.problemStatementId;
  const ended = getTimerState(hackathon, now).status === 'ended';
  const released = !!hackathon.statementsReleased;

  const choose = async (ps) => {
    if (!(await confirmAction(`Lock "${ps.title}" for your team? It locks for every member of your team and can't be changed.`, { title: 'Lock problem statement', confirmLabel: 'Lock statement' }))) return;
    setBusyId(ps.id);
    setError('');
    try {
      onUpdated(await selectTeamStatement(team, ps.id, byName));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  if (!released && !selectedId) {
    return (
      <div className={`${card} text-center space-y-2 py-10`}>
        <EyeOff className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-base font-extrabold text-slate-900">Problem statements not released yet</h3>
        <p className="text-sm text-slate-600">They appear here the moment the organiser releases them. No need to refresh.</p>
      </div>
    );
  }

  const visible = selectedId ? statements.filter((ps) => ps.id === selectedId) : statements;

  return (
    <div className={`${card} space-y-4`}>
      <div>
        <h3 className="text-base font-extrabold text-slate-900">{selectedId ? 'Your Locked Problem Statement' : 'Choose a Problem Statement'}</h3>
        <p className="text-sm text-slate-600">
          {selectedId
            ? `Locked${team.statementSelectedBy ? ` by ${team.statementSelectedBy}` : ''} for the whole team.`
            : canLock
              ? 'Once you lock a statement, it locks for every member of your team instantly.'
              : 'Only your team leader can lock the problem statement.'}
        </p>
      </div>
      {error && <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}
      {statements.length === 0 && <p className="text-sm text-slate-600">The organiser hasn't added problem statements yet.</p>}
      <div className="space-y-3">
        {visible.map((ps) => {
          const clues = splitLines(ps.clues);
          const mine = ps.id === selectedId;
          return (
            <div key={ps.id} className={`p-4 rounded-xl border space-y-2 ${mine ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold text-blue-700">{ps.id}{ps.track ? ` · ${ps.track}` : ''}</span>
                {mine && <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1"><Lock className="w-3 h-3" /> Locked</span>}
              </div>
              <h4 className="text-sm font-bold text-slate-900">{ps.title}</h4>
              {ps.summary && <p className="text-sm text-slate-700 leading-relaxed">{ps.summary}</p>}
              {mine && ps.fullDetails && <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{ps.fullDetails}</p>}
              {clues.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <p className="text-[11px] font-bold text-amber-900 flex items-center gap-1 mb-1"><Lightbulb className="w-3.5 h-3.5" /> Clues</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-amber-950">
                    {clues.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              )}
              {!selectedId && team && !ended && canLock && (
                <button type="button" onClick={() => choose(ps)} disabled={!!busyId} className={`${btnPrimary} text-xs py-2`}>
                  {busyId === ps.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-3.5 h-3.5" />} Lock for my team
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- */
const emptyForm = { proposedSolution: '', description: '', login: '', password: '', notes: '', noLogin: false, liveUrl: '', repoUrl: '' };

const SubmissionCard = ({ hackathon, team, byName, now, onUpdated, onSubmitted }) => {
  const existing = team?.submission;
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const win = submissionWindow(hackathon);
  void now; // re-render each second so the window opens/closes on time
  const set = (k) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: value }));
  };

  const startEdit = () => {
    const tc = existing?.testCredentials || {};
    setForm({
      proposedSolution: existing?.proposedSolution || '',
      description: existing?.description || '',
      login: tc.login || '',
      password: tc.password || '',
      notes: tc.notes || '',
      noLogin: !!existing && !tc.login && !tc.password,
      liveUrl: existing?.liveUrl || '',
      repoUrl: existing?.githubUrl || ''
    });
    setError('');
    setEditing(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const solution = form.proposedSolution.trim();
    const description = form.description.trim();
    if (solution.length < 20) return setError('Proposed solution: write at least 20 characters.');
    if (solution.length > 300) return setError('Keep the proposed solution under 300 characters.');
    if (description.length < 80) return setError('Description: explain how it works in at least 80 characters.');
    if (!form.noLogin && (!form.login.trim() || !form.password.trim())) {
      return setError('Add a test login and password, or tick "My app does not need a login".');
    }
    try {
      setBusy('Checking your deployed link…');
      const live = await verifyDeployedUrl(form.liveUrl);
      setBusy('Checking your repository…');
      const repo = await verifyRepoUrl(form.repoUrl);
      setBusy('Submitting…');
      const saved = await submitTeamSolution(team, {
        proposedSolution: solution,
        description,
        testCredentials: form.noLogin ? { notes: form.notes } : { login: form.login, password: form.password, notes: form.notes },
        repoUrl: repo.url,
        repoHost: repo.host,
        githubVerified: repo.verified,
        liveUrl: live
      }, byName);
      onUpdated(saved);
      setEditing(false);
      onSubmitted();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={`${card} space-y-4`}>
      <div>
        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2"><Send className="w-4 h-4 text-blue-700" /> Project Submission</h3>
        <p className="text-sm text-slate-600">Any team member can submit or update until the time ends.</p>
      </div>

      {!team?.problemStatementId && <p className="text-sm text-slate-600">Lock a problem statement first.</p>}

      {existing && !editing && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-sm">
          <p className="font-bold text-emerald-900 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Submitted{existing.submittedBy ? ` by ${existing.submittedBy}` : ''} · {new Date(existing.submittedAt).toLocaleString('en-IN')}
          </p>
          <p className="text-slate-900 font-semibold">{existing.proposedSolution}</p>
          {existing.description && <p className="text-slate-700 whitespace-pre-line text-xs leading-relaxed">{existing.description}</p>}
          <div className="flex flex-wrap gap-4 pt-1 text-xs">
            <a href={existing.liveUrl} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline inline-flex items-center gap-1 font-bold">
              <ExternalLink className="w-3.5 h-3.5" /> Deployed app
            </a>
            <a href={existing.githubUrl} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline inline-flex items-center gap-1 font-bold">
              {existing.repoHost && existing.repoHost !== 'GitHub' ? <Code2 className="w-3.5 h-3.5" /> : <Github className="w-3.5 h-3.5" />} Repository
              {existing.githubVerified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />}
            </a>
          </div>
        </div>
      )}

      {team?.problemStatementId && !win.open && <p className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">{win.reason}</p>}

      {team?.problemStatementId && win.open && !editing && (
        <button type="button" onClick={startEdit} className={btnPrimary}>{existing ? 'Update submission' : 'Submit project'}</button>
      )}

      {editing && win.open && (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <span className={label}>1. Problem Statement</span>
            <p className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" /> {team.problemStatementTitle}
            </p>
          </div>
          <div>
            <label htmlFor="hk-sol" className={label}>2. Proposed Solution</label>
            <textarea id="hk-sol" rows={2} maxLength={300} className={input} value={form.proposedSolution} onChange={set('proposedSolution')} />
            <p className={hint}>One or two lines on what you built. {form.proposedSolution.trim().length}/300</p>
          </div>
          <div>
            <label htmlFor="hk-desc" className={label}>3. Description</label>
            <textarea id="hk-desc" rows={6} maxLength={3000} className={input} value={form.description} onChange={set('description')} />
            <p className={hint}>How it works, main features, tech stack and how to use it. {form.description.trim().length}/3000</p>
          </div>
          <fieldset className="space-y-2">
            <legend className={label}>4. Test Login (for judges)</legend>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={form.noLogin} onChange={set('noLogin')} className="w-4 h-4 accent-blue-600" /> My app does not need a login
            </label>
            {!form.noLogin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input aria-label="Test username or email" className={input} value={form.login} onChange={set('login')} placeholder="Username / email" autoComplete="off" />
                <input aria-label="Test password" className={input} value={form.password} onChange={set('password')} placeholder="Password" autoComplete="off" />
              </div>
            )}
            <input aria-label="Test login notes" className={input} value={form.notes} onChange={set('notes')} placeholder="Notes (optional), e.g. admin role or OTP steps" maxLength={300} />
          </fieldset>
          <div>
            <label htmlFor="hk-live" className={label}>5. Deployed URL</label>
            <input id="hk-live" className={`${input} font-mono`} value={form.liveUrl} onChange={set('liveUrl')} inputMode="url" placeholder="https://" />
          </div>
          <div>
            <label htmlFor="hk-repo" className={label}>6. Source Code Repository URL</label>
            <input id="hk-repo" className={`${input} font-mono`} value={form.repoUrl} onChange={set('repoUrl')} inputMode="url" placeholder="https://" />
            <p className={hint}>GitHub repositories must be public; private ones are rejected. GitLab, Bitbucket and other public hosts are accepted.</p>
          </div>
          {error && <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} disabled={!!busy} className={btnGhost}>Cancel</button>
            <button type="submit" disabled={!!busy} className={`${btnPrimary} flex-1`}>
              {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> {busy}</> : 'Verify & Submit'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- */
export const HackathonWorkspace = ({ onClose, initialCredentials }) => {
  const [session, setSession] = useState(() => (initialCredentials ? null : getSavedHackathonSession()));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => serverNow());
  const [justSubmitted, setJustSubmitted] = useState(false);

  useEffect(() => {
    syncServerClock();
    const tick = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(tick);
  }, []);

  const reload = useCallback(async () => {
    if (!session) return;
    try {
      setData(await loadWorkspace(session));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [session]);

  useEffect(() => {
    if (!session) return undefined;
    setLoading(true);
    reload().finally(() => setLoading(false));
    return watchHackathonWorkspace(session.hackathonId, reload);
  }, [session, reload]);

  const logout = () => {
    clearHackathonSession();
    setSession(null);
    setData(null);
  };

  const onTeamUpdated = (team) => setData((d) => (d ? { ...d, team } : d));
  const { hackathon, team, participant } = data || {};
  const leaderName = team?.members?.find((m) => m.isLeader)?.name;
  const byName = participant?.name || (team ? `${leaderName || 'Team leader'} (Team Leader)` : '');
  // Squads registered by a team leader: only the leader's team login can lock. Admin-formed teams: any member.
  const canLock = !!team && (isAdminFormed(hackathon) ? !!participant : !participant);

  return (
    <div className="fixed inset-0 z-[120] bg-slate-100 text-slate-900 overflow-y-auto">
      <header className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">Squad Workspace</p>
            <h1 className="text-sm sm:text-base font-extrabold text-white truncate">{hackathon?.title || 'Sign in'}</h1>
          </div>
          <div className="flex items-center gap-2">
            {session && (
              <button type="button" onClick={logout} className="px-3 py-2 rounded-xl text-xs font-bold text-white bg-white/10 border border-white/15 hover:bg-white/20 cursor-pointer inline-flex items-center gap-1.5">
                <LogOut className="w-3.5 h-3.5" /> Logout
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-white bg-white/10 border border-white/15 hover:bg-white/20 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {!session && <LoginView initialCredentials={initialCredentials} onLoggedIn={setSession} />}

        {session && loading && !data && (
          <p className="text-sm text-slate-700 flex items-center justify-center gap-2 py-20"><Loader2 className="w-5 h-5 animate-spin" /> Loading your workspace…</p>
        )}

        {session && error && <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}

        {session && hackathon && (
          <>
            <p className="text-sm text-slate-700">
              Signed in as{' '}
              <strong className="text-slate-900">
                {participant ? `${participant.name} (${participant.id})` : `${team?.teamName || session.loginId} · Team Leader`}
              </strong>
            </p>

            <TimerBanner hackathon={hackathon} now={now} />

            {!team ? (
              <div className={`${card} text-center space-y-2 py-10`}>
                <Users className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-base font-bold text-slate-900">{isAdminFormed(hackathon) ? 'Teams are not formed yet' : 'Team not found'}</p>
                <p className="text-sm text-slate-600">
                  {isAdminFormed(hackathon)
                    ? 'The organiser will form random teams soon. This page updates by itself.'
                    : 'Your team may have been removed by the organiser.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
                <div className="lg:col-span-2 space-y-6">
                  <TeamCard team={team} participant={participant} byName={byName} onUpdated={onTeamUpdated} />
                </div>
                <div className="lg:col-span-3 space-y-6">
                  <StatementsCard hackathon={hackathon} team={team} byName={byName} now={now} canLock={canLock} onUpdated={onTeamUpdated} />
                  <SubmissionCard hackathon={hackathon} team={team} byName={byName} now={now} onUpdated={onTeamUpdated} onSubmitted={() => setJustSubmitted(true)} />
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {justSubmitted && (
        <SuccessScreen title="Submission completed" actionLabel="Back to workspace" onDone={() => setJustSubmitted(false)}>
          <p>Your project for <strong className="text-slate-900">{team?.problemStatementTitle}</strong> has been submitted for your whole team.</p>
          <p>You can update it until the time ends.</p>
        </SuccessScreen>
      )}
    </div>
  );
};
