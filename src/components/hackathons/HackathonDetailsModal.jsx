import React, { useState } from 'react';
import { X, Users, IndianRupee, Clock, Trophy, KeyRound, UserPlus, EyeOff, Layers } from 'lucide-react';
import { HackathonHelpProcess } from './HackathonHelpProcess';
import { isAdminFormed, isRegistrationOpen } from '../../lib/hackathonTeamsStore';

const fmt = (iso) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const HackathonDetailsModal = ({ isOpen, onClose, hackathon, registeredCount = 0, onRegisterClick, onWorkspaceClick }) => {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'statements' | 'process'
  if (!isOpen || !hackathon) return null;

  const adminFormed = isAdminFormed(hackathon);
  const open = isRegistrationOpen(hackathon);
  const paid = hackathon.isPaid !== false && Number(hackathon.entryFee) > 0;
  const released = !!hackathon.statementsReleased;
  const statements = hackathon.problemStatements || [];
  const registerLabel = adminFormed ? 'Register Yourself' : 'Register Your Squad';

  const register = () => {
    onClose();
    onRegisterClick?.(hackathon);
  };
  const login = () => {
    onClose();
    onWorkspaceClick?.();
  };

  const facts = [
    [IndianRupee, 'Registration fee', paid ? `₹${Number(hackathon.entryFee).toLocaleString('en-IN')}` : 'Free', paid ? (adminFormed ? 'Per participant' : 'Per squad') : 'No fee'],
    [Users, 'Team size', `${hackathon.minTeamSize}-${hackathon.maxTeamSize} members`, adminFormed ? 'Teams formed by the organiser' : 'Team leader registers the squad'],
    adminFormed
      ? [UserPlus, 'Registration', 'Individual', 'Register yourself; teams are random']
      : [Layers, 'Squads registered', String(registeredCount), 'Updated live'],
    [Clock, 'Registrations', open ? 'Open' : 'Closed', hackathon.registrationDeadline ? `${open ? 'Until' : 'Closed'} ${fmt(hackathon.registrationDeadline)}` : open ? 'Until the organiser stops them' : 'Stopped by the organiser']
  ];

  const tabs = [
    ['overview', 'Overview'],
    ['statements', `Problem Statements${released ? ` (${statements.length})` : ''}`],
    ['process', 'How It Works']
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-slate-50 text-slate-900 flex flex-col overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="hk-details-title">
      <header className="sticky top-0 z-20 bg-slate-900 border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-white truncate">{hackathon.title}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={login} className="hidden sm:inline-flex px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/15 items-center gap-1.5 cursor-pointer">
              <KeyRound className="w-3.5 h-3.5" /> Squad Login
            </button>
            <button onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-white bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <section className="bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-0 space-y-5">
          <div className="flex items-start gap-4">
            {hackathon.logoUrl ? (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-2 flex items-center justify-center shrink-0 overflow-hidden">
                <img src={hackathon.logoUrl} alt="" className="w-full h-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center shrink-0"><Trophy className="w-7 h-7 text-white" /></div>
            )}
            <div className="min-w-0">
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${open ? 'bg-emerald-500/20 text-emerald-200' : 'bg-white/10 text-slate-200'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                {hackathon.status === 'completed' ? 'Completed' : open ? 'Registrations open' : 'Registrations closed'}
              </span>
              <h1 id="hk-details-title" className="text-2xl sm:text-4xl font-extrabold tracking-tight mt-2">{hackathon.title}</h1>
              {hackathon.tagline && <p className="text-sm sm:text-base text-slate-200 mt-1">{hackathon.tagline}</p>}
            </div>
          </div>

          <nav className="flex gap-1 overflow-x-auto" role="tablist">
            {tabs.map(([id, text]) => (
              <button
                key={id}
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`px-4 py-3 text-sm font-bold whitespace-nowrap border-b-2 cursor-pointer ${activeTab === id ? 'border-blue-400 text-white' : 'border-transparent text-slate-300 hover:text-white'}`}
              >
                {text}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {facts.map(([Icon, k, v, sub]) => (
                <div key={k} className="p-5 rounded-2xl bg-white border border-slate-200 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5"><Icon className="w-4 h-4 text-blue-700" /> {k}</p>
                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900">{v}</p>
                  <p className="text-xs text-slate-600">{sub}</p>
                </div>
              ))}
            </div>

            {hackathon.description && (
              <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 space-y-3">
                <h2 className="text-base font-extrabold text-slate-900">About this hackathon</h2>
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">{hackathon.description}</p>
              </div>
            )}
          </>
        )}

        {activeTab === 'statements' && (
          released ? (
            <div className="space-y-4">
              {statements.length === 0 && <p className="text-sm text-slate-600">No problem statements yet.</p>}
              {statements.map((ps) => (
                <article key={ps.id} className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-slate-900 text-white px-2.5 py-1 rounded-md">{ps.id}</span>
                    {ps.track && <span className="text-xs font-semibold text-slate-700">{ps.track}</span>}
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900">{ps.title}</h3>
                  {ps.summary && <p className="text-sm text-slate-700 leading-relaxed">{ps.summary}</p>}
                  {ps.fullDetails && <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line p-4 rounded-xl bg-slate-50 border border-slate-200">{ps.fullDetails}</p>}
                  {ps.evaluationCriteria && <p className="text-xs text-slate-700"><strong className="text-slate-900">Evaluation:</strong> {ps.evaluationCriteria}</p>}
                </article>
              ))}
            </div>
          ) : (
            <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
              <EyeOff className="w-8 h-8 text-slate-400 mx-auto" />
              <h2 className="text-base font-extrabold text-slate-900">Problem statements will be released by the organiser</h2>
              <p className="text-sm text-slate-600">Registered teams see them in Squad Login the moment they're released.</p>
            </div>
          )
        )}

        {activeTab === 'process' && <HackathonHelpProcess />}
      </main>

      <footer className="sticky bottom-0 z-20 bg-white border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-700 font-medium">
            {open
              ? adminFormed
                ? 'Register individually. The organiser forms random teams and you see your team after signing in.'
                : 'The team leader registers the whole squad and receives the team login.'
              : 'Registrations are closed. Registered participants can still sign in.'}
          </p>
          <div className="flex gap-2">
            <button onClick={login} className="flex-1 sm:flex-initial px-5 py-3 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer">
              Squad Login
            </button>
            {open && (
              <button onClick={register} className="flex-1 sm:flex-initial px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                {adminFormed ? <UserPlus className="w-4 h-4" /> : <Users className="w-4 h-4" />} {registerLabel}
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
