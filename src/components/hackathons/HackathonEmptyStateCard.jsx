import React from 'react';
import { CalendarClock, Trophy, ArrowRight } from 'lucide-react';

/** Shown when no hackathon is live. */
export const HackathonEmptyStateCard = ({ onViewPastEvents, onExploreRoadmaps }) => (
  <section className="max-w-2xl mx-auto rounded-2xl bg-white border border-slate-200 p-8 sm:p-12 text-center space-y-5">
    <span className="inline-flex w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 items-center justify-center">
      <CalendarClock className="w-7 h-7 text-slate-700" />
    </span>
    <div className="space-y-2">
      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">No live hackathons right now</h2>
      <p className="text-sm text-slate-600 leading-relaxed">
        The next hackathon will appear here as soon as it is announced. Check past events and winners in the meantime.
      </p>
    </div>
    <div className="flex flex-col sm:flex-row justify-center gap-3">
      {onViewPastEvents && (
        <button type="button" onClick={onViewPastEvents} className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
          <Trophy className="w-4 h-4" /> Past events
        </button>
      )}
      {onExploreRoadmaps && (
        <button type="button" onClick={onExploreRoadmaps} className="px-5 py-3 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
          Talk to us <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </div>
  </section>
);

export default HackathonEmptyStateCard;
