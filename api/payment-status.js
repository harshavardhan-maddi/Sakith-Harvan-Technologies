// GET /api/payment-status — tells the admin panel whether Razorpay keys are set (never returns them).
import { getRazorpayConfig } from './_lib/razorpay.js';

export default function handler(req, res) {
  const { configured, mode } = getRazorpayConfig();
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ gateway: 'Razorpay', configured, mode: configured ? mode : null });
}
