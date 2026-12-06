import React, { useState, useEffect } from 'react';
import { BookOpen, Clock, Calendar, MapPin, Users, Search, X, Loader2, AlertCircle, ArrowRight, IndianRupee } from 'lucide-react';
import {
  getStoredSessions,
  syncSessionsFromCloud,
  getStoredRegistrations,
  syncRegistrationsFromCloud,
  countSeatsTaken,
  findRegistration,
  fetchRegistration,
  PAYMENT_RETURN_PARAM,
  WORKSHOP_EVENTS
} from '../../lib/workshopSessionStore';
import { WorkshopRegistrationModal } from './WorkshopRegistrationModal';

const formatDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return isNaN(date) ? d : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const WorkshopSessionsPage = () => {
  const [sessions, setSessions] = useState(getStoredSessions);
  const [registrations, setRegistrations] = useState(getStoredRegistrations);
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState(null);
  const [resumeRegistration, setResumeRegistration] = useState(null);

  // "Check status / pay" lookup
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookup, setLookup] = useState({ id: '', mobile: '' });
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  // Returning from the Cashfree payment page: open this registration's status (the modal confirms payment).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedId = params.get(PAYMENT_RETURN_PARAM);
    if (!returnedId) return;
    params.delete(PAYMENT_RETURN_PARAM);
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    fetchRegistration(returnedId).then((reg) => {
      if (reg) setResumeRegistration(reg);
    });
  }, []);

  useEffect(() => {
    Promise.all([syncSessionsFromCloud(), syncRegistrationsFromCloud()])
      .then(([s, r]) => {
        setSessions(s);
        setRegistrations(r);
      })
      .finally(() => setLoading(false));

    const onSessions = () => setSessions(getStoredSessions());
    const onRegs = () => setRegistrations(getStoredRegistrations());
    window.addEventListener(WORKSHOP_EVENTS.SESSIONS, onSessions);
    window.addEventListener(WORKSHOP_EVENTS.REGISTRATIONS, onRegs);
    return () => {
      window.removeEventListener(WORKSHOP_EVENTS.SESSIONS, onSessions);
      window.removeEventListener(WORKSHOP_EVENTS.REGISTRATIONS, onRegs);
    };
  }, []);

  const openSessions = sessions
    .filter((s) => s.status === 'Open')
    .sort((a, b) => new Date(a.sessionDate || 8.64e15) - new Date(b.sessionDate || 8.64e15));

  const handleLookup = async (e) => {
    e.preventDefault();
    setLookupError('');
    if (!lookup.id.trim() || !lookup.mobile.trim()) {
      setLookupError('Enter both your Registration ID and mobile number.');
      return;
    }
    setLookupBusy(true);
    const reg = await findRegistration(lookup.id, lookup.mobile);
    setLookupBusy(false);
    if (!reg) {
      setLookupError('No registration found for that ID and mobile number.');
      return;
    }
    setLookupOpen(false);
    setLookup({ id: '', mobile: '' });
    setResumeRegistration(reg);
  };

  return (
    <div className="pt-24 pb-16">
      <section className="py-12 md:py-16 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500/10 blur-[130px] rounded-full pointer-events-none" />
        <div className="container-custom relative z-10">
          {/* Header */}
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold shadow-sm">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Workshop Sessions</span>
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight">
              Register for a <span className="text-gradient">Workshop</span>
            </h1>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              Choose a session, fill in your details, lock your registration and complete the payment to confirm your seat.
            </p>
            <button
              onClick={() => setLookupOpen(true)}
              className="btn-secondary text-xs py-2.5 px-5 cursor-pointer inline-flex"
            >
              <Search className="w-4 h-4" />
              <span>Already registered? Check Status / Pay</span>
            </button>
          </div>

          {/* Sessions */}
          {loading && openSessions.length === 0 ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            </div>
          ) : openSessions.length === 0 ? (
            <div className="max-w-md mx-auto text-center glass-card p-8 rounded-2xl space-y-2">
              <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">No sessions open right now</h3>
              <p className="text-xs text-slate-500">New workshop sessions will appear here as soon as they are announced.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {openSessions.map((s) => {
                const taken = countSeatsTaken(s.id, registrations);
                const seats = s.seats === '' || s.seats == null ? null : Number(s.seats);
                const left = seats == null ? null : Math.max(0, seats - taken);
                const full = left === 0;
                return (
                  <div key={s.id} className="glass-card p-6 flex flex-col justify-between hover:border-blue-300 transition-all shadow-sm hover:shadow-md">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-3 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-mono font-semibold inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {s.duration}
                        </span>
                        {left != null && (
                          <span className={`text-[11px] font-semibold inline-flex items-center gap-1 ${full ? 'text-red-600' : left <= 5 ? 'text-amber-600' : 'text-slate-500'}`}>
                            <Users className="w-3.5 h-3.5" />
                            {full ? 'Seats full' : `${left} seats left`}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 leading-snug">{s.name}</h3>
                      {s.description && <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">{s.description}</p>}
                      <div className="space-y-1.5 text-xs text-slate-500">
                        {s.sessionDate && (
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            {formatDate(s.sessionDate)}
                          </div>
                        )}
                        {(s.mode || s.venue) && (
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {[s.mode, s.venue].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-5 mt-5 border-t border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-slate-500 font-semibold">Workshop Fee</p>
                        <p className="text-xl font-extrabold text-blue-700 font-mono flex items-center">
                          {Number(s.cost) > 0 ? (
                            <>
                              <IndianRupee className="w-4 h-4" />
                              {Number(s.cost).toLocaleString('en-IN')}
                            </>
                          ) : (
                            'Free'
                          )}
                        </p>
                      </div>
                      <button
                        onClick={() => setActiveSession(s)}
                        disabled={full}
                        className="btn-cyan text-xs py-2.5 px-4 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span>{full ? 'Full' : 'Register'}</span>
                        {!full && <ArrowRight className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Status lookup modal */}
      {lookupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <form onSubmit={handleLookup} className="glass-card bg-white max-w-sm w-full p-6 rounded-2xl border border-blue-200 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Check Status / Pay</h3>
              <button type="button" onClick={() => setLookupOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label htmlFor="lk-id" className="block text-xs font-semibold text-slate-700 mb-1">Registration ID</label>
              <input id="lk-id" className="form-input text-xs font-mono" placeholder="WSR-2026-XXXXXXXX" value={lookup.id} onChange={(e) => setLookup((l) => ({ ...l, id: e.target.value }))} />
            </div>
            <div>
              <label htmlFor="lk-mobile" className="block text-xs font-semibold text-slate-700 mb-1">Registered Mobile Number</label>
              <input id="lk-mobile" type="tel" inputMode="numeric" className="form-input text-xs" placeholder="10-digit mobile number" value={lookup.mobile} onChange={(e) => setLookup((l) => ({ ...l, mobile: e.target.value }))} />
            </div>
            {lookupError && <p className="text-xs text-red-600">{lookupError}</p>}
            <button type="submit" disabled={lookupBusy} className="btn-cyan w-full text-xs py-3 cursor-pointer disabled:opacity-60">
              {lookupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Find My Registration</span>
            </button>
          </form>
        </div>
      )}

      {activeSession && (
        <WorkshopRegistrationModal
          session={activeSession}
          onClose={() => setActiveSession(null)}
        />
      )}

      {resumeRegistration && (
        <WorkshopRegistrationModal
          existingRegistration={resumeRegistration}
          onClose={() => setResumeRegistration(null)}
        />
      )}
    </div>
  );
};
