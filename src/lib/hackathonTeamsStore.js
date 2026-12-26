// Hackathon teams engine: admin-registered participants, random team formation,
// participant logins, team actions (name / problem statement / submission), the
// admin-controlled countdown timer, and submission link verification.
//
// Participant passwords are generated and checked inside the database
// (supabase/hackathon_participants.sql); only bcrypt hashes are stored and the
// hash column is not readable with the public key.

import {
  supabase,
  fetchHackathonsFromSupabase,
  fetchHackathonRegistrationsFromSupabase,
  deleteHackathonRegistrationFromSupabase
} from './supabaseClient';
import { saveHackathon, saveHackathonTeam, generateTeamId } from './hackathonStore';

export const TEAM_FORMATION = { PARTICIPANTS: 'participants', ADMIN: 'admin' };
export const isAdminFormed = (hackathon) => hackathon?.teamFormation === TEAM_FORMATION.ADMIN;
export const memberRole = (m) => m?.role || (m?.isLeader ? 'Primary' : 'Member');

const CONNECTION_ERROR = 'Could not reach the database. Please check your internet connection and try again.';
const NOT_SET_UP = 'Participant logins are not set up in the database yet. Please contact the organiser.';
const isMissingTable = (error) => ['42P01', 'PGRST205', 'PGRST202', '42883'].includes(error?.code);

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */
export const normalizeMobile = (v) => (v || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
export const isValidMobile = (v) => /^[6-9]\d{9}$/.test(normalizeMobile(v));
export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((v || '').trim());

// Details asked from every participant (admin form, QR self-registration and squad members).
export const PARTICIPANT_FIELDS = [
  ['name', 'Full Name', 'text'],
  ['rollNumber', 'Roll Number', 'text'],
  ['branch', 'Branch', 'text'],
  ['section', 'Section', 'text'],
  ['email', 'Email', 'email'],
  ['mobile', 'Mobile Number', 'tel']
];

export const validateParticipant = (p) => {
  if (!(p.name || '').trim()) return 'Full name is required.';
  if (!(p.rollNumber || '').trim()) return 'Roll number is required.';
  if (!(p.branch || '').trim()) return 'Branch is required.';
  if (!(p.section || '').trim()) return 'Section is required.';
  if (!isValidEmail(p.email)) return 'Enter a valid email.';
  if (!isValidMobile(p.mobile)) return 'Enter a valid 10-digit mobile number.';
  return '';
};

// "Name, Roll Number, Branch, Section, Email, Mobile" per line (comma or tab separated).
export const parseParticipantLines = (text) =>
  (text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^name\s*[,\t]/i.test(line)) // skip a header row
    .map((line) => {
      const [name = '', rollNumber = '', branch = '', section = '', email = '', mobile = ''] = line.split(/\t|,/).map((x) => x.trim());
      return { name, rollNumber, branch, section, email, mobile };
    });

/* ------------------------------------------------------------------ */
/* Participants (admin side)                                           */
/* ------------------------------------------------------------------ */
const PARTICIPANT_COLUMNS = 'id, hackathon_id, name, email, mobile, college, roll_number, branch, section, team_id, role, created_at';
const PARTICIPANT_COLUMNS_V1 = 'id, hackathon_id, name, email, mobile, college, roll_number, team_id, role, created_at';
const isMissingColumn = (error) => error?.code === '42703' || /column .* does not exist/i.test(error?.message || '');

const rowToParticipant = (r) => ({
  id: r.id,
  hackathonId: r.hackathon_id,
  name: r.name,
  email: r.email || '',
  mobile: r.mobile || '',
  college: r.college || '',
  rollNumber: r.roll_number || '',
  branch: r.branch || '',
  section: r.section || '',
  teamId: r.team_id || null,
  role: r.role || '',
  createdAt: r.created_at
});

// Works before and after the branch/section columns migration.
const selectParticipants = async (build) => {
  let res = await build(supabase.from('hackathon_participants').select(PARTICIPANT_COLUMNS));
  if (res.error && isMissingColumn(res.error)) res = await build(supabase.from('hackathon_participants').select(PARTICIPANT_COLUMNS_V1));
  return res;
};

export const fetchParticipants = async (hackathonId) => {
  const { data, error } = await selectParticipants((q) => q.eq('hackathon_id', hackathonId).order('created_at', { ascending: true }));
  if (error) throw new Error(isMissingTable(error) ? NOT_SET_UP : CONNECTION_ERROR);
  return (data || []).map(rowToParticipant);
};

const participantError = (error) => {
  const msg = error?.message || '';
  if (msg.includes('DUPLICATE_PARTICIPANT')) return 'Already registered for this hackathon (same email or mobile).';
  if (msg.includes('HACKATHON_NOT_FOUND')) return 'This hackathon no longer exists.';
  if (msg.includes('REGISTRATION_CLOSED')) return 'Registrations for this hackathon are closed.';
  if (msg.includes('NOT_ADMIN_FORMED')) return 'This hackathon uses squad registration by team leaders.';
  if (msg.includes('NAME_REQUIRED')) return 'Name is required.';
  if (msg.includes('INVALID_DETAILS')) return 'Please check your roll number, branch, section, email and mobile.';
  if (isMissingTable(error)) return NOT_SET_UP;
  return CONNECTION_ERROR;
};

const participantArgs = (hackathonId, p) => ({
  p_hackathon_id: hackathonId,
  p_name: p.name.trim(),
  p_email: p.email.trim().toLowerCase(),
  p_mobile: normalizeMobile(p.mobile),
  p_college: (p.college || '').trim(),
  p_roll_number: (p.rollNumber || '').trim(),
  p_branch: (p.branch || '').trim(),
  p_section: (p.section || '').trim()
});

const credentialFrom = (data, p) => {
  const row = Array.isArray(data) ? data[0] : data;
  return { id: row.participant_id, password: row.participant_password, name: p.name.trim() };
};

/** Admin registers one participant. Returns { id, password } — the password is shown only now. */
export const addParticipant = async (hackathonId, p) => {
  const invalid = validateParticipant(p);
  if (invalid) throw new Error(invalid);
  let { data, error } = await supabase.rpc('hackathon_add_participant', participantArgs(hackathonId, p));
  if (error && ['PGRST202', '42883'].includes(error.code)) {
    // Database not yet migrated to branch/section: fall back to the original function.
    const { p_branch: _b, p_section: _s, ...v1 } = participantArgs(hackathonId, p);
    ({ data, error } = await supabase.rpc('hackathon_add_participant', v1));
  }
  if (error) throw new Error(participantError(error));
  return credentialFrom(data, p);
};

/** Public self-registration (QR code / "Register yourself"). Checks registration is open in the database. */
export const selfRegisterParticipant = async (hackathonId, p) => {
  const invalid = validateParticipant(p);
  if (invalid) throw new Error(invalid);
  const { data, error } = await supabase.rpc('hackathon_self_register', participantArgs(hackathonId, p));
  if (error) throw new Error(['PGRST202', '42883'].includes(error.code) ? 'Self-registration is not set up yet. Please contact the organiser.' : participantError(error));
  return credentialFrom(data, p);
};

/* ------------------------------------------------------------------ */
/* Registration window                                                 */
/* ------------------------------------------------------------------ */
export const isRegistrationOpen = (h, now = Date.now()) => {
  if (!h || h.status === 'completed' || h.registrationsClosed) return false;
  if (h.registrationDeadline && now > new Date(h.registrationDeadline).getTime()) return false;
  return true;
};

export const registrationLink = (hackathonId) => `${window.location.origin}/hackathons/register/${encodeURIComponent(hackathonId)}`;

export const resetParticipantPassword = async (participantId) => {
  const { data, error } = await supabase.rpc('hackathon_reset_participant_password', { p_id: participantId });
  if (error) throw new Error(participantError(error));
  return data;
};

export const deleteParticipant = async (participantId) => {
  const { error } = await supabase.from('hackathon_participants').delete().eq('id', participantId);
  if (error) throw new Error(CONNECTION_ERROR);
};

export const downloadCredentialsCSV = (rows, filename) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Login ID', 'Password', 'Name', 'Team'].map(esc).join(',')];
  rows.forEach((r) => lines.push([r.id, r.password, r.name, r.team || ''].map(esc).join(',')));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

/* ------------------------------------------------------------------ */
/* Random team formation                                               */
/* ------------------------------------------------------------------ */
const secureShuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    const j = r[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Split n people into teams whose sizes stay within min..max where possible.
export const planTeamSizes = (n, min, max) => {
  const lo = Math.max(1, Number(min) || 2);
  const hi = Math.max(lo, Number(max) || 4);
  if (n < lo) return [];
  let teams = Math.ceil(n / hi);
  if (Math.floor(n / teams) < lo) teams = Math.max(1, Math.floor(n / lo));
  const base = Math.floor(n / teams);
  const extra = n % teams;
  return Array.from({ length: teams }, (_, i) => base + (i < extra ? 1 : 0));
};

/**
 * Shuffle all participants into random teams. Replaces earlier admin-formed teams of this
 * hackathon (only allowed before the timer starts). The first member of each team is Primary.
 */
export const formRandomTeams = async (hackathon, participants, existingTeams = []) => {
  if (getTimerState(hackathon).status !== 'not_started') throw new Error('Teams cannot be re-formed after the hackathon has started.');
  const sizes = planTeamSizes(participants.length, hackathon.minTeamSize, hackathon.maxTeamSize);
  if (sizes.length === 0) throw new Error(`Register at least ${hackathon.minTeamSize || 2} participants to form a team.`);

  const shuffled = secureShuffle(participants);
  const usedIds = new Set();
  const now = new Date().toISOString();
  let cursor = 0;
  const teams = sizes.map((size, index) => {
    let id = generateTeamId();
    while (usedIds.has(id)) id = generateTeamId();
    usedIds.add(id);
    const group = shuffled.slice(cursor, cursor + size);
    cursor += size;
    return {
      id,
      hackathonId: hackathon.id,
      formation: TEAM_FORMATION.ADMIN,
      teamName: `Team ${String(index + 1).padStart(2, '0')}`,
      teamNameLocked: false,
      teamSize: group.length,
      password: '', // admin-formed teams sign in with individual participant logins only
      members: group.map((p, i) => ({
        participantId: p.id,
        name: p.name,
        email: p.email,
        mobile: p.mobile,
        college: p.college,
        rollNumber: p.rollNumber,
        branch: p.branch,
        section: p.section,
        role: i === 0 ? 'Primary' : 'Member',
        isLeader: i === 0
      })),
      problemStatementId: null,
      problemStatementTitle: 'Pending Selection',
      selectedStatementId: null,
      statementLocked: false,
      submission: null,
      entryFeePaid: true,
      paymentStatus: 'Admin Registered',
      registeredAt: now
    };
  });

  for (const old of existingTeams.filter((t) => t.formation === TEAM_FORMATION.ADMIN)) {
    await deleteHackathonRegistrationFromSupabase(old.id);
  }
  for (const team of teams) await saveHackathonTeam(team);
  for (const team of teams) {
    for (const m of team.members) {
      const { error } = await supabase
        .from('hackathon_participants')
        .update({ team_id: team.id, role: m.role, updated_at: now })
        .eq('id', m.participantId);
      if (error) throw new Error(CONNECTION_ERROR);
    }
  }
  await saveHackathon({ ...hackathon, teamsFormedAt: now });
  return teams;
};

/* ------------------------------------------------------------------ */
/* Server clock + countdown timer                                      */
/* ------------------------------------------------------------------ */
let clockOffsetMs = 0;
let clockPromise = null;

// Align with the server clock so every device shows the same countdown.
export const syncServerClock = () => {
  if (!clockPromise) {
    clockPromise = fetch(`${window.location.origin}/?clock=${Date.now()}`, { method: 'HEAD', cache: 'no-store' })
      .then((res) => {
        const date = res.headers.get('date');
        if (date) clockOffsetMs = new Date(date).getTime() + 500 - Date.now();
      })
      .catch(() => {});
  }
  return clockPromise;
};
export const serverNow = () => Date.now() + clockOffsetMs;

// The countdown runs from "Start hackathon" until the admin-set submission end time.
export const getTimerState = (h, now = serverNow()) => {
  if (!h?.timerStartedAt || !h?.timerEndsAt) {
    return { status: 'not_started', remainingMs: 0, durationMs: 0, plannedEnd: h?.submissionEndsAt || null };
  }
  const startedAt = new Date(h.timerStartedAt).getTime();
  const endsAt = new Date(h.timerEndsAt).getTime();
  const durationMs = Math.max(0, endsAt - startedAt);
  const remainingMs = endsAt - now;
  return remainingMs > 0
    ? { status: 'running', remainingMs, endsAt, durationMs }
    : { status: 'ended', remainingMs: 0, endsAt, durationMs };
};

export const formatCountdown = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((x) => String(x).padStart(2, '0')).join(':');
};

const usesTimer = (h) => !!(h?.submissionEndsAt || h?.timerStartedAt || Number(h?.durationMinutes) > 0);

export const submissionWindow = (h) => {
  if (h?.submissionsClosed) return { open: false, reason: 'Submissions are closed by the organiser.' };
  if (!usesTimer(h)) return { open: true, reason: '' };
  const t = getTimerState(h);
  if (t.status === 'not_started') return { open: false, reason: 'Submissions open when the organiser starts the hackathon.' };
  if (t.status === 'ended') return { open: false, reason: 'Time is up. Submissions are closed.' };
  return { open: true, reason: '' };
};

/** Admin sets (or moves) the submission end time. If the hackathon is running, the countdown moves too. */
export const setSubmissionEndTime = async (h, value) => {
  const end = new Date(value);
  if (Number.isNaN(end.getTime())) throw new Error('Choose a valid end date and time.');
  await syncServerClock();
  if (end.getTime() <= serverNow()) throw new Error('The end time must be in the future.');
  const iso = end.toISOString();
  return saveHackathon({ ...h, submissionEndsAt: iso, ...(h.timerStartedAt ? { timerEndsAt: iso } : {}) });
};

/** "Start hackathon": participants of this hackathon see the countdown to the end time. */
export const startHackathonTimer = async (h) => {
  if (!h.submissionEndsAt) throw new Error('Set the submission end time first.');
  await syncServerClock();
  const start = serverNow();
  if (new Date(h.submissionEndsAt).getTime() <= start) throw new Error('The end time has already passed. Set a new end time first.');
  return saveHackathon({
    ...h,
    timerStartedAt: new Date(start).toISOString(),
    timerEndsAt: h.submissionEndsAt,
    submissionsClosed: false
  });
};

export const extendHackathonTimer = async (h, minutes) => {
  if (!h.timerEndsAt) throw new Error('The hackathon has not started.');
  await syncServerClock();
  const iso = new Date(Math.max(new Date(h.timerEndsAt).getTime(), serverNow()) + minutes * 60000).toISOString();
  return saveHackathon({ ...h, timerEndsAt: iso, submissionEndsAt: iso });
};

export const endHackathonTimerNow = async (h) => {
  await syncServerClock();
  const iso = new Date(serverNow()).toISOString();
  return saveHackathon({ ...h, timerEndsAt: iso, submissionEndsAt: iso });
};

export const resetHackathonTimer = (h) => saveHackathon({ ...h, timerStartedAt: null, timerEndsAt: null });

/* ------------------------------------------------------------------ */
/* Admin switches                                                      */
/* ------------------------------------------------------------------ */
export const setRegistrationsClosed = (h, closed) => saveHackathon({ ...h, registrationsClosed: !!closed });
export const setStatementsReleased = (h, released) => saveHackathon({ ...h, statementsReleased: !!released });

/* ------------------------------------------------------------------ */
/* Login & workspace data                                              */
/* ------------------------------------------------------------------ */
const SESSION_KEY = 'sh_hackathon_session';

export const getSavedHackathonSession = () => {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
};
const saveSession = (s) => localStorage.setItem(SESSION_KEY, JSON.stringify(s));
export const clearHackathonSession = () => localStorage.removeItem(SESSION_KEY);

/**
 * Sign in with a Participant ID (admin-formed teams) or a Team ID (self-registered teams).
 * Returns the session: { loginId, participantId, teamId, hackathonId }.
 */
export const loginToHackathon = async (loginId, password) => {
  const id = (loginId || '').trim().toUpperCase();
  const pass = (password || '').trim();
  if (!id || !pass) throw new Error('Enter your login ID and password.');

  let session;
  if (id.startsWith('SHTP')) {
    const { data, error } = await supabase.rpc('hackathon_participant_login', { p_id: id, p_password: pass });
    if (error) throw new Error(isMissingTable(error) ? NOT_SET_UP : CONNECTION_ERROR);
    if (!data) throw new Error('Wrong login ID or password.');
    session = { loginId: id, participantId: data.id, teamId: data.teamId || null, hackathonId: data.hackathonId };
  } else {
    const { data, error } = await supabase
      .from('hackathon_registrations')
      .select('id, hackathon_id, password')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(CONNECTION_ERROR);
    if (!data || !data.password || data.password.toUpperCase() !== pass.toUpperCase()) throw new Error('Wrong login ID or password.');
    session = { loginId: id, participantId: null, teamId: data.id, hackathonId: data.hackathon_id };
  }
  saveSession(session);
  return session;
};

/** Loads the latest hackathon, team and participant for a session (fresh from the database). */
export const loadWorkspace = async (session) => {
  const [hackathons, teams] = await Promise.all([
    fetchHackathonsFromSupabase(),
    fetchHackathonRegistrationsFromSupabase(session.hackathonId)
  ]);
  if (!hackathons || !teams) throw new Error(CONNECTION_ERROR);
  const hackathon = hackathons.find((h) => h.id === session.hackathonId) || null;
  if (!hackathon) throw new Error('This hackathon is no longer available.');

  let participant = null;
  let teamId = session.teamId;
  if (session.participantId) {
    const { data, error } = await selectParticipants((q) => q.eq('id', session.participantId).maybeSingle());
    if (error) throw new Error(CONNECTION_ERROR);
    if (!data) throw new Error('Your participant login was removed by the organiser.');
    participant = rowToParticipant(data);
    teamId = participant.teamId;
    if (teamId !== session.teamId) saveSession({ ...session, teamId });
  }
  const team = teamId ? teams.find((t) => t.id === teamId) || null : null;
  return { hackathon, team, participant };
};

/** Live updates for a workspace: Realtime + refresh on focus + 10s fallback poll. */
export const watchHackathonWorkspace = (hackathonId, onChange) => {
  let timer = null;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 250);
  };
  const channel = supabase
    .channel(`hackathon_ws_${hackathonId}_${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hackathons', filter: `id=eq.${hackathonId}` }, fire)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hackathon_registrations', filter: `hackathon_id=eq.${hackathonId}` }, fire)
    .subscribe();
  const onVisible = () => document.visibilityState === 'visible' && fire();
  document.addEventListener('visibilitychange', onVisible);
  const poll = setInterval(() => document.visibilityState === 'visible' && fire(), 10000);
  return () => {
    clearTimeout(timer);
    clearInterval(poll);
    document.removeEventListener('visibilitychange', onVisible);
    supabase.removeChannel(channel);
  };
};

/* ------------------------------------------------------------------ */
/* Team actions (any member; the change shows for the whole team)       */
/* ------------------------------------------------------------------ */
const loadFresh = async (team) => {
  const [hackathons, teams] = await Promise.all([
    fetchHackathonsFromSupabase(),
    fetchHackathonRegistrationsFromSupabase(team.hackathonId)
  ]);
  if (!hackathons || !teams) throw new Error(CONNECTION_ERROR);
  const fresh = teams.find((t) => t.id === team.id);
  if (!fresh) throw new Error('Your team was not found. It may have been re-formed by the organiser.');
  return { fresh, hackathon: hackathons.find((h) => h.id === team.hackathonId) };
};

export const canRenameTeam = (team) => team?.formation === TEAM_FORMATION.ADMIN && !team?.teamNameLocked;

export const setTeamName = async (team, name, byName) => {
  const clean = (name || '').trim().replace(/\s+/g, ' ');
  if (clean.length < 2 || clean.length > 40) throw new Error('Team name must be 2 to 40 characters.');
  const { fresh } = await loadFresh(team);
  if (!canRenameTeam(fresh)) throw new Error(`Team name is already set to "${fresh.teamName}"${fresh.teamNameSetBy ? ` by ${fresh.teamNameSetBy}` : ''}.`);
  return saveHackathonTeam({ ...fresh, teamName: clean, teamNameLocked: true, teamNameSetBy: byName || '', teamNameSetAt: new Date().toISOString() });
};

export const selectTeamStatement = async (team, statementId, byName) => {
  const { fresh, hackathon } = await loadFresh(team);
  if (fresh.problemStatementId) throw new Error(`Your team already locked "${fresh.problemStatementTitle}".`);
  if (!hackathon?.statementsReleased) throw new Error('Problem statements have not been released yet.');
  if (getTimerState(hackathon).status === 'ended') throw new Error('Time is up. Problem statements can no longer be selected.');
  const ps = (hackathon?.problemStatements || []).find((p) => p.id === statementId);
  if (!ps) throw new Error('This problem statement is no longer available.');
  const now = new Date().toISOString();
  return saveHackathonTeam({
    ...fresh,
    problemStatementId: ps.id,
    problemStatementTitle: ps.title,
    selectedStatementId: ps.id,
    statementLocked: true,
    statementLockedAt: now,
    statementSelectedBy: byName || ''
  });
};

export const submitTeamSolution = async (team, { proposedSolution, description, testCredentials, repoUrl, repoHost, githubVerified, liveUrl }, byName) => {
  const { fresh, hackathon } = await loadFresh(team);
  const win = submissionWindow(hackathon);
  if (!win.open) throw new Error(win.reason);
  if (!fresh.problemStatementId) throw new Error('Select a problem statement first.');
  const now = new Date().toISOString();
  return saveHackathonTeam({
    ...fresh,
    submission: {
      problemStatementId: fresh.problemStatementId,
      problemStatementTitle: fresh.problemStatementTitle,
      proposedSolution: proposedSolution.trim(),
      description: description.trim(),
      testCredentials: {
        login: (testCredentials?.login || '').trim(),
        password: (testCredentials?.password || '').trim(),
        notes: (testCredentials?.notes || '').trim()
      },
      githubUrl: repoUrl, // kept as githubUrl so existing admin views and exports keep working
      repoHost: repoHost || '',
      githubVerified: !!githubVerified,
      liveUrl,
      submittedBy: byName || '',
      submittedAt: now
    },
    submittedAt: now
  });
};

/* ------------------------------------------------------------------ */
/* Submission link checks                                              */
/* ------------------------------------------------------------------ */
const GITHUB_REPO_RE = /^https:\/\/(?:www\.)?github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:\/(?:tree|blob)\/\S*)?\/?$/;

/**
 * Accepts only a real GitHub repository link and checks with the GitHub API that it exists
 * and is public. If GitHub's rate limit blocks the check, the link is accepted as unverified.
 */
export const verifyGithubRepo = async (input) => {
  const m = (input || '').trim().match(GITHUB_REPO_RE);
  if (!m) throw new Error('Enter your GitHub repository link, like https://github.com/your-name/your-repo');
  const [, owner, repo] = m;
  const fallback = { url: `https://github.com/${owner}/${repo}`, verified: false };
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers: { Accept: 'application/vnd.github+json' } });
  } catch {
    return fallback;
  }
  if (res.status === 404) throw new Error('This GitHub repository was not found or is private. Make it public and try again.');
  if (!res.ok) return fallback; // rate limited — format is valid, admin sees it as unverified
  const data = await res.json();
  if (data.private) throw new Error('This GitHub repository is private. Make it public and try again.');
  return { url: data.html_url || fallback.url, verified: true };
};

/** Accepts only a public https link that can be reached from the browser. */
export const verifyDeployedUrl = async (input) => {
  let u;
  try {
    u = new URL((input || '').trim());
  } catch {
    throw new Error('Enter the deployed link, starting with https://');
  }
  if (u.protocol !== 'https:') throw new Error('The deployed link must start with https://');
  const host = u.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    host.startsWith('[') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    !host.includes('.')
  ) {
    throw new Error('Use a public deployed link (not localhost or an IP address).');
  }
  if (host === 'github.com' || host === 'www.github.com') throw new Error('Enter your deployed app link here, not the GitHub repository.');
  try {
    await fetch(u.href, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(10000) });
  } catch {
    throw new Error('Could not open this link. Make sure the app is deployed and publicly reachable.');
  }
  return u.href;
};

/**
 * Source code link: GitHub links must be a real, public repository (checked with the GitHub API).
 * Other hosts (GitLab, Bitbucket, ...) must be a public https link that can be reached.
 */
export const verifyRepoUrl = async (input) => {
  let u;
  try {
    u = new URL((input || '').trim());
  } catch {
    throw new Error('Enter your source code repository link, starting with https://');
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'github.com') {
    const repo = await verifyGithubRepo(u.href);
    return { url: repo.url, host: 'GitHub', verified: repo.verified };
  }
  const url = await verifyDeployedUrl(u.href).catch((err) => {
    throw new Error(err.message.replace('deployed link', 'repository link').replace('deployed app link', 'repository link'));
  });
  const name = host.split('.').slice(-2, -1)[0] || host;
  return { url, host: name.charAt(0).toUpperCase() + name.slice(1), verified: false };
};
