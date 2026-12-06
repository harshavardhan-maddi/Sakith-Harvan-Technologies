// Workshop Sessions Store
// Admin publishes paid workshop sessions (name, duration, cost).
// Students register (details are LOCKED after confirmation), then pay the
// admin-defined amount via UPI and submit their transaction reference (UTR).
// Admin verifies the payment from the Admin Portal.
//
// Persistence: localStorage cache + Supabase sync (tables in supabase/schema.sql).
// If the Supabase tables are missing/unreachable, everything still works locally.

import { supabase } from './supabaseClient';

const KEYS = {
  SESSIONS: 'sh_workshop_sessions',
  REGISTRATIONS: 'sh_workshop_registrations',
  SETTINGS: 'sh_workshop_payment_settings'
};

export const WORKSHOP_EVENTS = {
  SESSIONS: 'sh_workshop_sessions_updated',
  REGISTRATIONS: 'sh_workshop_registrations_updated',
  SETTINGS: 'sh_workshop_settings_updated'
};

export const REGISTRATION_STATUS = {
  PAYMENT_PENDING: 'Payment Pending',   // details locked, not paid yet
  PAYMENT_SUBMITTED: 'Payment Submitted', // student submitted UTR, awaiting admin verification
  PAID: 'Paid',                          // admin verified
  REJECTED: 'Payment Rejected'           // admin rejected UTR, student can resubmit
};

export const DEFAULT_PAYMENT_SETTINGS = {
  upiId: '',
  payeeName: 'Sakith Harvan Technologies',
  instructions: 'Pay the exact amount shown using any UPI app (GPay, PhonePe, Paytm, BHIM). After paying, enter the 12-digit UTR / transaction reference number below.'
};

/* ------------------------------------------------------------------ */
/* Validation helpers                                                  */
/* ------------------------------------------------------------------ */
export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((v || '').trim());
// Accepts 10-digit Indian mobiles, optionally prefixed with +91 / 91 / 0.
export const normalizeMobile = (v) => (v || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
export const isValidMobile = (v) => /^[6-9]\d{9}$/.test(normalizeMobile(v));
export const isValidUtr = (v) => /^[A-Za-z0-9]{6,30}$/.test((v || '').trim());

export const formatINR = (amount) => {
  const n = Number(amount) || 0;
  return `₹${n.toLocaleString('en-IN')}`;
};

/* ------------------------------------------------------------------ */
/* Local cache helpers                                                 */
/* ------------------------------------------------------------------ */
const readLocal = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const writeLocal = (key, value, eventName) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Failed to write ${key}:`, err);
  }
  if (eventName) window.dispatchEvent(new CustomEvent(eventName, { detail: value }));
};

// Merge cloud rows with local rows: keep the most recently updated copy per id,
// and keep local-only rows (e.g. created while offline) so nothing is lost.
const mergeById = (cloud, local) => {
  const map = new Map();
  [...local, ...cloud].forEach((item) => {
    const existing = map.get(item.id);
    if (!existing || new Date(item.updatedAt || 0) >= new Date(existing.updatedAt || 0)) {
      map.set(item.id, item);
    }
  });
  return Array.from(map.values());
};

/* ------------------------------------------------------------------ */
/* Row mappers (camelCase app <-> snake_case Supabase)                 */
/* ------------------------------------------------------------------ */
const sessionToRow = (s) => ({
  id: s.id,
  name: s.name,
  description: s.description || '',
  duration: s.duration,
  cost: Number(s.cost) || 0,
  session_date: s.sessionDate || null,
  mode: s.mode || '',
  venue: s.venue || '',
  seats: s.seats === '' || s.seats == null ? null : Number(s.seats),
  status: s.status || 'Open',
  created_at: s.createdAt,
  updated_at: s.updatedAt
});

const rowToSession = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description || '',
  duration: r.duration || '',
  cost: Number(r.cost) || 0,
  sessionDate: r.session_date || '',
  mode: r.mode || '',
  venue: r.venue || '',
  seats: r.seats == null ? '' : Number(r.seats),
  status: r.status || 'Open',
  createdAt: r.created_at,
  updatedAt: r.updated_at || r.created_at
});

const registrationToRow = (g) => ({
  id: g.id,
  session_id: g.sessionId,
  session_name: g.sessionName,
  session_duration: g.sessionDuration,
  amount: Number(g.amount) || 0,
  name: g.name,
  email: g.email,
  mobile: g.mobile,
  college: g.college,
  section: g.section,
  roll_number: g.rollNumber,
  locked: !!g.locked,
  locked_at: g.lockedAt,
  status: g.status,
  utr: g.utr || null,
  payment_submitted_at: g.paymentSubmittedAt || null,
  verified_at: g.verifiedAt || null,
  admin_note: g.adminNote || null,
  created_at: g.createdAt,
  updated_at: g.updatedAt
});

const rowToRegistration = (r) => ({
  id: r.id,
  sessionId: r.session_id,
  sessionName: r.session_name,
  sessionDuration: r.session_duration,
  amount: Number(r.amount) || 0,
  name: r.name,
  email: r.email,
  mobile: r.mobile,
  college: r.college,
  section: r.section,
  rollNumber: r.roll_number,
  locked: !!r.locked,
  lockedAt: r.locked_at,
  status: r.status,
  utr: r.utr || '',
  paymentSubmittedAt: r.payment_submitted_at,
  verifiedAt: r.verified_at,
  adminNote: r.admin_note || '',
  createdAt: r.created_at,
  updatedAt: r.updated_at || r.created_at
});

const cloudUpsert = async (table, row) => {
  try {
    const { error } = await supabase.from(table).upsert([row], { onConflict: 'id' });
    if (error) console.warn(`Supabase ${table} upsert warning:`, error.message);
    return !error;
  } catch (err) {
    console.warn(`Supabase ${table} connection error:`, err);
    return false;
  }
};

const cloudFetchAll = async (table) => {
  try {
    const { data, error } = await supabase.from(table).select('*');
    if (error) {
      console.warn(`Supabase ${table} fetch warning:`, error.message);
      return null;
    }
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.warn(`Supabase ${table} connection error:`, err);
    return null;
  }
};

/* ------------------------------------------------------------------ */
/* SESSIONS (admin-managed)                                            */
/* ------------------------------------------------------------------ */
export const getStoredSessions = () => {
  const list = readLocal(KEYS.SESSIONS, []);
  return Array.isArray(list) ? list : [];
};

const saveSessionsLocal = (list) => writeLocal(KEYS.SESSIONS, list, WORKSHOP_EVENTS.SESSIONS);

export const syncSessionsFromCloud = async () => {
  const rows = await cloudFetchAll('workshop_sessions');
  if (!rows) return getStoredSessions();
  const merged = mergeById(rows.map(rowToSession), getStoredSessions());
  saveSessionsLocal(merged);
  return merged;
};

export const saveSession = async (session) => {
  const now = new Date().toISOString();
  const list = getStoredSessions();
  const existing = list.find((s) => s.id === session.id);
  const item = {
    ...existing,
    ...session,
    id: session.id || `WSS-${Date.now().toString(36).toUpperCase()}`,
    cost: Math.max(0, Number(session.cost) || 0),
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  const updated = existing ? list.map((s) => (s.id === item.id ? item : s)) : [item, ...list];
  saveSessionsLocal(updated);
  await cloudUpsert('workshop_sessions', sessionToRow(item));
  return item;
};

export const deleteSession = async (id) => {
  saveSessionsLocal(getStoredSessions().filter((s) => s.id !== id));
  try {
    const { error } = await supabase.from('workshop_sessions').delete().eq('id', id);
    if (error) console.warn('Supabase delete workshop session warning:', error.message);
  } catch (err) {
    console.warn('Supabase connection error:', err);
  }
};

/* ------------------------------------------------------------------ */
/* PAYMENT SETTINGS (admin-managed)                                    */
/* ------------------------------------------------------------------ */
export const getPaymentSettings = () => ({ ...DEFAULT_PAYMENT_SETTINGS, ...readLocal(KEYS.SETTINGS, {}) });

export const syncPaymentSettingsFromCloud = async () => {
  try {
    const { data, error } = await supabase
      .from('workshop_payment_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();
    if (!error && data) {
      const settings = {
        upiId: data.upi_id || '',
        payeeName: data.payee_name || DEFAULT_PAYMENT_SETTINGS.payeeName,
        instructions: data.instructions || DEFAULT_PAYMENT_SETTINGS.instructions
      };
      writeLocal(KEYS.SETTINGS, settings, WORKSHOP_EVENTS.SETTINGS);
      return settings;
    }
  } catch (err) {
    console.warn('Supabase payment settings fetch error:', err);
  }
  return getPaymentSettings();
};

export const savePaymentSettings = async (settings) => {
  const clean = {
    upiId: (settings.upiId || '').trim(),
    payeeName: (settings.payeeName || '').trim(),
    instructions: (settings.instructions || '').trim()
  };
  writeLocal(KEYS.SETTINGS, clean, WORKSHOP_EVENTS.SETTINGS);
  await cloudUpsert('workshop_payment_settings', {
    id: 'default',
    upi_id: clean.upiId,
    payee_name: clean.payeeName,
    instructions: clean.instructions,
    updated_at: new Date().toISOString()
  });
  return clean;
};

export const buildUpiLink = ({ upiId, payeeName, amount, note }) => {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName || 'Sakith Harvan Technologies',
    am: Number(amount).toFixed(2),
    cu: 'INR',
    tn: (note || 'Workshop Fee').slice(0, 50)
  });
  return `upi://pay?${params.toString()}`;
};

/* ------------------------------------------------------------------ */
/* REGISTRATIONS (student-created, locked after confirmation)          */
/* ------------------------------------------------------------------ */
export const getStoredRegistrations = () => {
  const list = readLocal(KEYS.REGISTRATIONS, []);
  return Array.isArray(list) ? list : [];
};

const saveRegistrationsLocal = (list) => writeLocal(KEYS.REGISTRATIONS, list, WORKSHOP_EVENTS.REGISTRATIONS);

const upsertRegistrationLocal = (item) => {
  const list = getStoredRegistrations();
  const exists = list.some((r) => r.id === item.id);
  saveRegistrationsLocal(exists ? list.map((r) => (r.id === item.id ? item : r)) : [item, ...list]);
};

export const syncRegistrationsFromCloud = async () => {
  const rows = await cloudFetchAll('workshop_registrations');
  if (!rows) return getStoredRegistrations();
  const merged = mergeById(rows.map(rowToRegistration), getStoredRegistrations())
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  saveRegistrationsLocal(merged);
  return merged;
};

// Every locked registration holds a seat.
export const countSeatsTaken = (sessionId, registrations = getStoredRegistrations()) =>
  registrations.filter((r) => r.sessionId === sessionId).length;

export const findDuplicateRegistration = (sessionId, { email, rollNumber, mobile }, registrations = getStoredRegistrations()) => {
  const e = (email || '').trim().toLowerCase();
  const roll = (rollNumber || '').trim().toLowerCase();
  const m = normalizeMobile(mobile);
  return registrations.find(
    (r) =>
      r.sessionId === sessionId &&
      ((e && r.email?.toLowerCase() === e) ||
        (roll && r.rollNumber?.toLowerCase() === roll) ||
        (m && normalizeMobile(r.mobile) === m))
  );
};

// Duplicate check against the cloud (other devices) + local cache.
export const checkDuplicateRegistration = async (sessionId, details) => {
  let pool = getStoredRegistrations();
  try {
    const { data, error } = await supabase.from('workshop_registrations').select('*').eq('session_id', sessionId);
    if (!error && Array.isArray(data)) pool = mergeById(data.map(rowToRegistration), pool);
  } catch (err) {
    console.warn('Supabase duplicate check error:', err);
  }
  return findDuplicateRegistration(sessionId, details, pool) || null;
};

const generateRegistrationId = () => {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `WSR-${new Date().getFullYear()}-${Date.now().toString(36).slice(-4).toUpperCase()}${rand}`;
};

/**
 * Create a LOCKED registration. The amount is snapshotted from the session
 * cost set by admin at the moment of locking.
 */
export const createLockedRegistration = async (session, details) => {
  const now = new Date().toISOString();
  const registration = {
    id: generateRegistrationId(),
    sessionId: session.id,
    sessionName: session.name,
    sessionDuration: session.duration,
    amount: Number(session.cost) || 0,
    name: details.name.trim(),
    email: details.email.trim().toLowerCase(),
    mobile: normalizeMobile(details.mobile),
    college: details.college.trim(),
    section: details.section.trim(),
    rollNumber: details.rollNumber.trim().toUpperCase(),
    locked: true,
    lockedAt: now,
    status: Number(session.cost) > 0 ? REGISTRATION_STATUS.PAYMENT_PENDING : REGISTRATION_STATUS.PAID,
    utr: '',
    paymentSubmittedAt: null,
    verifiedAt: Number(session.cost) > 0 ? null : now,
    adminNote: '',
    createdAt: now,
    updatedAt: now
  };
  upsertRegistrationLocal(registration);
  await cloudUpsert('workshop_registrations', registrationToRow(registration));
  return registration;
};

// Look up a registration (for resuming payment) by ID + mobile number.
export const findRegistration = async (registrationId, mobile) => {
  const id = (registrationId || '').trim().toUpperCase();
  const m = normalizeMobile(mobile);
  let found = getStoredRegistrations().find((r) => r.id.toUpperCase() === id);
  try {
    const { data, error } = await supabase.from('workshop_registrations').select('*').eq('id', id).maybeSingle();
    if (!error && data) {
      found = rowToRegistration(data);
      upsertRegistrationLocal(found);
    }
  } catch (err) {
    console.warn('Supabase registration lookup error:', err);
  }
  if (!found || normalizeMobile(found.mobile) !== m) return null;
  return found;
};

const updateRegistration = async (id, patch) => {
  const current = getStoredRegistrations().find((r) => r.id === id);
  if (!current) return null;
  // Personal details are locked: only payment/admin fields may change.
  const allowed = ['status', 'utr', 'paymentSubmittedAt', 'verifiedAt', 'adminNote'];
  const safePatch = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
  const updated = { ...current, ...safePatch, updatedAt: new Date().toISOString() };
  upsertRegistrationLocal(updated);
  await cloudUpsert('workshop_registrations', registrationToRow(updated));
  return updated;
};

export const submitPaymentReference = (id, utr) =>
  updateRegistration(id, {
    utr: utr.trim().toUpperCase(),
    status: REGISTRATION_STATUS.PAYMENT_SUBMITTED,
    paymentSubmittedAt: new Date().toISOString(),
    adminNote: ''
  });

export const verifyPayment = (id) =>
  updateRegistration(id, { status: REGISTRATION_STATUS.PAID, verifiedAt: new Date().toISOString() });

export const rejectPayment = (id, note) =>
  updateRegistration(id, { status: REGISTRATION_STATUS.REJECTED, adminNote: note || 'Payment could not be verified. Please re-check and resubmit the UTR.' });

export const deleteRegistration = async (id) => {
  saveRegistrationsLocal(getStoredRegistrations().filter((r) => r.id !== id));
  try {
    const { error } = await supabase.from('workshop_registrations').delete().eq('id', id);
    if (error) console.warn('Supabase delete registration warning:', error.message);
  } catch (err) {
    console.warn('Supabase connection error:', err);
  }
};

export const exportRegistrationsToCSV = (registrations, filename = 'workshop-registrations.csv') => {
  const headers = ['Registration ID', 'Session', 'Duration', 'Amount (INR)', 'Name', 'Email', 'Mobile', 'College', 'Section', 'Roll Number', 'Status', 'UTR', 'Locked At', 'Payment Submitted At', 'Verified At'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = registrations.map((r) => [
    r.id, r.sessionName, r.sessionDuration, r.amount, r.name, r.email, r.mobile, r.college, r.section,
    r.rollNumber, r.status, r.utr, r.lockedAt, r.paymentSubmittedAt, r.verifiedAt
  ].map(esc).join(','));
  const blob = new Blob([[headers.map(esc).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
