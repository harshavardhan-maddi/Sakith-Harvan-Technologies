import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Github, Copy, Check, Loader2, Save, Search, KeyRound, Users, Gauge, Trophy, RotateCcw } from 'lucide-react';
import {
  SCORE_CRITERIA,
  MAX_SCORE,
  DIFFICULTY_LEVELS,
  clampScore,
  isFullyScored,
  hasSubmission,
  isScored,
  saveTeamEvaluation,
  clearTeamEvaluation,
  analyzeStatementDifficulty,
  rankTeams
} from '../../lib/hackathonJudging';
import { saveHackathon } from '../../lib/hackathonStore';
import { memberRole } from '../../lib/hackathonTeamsStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

const LEVEL_TONE = {
  Easy: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Medium: 'bg-sky-50 text-sky-800 border-sky-200',
  Hard: 'bg-amber-50 text-amber-900 border-amber-300',
  Expert: 'bg-rose-50 text-rose-800 border-rose-200'
};

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-');

export const DifficultyBadge = ({ difficulty }) =>
  difficulty ? (
    <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${LEVEL_TONE[difficulty.level]}`}>
      <Gauge className="w-3 h-3" />
      {difficulty.level} · {difficulty.score}/100
    </span>
  ) : null;

const CopyButton = ({ value, label }) => {
  const [done, setDone] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      title={`Copy ${label}`}
      onClick={() => {
        navigator.clipboard?.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className="p-1 rounded text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
    >
      {done ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* One team: what they submitted + the 100-point scoresheet             */
/* ------------------------------------------------------------------ */
const TeamScoreCard = ({ team, difficulty, rank }) => {
  const sub = team.submission || {};
  const creds = sub.testCredentials || {};
  const saved = team.evaluation;
  const [scores, setScores] = useState(() => saved?.scores || {});
  const [remarks, setRemarks] = useState(() => saved?.remarks || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setScores(saved?.scores || {});
    setRemarks(saved?.remarks || '');
  }, [saved?.scoredAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = SCORE_CRITERIA.reduce((sum, c) => sum + (Number(clampScore(scores[c.id], c.max)) || 0), 0);
  const norm = (o) => JSON.stringify(SCORE_CRITERIA.map((c) => clampScore(o?.[c.id], c.max)));
  const dirty = norm(scores) !== norm(saved?.scores) || remarks !== (saved?.remarks || '');

  const save = async () => {
    if (!isFullyScored(scores)) {
      notify('Give points for every criterion before saving.', { title: 'Scores incomplete' });
      return;
    }
    setBusy(true);
    try {
      await saveTeamEvaluation(team, scores, remarks);
    } catch (err) {
      notify(err.message, { title: 'Not saved' });
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (!(await confirmAction(`Remove the scores of Team ${team.teamName}?`, { confirmLabel: 'Remove', danger: true }))) return;
    setBusy(true);
    try {
      await clearTeamEvaluation(team);
    } catch (err) {
      notify(err.message, { title: 'Not removed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
      <header className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{team.id}</span>
            <h5 className="text-sm font-bold text-slate-900">Team {team.teamName}</h5>
            {rank && <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-600 text-white">Rank #{rank}</span>}
          </div>
          <p className="text-xs text-slate-600 mt-1">
            <span className="font-semibold text-slate-800">{team.problemStatementId}</span> · {team.problemStatementTitle}
          </p>
          <div className="mt-1.5"><DifficultyBadge difficulty={difficulty} /></div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <div className="text-2xl font-extrabold text-slate-900 leading-none">
            {saved ? saved.total : '–'}<span className="text-sm font-bold text-slate-400"> / {MAX_SCORE}</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">{saved ? `Scored ${fmt(saved.scoredAt)}` : 'Not scored yet'}</p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Submission */}
        <div className="p-5 space-y-4 lg:border-r border-slate-100 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {sub.liveUrl ? (
              <a href={sub.liveUrl} target="_blank" rel="noreferrer" className="p-3 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-50 block">
                <span className="flex items-center gap-1.5 font-bold text-blue-800"><ExternalLink className="w-3.5 h-3.5" /> Deployed app</span>
                <span className="block font-mono text-[11px] text-blue-700 truncate mt-0.5">{sub.liveUrl}</span>
              </a>
            ) : (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-500">No deployed link</div>
            )}
            {sub.githubUrl ? (
              <a href={sub.githubUrl} target="_blank" rel="noreferrer" className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 block">
                <span className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Github className="w-3.5 h-3.5" /> {sub.repoHost && sub.repoHost !== 'GitHub' ? `Repository (${sub.repoHost})` : 'GitHub repository'}
                </span>
                <span className="block font-mono text-[11px] text-slate-600 truncate mt-0.5">{sub.githubUrl}</span>
                <span className={`block text-[10px] font-bold mt-1 ${sub.githubVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {sub.githubVerified ? 'Verified public' : 'Not verified: open it to check it is public'}
                </span>
              </a>
            ) : (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-500">No repository link</div>
            )}
          </div>

          <div className="p-3 rounded-xl border border-slate-200">
            <p className="flex items-center gap-1.5 font-bold text-slate-800 mb-1.5"><KeyRound className="w-3.5 h-3.5" /> Test login for the app</p>
            {creds.login || creds.password ? (
              <dl className="grid grid-cols-[80px_1fr] gap-y-1 items-center font-mono text-[12px]">
                <dt className="font-sans text-slate-500">Login / ID</dt>
                <dd className="flex items-center gap-1 text-slate-900 break-all">{creds.login || '-'} <CopyButton value={creds.login} label="login" /></dd>
                <dt className="font-sans text-slate-500">Password</dt>
                <dd className="flex items-center gap-1 text-slate-900 break-all">{creds.password || '-'} <CopyButton value={creds.password} label="password" /></dd>
              </dl>
            ) : (
              <p className="text-slate-600">No login needed</p>
            )}
            {creds.notes && <p className="text-slate-600 mt-1.5 whitespace-pre-line">{creds.notes}</p>}
          </div>

          {sub.proposedSolution && (
            <div>
              <p className="font-bold text-slate-800">Proposed solution</p>
              <p className="text-slate-700 mt-0.5 whitespace-pre-line">{sub.proposedSolution}</p>
            </div>
          )}
          {sub.description && (
            <div>
              <p className="font-bold text-slate-800">Description</p>
              <p className="text-slate-700 mt-0.5 whitespace-pre-line">{sub.description}</p>
            </div>
          )}
          {sub.workingNotes && (
            <div>
              <p className="font-bold text-slate-800">Working notes</p>
              <p className="text-slate-700 mt-0.5 whitespace-pre-line">{sub.workingNotes}</p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 text-slate-600 space-y-0.5">
            <p className="flex items-center gap-1.5 font-bold text-slate-800"><Users className="w-3.5 h-3.5" /> Members</p>
            {(team.members || []).map((m, i) => (
              <p key={i}>{m.name} · {memberRole(m)}{m.rollNumber ? ` · ${m.rollNumber}` : ''}{m.mobile ? ` · ${m.mobile}` : ''}</p>
            ))}
            <p className="text-[11px] text-slate-500 pt-1">Submitted {fmt(sub.submittedAt)}{sub.submittedBy ? ` by ${sub.submittedBy}` : ''}</p>
          </div>
        </div>

        {/* Scoresheet */}
        <div className="p-5 bg-slate-50/60 space-y-3">
          <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">Points (total {MAX_SCORE})</p>
          {SCORE_CRITERIA.map((c) => (
            <label key={c.id} className="flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-700 font-medium">{c.label}</span>
              <span className="flex items-center gap-1.5 shrink-0">
                <input
                  type="number"
                  min="0"
                  max={c.max}
                  step="0.5"
                  inputMode="decimal"
                  value={scores[c.id] ?? ''}
                  onChange={(e) => setScores((s) => ({ ...s, [c.id]: e.target.value }))}
                  onBlur={(e) => setScores((s) => ({ ...s, [c.id]: clampScore(e.target.value, c.max) }))}
                  aria-label={`${c.label} out of ${c.max}`}
                  className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 text-sm font-bold text-right text-slate-900 focus:outline-none focus:border-blue-500"
                />
                <span className="w-8 text-slate-500 font-semibold">/ {c.max}</span>
              </span>
            </label>
          ))}
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm">
            <span className="font-bold text-slate-900">Total</span>
            <span className="font-extrabold text-slate-900">{total} / {MAX_SCORE}</span>
          </div>
          <textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
            placeholder="Judge remarks (optional)"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-blue-500"
          />
          <div className="flex items-center justify-end gap-2">
            {saved && (
              <button type="button" onClick={clear} disabled={busy} className="px-3 py-2 rounded-lg text-xs font-bold text-slate-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer inline-flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" /> Clear
              </button>
            )}
            <button
              type="button"
              onClick={save}
              disabled={busy || !dirty}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {saved ? (dirty ? 'Update scores' : 'Saved') : 'Save scores'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

/* ------------------------------------------------------------------ */
/* Judging tab                                                          */
/* ------------------------------------------------------------------ */
export const AdminHackathonJudging = ({ hackathon, teams }) => {
  const [filter, setFilter] = useState('pending');
  const [query, setQuery] = useState('');
  const [savingPs, setSavingPs] = useState('');

  const statements = hackathon.problemStatements || [];
  const difficultyOf = useMemo(() => {
    const map = {};
    for (const ps of statements) map[ps.id] = analyzeStatementDifficulty(ps);
    return map;
  }, [statements]);

  const submitted = teams.filter(hasSubmission);
  const notSubmitted = teams.length - submitted.length;
  const ranking = useMemo(() => rankTeams(hackathon, submitted), [hackathon, submitted]);
  const rankOf = Object.fromEntries(ranking.map((r) => [r.team.id, r.rank]));
  const scoredCount = submitted.filter(isScored).length;

  const shown = submitted
    .filter((t) => (filter === 'pending' ? !isScored(t) : filter === 'scored' ? isScored(t) : true))
    .filter((t) => {
      const q = query.trim().toLowerCase();
      return !q || [t.id, t.teamName, t.problemStatementId, t.problemStatementTitle].some((v) => (v || '').toLowerCase().includes(q));
    })
    .sort((a, b) => (rankOf[a.id] || 1e9) - (rankOf[b.id] || 1e9) || (a.teamName || '').localeCompare(b.teamName || ''));

  const setLevel = async (ps, level) => {
    setSavingPs(ps.id);
    try {
      await saveHackathon({
        ...hackathon,
        problemStatements: statements.map((p) => (p.id === ps.id ? { ...p, difficulty: level || undefined } : p))
      });
    } catch (err) {
      notify(err.message || 'Could not save. Please try again.', { title: 'Not saved' });
    } finally {
      setSavingPs('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-base font-bold text-slate-900">Judging &amp; Scores</h4>
        <p className="text-xs text-slate-500">
          Open each team's app and repository, sign in with their test login, and give points out of {MAX_SCORE}. The top three totals become 1st, 2nd and 3rd place.
          If teams have the same total, the team with the harder problem statement is placed higher.
        </p>
      </div>

      {/* Leaderboard */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Trophy className="w-4 h-4 text-amber-600" /> Leaderboard</h5>
          <span className="text-xs text-slate-600">
            {scoredCount} of {submitted.length} submissions scored{notSubmitted > 0 ? ` · ${notSubmitted} team${notSubmitted > 1 ? 's' : ''} did not submit` : ''}
          </span>
        </div>
        {ranking.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-600">No team has been scored yet. Scores you save below appear here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500 bg-slate-50">
                <tr>
                  <th className="px-5 py-2 font-semibold">Rank</th>
                  <th className="px-3 py-2 font-semibold">Team</th>
                  <th className="px-3 py-2 font-semibold">Problem statement</th>
                  <th className="px-3 py-2 font-semibold">Difficulty</th>
                  <th className="px-5 py-2 font-semibold text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((r) => (
                  <tr key={r.team.id} className={`border-t border-slate-100 ${r.rank <= 3 ? 'bg-amber-50/40' : ''}`}>
                    <td className="px-5 py-2.5 font-extrabold text-slate-900">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : ''} #{r.rank}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-bold text-slate-900">{r.team.teamName}</span>
                      {r.tieNote && <span className="block text-[11px] text-amber-800 mt-0.5">{r.tieNote}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{r.team.problemStatementId} · {r.team.problemStatementTitle}</td>
                    <td className="px-3 py-2.5"><DifficultyBadge difficulty={r.difficulty} /></td>
                    <td className="px-5 py-2.5 text-right font-extrabold text-slate-900 text-sm">{r.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Problem statement difficulty */}
      {statements.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h5 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Gauge className="w-4 h-4 text-blue-600" /> Problem statement difficulty (used to break ties)</h5>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Worked out from each statement's details, rules and evaluation criteria. Change the level if you judge it differently.
            </p>
          </div>
          <ul className="divide-y divide-slate-100">
            {statements.map((ps) => {
              const d = difficultyOf[ps.id];
              return (
                <li key={ps.id} className="px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{ps.id} · {ps.title}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {d.reasons.length ? d.reasons.join(' · ') : 'Simple brief with few requirements'}
                      {!d.auto && <span className="text-blue-700"> · set by admin (analysis said {d.analysedLevel})</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <DifficultyBadge difficulty={d} />
                    <select
                      value={ps.difficulty || ''}
                      disabled={savingPs === ps.id}
                      onChange={(e) => setLevel(ps, e.target.value)}
                      aria-label={`Difficulty of ${ps.id}`}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
                    >
                      <option value="">Auto ({d.auto ? d.level : d.analysedLevel})</option>
                      {DIFFICULTY_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                    {savingPs === ps.id && <Loader2 className="w-4 h-4 animate-spin text-slate-500" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Submissions */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 self-start">
            {[
              ['pending', `To score (${submitted.length - scoredCount})`],
              ['scored', `Scored (${scoredCount})`],
              ['all', `All submissions (${submitted.length})`]
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${filter === id ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team or statement"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-blue-500"
            />
          </label>
        </div>

        {shown.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-600">
            {submitted.length === 0
              ? 'No team has submitted yet. Submissions appear here as soon as teams send them.'
              : filter === 'pending'
                ? 'All submissions are scored. Go to Winners to publish the results.'
                : 'No submissions match.'}
          </div>
        ) : (
          shown.map((team) => (
            <TeamScoreCard key={team.id} team={team} difficulty={difficultyOf[team.problemStatementId]} rank={rankOf[team.id]} />
          ))
        )}
      </section>
    </div>
  );
};
