import React from 'react';

/** Animated completed tick: green check with a blue ring and a soft blue pulse. */
export const SuccessTick = ({ size = 120 }) => (
  <div className="relative mx-auto success-tick-pop" style={{ width: size, height: size }}>
    <span className="absolute inset-0 rounded-full bg-blue-500/30 success-tick-pulse" aria-hidden="true" />
    <svg viewBox="0 0 110 110" width={size} height={size} className="relative" aria-hidden="true">
      <circle cx="55" cy="55" r="48" fill="#ECFDF5" />
      <circle cx="55" cy="55" r="48" fill="none" stroke="#2563EB" strokeWidth="5" strokeLinecap="round" className="success-tick-ring" transform="rotate(-90 55 55)" />
      <path d="M33 57 L48 71 L78 40" fill="none" stroke="#16A34A" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" className="success-tick-check" />
    </svg>
  </div>
);

/** Full-screen completion screen. */
export const SuccessScreen = ({ title, children, actionLabel = 'Done', onDone }) => (
  <div className="fixed inset-0 z-[140] bg-white flex items-center justify-center p-6 overflow-y-auto" role="status" aria-live="polite">
    <div className="max-w-md w-full text-center space-y-5">
      <SuccessTick />
      <h2 className="text-2xl font-extrabold text-slate-900">{title}</h2>
      <div className="text-sm text-slate-600 leading-relaxed space-y-2">{children}</div>
      {onDone && (
        <button type="button" onClick={onDone} className="w-full px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer">
          {actionLabel}
        </button>
      )}
    </div>
  </div>
);
