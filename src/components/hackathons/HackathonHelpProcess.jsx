import React from 'react';
import { Users, UserPlus, KeyRound, EyeOff, Lock, Timer, Send, CheckCircle2 } from 'lucide-react';

const SQUAD = [
  [Users, 'Register your squad', 'The team leader enters the team name, college and every member’s name, roll number, branch, section, email and mobile.'],
  [KeyRound, 'Get the team login', 'A Team ID and password are shown once. The team leader uses them in Squad Login.'],
  [Lock, 'Lock a problem statement', 'When the organiser releases the statements, the team leader locks one. It locks for the whole team instantly.']
];

const INDIVIDUAL = [
  [UserPlus, 'Register yourself', 'Fill in your name, roll number, branch, section, email and mobile, from the hackathon page or the organiser’s QR code.'],
  [KeyRound, 'Get your login', 'A Participant ID and password are shown once. The organiser forms random teams; you see your teammates after signing in.'],
  [Lock, 'Lock a problem statement', 'Any teammate can lock one statement after release. It locks for everyone in the team instantly.']
];

const COMMON = [
  [EyeOff, 'Statements are released by the organiser', 'Until then they stay hidden. They appear in Squad Login without refreshing.'],
  [Timer, 'The countdown starts', 'When the organiser starts the hackathon, every registered team sees the same live countdown to the submission end time.'],
  [Send, 'Submit before time runs out', 'Proposed solution, description, test login, deployed URL and source repository. GitHub repositories must be public.'],
  [CheckCircle2, 'Done', 'You see a confirmation screen. Any teammate can update the submission until the time ends.']
];

const Step = ({ n, icon: Icon, title, text }) => (
  <li className="flex gap-4">
    <div className="flex flex-col items-center">
      <span className="w-9 h-9 rounded-full bg-slate-900 text-white text-sm font-bold flex items-center justify-center shrink-0">{n}</span>
    </div>
    <div className="pb-5">
      <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><Icon className="w-4 h-4 text-blue-700" /> {title}</p>
      <p className="text-sm text-slate-700 leading-relaxed mt-0.5">{text}</p>
    </div>
  </li>
);

/** Plain step-by-step guide for both registration types. */
export const HackathonHelpProcess = () => (
  <section className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-8" aria-labelledby="hk-how-title">
    <div>
      <h2 id="hk-how-title" className="text-xl font-extrabold text-slate-900">How it works</h2>
      <p className="text-sm text-slate-600 mt-1">Each hackathon uses one of two registration types, shown on its page.</p>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {[['Squad registration', 'Team leader registers the team', SQUAD], ['Individual registration', 'Organiser forms random teams', INDIVIDUAL]].map(([title, sub, steps]) => (
        <div key={title} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
          <p className="text-xs font-semibold text-slate-600 mb-4">{sub}</p>
          <ol>
            {steps.map(([icon, t, text], i) => <Step key={t} n={i + 1} icon={icon} title={t} text={text} />)}
          </ol>
        </div>
      ))}
    </div>

    <div>
      <h3 className="text-base font-extrabold text-slate-900 mb-4">Then, for everyone</h3>
      <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
        {COMMON.map(([icon, t, text], i) => <Step key={t} n={i + 4} icon={icon} title={t} text={text} />)}
      </ol>
    </div>
  </section>
);

export default HackathonHelpProcess;
