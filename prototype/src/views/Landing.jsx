import { s } from '../lib/style.js';

export default function Landing({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s(`position:relative;overflow:hidden;background:${t.heroBg};border-bottom:1px solid ${t.border}`)}>
        <div style={s(`position:absolute;inset:0;background-image:radial-gradient(${t.dot} 1px,transparent 1px);background-size:26px 26px;opacity:.5`)}></div>
        <div style={s('position:relative;max-width:1000px;margin:0 auto;padding:70px 26px 54px;text-align:center')}>
          <div style={s(`display:inline-flex;align-items:center;gap:8px;padding:6px 13px;border-radius:999px;background:${t.primarySoft};color:${t.primary};font-size:12.5px;font-weight:600;margin-bottom:20px`)}><span style={s(`width:7px;height:7px;border-radius:50%;background:${t.good}`)}></span>{V.tx.badge}</div>
          <h1 style={s(`margin:0 0 16px;font-size:44px;line-height:1.12;letter-spacing:-.02em;font-weight:700;color:${t.ink};text-wrap:balance`)}>{V.tx.heroTitle}</h1>
          <p style={s(`margin:0 auto 30px;font-size:17px;line-height:1.6;color:${t.muted};max-width:620px`)}>{V.tx.heroSub}</p>
          <div style={s(`max-width:600px;margin:0 auto;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 18px;background:${t.surface};border:1px solid ${t.border};border-radius:14px;box-shadow:0 10px 30px ${t.cardShadow}`)}>
            <span style={s(`color:${t.muted};font-size:18px`)}>⌕</span>
            <input value={V.search} onChange={V.onSearch} placeholder="ค้นหาชื่อสมาชิก หรือสถาบันการศึกษา…" style={s(`border:none;flex:1;font-size:15px;background:transparent;color:${t.ink}`)} />
            <div className="btnp" style={s(`padding:11px 22px;border-radius:9px;background:${t.primary};color:#fff;font-weight:600;font-size:14px;cursor:pointer`)}>ค้นหา</div>
          </div>
        </div>
      </div>

      <div style={s('max-width:1180px;margin:0 auto;padding:38px 26px 70px')}>
        <div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;flex-wrap:wrap;gap:14px')}>
          <div style={s(`display:flex;gap:6px;padding:5px;background:${t.surface};border:1px solid ${t.border};border-radius:11px`)}>
            {V.dirTabs.map((tb, i) => (<div key={i} onClick={tb.go} style={s(`padding:9px 20px;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;color:${tb.color};background:${tb.bg}`)}>{tb.label}</div>))}
          </div>
          <div style={s(`font-size:13px;color:${t.muted}`)}>{V.dirCount} รายการ</div>
        </div>

        {V.dirMembers && (
          <div style={s('display:grid;grid-template-columns:repeat(4,1fr);gap:16px')}>
            {V.visMembers.map((m, i) => (
              <div key={i} onClick={m.open} className="lift cardh" style={s(`cursor:pointer;background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px 20px;box-shadow:0 1px 3px ${t.cardShadow};text-align:center`)}>
                <div style={s(`width:60px;height:60px;border-radius:50%;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:600;margin:0 auto 14px`)}>{m.initials}</div>
                <div style={s(`font-size:15.5px;font-weight:700;color:${t.ink}`)}>{m.name}</div>
                <div style={s(`font-size:12.5px;color:${t.muted};margin:3px 0 12px`)}>{m.inst}</div>
                <div style={s(`display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:999px;font-size:11.5px;font-weight:600;background:${m.stBg};color:${m.stColor}`)}>{m.stIcon}{m.stLabel}</div>
              </div>
            ))}
          </div>
        )}
        {V.dirInsts && (
          <div style={s('display:grid;grid-template-columns:repeat(3,1fr);gap:16px')}>
            {V.visInsts.map((i2, i) => (
              <div key={i} onClick={i2.open} className="lift cardh" style={s(`cursor:pointer;background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px;box-shadow:0 1px 3px ${t.cardShadow};display:flex;align-items:center;gap:16px`)}>
                <div style={s(`width:56px;height:56px;border-radius:13px;background:${t.primary};color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:600;flex:none`)}>{i2.initials}</div>
                <div style={s('flex:1;min-width:0')}>
                  <div style={s(`font-size:15.5px;font-weight:700;color:${t.ink};line-height:1.25`)}>{i2.name}</div>
                  <div style={s(`font-size:12.5px;color:${t.muted};margin:2px 0 9px`)}>{i2.loc}</div>
                  <div style={s(`display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:${i2.stBg};color:${i2.stColor}`)}>{i2.stIcon}{i2.stLabel}</div>
                </div>
                <div style={s('text-align:center;flex:none')}><div className="mono" style={s(`font-size:20px;font-weight:600;color:${t.primary}`)}>{i2.count}</div><div style={s(`font-size:10px;color:${t.muted}`)}>ใบรับรอง</div></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
