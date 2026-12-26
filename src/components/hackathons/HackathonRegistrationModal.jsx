import React, { useState } from 'react';
import { X, AlertCircle, Loader2, Copy, Check, Users, UserPlus, IndianRupee, ArrowRight } from 'lucide-react';
import { registerHackathonTeam } from '../../lib/hackathonStore';
import {
  PARTICIPANT_FIELDS,
  validateParticipant,
  isAdminFormed,
  isRegistrationOpen,
  selfRegisterParticipant
} from '../../lib/hackathonTeamsStore';
import { SuccessTick } from './SuccessTick';

const label = 'block text-xs font-bold text-slate-800 mb-1.5';
const input =
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';
const errorBox = 'text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3 flex gap-2';

const blankPerson = () => ({ name: '', rollNumber: '', branch: '', section: '', email: '', mobile: '' });
const feeOf = (h) => (h?.isPaid === false ? 0 : Number(h?.entryFee) || 0);

/* Shared input grid for one person. */
export const PersonFields = ({ idPrefix, value, onChange }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    {PARTICIPANT_FIELDS.map(([key, text, type]) => (
      <div key={key} className={key === 'name' ? 'sm:col-span-2' : ''}>
        <label htmlFor={`${idPrefix}-${key}`} className={label}>{text}</label>
        <input
          id={`${idPrefix}-${key}`}
          type={type}
          inputMode={key === 'mobile' ? 'numeric' : undefined}
          maxLength={key === 'mobile' ? 14 : 80}
          className={`${input} ${key === 'rollNumber' ? 'uppercase' : ''}`}
          value={value[key]}
          onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          autoComplete={key === 'email' ? 'email' : key === 'mobile' ? 'tel' : key === 'name' ? 'name' : 'off'}
        />
      </div>
    ))}
  </div>
);

const CopyRow = ({ name, value }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the value is still visible */
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
      <div className="min-w-0 text-left">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{name}</p>
        <p className="font-mono text-base font-bold text-slate-900 break-all">{value}</p>
      </div>
      <button type="button" onClick={copy} className="shrink-0 p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer" aria-label={`Copy ${name}`}>
        {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
};

/** Shown once after a successful registration. */
export const CredentialsSuccess = ({ title, idLabel, id, password, note, children }) => (
  <div className="max-w-md mx-auto text-center space-y-5 py-4">
    <SuccessTick size={104} />
    <h3 className="text-2xl font-extrabold text-slate-900">{title}</h3>
    <div className="space-y-2">
      <CopyRow name={idLabel} value={id} />
      <CopyRow name="Password" value={password} />
    </div>
    <p className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 text-left">
      Save these now: take a screenshot or copy them. The password is shown only once. {note}
    </p>
    {children}
  </div>
);

/* ---------------------------------------------------------------- */
/** "Register yourself": one participant, for hackathons where the organiser forms the teams. */
export const SelfRegisterForm = ({ hackathon, onOpenWorkspace }) => {
  const [person, setPerson] = useState(blankPerson);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  if (done) {
    return (
      <CredentialsSuccess
        title="You're registered"
        idLabel="Participant ID"
        id={done.id}
        password={done.password}
        note="The organiser will place you in a team; sign in on the Hackathons page with this login to see your team."
      >
        {onOpenWorkspace && (
          <button type="button" onClick={() => onOpenWorkspace({ id: done.id, password: done.password })} className={`${btnPrimary} w-full`}>
            Open Squad Workspace <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </CredentialsSuccess>
    );
  }

  if (!isRegistrationOpen(hackathon)) {
    return <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> Registrations for this hackathon are closed.</p>;
  }

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const invalid = validateParticipant(person);
    if (invalid) return setError(invalid);
    setBusy(true);
    try {
      setDone(await selfRegisterParticipant(hackathon.id, person));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <p className="text-sm text-slate-700 leading-relaxed">
        Register yourself individually. The organiser forms random teams from everyone registered, and you'll see your teammates after signing in.
      </p>
      {feeOf(hackathon) > 0 && <FeeNote amount={feeOf(hackathon)} />}
      <PersonFields idPrefix="self" value={person} onChange={setPerson} />
      {error && <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Register
      </button>
    </form>
  );
};

const FeeNote = ({ amount }) => (
  <div className="flex gap-3 p-4 rounded-xl bg-blue-50 border border-blue-200">
    <IndianRupee className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
    <p className="text-sm text-slate-800">
      Registration fee: <strong className="text-slate-900">₹{amount.toLocaleString('en-IN')}</strong>. The organiser collects the fee and confirms your
      payment; your registration shows as <strong>payment pending</strong> until then.
    </p>
  </div>
);

/* ---------------------------------------------------------------- */
/** "Register your squad": the team leader registers the whole team. */
const SquadRegisterForm = ({ hackathon, onOpenWorkspace, onRegistered }) => {
  const min = Math.max(1, Number(hackathon.minTeamSize) || 2);
  const max = Math.max(min, Number(hackathon.maxTeamSize) || 4);
  const [teamName, setTeamName] = useState('');
  const [college, setCollege] = useState('');
  const [members, setMembers] = useState(() => Array.from({ length: min }, blankPerson));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const fee = feeOf(hackathon);

  const resize = (n) => setMembers((list) => (n > list.length ? [...list, ...Array.from({ length: n - list.length }, blankPerson)] : list.slice(0, n)));

  if (done) {
    return (
      <CredentialsSuccess
        title="Squad registered"
        idLabel="Team ID"
        id={done.id}
        password={done.password}
        note="Only the team leader uses this login to lock your problem statement; share it with teammates if they need to submit."
      >
        {fee > 0 && <p className="text-sm text-slate-700">Payment status: <strong className="text-slate-900">Pending</strong> (₹{fee.toLocaleString('en-IN')}, collected by the organiser).</p>}
        {onOpenWorkspace && (
          <button type="button" onClick={() => onOpenWorkspace({ id: done.id, password: done.password })} className={`${btnPrimary} w-full`}>
            Open Squad Workspace <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </CredentialsSuccess>
    );
  }

  if (!isRegistrationOpen(hackathon)) {
    return <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> Registrations for this hackathon are closed.</p>;
  }

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!teamName.trim()) return setError('Enter your team name.');
    if (!college.trim()) return setError('Enter your college name.');
    for (let i = 0; i < members.length; i += 1) {
      const invalid = validateParticipant(members[i]);
      if (invalid) return setError(`${i === 0 ? 'Team Leader' : `Member ${i + 1}`}: ${invalid}`);
    }
    const emails = members.map((m) => m.email.trim().toLowerCase());
    if (new Set(emails).size !== emails.length) return setError('Each member needs a different email.');
    setBusy(true);
    try {
      const team = await registerHackathonTeam({ hackathonId: hackathon.id, teamName, members, college, entryFee: fee });
      setDone({ id: team.id, password: team.password });
      onRegistered?.(team);
    } catch (err) {
      setError(err.message || 'Could not register. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <p className="text-sm text-slate-700 leading-relaxed">
        The team leader fills in the details for the whole squad. Member 1 is the <strong className="text-slate-900">Team Leader</strong>.
      </p>
      {fee > 0 && <FeeNote amount={fee} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="sq-name" className={label}>Team Name</label>
          <input id="sq-name" className={input} value={teamName} maxLength={40} onChange={(e) => setTeamName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="sq-college" className={label}>College</label>
          <input id="sq-college" className={input} value={college} maxLength={120} onChange={(e) => setCollege(e.target.value)} />
        </div>
      </div>

      {max > min && (
        <div>
          <span className={label}>Team Size</span>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => resize(n)}
                className={`px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer ${members.length === n ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'}`}
              >
                {n} members
              </button>
            ))}
          </div>
        </div>
      )}

      {members.map((m, i) => (
        <fieldset key={i} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
          <legend className="px-2 text-sm font-extrabold text-slate-900">{i === 0 ? 'Member 1 · Team Leader' : `Member ${i + 1}`}</legend>
          <PersonFields idPrefix={`sq-${i}`} value={m} onChange={(v) => setMembers((list) => list.map((x, j) => (j === i ? v : x)))} />
        </fieldset>
      ))}

      {error && <p className={errorBox}><AlertCircle className="w-4 h-4 shrink-0" /> {error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Register Squad
      </button>
    </form>
  );
};

/* ---------------------------------------------------------------- */
export const HackathonRegistrationModal = ({ isOpen, onClose, hackathon, onRegistrationSuccess, onOpenWorkspace }) => {
  if (!isOpen || !hackathon) return null;
  const individual = isAdminFormed(hackathon);
  const open = (creds) => {
    onClose();
    onOpenWorkspace?.(creds);
  };

  return (
    <div className="sheet-overlay z-[110]" role="dialog" aria-modal="true" aria-labelledby="hk-reg-title">
      <div className="sheet-panel bg-white">
        <header className="sticky top-0 z-10 bg-slate-900">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-3">
              <span className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                {individual ? <UserPlus className="w-4 h-4 text-blue-300" /> : <Users className="w-4 h-4 text-blue-300" />}
              </span>
              <div className="min-w-0">
                <h2 id="hk-reg-title" className="text-base font-extrabold text-white">{individual ? 'Register Yourself' : 'Register Your Squad'}</h2>
                <p className="text-xs text-slate-300 truncate">{hackathon.title}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-white bg-white/10 hover:bg-white/20 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-6 sm:py-8">
          {individual ? (
            <SelfRegisterForm hackathon={hackathon} onOpenWorkspace={open} />
          ) : (
            <SquadRegisterForm hackathon={hackathon} onOpenWorkspace={open} onRegistered={onRegistrationSuccess} />
          )}
        </div>
      </div>
    </div>
  );
};

export default HackathonRegistrationModal;
