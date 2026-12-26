import React, { useState, useEffect } from 'react';
import { Trophy, Clock, Users, KeyRound, ArrowRight, Award, Layers, IndianRupee, UserPlus, CheckCircle2 } from 'lucide-react';
import {
  getStoredHackathons,
  getStoredHackathonRegistrations,
  syncHackathonsFromSupabase,
  syncHackathonRegistrationsFromSupabase
} from '../../lib/hackathonStore';
import { isAdminFormed, isRegistrationOpen } from '../../lib/hackathonTeamsStore';
import { supabase } from '../../lib/supabaseClient';
import { HackathonEmptyStateCard } from './HackathonEmptyStateCard';
import { HackathonDetailsModal } from './HackathonDetailsModal';
import { HackathonRegistrationModal } from './HackathonRegistrationModal';
import { HackathonWorkspace } from './HackathonWorkspace';
import { HackathonHelpProcess } from './HackathonHelpProcess';
import nexarvaBanner from '../../assets/nexarva-banner.jpg';

const feeLabel = (h) => (h.isPaid === false || !(Number(h.entryFee) > 0) ? 'Free' : `₹${Number(h.entryFee).toLocaleString('en-IN')}`);

const registrationLine = (h) => {
  if (!isRegistrationOpen(h)) return 'Registrations closed';
  if (h.registrationDeadline) {
    return `Register by ${new Date(h.registrationDeadline).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
  }
  return 'Registrations open';
};

// /hackathons/register/:id: opened from the organiser's QR code.
const REGISTER_LINK_RE = /^\/hackathons\/register\/([^/]+)\/?$/i;
const linkedHackathonId = () => {
  const m = window.location.pathname.match(REGISTER_LINK_RE);
  return m ? decodeURIComponent(m[1]).toUpperCase() : null;
};
const leaveRegisterLink = () => {
  if (REGISTER_LINK_RE.test(window.location.pathname)) window.history.replaceState({ tab: 'hackathons' }, '', '/hackathons');
};

const PLACES = [
  ['first', '1st Place', 'border-amber-300 bg-amber-50', 'text-amber-900'],
  ['second', '2nd Place', 'border-slate-300 bg-slate-50', 'text-slate-800'],
  ['third', '3rd Place', 'border-orange-200 bg-orange-50', 'text-orange-900']
];

export const HackathonsPage = ({ onOpenRequirement }) => {
  const [hackathons, setHackathons] = useState(() => getStoredHackathons());
  const [registrations, setRegistrations] = useState(() => getStoredHackathonRegistrations());
  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'past' | 'blueprint'
  const [detailsId, setDetailsId] = useState(null);
  const [registerId, setRegisterId] = useState(null);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [workspaceCredentials, setWorkspaceCredentials] = useState(null);
  const [pendingLinkId, setPendingLinkId] = useState(linkedHackathonId);
  const [synced, setSynced] = useState(false);
  const [linkError, setLinkError] = useState('');

  // Live data from the database on every device (Realtime + local events).
  useEffect(() => {
    const refreshHackathons = () => syncHackathonsFromSupabase().then((list) => Array.isArray(list) && setHackathons(list));
    const refreshTeams = () => syncHackathonRegistrationsFromSupabase().then((list) => Array.isArray(list) && setRegistrations(list));
    refreshHackathons().finally(() => setSynced(true));
    refreshTeams();

    const handleSync = () => {
      setHackathons(getStoredHackathons());
      setRegistrations(getStoredHackathonRegistrations());
    };
    window.addEventListener('sh_hackathons_updated', handleSync);
    window.addEventListener('sh_hackathon_registrations_updated', handleSync);

    let channel = null;
    try {
      channel = supabase
        .channel(`hackathons_public_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'hackathons' }, refreshHackathons)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'hackathon_registrations' }, refreshTeams)
        .subscribe();
    } catch (e) {
      console.warn('Realtime subscription error on hackathons:', e);
    }

    return () => {
      window.removeEventListener('sh_hackathons_updated', handleSync);
      window.removeEventListener('sh_hackathon_registrations_updated', handleSync);
      if (channel) {
        try { supabase.removeChannel(channel); } catch (e) { /* ignore */ }
      }
    };
  }, []);

  // Open the registration form for a QR / shared link once the latest data has loaded.
  useEffect(() => {
    if (!pendingLinkId || !synced) return;
    if (hackathons.some((h) => h.id === pendingLinkId)) {
      setRegisterId(pendingLinkId);
    } else {
      setLinkError('This registration link is not valid any more. The hackathon may have been removed.');
      leaveRegisterLink();
    }
    setPendingLinkId(null);
  }, [pendingLinkId, synced, hackathons]);

  const activeHackathons = hackathons.filter((h) => h.status === 'active' || h.status === 'upcoming');
  const pastHackathons = hackathons.filter((h) => h.status === 'completed');
  const teamCount = (id) => registrations.filter((r) => r.hackathonId === id).length;
  const detailsHackathon = hackathons.find((h) => h.id === detailsId) || null;
  const registerHackathon = hackathons.find((h) => h.id === registerId) || null;

  const openWorkspace = (creds) => {
    setWorkspaceCredentials(creds?.id && creds?.password ? creds : null);
    setIsWorkspaceOpen(true);
  };

  const tabs = [
    ['active', `Live Hackathons (${activeHackathons.length})`],
    ['past', `Past Events (${pastHackathons.length})`],
    ['blueprint', 'How It Works']
  ];

  return (
    <div className="pt-20 pb-20 bg-slate-50 text-slate-900 min-h-screen w-full max-w-full overflow-x-hidden">
      {/* Hero */}
      <section className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-12 text-center space-y-5">
          <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-slate-300">Sakith Harvan Technologies presents</p>
          <img
            src={nexarvaBanner}
            alt="NEXARVA - Think Bold. Build Beyond."
            className="w-full max-w-2xl mx-auto h-auto object-contain rounded-xl border border-white/10"
          />
          <p className="text-sm sm:text-base text-slate-200 max-w-2xl mx-auto">
            Build real products against real problem statements, with live countdowns and verified submissions.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <div className="inline-flex flex-wrap justify-center p-1 rounded-xl bg-white/10 border border-white/10" role="tablist">
              {tabs.map(([id, text]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setActiveTab(id)}
                  className={`px-4 sm:px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                    activeTab === id ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
            <button
              onClick={() => openWorkspace(null)}
              className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" /> Squad Login
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        {pendingLinkId && (
          <p className="mb-6 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl p-4">Opening the registration form…</p>
        )}
        {linkError && (
          <p className="mb-6 text-sm font-semibold text-red-800 bg-red-50 border border-red-200 rounded-xl p-4" role="alert">{linkError}</p>
        )}
        {/* Live hackathons */}
        {activeTab === 'active' && (
          activeHackathons.length === 0 ? (
            <HackathonEmptyStateCard onViewPastEvents={() => setActiveTab('past')} onExploreRoadmaps={onOpenRequirement} />
          ) : (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Live Hackathons</h2>
                  <p className="text-sm text-slate-600 mt-0.5">Open a hackathon to see the details and register.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {activeHackathons.map((h) => {
                  const open = isRegistrationOpen(h);
                  const adminSide = isAdminFormed(h);
                  return (
                    <button
                      type="button"
                      key={h.id}
                      onClick={() => setDetailsId(h.id)}
                      className="group text-left rounded-2xl bg-white border border-slate-200 hover:border-blue-400 hover:shadow-lg p-6 transition-all flex flex-col justify-between cursor-pointer"
                    >
                      <div className="space-y-4 w-full">
                        <div className="flex items-start gap-4">
                          {h.logoUrl ? (
                            <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                              <img src={h.logoUrl} alt="" className="w-full h-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                            </div>
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-slate-900 flex items-center justify-center shrink-0">
                              <Trophy className="w-6 h-6 text-white" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${open ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-600' : 'bg-slate-500'}`} />
                              {open ? 'Registrations open' : 'Registrations closed'}
                            </span>
                            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1.5 group-hover:text-blue-700 line-clamp-2">{h.title}</h3>
                          </div>
                        </div>

                        {(h.description || h.tagline) && <p className="text-sm text-slate-700 leading-relaxed line-clamp-3">{h.description || h.tagline}</p>}

                        <dl className="grid grid-cols-3 gap-2">
                          {[
                            [IndianRupee, 'Fee', feeLabel(h)],
                            [Users, 'Team size', `${h.minTeamSize}-${h.maxTeamSize}`],
                            [adminSide ? UserPlus : Layers, adminSide ? 'Register' : 'Squads', adminSide ? 'Individually' : `${teamCount(h.id)} registered`]
                          ].map(([Icon, k, v]) => (
                            <div key={k} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                              <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1"><Icon className="w-3 h-3" /> {k}</dt>
                              <dd className="text-sm font-bold text-slate-900 mt-0.5">{v}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>

                      <div className="mt-5 pt-4 border-t border-slate-200 w-full flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5 text-slate-700 text-xs font-semibold">
                          <Clock className="w-3.5 h-3.5 text-slate-600" /> {registrationLine(h)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-blue-700 font-bold">
                          View details <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <HackathonHelpProcess />
            </div>
          )
        )}

        {/* Past events */}
        {activeTab === 'past' && (
          <div className="space-y-8">
            <div className="pb-4 border-b border-slate-200">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
                <Trophy className="w-6 h-6 text-slate-700" /> Past Hackathons &amp; Winners
              </h2>
              <p className="text-sm text-slate-600 mt-1">Completed hackathons and their winning teams.</p>
            </div>

            {pastHackathons.length === 0 ? (
              <div className="p-12 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
                <Trophy className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-bold text-slate-900">No completed hackathons yet</h3>
                <p className="text-sm text-slate-600">Winners are published here when a hackathon ends.</p>
              </div>
            ) : (
              pastHackathons.map((ph) => (
                <article key={ph.id} className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-6">
                  <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                    <div>
                      <span className="text-xs font-mono font-bold text-slate-600">{ph.id}</span>
                      <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">{ph.title}</h3>
                      {(ph.tagline || ph.description) && <p className="text-sm text-slate-700 mt-0.5 line-clamp-2">{ph.tagline || ph.description}</p>}
                    </div>
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold self-start sm:self-auto inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                    </span>
                  </header>

                  {ph.winners && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2"><Award className="w-4 h-4" /> Winners</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {PLACES.map(([key, place, box, tone]) => {
                          const w = ph.winners[key];
                          if (!w) return null;
                          return (
                            <div key={key} className={`p-5 rounded-2xl border space-y-3 ${box}`}>
                              <div className="flex items-center justify-between">
                                <span className={`text-xs font-extrabold ${tone}`}>{place}</span>
                                <span className="text-[11px] font-mono text-slate-600">{w.teamId}</span>
                              </div>
                              <div>
                                <h5 className="text-base font-extrabold text-slate-900">Team {w.teamName}</h5>
                                <p className="text-xs text-slate-700 mt-0.5">Leader: <strong className="text-slate-900">{w.teamLeader}</strong>{w.college ? ` · ${w.college}` : ''}</p>
                              </div>
                              {w.problemStatementTitle && (
                                <p className="text-xs text-slate-800 bg-white/70 border border-slate-200 rounded-lg p-2.5">
                                  <span className="block text-[11px] font-bold text-slate-600">Problem statement</span>
                                  {w.problemStatementTitle}
                                </p>
                              )}
                              {w.prize && <p className={`text-xs font-bold ${tone}`}>{w.prize}</p>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        )}

        {activeTab === 'blueprint' && <HackathonHelpProcess />}
      </div>

      {detailsHackathon && (
        <HackathonDetailsModal
          isOpen
          hackathon={detailsHackathon}
          registeredCount={teamCount(detailsHackathon.id)}
          onClose={() => setDetailsId(null)}
          onRegisterClick={(h) => setRegisterId(h.id)}
          onWorkspaceClick={() => openWorkspace(null)}
        />
      )}

      {registerHackathon && (
        <HackathonRegistrationModal
          isOpen
          hackathon={registerHackathon}
          onClose={() => {
            setRegisterId(null);
            leaveRegisterLink();
          }}
          onOpenWorkspace={(creds) => {
            setDetailsId(null);
            openWorkspace(creds);
          }}
        />
      )}

      {isWorkspaceOpen && (
        <HackathonWorkspace
          initialCredentials={workspaceCredentials}
          onClose={() => {
            setIsWorkspaceOpen(false);
            setWorkspaceCredentials(null);
          }}
        />
      )}
    </div>
  );
};
