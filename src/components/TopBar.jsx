import { s } from '../lib/style.js';

export default function TopBar({ V }) {
  const t = V.t;
  return (
    <div style={s(`position:sticky;top:0;z-index:50;background:${t.navBg};backdrop-filter:blur(10px);border-bottom:1px solid ${t.navBorder}`)}>
      <div style={s('max-width:1280px;margin:0 auto;padding:0 26px;height:62px;display:flex;align-items:center;gap:22px')}>
        <div onClick={V.goHome} style={s('display:flex;align-items:center;gap:11px;cursor:pointer;flex:none')}>
          <div style={s(`width:33px;height:33px;border-radius:9px;background:${t.primary};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:16px;box-shadow:0 2px 8px ${t.primaryShadow}`)}>◆</div>
          <div style={s('line-height:1.05')}>
            <div style={s(`font-weight:700;font-size:16px;letter-spacing:-.01em;color:${t.navInk}`)}>CertChain</div>
            <div style={s(`font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;color:${t.navMuted}`)}>Portfolio · Verified on-chain</div>
          </div>
        </div>
        <div style={s('margin-left:auto;display:flex;align-items:center;gap:13px')}>
          <div style={s(`display:flex;align-items:center;gap:6px;padding:5px 8px;background:${t.navChip};border-radius:999px;border:1px solid ${t.navBorder}`)}>
            {V.themeDots.map((dot, i) => (
              <div key={i} onClick={dot.go} title={dot.name} className="lift" style={s(`width:17px;height:17px;border-radius:50%;cursor:pointer;background:${dot.color};border:2px solid ${dot.ring}`)}></div>
            ))}
          </div>
          <div onClick={V.toggleLang} style={s(`font-size:12.5px;font-weight:600;cursor:pointer;color:${t.navMuted};padding:6px 10px;border-radius:8px;border:1px solid ${t.navBorder}`)}>{V.langLabel}</div>
          {V.inApp && (
            <div style={s('display:flex;align-items:center;gap:9px')}>
              <div style={s('text-align:right;line-height:1.15')}><div style={s(`font-size:13px;font-weight:600;color:${t.navInk}`)}>{V.me.name}</div><div style={s(`font-size:10.5px;color:${t.navMuted}`)}>{V.me.roleLabel}</div></div>
              <div style={s(`width:33px;height:33px;border-radius:50%;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px`)}>{V.me.initials}</div>
              <div onClick={V.goHome} title="ออกจากระบบ" style={s(`cursor:pointer;color:${t.navMuted};font-size:16px;padding:4px`)}>⏻</div>
            </div>
          )}
          {V.notInApp && (
            <div onClick={V.goLogin} className="btnp" style={s(`padding:9px 18px;border-radius:9px;background:${t.primary};color:#fff;font-weight:600;font-size:13.5px;cursor:pointer;white-space:nowrap;box-shadow:0 2px 10px ${t.primaryShadow}`)}>{V.tx.signin}</div>
          )}
        </div>
      </div>
    </div>
  );
}
