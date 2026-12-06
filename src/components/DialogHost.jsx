import { useEffect, useRef, useState } from 'react';
import { subscribeDialogs } from '../lib/uiDialogs';

export const DialogHost = () => {
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const current = items[0];

  useEffect(() => subscribeDialogs((item) => setItems((prev) => [...prev, item])), []);

  useEffect(() => {
    if (current?.type === 'prompt') {
      setText(current.defaultValue || '');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [current]);

  if (!current) return null;

  const close = (value) => {
    current.resolve(value);
    setItems((prev) => prev.slice(1));
  };
  const cancelValue = current.type === 'confirm' ? false : current.type === 'prompt' ? null : undefined;
  const okValue = current.type === 'confirm' ? true : current.type === 'prompt' ? text : undefined;

  return (
    <div className="sheet-overlay z-[2000]" onClick={() => close(cancelValue)}>
      <div
        className="sheet-panel p-6 md:flex md:flex-col md:justify-center"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full max-w-lg mx-auto space-y-4">
          <h3 className="text-lg font-bold text-slate-900">{current.title}</h3>
          <p className="text-sm text-slate-600 whitespace-pre-line">{current.message}</p>
          {current.type === 'prompt' && (
            <input
              ref={inputRef}
              className="form-input text-sm"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && close(text)}
            />
          )}
          <div className="flex gap-3 pt-2">
            {current.type !== 'notice' && (
              <button
                type="button"
                onClick={() => close(cancelValue)}
                className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => close(okValue)}
              className={`flex-1 py-3 rounded-xl text-sm font-semibold text-white ${
                current.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-slate-900 hover:bg-slate-800'
              }`}
            >
              {current.type === 'notice' ? 'OK' : current.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
