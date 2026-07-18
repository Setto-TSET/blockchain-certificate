import { s } from '../lib/style.js';

export default function Toast({ V }) {
  const t = V.t;
  return (
    <div style={s(`position:fixed;bottom:26px;left:50%;transform:translateX(-50%);z-index:80;background:${t.ink};color:#fff;padding:13px 22px;border-radius:11px;font-size:13.5px;font-weight:500;box-shadow:0 10px 30px rgba(0,0,0,.28);display:flex;align-items:center;gap:9px`)}>✓ {V.toastMsg}</div>
  );
}
