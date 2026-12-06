// POST /api/create-order  { registration_id }
// Creates (or reuses) a Razorpay order for the amount locked at registration.
// The amount always comes from the database, never from the browser.
// → 200 { order_id, amount, currency, key_id } | { status: 'Paid' }
// → 400 missing fields / amount < 100 paise, 401 Razorpay auth failure, 500 Razorpay/server error
import { ApiError, getRazorpayConfig, getRegistration, postHandler, razorpayRequest, updateRegistration } from './_lib/razorpay.js';

export default postHandler(async ({ registration_id: registrationId }) => {
  const reg = await getRegistration(registrationId);
  if (reg.status === 'Paid') return { status: 'Paid' };

  const amount = Math.round(Number(reg.amount || 0) * 100);
  if (amount < 100) throw new ApiError(400, 'AMOUNT_TOO_LOW', 'Minimum payable amount is ₹1 (100 paise).');

  const { keyId } = getRazorpayConfig();
  const payload = (order) => ({ order_id: order.id, amount: order.amount, currency: order.currency, key_id: keyId });

  // Reuse the current order while it is still payable for the same amount.
  if (reg.payment_order_id) {
    try {
      const existing = await razorpayRequest('GET', `/orders/${reg.payment_order_id}`);
      if (['created', 'attempted'].includes(existing.status) && Number(existing.amount) === amount) return payload(existing);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) throw err;
      // Order from another key/mode or not found: create a fresh one below.
    }
  }

  const order = await razorpayRequest('POST', '/orders', {
    amount,
    currency: 'INR',
    receipt: `${reg.id}-${Date.now().toString(36)}`.slice(0, 40),
    notes: { registration_id: reg.id, session: String(reg.session_name || '').slice(0, 200) }
  });

  await updateRegistration(reg.id, { payment_gateway: 'Razorpay', payment_order_id: order.id, gateway_status: order.status });
  return payload(order);
});
