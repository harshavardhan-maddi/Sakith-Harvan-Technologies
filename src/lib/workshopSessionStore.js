// Workshop Sessions Store
// Admin publishes paid workshop sessions (name, duration, cost).
// Students register (details are LOCKED after confirmation), then pay the
// admin-defined amount with Razorpay Standard Checkout. Orders are created and
// payment signatures verified server-side by Postgres functions
// (supabase/razorpay_workshop_payments.sql) — the Razorpay KEY_SECRET never
// reaches the browser; only the public KEY_ID (VITE_RAZORPAY_KEY_ID) does.
//
// Persistence: localStorage cache + Supabase sync.

import { supabase } from './supabaseClient';

const KEYS = {
  SESSIONS: 'sh_workshop_sessions',
  REGISTRATIONS: 'sh_workshop_registrations'
};

export const WORKSHOP_EVENTS = {
  SESSIONS: 'sh_workshop_sessions_updated',
  REGISTRATIONS: 'sh_workshop_registrations_updated'
};

export const REGISTRATION_STATUS = {
  PAYMENT_PENDING: 'Payment Pending',     // details locked, not paid yet
  PAYMENT_SUBMITTED: 'Payment Submitted', // legacy (manual UPI flow) — awaiting admin verification
  PAID: 'Paid',                           // Razorpay signature verified (or marked by admin)
  REJECTED: 'Payment Rejected'            // revoked/rejected by admin, student can pay again
};

/* ------------------------------------------------------------------ */
/* Validation helpers                                                  */
/* ------------------------------------------------------------------ */
export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((v || '').trim());
// Accepts 10-digit Indian mobiles, optionally prefixed with +91 / 91 / 0.
export const normalizeMobile = (v) => (v || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
export const isValidMobile = (v) => /^[6-9]\d{9}$/.test(normalizeMobile(v));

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

const REGISTRATION_FIELD_MAP = {
  id: 'id',
  sessionId: 'session_id',
  sessionName: 'session_name',
  sessionDuration: 'session_duration',
  amount: 'amount',
  name: 'name',
  email: 'email',
  mobile: 'mobile',
  college: 'college',
  section: 'section',
  rollNumber: 'roll_number',
  locked: 'locked',
  lockedAt: 'locked_at',
  status: 'status',
  utr: 'utr',
  paymentSubmittedAt: 'payment_submitted_at',
  verifiedAt: 'verified_at',
  adminNote: 'admin_note',
  createdAt: 'created_at',
  updatedAt: 'updated_at'
};

const registrationToRow = (g) =>
  Object.fromEntries(
    Object.entries(REGISTRATION_FIELD_MAP)
      .filter(([k]) => g[k] !== undefined)
      .map(([k, col]) => [col, g[k] === '' ? null : g[k]])
  );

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
  paymentGateway: r.payment_gateway || '',
  paymentOrderId: r.payment_order_id || '',
  gatewayStatus: r.gateway_status || '',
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

// Fetch one registration fresh from the cloud (falls back to local cache).
export const fetchRegistration = async (id) => {
  try {
    const { data, error } = await supabase.from('workshop_registrations').select('*').eq('id', id).maybeSingle();
    if (!error && data) {
      const reg = rowToRegistration(data);
      upsertRegistrationLocal(reg);
      return reg;
    }
  } catch (err) {
    console.warn('Supabase registration fetch error:', err);
  }
  return getStoredRegistrations().find((r) => r.id === id) || null;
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
  const isFree = !(Number(session.cost) > 0);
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
    status: isFree ? REGISTRATION_STATUS.PAID : REGISTRATION_STATUS.PAYMENT_PENDING,
    utr: '',
    paymentSubmittedAt: null,
    verifiedAt: isFree ? now : null,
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
  const found = await fetchRegistration((registrationId || '').trim().toUpperCase());
  if (!found || normalizeMobile(found.mobile) !== normalizeMobile(mobile)) return null;
  return found;
};

// Admin-side status changes. Personal details stay locked: only these fields change,
// and only the changed columns are written (so gateway columns are never overwritten).
const updateRegistration = async (id, patch) => {
  const current = getStoredRegistrations().find((r) => r.id === id);
  if (!current) return null;
  const allowed = ['status', 'utr', 'paymentSubmittedAt', 'verifiedAt', 'adminNote'];
  const safePatch = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
  const updated = { ...current, ...safePatch, updatedAt: new Date().toISOString() };
  upsertRegistrationLocal(updated);
  try {
    const { error } = await supabase
      .from('workshop_registrations')
      .update(registrationToRow({ ...safePatch, updatedAt: updated.updatedAt }))
      .eq('id', id);
    if (error) console.warn('Supabase registration update warning:', error.message);
  } catch (err) {
    console.warn('Supabase connection error:', err);
  }
  return updated;
};

export const verifyPayment = (id) =>
  updateRegistration(id, { status: REGISTRATION_STATUS.PAID, verifiedAt: new Date().toISOString(), adminNote: '' });

export const rejectPayment = (id, note) =>
  updateRegistration(id, { status: REGISTRATION_STATUS.REJECTED, adminNote: note || 'Payment could not be verified. Please pay again.' });

export const deleteRegistration = async (id) => {
  saveRegistrationsLocal(getStoredRegistrations().filter((r) => r.id !== id));
  try {
    const { error } = await supabase.from('workshop_registrations').delete().eq('id', id);
    if (error) console.warn('Supabase delete registration warning:', error.message);
  } catch (err) {
    console.warn('Supabase connection error:', err);
  }
};

/* ------------------------------------------------------------------ */
/* RAZORPAY STANDARD CHECKOUT (orders + verification via Supabase RPC) */
/* ------------------------------------------------------------------ */
const RAZORPAY_CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

const friendlyPaymentError = (message = '') => {
  if (message.includes('RAZORPAY_NOT_CONFIGURED')) return 'Online payment is not set up yet. Please try again later or contact us.';
  if (message.includes('RAZORPAY_AUTH_FAILED')) return 'Payment gateway authentication failed. Please contact us.';
  if (message.includes('AMOUNT_TOO_LOW')) return 'The amount is below the minimum of ₹1 accepted online.';
  if (message.includes('SIGNATURE_MISMATCH') || message.includes('ORDER_MISMATCH'))
    return 'We could not verify this payment. If money was deducted, use "Check Status" or contact us with your Registration ID.';
  if (message.includes('REGISTRATION_NOT_FOUND')) return 'Registration not found.';
  if (message.includes('MISSING_FIELDS')) return 'Payment details were incomplete. Please try again.';
  if (message.includes('RAZORPAY_ERROR')) return `Payment gateway error: ${message.split('RAZORPAY_ERROR:')[1]?.trim() || 'please try again.'}`;
  return 'Could not reach the payment gateway. Please check your connection and try again.';
};

let razorpayScriptPromise = null;
export const loadRazorpayCheckout = () => {
  if (window.Razorpay) return Promise.resolve(true);
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = RAZORPAY_CHECKOUT_SRC;
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        razorpayScriptPromise = null;
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
};

/**
 * Step 1 — create (or reuse) the Razorpay order for this registration.
 * The server queues the order and returns it within ~1s; we poll until ready.
 * Resolves to { status: 'ready', order_id, amount, currency, key_id } or { status: 'Paid' }.
 */
export const createRazorpayOrder = async (registrationId) => {
  let { data, error } = await supabase.rpc('create_workshop_razorpay_order', { p_registration_id: registrationId });
  const startedAt = Date.now();
  while (!error && data?.status === 'pending') {
    if (Date.now() - startedAt > 20000) throw new Error('Payment gateway is taking too long. Please try again.');
    await new Promise((r) => setTimeout(r, 400));
    ({ data, error } = await supabase.rpc('get_workshop_razorpay_order', { p_registration_id: registrationId }));
  }
  if (error) throw new Error(friendlyPaymentError(error.message));
  return data;
};

/** Step 3 — send the checkout response to the server for signature verification. */
export const verifyRazorpayPayment = async (registrationId, response) => {
  const { error } = await supabase.rpc('verify_workshop_razorpay_payment', {
    p_registration_id: registrationId,
    p_razorpay_order_id: response?.razorpay_order_id || '',
    p_razorpay_payment_id: response?.razorpay_payment_id || '',
    p_razorpay_signature: response?.razorpay_signature || ''
  });
  if (error) throw new Error(friendlyPaymentError(error.message));
  return fetchRegistration(registrationId);
};

/** Recovery: ask Razorpay (server-side) whether the order was paid, e.g. if the tab closed before verification. */
export const refreshPaymentStatus = async (registrationId) => {
  const { error } = await supabase.rpc('refresh_workshop_razorpay_payment', { p_registration_id: registrationId });
  if (error) throw new Error(friendlyPaymentError(error.message));
  return fetchRegistration(registrationId);
};

export const getPaymentGatewayStatus = async () => {
  try {
    const { data, error } = await supabase.rpc('get_payment_gateway_status');
    if (!error && data) return data;
  } catch (err) {
    console.warn('Payment gateway status error:', err);
  }
  return { gateway: 'Razorpay', configured: false, mode: null };
};

export const exportRegistrationsToCSV = (registrations, filename = 'workshop-registrations.csv') => {
  const headers = ['Registration ID', 'Session', 'Duration', 'Amount (INR)', 'Name', 'Email', 'Mobile', 'College', 'Section', 'Roll Number', 'Status', 'Payment Reference', 'Locked At', 'Verified At'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = registrations.map((r) => [
    r.id, r.sessionName, r.sessionDuration, r.amount, r.name, r.email, r.mobile, r.college, r.section,
    r.rollNumber, r.status, r.utr, r.lockedAt, r.verifiedAt
  ].map(esc).join(','));
  const blob = new Blob([[headers.map(esc).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
