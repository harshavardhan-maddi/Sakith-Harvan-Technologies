// POST /api/refresh-payment  { registration_id }
// Recovery: if the browser closed before /api/verify-payment ran, ask Razorpay whether the
// registration's order has a captured payment and mark the registration Paid if so.
// → 200 { status }
import { getRegistration, markRegistrationPaid, postHandler, razorpayRequest } from './_lib/razorpay.js';

export default postHandler(async ({ registration_id: registrationId }) => {
  const reg = await getRegistration(registrationId);
  if (reg.status === 'Paid' || !reg.payment_order_id) return { status: reg.status };

  const amount = Math.round(Number(reg.amount || 0) * 100);
  const { items = [] } = await razorpayRequest('GET', `/orders/${reg.payment_order_id}/payments`);
  const captured = items.find((p) => p.status === 'captured' && Number(p.amount) >= amount);
  if (!captured) return { status: reg.status };

  await markRegistrationPaid(reg.id, reg.payment_order_id, captured.id);
  return { status: 'Paid' };
});
