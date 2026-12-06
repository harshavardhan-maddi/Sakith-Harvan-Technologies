import React, { useState, useEffect } from 'react';
import {
  X, User, Mail, Phone, School, Layers, Hash, Lock, ShieldCheck, ArrowRight, ArrowLeft,
  CheckCircle2, Copy, Check, AlertCircle, Smartphone, Clock, IndianRupee, Loader2
} from 'lucide-react';
import {
  REGISTRATION_STATUS,
  isValidEmail,
  isValidMobile,
  isValidUtr,
  formatINR,
  getPaymentSettings,
  syncPaymentSettingsFromCloud,
  buildUpiLink,
  checkDuplicateRegistration,
  createLockedRegistration,
  submitPaymentReference,
  WORKSHOP_EVENTS
} from '../../lib/workshopSessionStore';

const EMPTY_FORM = { name: '', email: '', mobile: '', college: '', section: '', rollNumber: '' };

const FIELDS = [
  { key: 'name', label: 'Full Name', icon: User, type: 'text', placeholder: 'As per college records' },
  { key: 'email', label: 'Mail ID', icon: Mail, type: 'email', placeholder: 'you@example.com' },
  { key: 'mobile', label: 'Mobile Number', icon: Phone, type: 'tel', placeholder: '10-digit mobile number' },
  { key: 'college', label: 'College Name', icon: School, type: 'text', placeholder: 'Your college / university' },
  { key: 'section', label: 'Section', icon: Layers, type: 'text', placeholder: 'e.g. CSE-A' },
  { key: 'rollNumber', label: 'Roll Number', icon: Hash, type: 'text', placeholder: 'e.g. 21A91A0501' }
];

const STEPS = ['Details', 'Confirm & Lock', 'Payment', 'Done'];

const stepForRegistration = (reg) => {
  if (!reg) return 1;
  if (reg.status === REGISTRATION_STATUS.PAYMENT_PENDING || reg.status === REGISTRATION_STATUS.REJECTED) return 3;
  return 4;
};

/**
 * Props:
 *  - session: the workshop session to register for (new registration flow)
 *  - existingRegistration: a locked registration to resume (payment / status)
 */
export const WorkshopRegistrationModal = ({ session, existingRegistration, onClose, onRegistered }) => {
  const [registration, setRegistration] = useState(existingRegistration || null);
  const [step, setStep] = useState(() => stepForRegistration(existingRegistration));
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [utr, setUtr] = useState('');
  const [settings, setSettings] = useState(getPaymentSettings);
  const [copied, setCopied] = useState('');

  const sessionName = registration?.sessionName || session?.name;
  const sessionDuration = registration?.sessionDuration || session?.duration;
  const amount = registration ? registration.amount : Number(session?.cost) || 0;

  useEffect(() => {
    syncPaymentSettingsFromCloud().then(setSettings);
    const onSettings = () => setSettings(getPaymentSettings());
    window.addEventListener(WORKSHOP_EVENTS.SETTINGS, onSettings);
    return () => window.removeEventListener(WORKSHOP_EVENTS.SETTINGS, onSettings);
  }, []);

  const handleChange = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };

  const validate = () => {
    const e = {};
    FIELDS.forEach(({ key, label }) => {
      if (!form[key].trim()) e[key] = `${label} is required`;
    });
    if (form.email.trim() && !isValidEmail(form.email)) e.email = 'Enter a valid email address';
    if (form.mobile.trim() && !isValidMobile(form.mobile)) e.mobile = 'Enter a valid 10-digit mobile number';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleDetailsNext = async (ev) => {
    ev.preventDefault();
    setErrorMsg('');
    if (!validate()) return;
    setBusy(true);
    const dup = await checkDuplicateRegistration(session.id, form);
    setBusy(false);
    if (dup) {
      setErrorMsg(
        `You are already registered for this session (Registration ID: ${dup.id}). Use "Check Status / Pay" on the Workshops page with that ID and your mobile number.`
      );
      return;
    }
    setStep(2);
  };

  const handleLock = async () => {
    if (!confirmed) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const reg = await createLockedRegistration(session, form);
      setRegistration(reg);
      onRegistered?.(reg);
      setStep(reg.status === REGISTRATION_STATUS.PAID ? 4 : 3);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not lock your registration. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPayment = async (ev) => {
    ev.preventDefault();
    setErrorMsg('');
    if (!isValidUtr(utr)) {
      setErrorMsg('Enter a valid UTR / transaction reference (letters and digits only, 6–30 characters).');
      return;
    }
    setBusy(true);
    const updated = await submitPaymentReference(registration.id, utr);
    setBusy(false);
    if (!updated) {
      setErrorMsg('Could not save your payment reference. Please try again.');
      return;
    }
    setRegistration(updated);
    setStep(4);
  };

  const copy = (text, key) => {
    navigator.clipboard?.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };

  const upiLink = settings.upiId
    ? buildUpiLink({ upiId: settings.upiId, payeeName: settings.payeeName, amount, note: `${registration?.id || ''} Workshop` })
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="glass-card max-w-xl w-full p-6 sm:p-8 rounded-3xl border border-blue-200 relative space-y-6 max-h-[92vh] overflow-y-auto shadow-2xl bg-white">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 text-[11px] font-mono font-semibold">
              <Clock className="w-3.5 h-3.5" />
              {sessionDuration}
            </span>
            <h3 className="text-xl font-bold text-slate-900 mt-1">{sessionName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Workshop Fee: <span className="font-bold text-blue-700">{amount > 0 ? formatINR(amount) : 'Free'}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <ol className="flex items-center gap-2 text-[11px] font-semibold">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const done = step > n;
            const active = step === n;
            return (
              <li key={label} className="flex items-center gap-2 flex-1 min-w-0">
                <span
                  className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center border ${
                    done ? 'bg-emerald-600 border-emerald-600 text-white' : active ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-400'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : n}
                </span>
                <span className={`truncate ${active ? 'text-slate-900' : 'text-slate-400'}`}>{label}</span>
              </li>
            );
          })}
        </ol>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: Candidate details */}
        {step === 1 && (
          <form onSubmit={handleDetailsNext} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FIELDS.map(({ key, label, icon: Icon, type, placeholder }) => (
                <div key={key} className={key === 'name' || key === 'college' ? 'sm:col-span-2' : ''}>
                  <label htmlFor={`ws-${key}`} className="block text-xs font-semibold text-slate-700 mb-1">
                    {label} *
                  </label>
                  <div className="relative">
                    <Icon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      id={`ws-${key}`}
                      type={type}
                      value={form[key]}
                      onChange={(e) => handleChange(key, e.target.value)}
                      className={`form-input pl-10 text-xs ${errors[key] ? 'border-red-400' : ''}`}
                      placeholder={placeholder}
                      inputMode={key === 'mobile' ? 'numeric' : undefined}
                      maxLength={key === 'mobile' ? 14 : 120}
                    />
                  </div>
                  {errors[key] && <p className="text-[11px] text-red-600 mt-1">{errors[key]}</p>}
                </div>
              ))}
            </div>

            <div className="pt-4 flex justify-end border-t border-slate-200">
              <button type="submit" disabled={busy} className="btn-cyan text-xs py-3 px-6 font-semibold cursor-pointer disabled:opacity-60">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Review Details</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Review + confirm + lock */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 divide-y divide-slate-200 text-xs">
              {FIELDS.map(({ key, label }) => (
                <div key={key} className="flex justify-between gap-4 px-4 py-2.5">
                  <span className="text-slate-500 font-semibold">{label}</span>
                  <span className="text-slate-900 font-medium text-right break-all">
                    {key === 'rollNumber' ? form[key].trim().toUpperCase() : form[key].trim()}
                  </span>
                </div>
              ))}
              <div className="flex justify-between gap-4 px-4 py-3 bg-white rounded-b-2xl">
                <span className="text-slate-700 font-bold">Amount to Pay</span>
                <span className="text-blue-700 font-extrabold font-mono text-sm">{amount > 0 ? formatINR(amount) : 'Free'}</span>
              </div>
            </div>

            <label className="flex items-start gap-3 p-4 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-blue-600 shrink-0"
              />
              <span>
                I confirm that the details above are correct. I understand that once I lock my registration,
                <strong> these details cannot be changed</strong>.
              </span>
            </label>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <button type="button" onClick={() => setStep(1)} disabled={busy} className="btn-secondary text-xs py-3 px-5 cursor-pointer">
                <ArrowLeft className="w-4 h-4" />
                <span>Edit Details</span>
              </button>
              <button
                type="button"
                onClick={handleLock}
                disabled={!confirmed || busy}
                className="btn-cyan text-xs py-3 px-6 font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>Lock &amp; Continue to Payment</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Payment */}
        {step === 3 && registration && (
          <div className="space-y-5">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-3">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <div className="space-y-1">
                <p className="font-bold">Your registration is locked.</p>
                <p>
                  Registration ID:{' '}
                  <button type="button" onClick={() => copy(registration.id, 'id')} className="font-mono font-bold text-emerald-800 inline-flex items-center gap-1 cursor-pointer">
                    {registration.id}
                    {copied === 'id' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </p>
                <p className="text-emerald-800/80">Save this ID. You can come back with it and your mobile number to finish payment later.</p>
              </div>
            </div>

            {registration.status === REGISTRATION_STATUS.REJECTED && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Previous payment was not verified.</strong> {registration.adminNote}
                </span>
              </div>
            )}

            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-sky-50 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Amount to Pay</span>
                <span className="text-2xl font-extrabold text-blue-700 font-mono flex items-center">
                  <IndianRupee className="w-5 h-5" />
                  {Number(amount).toLocaleString('en-IN')}
                </span>
              </div>

              {settings.upiId ? (
                <>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 font-semibold">Pay to UPI ID ({settings.payeeName})</p>
                      <p className="text-sm font-mono font-bold text-slate-900 break-all">{settings.upiId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(settings.upiId, 'upi')}
                      className="shrink-0 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copied === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied === 'upi' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <a href={upiLink} className="btn-primary w-full text-xs py-3 justify-center">
                    <Smartphone className="w-4 h-4" />
                    <span>Pay {formatINR(amount)} with a UPI App</span>
                  </a>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{settings.instructions}</p>
                </>
              ) : (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  Payment details have not been published yet. Your registration is saved — please come back later with your
                  Registration ID and mobile number to complete payment.
                </p>
              )}
            </div>

            {settings.upiId && (
              <form onSubmit={handleSubmitPayment} className="space-y-3">
                <label htmlFor="ws-utr" className="block text-xs font-semibold text-slate-700">
                  UTR / Transaction Reference Number *
                </label>
                <input
                  id="ws-utr"
                  type="text"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value.replace(/\s/g, ''))}
                  className="form-input text-xs font-mono"
                  placeholder="e.g. 412345678901"
                  maxLength={30}
                />
                <button type="submit" disabled={busy || !utr} className="btn-cyan w-full text-xs py-3 font-semibold cursor-pointer disabled:opacity-50">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>I Have Paid — Submit for Verification</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* STEP 4: Status */}
        {step === 4 && registration && (
          <div className="text-center py-4 space-y-5">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto border ${
                registration.status === REGISTRATION_STATUS.PAID ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-blue-50 border-blue-200 text-blue-600'
              }`}
            >
              {registration.status === REGISTRATION_STATUS.PAID ? <CheckCircle2 className="w-10 h-10" /> : <Clock className="w-9 h-9" />}
            </div>
            <div className="space-y-1">
              <h4 className="text-xl font-bold text-slate-900">
                {registration.status === REGISTRATION_STATUS.PAID ? 'Registration Confirmed!' : 'Payment Submitted for Verification'}
              </h4>
              <p className="text-xs text-slate-500">
                {registration.status === REGISTRATION_STATUS.PAID
                  ? 'Your seat is confirmed. See you at the workshop!'
                  : 'Our team will verify your payment shortly. You can check the status anytime with your Registration ID.'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 divide-y divide-slate-200 text-xs text-left">
              {[
                ['Registration ID', registration.id],
                ['Name', registration.name],
                ['Roll Number', registration.rollNumber],
                ['Amount', registration.amount > 0 ? formatINR(registration.amount) : 'Free'],
                ...(registration.utr ? [['UTR', registration.utr]] : []),
                ['Status', registration.status]
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                  <span className="text-slate-500 font-semibold">{k}</span>
                  <span className="text-slate-900 font-mono font-semibold text-right break-all">{v}</span>
                </div>
              ))}
            </div>
            <button onClick={onClose} className="btn-secondary w-full text-xs py-3 cursor-pointer">
              <span>Close</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
