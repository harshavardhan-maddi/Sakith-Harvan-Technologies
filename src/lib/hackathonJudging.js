// Hackathon judging: 100-point scoresheet per team, problem statement difficulty
// analysis, and the final ranking (ties go to the harder problem statement).

import { fetchHackathonRegistrationsFromSupabase } from './supabaseClient';
import { saveHackathonTeam } from './hackathonStore';

/* ------------------------------------------------------------------ */
/* Scoresheet (adds up to 100)                                         */
/* ------------------------------------------------------------------ */
export const SCORE_CRITERIA = [
  { id: 'solution', label: 'Problem understanding & solution', max: 20 },
  { id: 'technical', label: 'Technical implementation', max: 25 },
  { id: 'working', label: 'Working deployed app (tested)', max: 25 },
  { id: 'code', label: 'Code quality & repository', max: 15 },
  { id: 'presentation', label: 'UI / UX & presentation', max: 15 }
];
export const MAX_SCORE = SCORE_CRITERIA.reduce((s, c) => s + c.max, 0); // 100

export const clampScore = (value, max) => {
  if (value === '' || value === null || value === undefined) return '';
  const n = Math.round(Number(value) * 2) / 2; // half points allowed
  if (!Number.isFinite(n)) return '';
  return Math.min(max, Math.max(0, n));
};

export const scoreTotal = (scores = {}) =>
  SCORE_CRITERIA.reduce((sum, c) => sum + (Number(scores[c.id]) || 0), 0);

export const isFullyScored = (scores = {}) =>
  SCORE_CRITERIA.every((c) => scores[c.id] !== '' && scores[c.id] !== undefined && scores[c.id] !== null);

export const hasSubmission = (team) => !!(team?.submission?.liveUrl || team?.submission?.githubUrl);
export const isScored = (team) => Number.isFinite(team?.evaluation?.total);

/** Save the judge's scores on the team (reads the latest team first so nothing else is overwritten). */
export const saveTeamEvaluation = async (team, scores, remarks) => {
  if (!isFullyScored(scores)) throw new Error('Give points for every criterion before saving.');
  const clean = {};
  for (const c of SCORE_CRITERIA) clean[c.id] = clampScore(scores[c.id], c.max);
  const teams = await fetchHackathonRegistrationsFromSupabase(team.hackathonId);
  if (!teams) throw new Error('Could not reach the database. Please check your internet connection and try again.');
  const fresh = teams.find((t) => t.id === team.id);
  if (!fresh) throw new Error('This team no longer exists.');
  return saveHackathonTeam({
    ...fresh,
    evaluation: {
      scores: clean,
      total: scoreTotal(clean),
      remarks: (remarks || '').trim(),
      scoredAt: new Date().toISOString()
    }
  });
};

export const clearTeamEvaluation = async (team) => {
  const teams = await fetchHackathonRegistrationsFromSupabase(team.hackathonId);
  const fresh = teams?.find((t) => t.id === team.id);
  if (!fresh) throw new Error('Could not reach the database. Please try again.');
  const { evaluation, ...rest } = fresh;
  return saveHackathonTeam(rest);
};

/* ------------------------------------------------------------------ */
/* Problem statement difficulty                                        */
/* ------------------------------------------------------------------ */
// Each area found in the statement adds to the difficulty once.
const AREAS = [
  ['AI / machine learning', 12, /\b(ai|ml|llm|gpt|agent(s|ic)?|rag|machine learning|deep learning|neural|nlp|computer vision|model training|embedding|prediction|recommendation engine)\b/i],
  ['Real-time features', 9, /\b(real[- ]?time|live (tracking|updates?|feed)|websocket|streaming|instant(ly)? (sync|update))\b/i],
  ['Scale & distributed systems', 10, /\b(scal(e|able|ability)|distributed|microservices?|concurren(t|cy)|high[- ]availability|load balanc|queue|kafka|thousands? of|millions? of)\b/i],
  ['Security & authentication', 8, /\b(security|secure|encrypt(ion|ed)?|oauth|jwt|2fa|otp|authenticat(e|ion)|fraud|zero[- ]trust|access control)\b/i],
  ['Payments & third-party APIs', 6, /\b(payment|upi|razorpay|stripe|third[- ]party|external api|integrat(e|ion)|webhook)\b/i],
  ['Data & analytics', 7, /\b(analytics|dashboard|big data|data pipeline|etl|visuali[sz]ation|reporting|insights?)\b/i],
  ['Hardware / IoT', 10, /\b(iot|sensor|arduino|raspberry|hardware|embedded|bluetooth|gps)\b/i],
  ['Blockchain', 10, /\b(blockchain|smart contract|web3|ethereum|solidity|nft)\b/i],
  ['Offline & sync', 7, /\b(offline|sync(hroni[sz]ation)?|conflict resolution)\b/i],
  ['Multiple user roles', 6, /\b(role[- ]based|multi[- ]tenant|multiple roles|admin (panel|dashboard)|rbac)\b/i],
  ['Compliance & audit', 6, /\b(compliance|audit|gdpr|kyc|regulat(ory|ion)|hipaa)\b/i],
  ['Maps & location', 5, /\b(maps?|geolocation|location[- ]based|routing|geofenc)\b/i],
  ['Media processing', 6, /\b(video|audio|speech|voice|ocr|image processing|transcri(be|ption))\b/i]
];

const LEVELS = [
  [75, 'Expert'],
  [55, 'Hard'],
  [30, 'Medium'],
  [0, 'Easy']
];
export const DIFFICULTY_LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];
// Score range of each level; an admin-chosen level keeps the analysed score inside its range.
const LEVEL_RANGE = { Easy: [0, 29], Medium: [30, 54], Hard: [55, 74], Expert: [75, 100] };
const levelFor = (score) => LEVELS.find(([min]) => score >= min)[1];

/**
 * Reads the statement (summary, details, rules, evaluation criteria, clues) and rates how hard
 * it is to build, from 0 to 100, with the reasons. An admin-set level overrides the result.
 */
export const analyzeStatementDifficulty = (ps) => {
  if (!ps) return { score: 0, level: 'Easy', reasons: [], auto: true };
  const text = [ps.title, ps.track, ps.summary, ps.fullDetails, ps.rules, ps.evaluationCriteria].filter(Boolean).join('\n');
  const reasons = [];
  let score = 10;

  let areaPoints = 0;
  for (const [label, pts, re] of AREAS) {
    if (re.test(text)) {
      areaPoints += pts;
      reasons.push(label);
    }
  }
  score += Math.min(areaPoints, 50);

  // Number of separate requirements (list items and must/should sentences).
  const body = [ps.fullDetails, ps.rules, ps.evaluationCriteria].filter(Boolean).join('\n');
  const listItems = body.split(/\r?\n/).filter((l) => /^\s*([-*•]|\d+[.)])\s+\S/.test(l)).length;
  const mustLines = (body.match(/\b(must|should|required|shall|needs? to)\b/gi) || []).length;
  const requirements = Math.max(listItems, mustLines);
  if (requirements) {
    score += Math.min(requirements * 2, 16);
    reasons.push(`${requirements} requirement${requirements > 1 ? 's' : ''} to meet`);
  }

  // Measurable targets (response time, uptime, accuracy, user counts).
  const targets = (text.match(/\b\d+(\.\d+)?\s?(ms|seconds?|sec|%|percent|k\+? users|users|requests|rps|tps)\b|(<|under|within|below)\s?\d+/gi) || []).length;
  if (targets) {
    score += Math.min(targets * 3, 9);
    reasons.push('Measurable performance or accuracy targets');
  }

  const words = body.split(/\s+/).filter(Boolean).length;
  if (words > 250) {
    score += 6;
    reasons.push('Long, detailed brief');
  } else if (words > 120) {
    score += 3;
  }

  if (!ps.starterRepoUrl) {
    score += 4;
    reasons.push('No starter code, built from scratch');
  }
  if ((ps.clues || '').trim()) {
    score -= 3;
    reasons.push('Hints provided (slightly easier)');
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const auto = { score, level: levelFor(score), reasons, auto: true };
  const range = LEVEL_RANGE[ps.difficulty];
  if (range) {
    return { ...auto, level: ps.difficulty, score: Math.min(range[1], Math.max(range[0], score)), auto: false, analysedLevel: auto.level };
  }
  return auto;
};

/* ------------------------------------------------------------------ */
/* Ranking                                                             */
/* ------------------------------------------------------------------ */
const submittedAtMs = (t) => new Date(t.submission?.submittedAt || t.submittedAt || 8.64e15).getTime();

/**
 * Scored teams, best first: highest total, then the harder problem statement, then the
 * earlier submission. Each team gets `rank`, `difficulty` and `tieNote` (how a tie was decided).
 */
export const rankTeams = (hackathon, teams) => {
  const statements = hackathon?.problemStatements || [];
  const rows = teams.filter(isScored).map((team) => {
    const ps = statements.find((p) => p.id === team.problemStatementId);
    return { team, total: team.evaluation.total, difficulty: analyzeStatementDifficulty(ps), statement: ps || null };
  });

  rows.sort(
    (a, b) =>
      b.total - a.total ||
      b.difficulty.score - a.difficulty.score ||
      submittedAtMs(a.team) - submittedAtMs(b.team) ||
      (a.team.teamName || '').localeCompare(b.team.teamName || '')
  );

  return rows.map((row, i) => {
    const sameTotal = rows.filter((r) => r.total === row.total);
    let tieNote = '';
    if (sameTotal.length > 1) {
      const sameDifficulty = sameTotal.filter((r) => r.difficulty.score === row.difficulty.score);
      tieNote =
        sameDifficulty.length > 1
          ? `Tied on ${row.total} points and same difficulty: placed by earlier submission`
          : `Tied on ${row.total} points: placed by problem statement difficulty (${row.difficulty.level}, ${row.difficulty.score}/100)`;
    }
    return { ...row, rank: i + 1, tieNote };
  });
};
