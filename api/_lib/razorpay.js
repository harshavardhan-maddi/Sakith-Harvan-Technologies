// Shared helpers for the Razorpay serverless endpoints (Vercel /api functions).
// Files in api/_lib are not exposed as routes.
//
// Required Vercel environment variables:
//   RAZORPAY_KEY_ID      — rzp_live_... (or rzp_test_... for testing)
//   RAZORPAY_KEY_SECRET  — the matching Key Secret (never sent to the browser)
// Optional:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — recommended; falls back to the
//   project's public URL / anon key (same access the website already has).

import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const RAZORPAY_API = 'https://api.razorpay.com/v1';

// Public project values (already shipped in the website bundle) used only as a fallback.
const PUBLIC_SUPABASE_URL = 'https://zqrnyfjtqalakredbfqr.supabase.co';
const PUBLIC_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpxcm55Zmp0cWFsYWtyZWRiZnFyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYyNTkzMDcsImV4cCI6MjEwMTgzNTMwN30.ONkjo7cIJbRghCrrbw-IPSaNVtey8bZVt19PxeMOR2k';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export const getRazorpayConfig = () => {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return { keyId, keySecret, configured: Boolean(keyId && keySecret), mode: keyId.startsWith('rzp_live_') ? 'live' : 'test' };
};

const requireRazorpayConfig = () => {
  const cfg = getRazorpayConfig();
  if (!cfg.configured) throw new ApiError(500, 'RAZORPAY_NOT_CONFIGURED', 'Online payment is not set up yet.');
  return cfg;
};

export const razorpayRequest = async (method, path, body) => {
  const { keyId, keySecret } = requireRazorpayConfig();
  let res;
  try {
    res = await fetch(`${RAZORPAY_API}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (err) {
    throw new ApiError(500, 'RAZORPAY_ERROR', 'Could not reach Razorpay.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new ApiError(401, 'RAZORPAY_AUTH_FAILED', 'Razorpay authentication failed. Check the API keys.');
  if (!res.ok) throw new ApiError(500, 'RAZORPAY_ERROR', data?.error?.description || `Razorpay error (HTTP ${res.status}).`);
  return data;
};

export const isValidSignature = (orderId, paymentId, signature) => {
  const { keySecret } = requireRazorpayConfig();
  const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature || '').toLowerCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

let supabaseClient;
const db = () => {
  if (!supabaseClient) {
    supabaseClient = createClient(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || PUBLIC_SUPABASE_ANON_KEY,
      { auth: { persistSession: false } }
    );
  }
  return supabaseClient;
};

export const getRegistration = async (id) => {
  if (!id) throw new ApiError(400, 'MISSING_FIELDS', 'registration_id is required.');
  const { data, error } = await db().from('workshop_registrations').select('*').eq('id', id).maybeSingle();
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not load the registration.');
  if (!data) throw new ApiError(400, 'REGISTRATION_NOT_FOUND', 'Registration not found.');
  return data;
};

export const updateRegistration = async (id, fields) => {
  const { error } = await db()
    .from('workshop_registrations')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not update the registration.');
};

export const markRegistrationPaid = (id, orderId, paymentId) =>
  updateRegistration(id, {
    status: 'Paid',
    payment_gateway: 'Razorpay',
    payment_order_id: orderId,
    gateway_status: 'paid',
    utr: paymentId,
    payment_submitted_at: new Date().toISOString(),
    verified_at: new Date().toISOString(),
    admin_note: null
  });

export const readBody = (req) => {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
};

// Wraps a handler: POST-only, JSON errors with the right status codes.
export const postHandler = (fn) => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  try {
    return res.status(200).json(await fn(readBody(req)));
  } catch (err) {
    if (err instanceof ApiError) return res.status(err.status).json({ error: err.code, message: err.message });
    console.error('Payment API error:', err);
    return res.status(500).json({ error: 'SERVER_ERROR', message: 'Unexpected server error.' });
  }
};
