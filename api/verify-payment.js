// POST /api/verify-payment
//   { registration_id, razorpay_order_id, razorpay_payment_id, razorpay_signature }
// Verifies HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET) against razorpay_signature.
// Only a matching signature for this registration's own order marks it Paid.
// → 200 { verified: true, status: 'Paid' } | 400 missing fields / order or signature mismatch
import { ApiError, getRegistration, isValidSignature, markRegistrationPaid, postHandler } from './_lib/razorpay.js';

export default postHandler(async (body) => {
  const { registration_id: registrationId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body;
  if (!registrationId || !orderId || !paymentId || !signature) {
    throw new ApiError(400, 'MISSING_FIELDS', 'registration_id, razorpay_order_id, razorpay_payment_id and razorpay_signature are required.');
  }

  const reg = await getRegistration(registrationId);
  if (reg.status === 'Paid' && reg.utr === paymentId) return { verified: true, status: 'Paid' };
  if (reg.payment_order_id !== orderId) throw new ApiError(400, 'ORDER_MISMATCH', 'This order does not belong to the registration.');
  if (!isValidSignature(orderId, paymentId, signature)) throw new ApiError(400, 'SIGNATURE_MISMATCH', 'Payment signature verification failed.');

  await markRegistrationPaid(reg.id, orderId, paymentId);
  return { verified: true, status: 'Paid' };
});
