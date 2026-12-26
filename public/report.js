// Sends uncaught errors of the Mini App to the server. Loaded before app.js; must never throw.
(() => {
  let left = 5;
  const strip = (s) => String(s || '').replace(/[?#][^\s):]*/g, '');
  const send = (message, source, line, col, stack) => {
    if (left-- <= 0) return;
    try {
      fetch('/api/client-error', {
        method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: strip(message).slice(0, 300), source: strip(source).slice(0, 200), line, col, stack: strip(stack).slice(0, 1200) }),
      }).catch(() => {});
    } catch { /* nothing to do */ }
  };
  addEventListener('error', (e) => send(e.message || 'Error: resource failed', e.filename || e.target?.src || e.target?.href, e.lineno, e.colno, e.error?.stack), true);
  addEventListener('unhandledrejection', (e) => send(`UnhandledRejection ${e.reason?.name || ''}: ${e.reason?.message || e.reason}`, '', 0, 0, e.reason?.stack));
})();
