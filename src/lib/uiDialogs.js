// In-app replacements for window.alert / confirm / prompt.
// They render as a bottom sheet on mobile and a full-screen page on desktop (see <DialogHost />).
let listener = null;
const queue = [];

const push = (dialog) =>
  new Promise((resolve) => {
    const item = { ...dialog, resolve };
    if (listener) listener(item);
    else queue.push(item);
  });

export const subscribeDialogs = (fn) => {
  listener = fn;
  while (queue.length) fn(queue.shift());
  return () => {
    if (listener === fn) listener = null;
  };
};

// Resolves true/false.
export const confirmAction = (message, { title = 'Please confirm', confirmLabel = 'Confirm', danger = false } = {}) =>
  push({ type: 'confirm', title, message, confirmLabel, danger });

// Resolves the entered text, or null when cancelled.
export const promptAction = (message, defaultValue = '', { title = 'Enter details', confirmLabel = 'Submit' } = {}) =>
  push({ type: 'prompt', title, message, defaultValue, confirmLabel });

// Fire-and-forget notice.
export const notify = (message, { title = 'Notice' } = {}) => push({ type: 'notice', title, message });
