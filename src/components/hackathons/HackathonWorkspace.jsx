import React, { useCallback, useEffect, useState } from 'react';
import {
  X, LogOut, Key, Loader2, AlertCircle, Users, Crown, Timer, CheckCircle2, Github, ExternalLink,
  Lightbulb, Lock, Send, ShieldCheck, Pencil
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
  verifyGithubRepo,
  verifyDeployedUrl,
  memberRole,
  isAdminFormed
} from '../../lib/hackathonTeamsStore';
import { confirmAction } from '../../lib/uiDialogs';

const card = 'rounded-2xl bg-[#11131C] border border-white/10 p-5 sm:p-6';
const input =
  'w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 text-sm font-extrabold cursor-pointer disabled:opacity-60';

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
    <form onSubmit={submit} className={`${card} max-w-md w-full mx-auto space-y-4`}>
      <div className="space-y-1">
        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
          <Key className="w-5 h-5 text-amber-400" /> Hackathon Login
        </h2>
        <p className="text-xs text-slate-400">Use the login ID and password shared with you by the organiser.</p>
      </div>
      {error && (
        <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5 flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </p>
      )}
      <div>
        <label htmlFor="hk-login" className="block text-xs font-bold text-slate-300 mb-1">Login ID</label>
        <input id="hk-login" className={`${input} font-mono uppercase`} value={loginId} onChange={(e) => setLoginId(e.target.value)} autoComplete="username" />
      </div>
      <div>
        <label htmlFor="hk-pass" className="block text-xs font-bold text-slate-300 mb-1">Password</label>
        <input id="hk-pass" type="password" className={`${input} font-mono`} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </div>
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Sign in
      </button>
    </form>
  );
};

/* ---------------------------------------------------------------- */
const TimerBanner = ({ hackathon, now }) => {
  const t = getTimerState(hackathon, now);
  const configured = t.durationMs > 0 || t.status !== 'not_started';
  if (!configured) return null;
  const progress = t.status === 'running' && t.durationMs ? Math.min(100, 100 - (t.remainingMs / t.durationMs) * 100) : t.status === 'ended' ? 100 : 0;
  return (
    <div className={`${card} text-center space-y-3 ${t.status === 'running' ? 'border-amber-500/40' : ''}`}>
      <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-slate-400 flex items-center justify-center gap-2">
        <Timer className="w-4 h-4 text-amber-400" />
        {t.status === 'not_started' ? 'Waiting for the organiser to start' : t.status === 'running' ? 'Time remaining' : 'Time is up'}
      </p>
      <p className={`font-mono font-black tracking-wider text-5xl sm:text-7xl ${t.status === 'running' ? (t.remainingMs < 10 * 60000 ? 'text-red-400' : 'text-amber-300') : 'text-slate-500'}`}>
        {formatCountdown(t.status === 'not_started' ? t.durationMs : t.remainingMs)}
      </p>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden max-w-xl mx-auto">
        <div className="h-full bg-gradient-to-r from-amber-500 to-red-500 transition-all" style={{ width: `${progress}%` }} />
      </div>
    </div>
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
          <p className="text-[11px] font-mono text-amber-400 font-bold">{team.id}</p>
          <h3 className="text-lg font-extrabold text-white">{team.teamName}</h3>
          {team.teamNameLocked && team.teamNameSetBy && <p className="text-[11px] text-slate-500">Name fixed by {team.teamNameSetBy}</p>}
        </div>
        <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1"><Users className="w-4 h-4" /> {team.members?.length || 0}</span>
      </div>

      {canRenameTeam(team) && (
        <form onSubmit={saveName} className="space-y-2">
          <label htmlFor="hk-team-name" className="block text-xs font-bold text-slate-300">Set your team name (any one member, only once)</label>
          <div className="flex gap-2">
            <input id="hk-team-name" className={input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />} Fix
            </button>
          </div>
          {error && <p className="text-xs text-red-300">{error}</p>}
        </form>
      )}

      <ul className="space-y-2">
        {(team.members || []).map((m, i) => {
          const role = memberRole(m);
          const isYou = participant && m.participantId === participant.id;
          return (
            <li key={m.participantId || i} className={`p-3 rounded-xl border ${isYou ? 'bg-amber-500/10 border-amber-500/40' : 'bg-white/5 border-white/10'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white flex items-center gap-1.5">
                  {role === 'Primary' && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                  {m.name}
                  {isYou && <span className="text-[10px] font-bold text-amber-300">(You)</span>}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${role === 'Primary' ? 'bg-amber-500/20 text-amber-300' : 'bg-white/10 text-slate-300'}`}>{role}</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">{[m.college, m.email, m.mobile].filter(Boolean).join(' · ')}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/* ---------------------------------------------------------------- */
const StatementsCard = ({ hackathon, team, byName, now, onUpdated }) => {
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const statements = hackathon.problemStatements || [];
  const selectedId = team?.problemStatementId;
  const ended = getTimerState(hackathon, now).status === 'ended';
  const showDetails = hackathon.statementsReleased || getTimerState(hackathon, now).status !== 'not_started';

  const choose = async (ps) => {
    if (!(await confirmAction(`Select "${ps.title}" for your team? This applies to your whole team and can't be changed.`, { title: 'Select problem statement', confirmLabel: 'Select' }))) return;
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

  const visible = selectedId ? statements.filter((ps) => ps.id === selectedId) : statements;

  return (
    <div className={`${card} space-y-4`}>
      <div>
        <h3 className="text-base font-extrabold text-white">{selectedId ? 'Your Problem Statement' : 'Choose a Problem Statement'}</h3>
        <p className="text-xs text-slate-400">
          {selectedId
            ? `Selected${team.statementSelectedBy ? ` by ${team.statementSelectedBy}` : ''} for the whole team.`
            : 'Any one team member can select. The choice shows for everyone in your team.'}
        </p>
      </div>
      {error && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">{error}</p>}
      {statements.length === 0 && <p className="text-xs text-slate-400">The organiser hasn't added problem statements yet.</p>}
      <div className="space-y-3">
        {visible.map((ps) => {
          const clues = splitLines(ps.clues);
          return (
            <div key={ps.id} className={`p-4 rounded-xl border space-y-2 ${ps.id === selectedId ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-white/5 border-white/10'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold text-amber-300">{ps.id}{ps.track ? ` · ${ps.track}` : ''}</span>
                {ps.id === selectedId && <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1"><Lock className="w-3 h-3" /> Selected</span>}
              </div>
              <h4 className="text-sm font-bold text-white">{ps.title}</h4>
              {ps.summary && <p className="text-xs text-slate-300 leading-relaxed">{ps.summary}</p>}
              {showDetails && ps.fullDetails && ps.id === selectedId && <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-line">{ps.fullDetails}</p>}
              {clues.length > 0 && (
                <div className="p-3 rounded-lg bg-black/30 border border-amber-500/20">
                  <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1 mb-1"><Lightbulb className="w-3.5 h-3.5" /> Clues</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-300">
                    {clues.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              )}
              {!selectedId && team && !ended && (
                <button type="button" onClick={() => choose(ps)} disabled={!!busyId} className={`${btnPrimary} text-xs py-2`}>
                  {busyId === ps.id && <Loader2 className="w-4 h-4 animate-spin" />} Select for my team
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
const SubmissionCard = ({ hackathon, team, byName, now, onUpdated }) => {
  const existing = team?.submission;
  const [form, setForm] = useState({ proposedSolution: '', githubUrl: '', liveUrl: '' });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const win = submissionWindow(hackathon);
  void now; // re-render each second so the window opens/closes on time

  const startEdit = () => {
    setForm({
      proposedSolution: existing?.proposedSolution || '',
      githubUrl: existing?.githubUrl || '',
      liveUrl: existing?.liveUrl || ''
    });
    setError('');
    setEditing(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const solution = form.proposedSolution.trim();
    if (solution.length < 30) return setError('Describe your proposed solution in at least 30 characters.');
    if (solution.length > 500) return setError('Keep the proposed solution under 500 characters.');
    try {
      setBusy('Checking your GitHub repository…');
      const repo = await verifyGithubRepo(form.githubUrl);
      setBusy('Checking your deployed link…');
      const live = await verifyDeployedUrl(form.liveUrl);
      setBusy('Submitting…');
      onUpdated(await submitTeamSolution(team, { proposedSolution: solution, githubUrl: repo.url, githubVerified: repo.verified, liveUrl: live }, byName));
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={`${card} space-y-4`}>
      <div>
        <h3 className="text-base font-extrabold text-white flex items-center gap-2"><Send className="w-4 h-4 text-amber-400" /> Project Submission</h3>
        <p className="text-xs text-slate-400">Any team member can submit or update until the time ends.</p>
      </div>

      {!team?.problemStatementId && <p className="text-xs text-slate-400">Select a problem statement first.</p>}

      {existing && !editing && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
          <p className="font-bold text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Submitted{existing.submittedBy ? ` by ${existing.submittedBy}` : ''} · {new Date(existing.submittedAt).toLocaleString('en-IN')}
          </p>
          <p className="text-slate-200 whitespace-pre-line">{existing.proposedSolution}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a href={existing.githubUrl} target="_blank" rel="noreferrer" className="text-white hover:text-amber-300 inline-flex items-center gap-1 font-mono">
              <Github className="w-3.5 h-3.5" /> Repository {existing.githubVerified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
            </a>
            <a href={existing.liveUrl} target="_blank" rel="noreferrer" className="text-white hover:text-amber-300 inline-flex items-center gap-1 font-mono">
              <ExternalLink className="w-3.5 h-3.5" /> Deployed app
            </a>
          </div>
        </div>
      )}

      {team?.problemStatementId && !win.open && <p className="text-xs text-amber-300">{win.reason}</p>}

      {team?.problemStatementId && win.open && !editing && (
        <button type="button" onClick={startEdit} className={btnPrimary}>{existing ? 'Update submission' : 'Submit project'}</button>
      )}

      {editing && win.open && (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-xs text-slate-300">Problem statement: <strong className="text-white">{team.problemStatementTitle}</strong></p>
          <div>
            <label htmlFor="hk-sol" className="block text-xs font-bold text-slate-300 mb-1">Proposed Solution (short description)</label>
            <textarea id="hk-sol" rows={4} maxLength={500} className={input} value={form.proposedSolution} onChange={(e) => setForm({ ...form, proposedSolution: e.target.value })} />
            <p className="text-[10px] text-slate-500 text-right">{form.proposedSolution.trim().length}/500</p>
          </div>
          <div>
            <label htmlFor="hk-gh" className="block text-xs font-bold text-slate-300 mb-1">GitHub Repository URL (public)</label>
            <input id="hk-gh" className={`${input} font-mono`} value={form.githubUrl} onChange={(e) => setForm({ ...form, githubUrl: e.target.value })} inputMode="url" />
          </div>
          <div>
            <label htmlFor="hk-live" className="block text-xs font-bold text-slate-300 mb-1">Deployed URL</label>
            <input id="hk-live" className={`${input} font-mono`} value={form.liveUrl} onChange={(e) => setForm({ ...form, liveUrl: e.target.value })} inputMode="url" />
          </div>
          {error && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} disabled={!!busy} className="px-4 py-2.5 rounded-xl border border-white/15 text-sm text-slate-300 cursor-pointer">Cancel</button>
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
  const byName = participant?.name || (team ? `Team ${team.teamName}` : '');

  return (
    <div className="fixed inset-0 z-[120] bg-[#090A0F] text-slate-100 overflow-y-auto">
      <header className="sticky top-0 z-10 bg-[#090A0F]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-mono text-amber-400 font-bold">NEXARVA Hackathon Workspace</p>
            <h1 className="text-sm sm:text-base font-extrabold text-white truncate">{hackathon?.title || 'Sign in'}</h1>
          </div>
          <div className="flex items-center gap-2">
            {session && (
              <button type="button" onClick={logout} className="px-3 py-2 rounded-xl text-xs font-bold text-slate-300 bg-white/5 border border-white/10 hover:text-white cursor-pointer inline-flex items-center gap-1.5">
                <LogOut className="w-3.5 h-3.5" /> Logout
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-slate-300 bg-white/5 border border-white/10 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {!session && <LoginView initialCredentials={initialCredentials} onLoggedIn={setSession} />}

        {session && loading && !data && (
          <p className="text-sm text-slate-400 flex items-center justify-center gap-2 py-20"><Loader2 className="w-5 h-5 animate-spin" /> Loading your workspace…</p>
        )}

        {session && error && (
          <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-3 flex gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>
        )}

        {session && hackathon && (
          <>
            <p className="text-xs text-slate-400">
              Signed in as <strong className="text-white">{participant ? `${participant.name} (${participant.id})` : `Team ${team?.teamName || session.loginId}`}</strong>
            </p>

            <TimerBanner hackathon={hackathon} now={now} />

            {!team ? (
              <div className={`${card} text-center space-y-2`}>
                <Users className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-sm font-bold text-white">{isAdminFormed(hackathon) ? 'Teams are not formed yet' : 'Team not found'}</p>
                <p className="text-xs text-slate-400">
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
                  <StatementsCard hackathon={hackathon} team={team} byName={byName} now={now} onUpdated={onTeamUpdated} />
                  <SubmissionCard hackathon={hackathon} team={team} byName={byName} now={now} onUpdated={onTeamUpdated} />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
