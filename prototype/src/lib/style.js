// Parse a CSS declaration string into a React style object.
// Lets us keep the original design's inline styles verbatim, including
// CSS custom properties (e.g. "--primary:#1c3f7c").
export function s(css) {
  const o = {};
  String(css).split(';').forEach((d) => {
    d = d.trim();
    if (!d) return;
    const i = d.indexOf(':');
    if (i < 0) return;
    const k = d.slice(0, i).trim();
    const v = d.slice(i + 1).trim();
    if (k.startsWith('--')) { o[k] = v; return; }
    o[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
  });
  return o;
}
