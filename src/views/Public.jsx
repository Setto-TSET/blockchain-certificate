import { s } from '../lib/style.js';

export function PublicProfile({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:900px;margin:0 auto;padding:34px 26px 70px')}>
      <div onClick={V.goHome} style={s(`font-size:13px;color:${t.muted};cursor:pointer;margin-bottom:18px`)}>← กลับหน้าค้นหา</div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:18px;overflow:hidden;box-shadow:0 8px 30px ${t.cardShadow}`)}>
        <div style={s(`height:96px;background:${t.primary};position:relative`)}><div style={s('position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.1) 1px,transparent 1px);background-size:20px 20px')}></div></div>
        <div style={s('padding:0 34px 30px')}>
          <div style={s('display:flex;align-items:flex-end;gap:18px;margin-top:-40px;margin-bottom:8px')}>
            <div style={s(`width:88px;height:88px;border-radius:22px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:600;border:4px solid ${t.surface};flex:none`)}>{V.pub.initials}</div>
            <div style={s('flex:1;padding-bottom:6px')}><div style={s(`font-size:24px;font-weight:700;color:${t.ink}`)}>{V.pub.name}</div><div style={s(`font-size:13.5px;color:${t.muted}`)}>{V.pub.inst}</div></div>
            <div style={s(`display:inline-flex;align-items:center;gap:6px;padding:6px 13px;border-radius:999px;font-size:12.5px;font-weight:600;background:${V.pub.stBg};color:${V.pub.stColor};margin-bottom:8px`)}>{V.pub.stIcon}{V.pub.stLabel}</div>
          </div>
          <p style={s(`font-size:14px;line-height:1.65;color:${t.muted};max-width:560px`)}>{V.pub.bio}</p>
          <div style={s('display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 26px')}>
            {V.pub.skills.map((sk, i) => (<div key={i} style={s(`padding:6px 13px;border-radius:999px;background:${t.surfaceAlt};font-size:12.5px;font-weight:500;color:${t.ink}`)}>{sk}</div>))}
          </div>
          <div style={s(`font-size:15px;font-weight:700;color:${t.ink};margin-bottom:14px`)}>ใบเกียรติบัตร ({V.pub.certN})</div>
          <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:12px')}>
            {V.pubCerts.map((c, i) => (
              <div key={i} onClick={c.open} className="lift cardh" style={s(`cursor:pointer;display:flex;align-items:center;gap:13px;padding:14px 16px;border:1px solid ${t.border};border-radius:12px`)}>
                <div style={s(`width:40px;height:40px;border-radius:10px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:18px;flex:none`)}>{c.icon}</div>
                <div style={s('flex:1;min-width:0')}><div style={s(`font-size:14px;font-weight:600;color:${t.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap`)}>{c.title}</div><div style={s(`font-size:11.5px;color:${t.muted}`)}>{c.issuer}</div></div>
                <div style={s(`color:${c.stColor};font-size:15px`)}>{c.stIcon}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PublicInstitution({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:860px;margin:0 auto;padding:34px 26px 70px')}>
      <div onClick={V.goHome} style={s(`font-size:13px;color:${t.muted};cursor:pointer;margin-bottom:18px`)}>← กลับหน้าค้นหา</div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:18px;padding:34px;box-shadow:0 8px 30px ${t.cardShadow}`)}>
        <div style={s('display:flex;align-items:center;gap:20px;margin-bottom:26px')}>
          <div style={s(`width:78px;height:78px;border-radius:18px;background:${t.primary};color:#fff;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:600;flex:none`)}>{V.pubI.initials}</div>
          <div style={s('flex:1')}><div style={s(`font-size:23px;font-weight:700;color:${t.ink}`)}>{V.pubI.name}</div><div style={s(`font-size:13.5px;color:${t.muted};margin-top:2px`)}>{V.pubI.loc}</div></div>
          <div style={s(`display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;font-size:12.5px;font-weight:600;background:${V.pubI.stBg};color:${V.pubI.stColor}`)}>{V.pubI.stIcon}{V.pubI.stLabel}</div>
        </div>
        <div style={s('display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:24px')}>
          {V.pubIStats.map((st2, i) => (<div key={i} style={s(`background:${t.surfaceAlt};border-radius:13px;padding:18px 20px`)}><div className="mono" style={s(`font-size:24px;font-weight:600;color:${t.primary}`)}>{st2.v}</div><div style={s(`font-size:12px;color:${t.muted};margin-top:3px`)}>{st2.l}</div></div>))}
        </div>
        <div style={s(`display:grid;grid-template-columns:1fr 1fr;gap:12px 30px;font-size:13.5px;padding-top:6px;border-top:1px solid ${t.border}`)}>
          <div style={s('padding-top:16px')}><div style={s(`color:${t.muted};font-size:12px`)}>อีเมลติดต่อ</div><div style={s('font-weight:500;margin-top:2px')}>contact@rmutl-tak.ac.th</div></div>
          <div style={s('padding-top:16px')}><div style={s(`color:${t.muted};font-size:12px`)}>เว็บไซต์</div><div style={s(`font-weight:500;margin-top:2px;color:${t.primary}`)}>www.rmutl.ac.th</div></div>
        </div>
      </div>
    </div>
  );
}
