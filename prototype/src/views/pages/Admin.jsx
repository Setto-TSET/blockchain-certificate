import { s } from '../../lib/style.js';

export function AdminHome({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s(`font-size:13px;color:${t.muted}`)}>ภาพรวมระบบ</div>
      <h1 style={s(`margin:4px 0 24px;font-size:26px;font-weight:700;color:${t.ink}`)}>แดชบอร์ดผู้ดูแลระบบ</h1>
      <div style={s('display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:28px')}>
        {V.admStats.map((st2, i) => (<div key={i} style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:13px;padding:18px 20px;box-shadow:0 1px 3px ${t.cardShadow}`)}><div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:10px')}><span style={s(`font-size:12px;color:${t.muted}`)}>{st2.label}</span><span style={s(`width:28px;height:28px;border-radius:8px;background:${st2.tint};color:${st2.color};display:flex;align-items:center;justify-content:center;font-size:13px`)}>{st2.icon}</span></div><div className="mono" style={s(`font-size:25px;font-weight:600;color:${t.ink}`)}>{st2.value}</div></div>))}
      </div>
      <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:16px')}>
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px 24px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
          <div style={s(`font-size:14.5px;font-weight:700;color:${t.ink};margin-bottom:16px`)}>สัดส่วนผู้ใช้งาน</div>
          {V.admBars.map((b, i) => (<div key={i} style={s('margin-bottom:15px')}><div style={s('display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:6px')}><span style={s(`color:${t.ink};font-weight:500`)}>{b.label}</span><span className="mono" style={s(`color:${t.muted}`)}>{b.value}</span></div><div style={s(`height:9px;border-radius:999px;background:${t.surfaceAlt};overflow:hidden`)}><div style={s(`height:100%;width:${b.w};background:${b.color};border-radius:999px`)}></div></div></div>))}
        </div>
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px 24px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
          <div style={s(`font-size:14.5px;font-weight:700;color:${t.ink};margin-bottom:16px`)}>สถานะการใช้งาน</div>
          <div style={s('display:flex;gap:16px')}>
            <div style={s(`flex:1;text-align:center;padding:18px;background:${t.goodSoft};border-radius:12px`)}><div className="mono" style={s(`font-size:28px;font-weight:600;color:${t.good}`)}>248</div><div style={s(`font-size:12px;color:${t.muted};margin-top:4px`)}>● ออนไลน์</div></div>
            <div style={s(`flex:1;text-align:center;padding:18px;background:${t.surfaceAlt};border-radius:12px`)}><div className="mono" style={s(`font-size:28px;font-weight:600;color:${t.muted}`)}>1,094</div><div style={s(`font-size:12px;color:${t.muted};margin-top:4px`)}>○ ออฟไลน์</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminList({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;flex-wrap:wrap;gap:12px')}>
        <h1 style={s(`margin:0;font-size:24px;font-weight:700;color:${t.ink}`)}>{V.admListTitle}</h1>
        <div style={s(`display:flex;align-items:center;gap:9px;padding:9px 14px;background:${t.surface};border:1px solid ${t.border};border-radius:10px;min-width:220px`)}><span style={s(`color:${t.muted}`)}>⌕</span><input value={V.search} onChange={V.onSearch} placeholder="ค้นหา…" style={s(`border:none;flex:1;font-size:13.5px;background:transparent;color:${t.ink}`)} /></div>
      </div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;overflow:hidden;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        {V.admRows.map((r, i) => (<div key={i} className="row" style={s(`display:flex;align-items:center;gap:14px;padding:15px 22px;border-top:1px solid ${t.border}`)}><div style={s(`width:42px;height:42px;border-radius:${r.avatarRadius};background:${r.avatarBg};color:${r.avatarColor};display:flex;align-items:center;justify-content:center;font-weight:600;font-size:15px;flex:none`)}>{r.initials}</div><div style={s('flex:1;min-width:0')}><div style={s(`font-size:14px;font-weight:600;color:${t.ink}`)}>{r.name}</div><div style={s(`font-size:12px;color:${t.muted}`)}>{r.sub}</div></div><span style={s(`display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:${r.stBg};color:${r.stColor}`)}>{r.stIcon}{r.stLabel}</span><div onClick={r.act} className="btnp" style={s(`padding:7px 14px;border-radius:8px;border:1px solid ${t.redBorder};color:${t.red};font-size:12.5px;font-weight:600;cursor:pointer`)}>{r.actLabel}</div></div>))}
      </div>
    </div>
  );
}

export function AdminRequests({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;flex-wrap:wrap;gap:12px')}>
        <div><h1 style={s(`margin:0;font-size:24px;font-weight:700;color:${t.ink}`)}>คำขอยืนยันสถานะ</h1><p style={s(`margin:4px 0 0;font-size:13.5px;color:${t.muted}`)}>ตรวจสอบตัวตนของสถาบันและสมาชิก</p></div>
        <div onClick={V.approveSelected} className="btnp" style={s(`padding:10px 20px;border-radius:10px;background:${V.approveBtnBg};color:#fff;font-size:13.5px;font-weight:600;cursor:pointer;opacity:${V.approveOpacity}`)}>อนุมัติที่เลือก ({V.reqCount})</div>
      </div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;overflow:hidden;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        {V.reqRows.map((r, i) => (<div key={i} onClick={r.toggle} className="row" style={s(`display:flex;align-items:center;gap:14px;padding:15px 22px;cursor:pointer;border-top:1px solid ${t.border};background:${r.rowBg}`)}><div style={s(`width:20px;height:20px;border-radius:6px;border:2px solid ${r.boxBorder};background:${r.boxBg};display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;flex:none`)}>{r.check}</div><div style={s(`width:42px;height:42px;border-radius:${r.avatarRadius};background:${r.avatarBg};color:${r.avatarColor};display:flex;align-items:center;justify-content:center;font-weight:600;font-size:15px;flex:none`)}>{r.initials}</div><div style={s('flex:1;min-width:0')}><div style={s(`font-size:14px;font-weight:600;color:${t.ink}`)}>{r.name}</div><div style={s(`font-size:12px;color:${t.muted}`)}>{r.sub}</div></div><span style={s(`padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:${t.amberSoft};color:${t.amber}`)}>{r.typeLabel}</span></div>))}
      </div>
    </div>
  );
}
