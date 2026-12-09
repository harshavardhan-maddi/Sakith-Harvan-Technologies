import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen, Plus, Edit3, Trash2, X, Save, CheckCircle2, XCircle, Download, RefreshCw,
  Lock, Users, IndianRupee, Wallet, Clock, AlertCircle, Loader2
} from 'lucide-react';
import {
  REGISTRATION_STATUS,
  WORKSHOP_EVENTS,
  watchWorkshopData,
  getStoredSessions,
  syncSessionsFromCloud,
  saveSession,
  deleteSession,
  getStoredRegistrations,
  syncRegistrationsFromCloud,
  verifyPayment,
  rejectPayment,
  deleteRegistration,
  exportRegistrationsToCSV,
  getPaymentGatewayStatus,
  refreshPaymentStatus,
  countSeatsTaken,
  formatINR,
  createAdminRegistration,
  checkDuplicateRegistration,
  isValidEmail,
  isValidMobile,
  PAYMENT_APPS
} from '../../lib/workshopSessionStore';
import { downloadWorkshopReceipt, describePayment } from '../../lib/workshopReceipt';
import { confirmAction, promptAction, notify } from '../../lib/uiDialogs';

const EMPTY_SESSION = { id: '', name: '', description: '', duration: '', cost: '', sessionDate: '', mode: 'Offline', venue: '', seats: '', status: 'Open' };

const STATUS_STYLES = {
  [REGISTRATION_STATUS.PAYMENT_PENDING]: 'bg-slate-100 text-slate-700 border-slate-200',
  [REGISTRATION_STATUS.PAYMENT_SUBMITTED]: 'bg-amber-100 text-amber-800 border-amber-200',
  [REGISTRATION_STATUS.PAID]: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  [REGISTRATION_STATUS.REJECTED]: 'bg-red-100 text-red-700 border-red-200'
};

const EMPTY_MANUAL = {
  sessionId: '', name: '', email: '', mobile: '', college: '', section: '', rollNumber: '',
  paymentType: 'Offline', paymentApp: 'PhonePe', otherApp: '', receiverName: '', receiverNumber: '', reference: ''
};

const STUDENT_FIELDS = [
  ['name', 'Full Name', 'text'],
  ['email', 'Mail ID', 'email'],
  ['mobile', 'Mobile Number', 'tel'],
  ['college', 'College Name', 'text'],
  ['section', 'Section', 'text'],
  ['rollNumber', 'Roll Number', 'text']
];

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export const AdminWorkshopSessionsManagement = () => {
  const [subTab, setSubTab] = useState('sessions'); // sessions | registrations | payment
  const [sessions, setSessions] = useState(getStoredSessions);
  const [registrations, setRegistrations] = useState(getStoredRegistrations);
  const [gateway, setGateway] = useState({ configured: false, mode: null, loading: true });
  const [checkingId, setCheckingId] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState('');

  // Session editor
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Registrations filters
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [sessionFilter, setSessionFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewing, setViewing] = useState(null);

  // Admin-added registration (student paid offline / via a UPI app)
  const [manual, setManual] = useState(null);
  const [manualError, setManualError] = useState('');
  const [manualSaving, setManualSaving] = useState(false);

  const flash = (m) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 3500);
  };

  const refresh = async () => {
    setRefreshing(true);
    const [s, r, g] = await Promise.all([syncSessionsFromCloud(), syncRegistrationsFromCloud(), getPaymentGatewayStatus()]);
    setSessions(s);
    setRegistrations(r);
    setGateway({ ...g, loading: false });
    setRefreshing(false);
  };

  useEffect(() => {
    refresh();
    const onS = () => setSessions(getStoredSessions());
    const onR = () => setRegistrations(getStoredRegistrations());
    window.addEventListener(WORKSHOP_EVENTS.SESSIONS, onS);
    window.addEventListener(WORKSHOP_EVENTS.REGISTRATIONS, onR);
    const unwatch = watchWorkshopData();
    return () => {
      unwatch();
      window.removeEventListener(WORKSHOP_EVENTS.SESSIONS, onS);
      window.removeEventListener(WORKSHOP_EVENTS.REGISTRATIONS, onR);
    };
  }, []);

  const stats = useMemo(() => {
    const paid = registrations.filter((r) => r.status === REGISTRATION_STATUS.PAID);
    return {
      total: registrations.length,
      toVerify: registrations.filter((r) => r.status === REGISTRATION_STATUS.PAYMENT_SUBMITTED).length,
      paid: paid.length,
      collected: paid.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
    };
  }, [registrations]);

  /* ---------------- Sessions ---------------- */
  const handleSaveSession = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!editing.name.trim()) return setFormError('Session name is required.');
    if (!editing.duration.trim()) return setFormError('Duration is required.');
    const cost = Number(editing.cost);
    if (editing.cost === '' || isNaN(cost) || cost < 0) return setFormError('Enter a valid cost (0 for a free session).');
    if (editing.seats !== '' && (isNaN(Number(editing.seats)) || Number(editing.seats) < 1)) return setFormError('Seats must be a positive number, or leave empty for unlimited.');
    setSaving(true);
    try {
      await saveSession({ ...editing, name: editing.name.trim(), duration: editing.duration.trim(), cost, seats: editing.seats === '' ? '' : Number(editing.seats) });
      setEditing(null);
      flash('Workshop session saved and published to all devices.');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSession = async (s) => {
    const regs = countSeatsTaken(s.id, registrations);
    const warn = regs > 0 ? `\n\n${regs} student registration(s) exist for this session and will remain in the Registrations list.` : '';
    if (!await confirmAction(`Delete workshop session "${s.name}"?${warn}`, { title: 'Delete session', confirmLabel: 'Delete', danger: true })) return;
    try {
      await deleteSession(s.id);
      flash('Session deleted.');
    } catch (err) {
      notify(err.message, { title: 'Not deleted' });
    }
  };

  const toggleStatus = async (s) => {
    try {
      await saveSession({ ...s, status: s.status === 'Open' ? 'Closed' : 'Open' });
    } catch (err) {
      notify(err.message, { title: 'Not updated' });
    }
  };

  /* ---------------- Registrations ---------------- */
  const filtered = registrations.filter((r) => {
    if (sessionFilter !== 'All' && r.sessionId !== sessionFilter) return false;
    if (statusFilter !== 'All' && r.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [r.id, r.name, r.email, r.mobile, r.college, r.section, r.rollNumber, r.utr].some((v) => (v || '').toLowerCase().includes(q));
  });

  const handleVerify = async (r) => {
    if (!await confirmAction(`Mark payment of ${formatINR(r.amount)} by ${r.name} as received?`)) return;
    try {
      const u = await verifyPayment(r.id);
      if (viewing?.id === r.id) setViewing(u);
      flash(`Payment verified for ${r.name}.`);
    } catch (err) {
      notify(err.message, { title: 'Not updated' });
    }
  };

  const handleReject = async (r) => {
    const note = await promptAction('Reason (shown to the student):', 'Payment could not be verified. Please pay again.');
    if (note === null) return;
    try {
      const u = await rejectPayment(r.id, note.trim());
      if (viewing?.id === r.id) setViewing(u);
      flash(`Payment rejected for ${r.name}. They can resubmit.`);
    } catch (err) {
      notify(err.message, { title: 'Not updated' });
    }
  };

  const handleDeleteRegistration = async (r) => {
    const paidNote = r.status === REGISTRATION_STATUS.PAID ? '\n\nThis student has already paid. Deleting does not refund the payment.' : '';
    if (!await confirmAction(`Permanently delete registration ${r.id} (${r.name})? This frees their seat.${paidNote}`, { title: 'Delete registration', confirmLabel: 'Delete', danger: true })) return;
    try {
      await deleteRegistration(r.id);
    } catch (err) {
      return notify(err.message, { title: 'Not deleted' });
    }
    setSelected((prev) => prev.filter((id) => id !== r.id));
    if (viewing?.id === r.id) setViewing(null);
    flash('Registration deleted.');
  };

  const visibleSelected = selected.filter((id) => filtered.some((r) => r.id === id));
  const allSelected = filtered.length > 0 && visibleSelected.length === filtered.length;
  const toggleSelect = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectAll = () => setSelected(allSelected ? [] : filtered.map((r) => r.id));

  const handleBulkDelete = async () => {
    const targets = filtered.filter((r) => visibleSelected.includes(r.id));
    if (targets.length === 0) return;
    const paid = targets.filter((r) => r.status === REGISTRATION_STATUS.PAID).length;
    const paidNote = paid ? `\n\n${paid} of them have already paid. Deleting does not refund payments.` : '';
    if (!await confirmAction(`Permanently delete ${targets.length} registration(s)? This frees their seats.${paidNote}`, { title: 'Delete registrations', confirmLabel: `Delete ${targets.length}`, danger: true })) return;
    let deleted = 0;
    try {
      for (const r of targets) {
        await deleteRegistration(r.id);
        deleted += 1;
      }
    } catch (err) {
      notify(`${deleted} of ${targets.length} deleted. ${err.message}`, { title: 'Delete stopped' });
    }
    setSelected([]);
    if (targets.some((r) => r.id === viewing?.id)) setViewing(null);
    if (deleted === targets.length) flash(`${deleted} registration(s) deleted.`);
  };

  /* ---------------- Admin-added registrations ---------------- */
  const openManual = () => {
    const firstOpen = sessions.find((x) => x.status === 'Open') || sessions[0];
    setManual({ ...EMPTY_MANUAL, sessionId: firstOpen?.id || '' });
    setManualError('');
  };
  const manualSession = manual ? sessions.find((x) => x.id === manual.sessionId) : null;
  const manualNeedsPayment = Number(manualSession?.cost) > 0;

  const handleSaveManual = async (e) => {
    e.preventDefault();
    setManualError('');
    const m = manual;
    if (!manualSession) return setManualError('Select a workshop session.');
    for (const [key, label] of STUDENT_FIELDS) {
      if (!String(m[key] || '').trim()) return setManualError(`${label} is required.`);
    }
    if (!isValidEmail(m.email)) return setManualError('Enter a valid Mail ID.');
    if (!isValidMobile(m.mobile)) return setManualError('Enter a valid 10-digit mobile number.');
    const app = m.paymentApp === 'Other' ? m.otherApp.trim() : m.paymentApp;
    if (manualNeedsPayment) {
      if (!m.receiverName.trim()) return setManualError('Receiver name is required.');
      if (m.paymentType === 'Online') {
        if (!app) return setManualError('Enter the payment app / method.');
        if (!isValidMobile(m.receiverNumber)) return setManualError('Enter the receiver\'s 10-digit number.');
      }
    }

    setManualSaving(true);
    try {
      const dup = await checkDuplicateRegistration(manualSession.id, m);
      if (dup) {
        setManualError(`Already registered for this session: ${dup.name} (${dup.id}).`);
        return;
      }
      const seats = Number(manualSession.seats);
      if (seats > 0 && countSeatsTaken(manualSession.id, registrations) >= seats) {
        const ok = await confirmAction(`All ${seats} seats of "${manualSession.name}" are taken. Add this student anyway?`, { title: 'Session full', confirmLabel: 'Add anyway' });
        if (!ok) return;
      }
      const reg = await createAdminRegistration(manualSession, m, {
        type: manualNeedsPayment ? m.paymentType : 'Offline',
        app,
        receiverName: manualNeedsPayment ? m.receiverName : '',
        receiverNumber: m.receiverNumber,
        reference: m.paymentType === 'Online' ? m.reference : ''
      });
      setManual(null);
      setViewing(reg);
      flash(`${reg.name} added to ${reg.sessionName}.`);
    } catch (err) {
      setManualError(err.message);
    } finally {
      setManualSaving(false);
    }
  };

  const handleReceipt = async (r) => {
    try {
      await downloadWorkshopReceipt(r);
    } catch (err) {
      console.warn('Receipt error:', err);
      notify('Could not create the receipt. Please try again.', { title: 'Receipt' });
    }
  };

  /* ---------------- Razorpay ---------------- */
  const handleCheckPayment = async (r) => {
    setCheckingId(r.id);
    try {
      const fresh = await refreshPaymentStatus(r.id);
      if (viewing?.id === r.id && fresh) setViewing(fresh);
      flash(fresh?.status === REGISTRATION_STATUS.PAID ? `Razorpay confirms payment for ${r.name}.` : `No completed payment found yet for ${r.name}.`);
    } catch (err) {
      flash(err.message);
    } finally {
      setCheckingId('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            Workshop Sessions
          </h2>
          <p className="text-xs text-slate-500">Publish sessions with cost. Student payments are verified automatically through Razorpay.</p>
        </div>
        <button onClick={refresh} disabled={refreshing} className="btn-secondary text-xs py-2 px-4 cursor-pointer">
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {msg}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Registrations', value: stats.total, icon: Users, color: 'text-blue-600' },
          { label: 'Awaiting Verification', value: stats.toVerify, icon: Clock, color: 'text-amber-600' },
          { label: 'Paid', value: stats.paid, icon: CheckCircle2, color: 'text-emerald-600' },
          { label: 'Collected', value: formatINR(stats.collected), icon: IndianRupee, color: 'text-slate-900' }
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="text-[11px] text-slate-500 font-semibold flex items-center gap-1.5">
              <Icon className={`w-3.5 h-3.5 ${color}`} />
              {label}
            </div>
            <div className={`text-xl font-extrabold mt-1 ${color}`}>{value}</div>
          </div>
        ))}
      </div>

      {/* Sub tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 flex-wrap">
        {[
          { id: 'sessions', label: `Sessions (${sessions.length})` },
          { id: 'registrations', label: `Registrations (${registrations.length})${stats.toVerify ? ` · ${stats.toVerify} to verify` : ''}` },
          { id: 'payment', label: 'Payment Gateway' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${subTab === t.id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-blue-600'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ============ SESSIONS ============ */}
      {subTab === 'sessions' && (
        <div className="space-y-4">
          {!gateway.loading && !gateway.configured && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Razorpay is not connected — students can register but cannot pay yet.{' '}
                <button onClick={() => setSubTab('payment')} className="font-bold underline cursor-pointer">See payment gateway</button>
              </span>
            </div>
          )}
          <div className="flex justify-end">
            <button onClick={() => { setFormError(''); setEditing({ ...EMPTY_SESSION }); }} className="btn-primary text-xs py-2.5 px-4 cursor-pointer">
              <Plus className="w-4 h-4" />
              <span>Add Workshop Session</span>
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white border border-dashed border-slate-300 text-xs text-slate-500">
              No workshop sessions yet. Add one to make it visible on the public Workshops page.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="py-3 px-4">Session Name</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Cost</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessions.map((s) => {
                    const taken = countSeatsTaken(s.id, registrations);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-semibold text-slate-900">{s.name}</td>
                        <td className="py-3 px-4">{s.duration}</td>
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">{Number(s.cost) > 0 ? formatINR(s.cost) : 'Free'}</td>
                        <td className="py-3 px-4">{s.sessionDate || '—'}</td>
                        <td className="py-3 px-4">{taken}{s.seats !== '' && s.seats != null ? ` / ${s.seats}` : ''}</td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => toggleStatus(s)}
                            title="Click to toggle"
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer ${s.status === 'Open' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}
                          >
                            {s.status}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => { setFormError(''); setEditing({ ...EMPTY_SESSION, ...s, cost: String(s.cost), seats: s.seats ?? '' }); }} className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 cursor-pointer" aria-label="Edit">
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDeleteSession(s)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer" aria-label="Delete">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============ REGISTRATIONS ============ */}
      {subTab === 'registrations' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="flex-1">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search registrations" aria-label="Search registrations" className="form-input text-xs py-2" />
            </div>
            <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="form-select text-xs py-2 lg:w-56">
              <option value="All">All sessions</option>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="form-select text-xs py-2 lg:w-48">
              <option value="All">All statuses</option>
              {Object.values(REGISTRATION_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button onClick={openManual} disabled={sessions.length === 0} className="btn-primary text-xs py-2 px-4 cursor-pointer whitespace-nowrap disabled:opacity-50">
              <Plus className="w-3.5 h-3.5" />
              <span>Add Registration</span>
            </button>
            {visibleSelected.length > 0 && (
              <button onClick={handleBulkDelete} className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5" />
                Delete selected ({visibleSelected.length})
              </button>
            )}
            <button onClick={() => exportRegistrationsToCSV(filtered)} disabled={filtered.length === 0} className="btn-secondary text-xs py-2 px-4 cursor-pointer disabled:opacity-50 whitespace-nowrap">
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          {filtered.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white border border-dashed border-slate-300 text-xs text-slate-500">No registrations match.</div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="py-3 pl-4 w-8">
                      <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} aria-label="Select all registrations" className="cursor-pointer" />
                    </th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">College / Section / Roll</th>
                    <th className="py-3 px-4">Session</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Payment Ref.</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((r) => (
                    <tr key={r.id} className={`hover:bg-slate-50/60 align-top ${selected.includes(r.id) ? 'bg-red-50/40' : ''}`}>
                      <td className="py-3 pl-4">
                        <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggleSelect(r.id)} aria-label={`Select ${r.name}`} className="cursor-pointer mt-0.5" />
                      </td>
                      <td className="py-3 px-4">
                        <button onClick={() => setViewing(r)} className="font-semibold text-slate-900 hover:text-blue-600 text-left cursor-pointer">{r.name}</button>
                        <div className="text-slate-500">{r.mobile}</div>
                        <div className="text-slate-400 font-mono text-[10px]">{r.id}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div>{r.college}</div>
                        <div className="text-slate-500">{r.section} · <span className="font-mono">{r.rollNumber}</span></div>
                      </td>
                      <td className="py-3 px-4">{r.sessionName}</td>
                      <td className="py-3 px-4 font-mono font-bold">{formatINR(r.amount)}</td>
                      <td className="py-3 px-4 font-mono">{r.utr || '—'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${STATUS_STYLES[r.status] || ''}`}>{r.status}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex justify-end gap-1">
                          {r.status === REGISTRATION_STATUS.PAYMENT_SUBMITTED && (
                            <>
                              <button onClick={() => handleVerify(r)} className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap">Verify</button>
                              <button onClick={() => handleReject(r)} className="px-2 py-1 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-bold cursor-pointer">Reject</button>
                            </>
                          )}
                          {(r.status === REGISTRATION_STATUS.PAYMENT_PENDING || r.status === REGISTRATION_STATUS.REJECTED) && r.paymentOrderId && (
                            <button onClick={() => handleCheckPayment(r)} disabled={checkingId === r.id} className="px-2 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-60">
                              {checkingId === r.id ? 'Checking…' : 'Check Payment'}
                            </button>
                          )}
                          {r.status === REGISTRATION_STATUS.PAID && Number(r.amount) > 0 && (
                            <button onClick={() => handleReject(r)} className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-red-600 text-[11px] font-semibold cursor-pointer">Revoke</button>
                          )}
                          {r.status === REGISTRATION_STATUS.PAID && (
                            <button onClick={() => handleReceipt(r)} title="Download receipt" aria-label={`Download receipt of ${r.name}`} className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-blue-600 cursor-pointer">
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button onClick={() => handleDeleteRegistration(r)} title="Delete registration" aria-label={`Delete registration of ${r.name}`} className="p-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============ PAYMENT GATEWAY ============ */}
      {subTab === 'payment' && (
        <div className="max-w-xl p-6 rounded-2xl bg-white border border-slate-200 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-600" />
            Razorpay Payment Gateway
          </h3>
          {gateway.loading ? (
            <p className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Checking…</p>
          ) : gateway.configured ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              Connected ({gateway.mode === 'live' ? 'LIVE — real payments' : 'Test mode — no real money is charged'})
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4" />
              Not connected — students cannot pay yet.
            </div>
          )}
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-5">
            <li>Each payment uses a Razorpay order created server-side for the exact session cost locked at registration.</li>
            <li>After checkout, the payment signature is verified server-side; only then is the registration marked <strong>Paid</strong> and the student sees "Payment done — Registered successfully".</li>
            <li>Use <strong>Check Payment</strong> on a pending registration to recover a payment whose verification did not complete (e.g. the student closed the tab).</li>
            <li>The Razorpay keys are read from the Vercel environment variables <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> (Project → Settings → Environment Variables). Redeploy after changing them.</li>
          </ul>
        </div>
      )}

      {/* ============ SESSION EDITOR MODAL ============ */}
      {editing && (
        <div className="sheet-overlay z-[60]">
          <form onSubmit={handleSaveSession} className="sheet-panel bg-white p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{editing.id ? 'Edit Workshop Session' : 'New Workshop Session'}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            {formError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">{formError}</p>}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Session Name *</label>
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="form-input text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration *</label>
                <input value={editing.duration} onChange={(e) => setEditing({ ...editing, duration: e.target.value })} className="form-input text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cost to Pay (₹) *</label>
                <input type="number" min="0" step="1" value={editing.cost} onChange={(e) => setEditing({ ...editing, cost: e.target.value })} className="form-input text-xs font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Session Date</label>
                <input type="date" value={editing.sessionDate} onChange={(e) => setEditing({ ...editing, sessionDate: e.target.value })} className="form-input text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Max Seats</label>
                <input type="number" min="1" value={editing.seats} onChange={(e) => setEditing({ ...editing, seats: e.target.value })} className="form-input text-xs" placeholder="Unlimited" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                <select value={editing.mode} onChange={(e) => setEditing({ ...editing, mode: e.target.value })} className="form-select text-xs">
                  <option>Offline</option>
                  <option>Online</option>
                  <option>Hybrid</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="form-select text-xs">
                  <option>Open</option>
                  <option>Closed</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Venue / Link</label>
              <input value={editing.venue} onChange={(e) => setEditing({ ...editing, venue: e.target.value })} className="form-input text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="form-input text-xs" />
            </div>
            {editing.id && countSeatsTaken(editing.id, registrations) > 0 && (
              <p className="text-[11px] text-slate-500">
                Changing the cost only affects new registrations. Students who already locked keep the amount shown when they locked.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary text-xs py-2.5 px-4 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary text-xs py-2.5 px-5 cursor-pointer">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Session</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============ REGISTRATION DETAIL MODAL ============ */}
      {viewing && (
        <div className="sheet-overlay z-[60]">
          <div className="sheet-panel bg-white p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-600" />
                Registration
              </h3>
              <button onClick={() => setViewing(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs">
              {[
                ['Registration ID', viewing.id],
                ['Session', `${viewing.sessionName} (${viewing.sessionDuration})`],
                ['Name', viewing.name],
                ['Mail', viewing.email],
                ['Mobile', viewing.mobile],
                ['College', viewing.college],
                ['Section', viewing.section],
                ['Roll Number', viewing.rollNumber],
                ['Amount', formatINR(viewing.amount)],
                ['Status', viewing.status],
                ['Payment Mode', describePayment(viewing).mode],
                ...(describePayment(viewing).receivedBy ? [['Received By', describePayment(viewing).receivedBy]] : []),
                ...(viewing.paymentOrderId ? [['Razorpay Order', viewing.paymentOrderId], ['Order Status', viewing.gatewayStatus || '—']] : []),
                ...(viewing.addedByAdmin ? [['Added By', 'Admin']] : []),
                ['Payment Reference', viewing.utr || '—'],
                ['Locked At', fmtDateTime(viewing.lockedAt)],
                ['Verified At', fmtDateTime(viewing.verifiedAt)],
                ...(viewing.adminNote ? [['Admin Note', viewing.adminNote]] : [])
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-3 py-2">
                  <span className="text-slate-500 font-semibold">{k}</span>
                  <span className="text-slate-900 text-right break-all">{v}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {viewing.status === REGISTRATION_STATUS.PAYMENT_SUBMITTED && (
                <>
                  <button onClick={() => handleReject(viewing)} className="px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                  <button onClick={() => handleVerify(viewing)} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Verify Payment
                  </button>
                </>
              )}
              {viewing.status === REGISTRATION_STATUS.PAID && (
                <button onClick={() => handleReceipt(viewing)} className="px-3 py-2 rounded-xl border border-blue-200 text-blue-700 hover:bg-blue-50 text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                  <Download className="w-4 h-4" /> Receipt (PDF)
                </button>
              )}
              <button onClick={() => handleDeleteRegistration(viewing)} className="px-3 py-2 rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 text-xs font-semibold cursor-pointer inline-flex items-center gap-1">
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ============ ADD REGISTRATION (by admin) ============ */}
      {manual && (
        <div className="sheet-overlay z-[60]">
          <form onSubmit={handleSaveManual} className="sheet-panel bg-white p-6 border border-slate-200 space-y-4" noValidate>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Add Registration</h3>
              <button type="button" onClick={() => setManual(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            {manualError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">{manualError}</p>}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Workshop Session *</label>
              <select value={manual.sessionId} onChange={(e) => setManual({ ...manual, sessionId: e.target.value })} className="form-select text-xs">
                {sessions.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} — {Number(x.cost) > 0 ? formatINR(x.cost) : 'Free'}{x.status !== 'Open' ? ' (Closed)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STUDENT_FIELDS.map(([key, label, type]) => (
                <div key={key} className={key === 'name' || key === 'college' ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{label} *</label>
                  <input
                    type={type}
                    value={manual[key]}
                    onChange={(e) => setManual({ ...manual, [key]: e.target.value })}
                    inputMode={key === 'mobile' ? 'numeric' : undefined}
                    maxLength={key === 'mobile' ? 14 : 120}
                    className="form-input text-xs"
                  />
                </div>
              ))}
            </div>

            {manualNeedsPayment ? (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <p className="text-xs font-bold text-slate-900 pt-2">Payment received: {formatINR(manualSession.cost)}</p>
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1">Type of Payment *</span>
                  <div className="grid grid-cols-2 gap-2">
                    {['Offline', 'Online'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setManual({ ...manual, paymentType: t })}
                        className={`py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${manual.paymentType === t ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600'}`}
                      >
                        {t === 'Offline' ? 'Offline (Cash)' : 'Online (UPI app)'}
                      </button>
                    ))}
                  </div>
                </div>

                {manual.paymentType === 'Online' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Received App *</label>
                      <select value={manual.paymentApp} onChange={(e) => setManual({ ...manual, paymentApp: e.target.value })} className="form-select text-xs">
                        {PAYMENT_APPS.map((a) => <option key={a}>{a}</option>)}
                      </select>
                    </div>
                    {manual.paymentApp === 'Other' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">App / Method Name *</label>
                        <input value={manual.otherApp} onChange={(e) => setManual({ ...manual, otherApp: e.target.value })} className="form-input text-xs" />
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Receiver Name *</label>
                    <input value={manual.receiverName} onChange={(e) => setManual({ ...manual, receiverName: e.target.value })} className="form-input text-xs" />
                  </div>
                  {manual.paymentType === 'Online' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Receiver Number *</label>
                      <input type="tel" inputMode="numeric" maxLength={14} value={manual.receiverNumber} onChange={(e) => setManual({ ...manual, receiverNumber: e.target.value })} className="form-input text-xs" />
                    </div>
                  )}
                  {manual.paymentType === 'Online' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction / UTR ID (optional)</label>
                      <input value={manual.reference} onChange={(e) => setManual({ ...manual, reference: e.target.value })} className="form-input text-xs font-mono" />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              manualSession && <p className="text-xs text-slate-500 pt-2 border-t border-slate-200">This is a free session — no payment details needed.</p>
            )}

            <p className="text-[11px] text-slate-500">The student is added as Paid and their details are locked. You can download their receipt right after saving.</p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setManual(null)} className="btn-secondary text-xs py-2.5 px-4 cursor-pointer">Cancel</button>
              <button type="submit" disabled={manualSaving} className="btn-primary text-xs py-2.5 px-5 cursor-pointer disabled:opacity-60">
                {manualSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Add Registration</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
