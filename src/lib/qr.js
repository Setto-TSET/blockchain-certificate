// Deterministic pseudo-QR generator (visual only, seeded by a string).
// Draws the three finder patterns so it reads as a QR at a glance.
export function qr(size, seed) {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const g = Array.from({ length: size }, () => Array.from({ length: size }, () => rnd() > 0.5));
  const f = (r, c) => {
    for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) {
      const rr = r + i, cc = c + j;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const b = (i >= 0 && i < 7 && j >= 0 && j < 7);
      const e = (i === 0 || i === 6 || j === 0 || j === 6);
      const k = (i >= 2 && i <= 4 && j >= 2 && j <= 4);
      g[rr][cc] = b && (e || k);
    }
  };
  f(0, 0); f(0, size - 7); f(size - 7, 0);
  return g;
}

export function qrCells(size, seed, on, off) {
  const g = qr(size, seed);
  const o = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) o.push({ bg: g[r][c] ? on : off });
  return o;
}
