import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, X, Copy, Check, Download, ExternalLink, Loader2, Ban, PlayCircle } from 'lucide-react';
import { isAdminFormed, isRegistrationOpen, registrationLink, setRegistrationsClosed } from '../../lib/hackathonTeamsStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

const QrSheet = ({ hackathon, onClose }) => {
  const link = registrationLink(hackathon.id);
  const [src, setSrc] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(link, { width: 640, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0F172A', light: '#FFFFFF' } })
      .then(setSrc)
      .catch(() => notify('Could not create the QR code.', { title: 'Show QR' }));
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the link stays visible to copy by hand */
    }
  };

  return (
    <div className="sheet-overlay z-[130]" role="dialog" aria-modal="true" aria-labelledby="hk-qr-title">
      <div className="sheet-panel bg-white">
        <header className="sticky top-0 bg-slate-900 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="hk-qr-title" className="text-base font-extrabold text-white">Registration QR</h2>
            <p className="text-xs text-slate-300 truncate">{hackathon.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-white bg-white/10 hover:bg-white/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="max-w-lg mx-auto px-5 py-8 text-center space-y-5">
          <p className="text-sm text-slate-700">
            Students scan this to open the registration form (name, roll number, branch, section, email, mobile).
            Everyone who registers appears in <strong className="text-slate-900">Participants &amp; Teams</strong>, ready for random team formation.
          </p>
          <div className="mx-auto w-full max-w-[22rem] aspect-square rounded-2xl border border-slate-200 bg-white p-3 flex items-center justify-center">
            {src ? <img src={src} alt={`QR code for ${hackathon.title} registration`} className="w-full h-full" /> : <Loader2 className="w-8 h-8 animate-spin text-slate-400" />}
          </div>
          {!isRegistrationOpen(hackathon) && (
            <p className="text-sm font-semibold text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">Registrations are closed: the form will tell students it's closed.</p>
          )}
          <p className="font-mono text-xs text-slate-700 break-all bg-slate-50 border border-slate-200 rounded-xl p-3">{link}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={copy} className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer">
              {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />} Copy link
            </button>
            {src && (
              <a href={src} download={`${hackathon.id}-registration-qr.png`} className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5">
                <Download className="w-4 h-4" /> Download PNG
              </a>
            )}
            <a href={link} target="_blank" rel="noreferrer" className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-1.5">
              <ExternalLink className="w-4 h-4" /> Open form
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Registration status for the selected hackathon: deadline / stop registrations / QR (admin-side formation). */
export const AdminHackathonRegistrationBar = ({ hackathon }) => {
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const open = isRegistrationOpen(hackathon);
  const deadlinePassed = hackathon.registrationDeadline && Date.now() > new Date(hackathon.registrationDeadline).getTime();

  const toggle = async () => {
    const closing = !hackathon.registrationsClosed;
    const ok = await confirmAction(
      closing ? 'Stop registrations now? New squads and students can no longer register.' : 'Reopen registrations?',
      { title: closing ? 'Stop registrations' : 'Reopen registrations', confirmLabel: closing ? 'Stop registrations' : 'Reopen', danger: closing }
    );
    if (!ok) return;
    setBusy(true);
    try {
      await setRegistrationsClosed(hackathon, closing);
    } catch (err) {
      notify(err.message, { title: 'Registrations' });
    } finally {
      setBusy(false);
    }
  };

  let status = 'Open until you stop them';
  if (hackathon.registrationsClosed) status = 'Stopped by admin';
  else if (deadlinePassed) status = `Closed on ${new Date(hackathon.registrationDeadline).toLocaleString('en-IN')}`;
  else if (hackathon.registrationDeadline) status = `Open until ${new Date(hackathon.registrationDeadline).toLocaleString('en-IN')}`;

  return (
    <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className={`w-2.5 h-2.5 rounded-full ${open ? 'bg-emerald-500' : 'bg-red-500'}`} aria-hidden="true" />
        <div>
          <p className="text-sm font-bold text-slate-900">Registrations {open ? 'open' : 'closed'}</p>
          <p className="text-xs text-slate-600">
            {status} · {isAdminFormed(hackathon) ? 'Individual registration (admin forms teams)' : 'Squad registration by team leaders'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {isAdminFormed(hackathon) && (
          <button type="button" onClick={() => setShowQr(true)} className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <QrCode className="w-4 h-4" /> Show QR
          </button>
        )}
        <button
          type="button"
          disabled={busy || hackathon.status === 'completed'}
          onClick={toggle}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
            hackathon.registrationsClosed ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-red-50 hover:bg-red-100 text-red-800 border border-red-200'
          }`}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : hackathon.registrationsClosed ? <PlayCircle className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
          {hackathon.registrationsClosed ? 'Reopen registrations' : 'Stop registrations'}
        </button>
      </div>
      {showQr && <QrSheet hackathon={hackathon} onClose={() => setShowQr(false)} />}
    </div>
  );
};
