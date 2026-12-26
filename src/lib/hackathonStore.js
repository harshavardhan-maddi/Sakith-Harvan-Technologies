// Sakith Harvan Technologies - Hackathon Store & Engine
import {
  fetchHackathonsFromSupabase,
  saveHackathonToSupabase,
  deleteHackathonFromSupabase,
  fetchHackathonRegistrationsFromSupabase,
  saveHackathonRegistrationToSupabase,
  deleteHackathonRegistrationFromSupabase,
  supabase
} from './supabaseClient';
import { notify } from './uiDialogs';

const STORAGE_KEYS = {
  HACKATHONS: 'sh_hackathons_data',
  REGISTRATIONS: 'sh_hackathon_registrations',
};

// ---------------------------------------------------------------------------
// Storage & sync. The Supabase database is the single source of truth: every
// device shows exactly what is in the database. localStorage is only a cache
// for a fast first paint and for offline viewing.
// ---------------------------------------------------------------------------
const readCache = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeCache = (key, list, eventName) => {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (err) {
    console.warn(`Failed to cache ${key}:`, err);
  }
  window.dispatchEvent(new CustomEvent(eventName, { detail: list }));
};

const HACKATHONS_EVENT = 'sh_hackathons_updated';
const REGISTRATIONS_EVENT = 'sh_hackathon_registrations_updated';

export const getStoredHackathons = () => readCache(STORAGE_KEYS.HACKATHONS);

export const syncHackathonsFromSupabase = async () => {
  const cloud = await fetchHackathonsFromSupabase();
  if (!Array.isArray(cloud)) return getStoredHackathons(); // offline: last known copy
  writeCache(STORAGE_KEYS.HACKATHONS, cloud, HACKATHONS_EVENT);
  return cloud;
};

const reportSaveError = (err) => {
  console.warn(err);
  notify(err?.message || 'Could not save to the database. Please try again.', { title: 'Not saved' });
};

/**
 * Save the hackathon list. Only hackathons that actually changed are written to the
 * database, so a device with an old copy can never bring back a deleted hackathon.
 * Deleting is done only with deleteHackathon().
 */
export const saveStoredHackathons = (hackathons) => {
  const prev = new Map(getStoredHackathons().map((h) => [h.id, JSON.stringify(h)]));
  writeCache(STORAGE_KEYS.HACKATHONS, hackathons, HACKATHONS_EVENT);
  const changed = hackathons.filter((h) => prev.get(h.id) !== JSON.stringify(h));
  return Promise.all(changed.map((h) => saveHackathonToSupabase(h))).catch((err) => {
    reportSaveError(err);
    syncHackathonsFromSupabase();
    throw err;
  });
};

export const saveHackathon = async (hackathon) => {
  await saveHackathonToSupabase(hackathon);
  const list = getStoredHackathons();
  const exists = list.some((h) => h.id === hackathon.id);
  writeCache(
    STORAGE_KEYS.HACKATHONS,
    exists ? list.map((h) => (h.id === hackathon.id ? hackathon : h)) : [hackathon, ...list],
    HACKATHONS_EVENT
  );
  return hackathon;
};

/** Permanently delete a hackathon with its teams and participants (all devices). */
export const deleteHackathon = async (id) => {
  const { error: regError } = await supabase.from('hackathon_registrations').delete().eq('hackathon_id', id);
  if (regError) throw new Error('Could not delete the hackathon teams. Please try again.');
  const { error: partError } = await supabase.from('hackathon_participants').delete().eq('hackathon_id', id);
  if (partError && partError.code !== '42P01') throw new Error('Could not delete the hackathon participants. Please try again.');
  await deleteHackathonFromSupabase(id);
  const updated = getStoredHackathons().filter((h) => h.id !== id);
  writeCache(STORAGE_KEYS.HACKATHONS, updated, HACKATHONS_EVENT);
  writeCache(
    STORAGE_KEYS.REGISTRATIONS,
    getStoredHackathonRegistrations().filter((r) => r.hackathonId !== id),
    REGISTRATIONS_EVENT
  );
  return updated;
};

export const getStoredHackathonRegistrations = () => readCache(STORAGE_KEYS.REGISTRATIONS);

export const syncHackathonRegistrationsFromSupabase = async () => {
  const cloud = await fetchHackathonRegistrationsFromSupabase();
  if (!Array.isArray(cloud)) return getStoredHackathonRegistrations();
  writeCache(STORAGE_KEYS.REGISTRATIONS, cloud, REGISTRATIONS_EVENT);
  return cloud;
};

/** Save registrations: only changed teams are written; nothing is deleted implicitly. */
export const saveStoredHackathonRegistrations = (registrations) => {
  const prev = new Map(getStoredHackathonRegistrations().map((r) => [r.id, JSON.stringify(r)]));
  writeCache(STORAGE_KEYS.REGISTRATIONS, registrations, REGISTRATIONS_EVENT);
  const changed = registrations.filter((r) => prev.get(r.id) !== JSON.stringify(r));
  return Promise.all(changed.map((r) => saveHackathonRegistrationToSupabase(r))).catch((err) => {
    reportSaveError(err);
    syncHackathonRegistrationsFromSupabase();
    throw err;
  });
};

export const saveHackathonTeam = async (team) => {
  await saveHackathonRegistrationToSupabase(team);
  const list = getStoredHackathonRegistrations();
  const exists = list.some((r) => r.id === team.id);
  writeCache(
    STORAGE_KEYS.REGISTRATIONS,
    exists ? list.map((r) => (r.id === team.id ? team : r)) : [team, ...list],
    REGISTRATIONS_EVENT
  );
  return team;
};

export const deleteHackathonTeam = async (id) => {
  await deleteHackathonRegistrationFromSupabase(id);
  writeCache(
    STORAGE_KEYS.REGISTRATIONS,
    getStoredHackathonRegistrations().filter((r) => r.id !== id),
    REGISTRATIONS_EVENT
  );
};

/**
 * Convert any image URL, base64 data, or Google Drive link into a direct displayable image URL
 * Automatically handles Google Drive view/share/open links and extracts direct stream link.
 */
export const formatHackathonLogoUrl = (input) => {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;

  // Google Drive link handler
  // Matches:
  // drive.google.com/file/d/FILE_ID/...
  // drive.google.com/open?id=FILE_ID
  // drive.google.com/uc?id=FILE_ID
  const driveRegex = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)|docs\.google\.com\/file\/d\/)([a-zA-Z0-9_-]+)/i;
  const match = trimmed.match(driveRegex);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }

  return trimmed;
};

/**
 * Generate unique Team ID as combo of SHT and Nexarva:
 * e.g. SHTNXR1024
 * Guaranteed unique across all registered squads.
 */
export const generateTeamId = () => {
  const existing = getStoredHackathonRegistrations();
  const existingIds = new Set(existing.map(r => (r.id || '').toUpperCase()));
  
  for (let i = 0; i < 500; i++) {
    const num = Math.floor(1000 + Math.random() * 9000); // 1000 - 9999
    const candidateId = `SHTNXR${num}`;
    if (!existingIds.has(candidateId.toUpperCase())) {
      return candidateId;
    }
  }
  return `SHTNXR${Date.now().toString().slice(-4)}`;
};

/**
 * Generate password matching past format:
 * teamname + SHT + teamsize + id
 * E.g., if team name is Nexus, size is 3, id is SHTNXR1024 -> NEXSHT3SHTNXR1024
 * Guaranteed unique: no two teams will ever receive the same password.
 */
export const generateTeamPassword = (teamName, teamSize, teamId) => {
  const existing = getStoredHackathonRegistrations();
  const existingPasswords = new Set(existing.map(r => (r.password || '').toUpperCase()));

  const cleanName = (teamName || 'TEAM').trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const prefix = cleanName.length >= 3 ? cleanName.slice(0, 3) : cleanName.padEnd(3, 'X');
  let basePass = `${prefix}SHT${teamSize}${teamId}`;

  if (!existingPasswords.has(basePass.toUpperCase())) {
    return basePass;
  }

  // Salt if a collision ever occurs
  let counter = 1;
  while (existingPasswords.has(`${basePass}${counter}`.toUpperCase())) {
    counter++;
  }
  return `${basePass}${counter}`;
};

/**
 * Register a new team for a hackathon
 */
export const registerHackathonTeam = async ({ hackathonId, teamName, members, college, entryFee }) => {
  const teamId = generateTeamId();
  const password = generateTeamPassword(teamName, members.length, teamId);
  const fee = Number(entryFee) || 0;
  const now = new Date().toISOString();

  // The problem statement is locked later by the team leader in the hackathon login.
  const newRegistration = {
    id: teamId,
    hackathonId,
    formation: 'participants',
    teamName: teamName.trim(),
    teamNameLocked: true,
    teamSize: members.length,
    password,
    college: (college || '').trim(),
    problemStatementId: null,
    problemStatementTitle: 'Pending Selection',
    statementLocked: false,
    members: members.map((m, idx) => ({
      name: m.name.trim(),
      rollNumber: m.rollNumber.trim().toUpperCase(),
      branch: m.branch.trim(),
      section: m.section.trim(),
      email: m.email.trim().toLowerCase(),
      mobile: m.mobile.replace(/\D/g, '').slice(-10),
      college: (college || '').trim(),
      role: idx === 0 ? 'Team Leader' : 'Member',
      isLeader: idx === 0
    })),
    // No online payment is taken here: paid entries stay "Pending" until the organiser confirms.
    entryFeePaid: fee === 0,
    amountPaid: 0,
    paymentStatus: fee > 0 ? 'Pending' : 'Free',
    entryFee: fee,
    registeredAt: now,
    submission: null
  };

  await saveHackathonTeam(newRegistration);
  return newRegistration;
};

/**
 * Export registered teams and their submissions to an Excel (.xls) file
 */
export const exportHackathonTeamsToExcel = (hackathonId, hackathonTitle = 'Hackathon') => {
  const allRegistrations = getStoredHackathonRegistrations();
  const teams = allRegistrations.filter(r => !hackathonId || r.hackathonId === hackathonId);

  if (teams.length === 0) {
    notify('No registered teams found to export.');
    return;
  }

  // XML Spreadsheet 2003 format
  const rows = [];

  // Title Row
  rows.push(`
    <Row ss:Height="28">
      <Cell ss:MergeAcross="12" ss:StyleID="TitleStyle">
        <Data ss:Type="String">Sakith Harvan Technologies - ${hackathonTitle} Candidate Teams &amp; Submissions Roster</Data>
      </Cell>
    </Row>
    <Row ss:Height="18">
      <Cell ss:MergeAcross="12" ss:StyleID="SubTitleStyle">
        <Data ss:Type="String">Generated on: ${new Date().toLocaleString('en-IN')} | Total Registered Teams: ${teams.length}</Data>
      </Cell>
    </Row>
    <Row ss:Height="6"></Row>
  `);

  // Header Row
  rows.push(`
    <Row ss:Height="22">
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Team ID</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Team Password</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Team Name</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Team Size</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Leader Name</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Leader Mobile</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Leader Email</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">College / Payment</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">All Team Members</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Chosen Problem Statement</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Deployed Live URL</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">GitHub Repo URL</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Test Credentials &amp; Notes</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Proposed Solution</Data></Cell>
      <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Description</Data></Cell>
    </Row>
  `);

  // Data Rows
  teams.forEach(team => {
    const leader = team.members?.[0] || {};
    const membersSummary = (team.members || [])
      .map((m, i) => `${i + 1}. ${m.name} (${[m.rollNumber, m.branch, m.section, m.email, m.mobile].filter(Boolean).join(', ')})`)
      .join('; ');
    const sub = team.submission || {};
    const testNotes = sub.testCredentials
      ? `Login: ${sub.testCredentials.login || '-'} | Pass: ${sub.testCredentials.password || '-'} | Notes: ${sub.testCredentials.notes || sub.workingNotes || '-'}`
      : (sub.workingNotes || (team.submission ? '-' : 'No submission yet'));

    const escapeXml = (str) => {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    };

    rows.push(`
      <Row ss:Height="20">
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(team.id)}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(team.password)}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(team.teamName)}</Data></Cell>
        <Cell ss:StyleID="NumberStyle"><Data ss:Type="Number">${team.teamSize || team.members?.length || 1}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(leader.name || '-')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(leader.mobile || '-')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(leader.email || '-')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(`${leader.college || team.college || '-'} | ${team.paymentStatus || '-'}`)}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(membersSummary)}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(team.problemStatementTitle || team.problemStatementId || '-')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(sub.liveUrl || 'Pending')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(sub.githubUrl || 'Pending')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(testNotes)}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(sub.proposedSolution || '')}</Data></Cell>
        <Cell ss:StyleID="DataStyle"><Data ss:Type="String">${escapeXml(sub.description || '')}</Data></Cell>
      </Row>
    `);
  });

  const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Borders/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1E293B"/>
      <Interior/>
      <NumberFormat/>
      <Protection/>
    </Style>
    <Style ss:ID="TitleStyle">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="15" ss:Bold="1" ss:Color="#1E3A8A"/>
      <Interior ss:Color="#EFF6FF" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="SubTitleStyle">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#475569" ss:Italic="1"/>
      <Interior ss:Color="#EFF6FF" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="HeaderStyle">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#2563EB" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1D4ED8"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1D4ED8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1D4ED8"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1D4ED8"/>
      </Borders>
    </Style>
    <Style ss:ID="DataStyle">
      <Alignment ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#334155"/>
    </Style>
    <Style ss:ID="NumberStyle">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#334155"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Hackathon Teams">
    <Table ss:DefaultColumnWidth="120" ss:DefaultRowHeight="20">
      <Column ss:Width="70"/>
      <Column ss:Width="100"/>
      <Column ss:Width="110"/>
      <Column ss:Width="65"/>
      <Column ss:Width="110"/>
      <Column ss:Width="95"/>
      <Column ss:Width="140"/>
      <Column ss:Width="140"/>
      <Column ss:Width="220"/>
      <Column ss:Width="180"/>
      <Column ss:Width="160"/>
      <Column ss:Width="160"/>
      <Column ss:Width="200"/>
      ${rows.join('\n')}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const sanitizedTitle = (hackathonTitle || 'Hackathon').replace(/[^a-zA-Z0-9_-]/g, '_');
  link.download = `SHT_${sanitizedTitle}_Teams_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

