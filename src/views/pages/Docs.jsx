import { s } from '../../lib/style.js';

export default function Docs({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;flex-wrap:wrap;gap:12px')}>
        <h1 style={s(`margin:0;font-size:24px;font-weight:700;color:${t.ink}`)}>{V.docsTitle}</h1>
        <div style={s(`display:flex;align-items:center;gap:9px;padding:9px 14px;background:${t.surface};border:1px solid ${t.border};border-radius:10px;min-width:240px`)}><span style={s(`color:${t.muted}`)}>⌕</span><input value={V.search} onChange={V.onSearch} placeholder="ค้นหาเอกสาร…" style={s(`border:none;flex:1;font-size:13.5px;background:transparent;color:${t.ink}`)} /></div>
      </div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;overflow:hidden;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        <div style={s(`display:grid;grid-template-columns:44px 1fr 180px 130px 90px;gap:14px;padding:13px 22px;background:${t.surfaceAlt};font-size:11.5px;font-weight:600;color:${t.muted};text-transform:uppercase;letter-spacing:.05em`)}><div></div><div>เอกสาร / กิจกรรม</div><div>ผู้ออก</div><div>วันที่</div><div>สถานะ</div></div>
        {V.docRows.map((c, i) => (<div key={i} onClick={c.open} className="row" style={s(`display:grid;grid-template-columns:44px 1fr 180px 130px 90px;gap:14px;padding:15px 22px;align-items:center;cursor:pointer;border-top:1px solid ${t.border}`)}><div style={s(`width:36px;height:36px;border-radius:9px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:16px`)}>{c.icon}</div><div style={s('min-width:0')}><div style={s(`font-size:14px;font-weight:600;color:${t.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap`)}>{c.title}</div><div className="mono" style={s(`font-size:10.5px;color:${t.muted}`)}>{c.cid}</div></div><div style={s(`font-size:13px;color:${t.muted}`)}>{c.issuer}</div><div className="mono" style={s(`font-size:12px;color:${t.muted}`)}>{c.date}</div><div><span style={s(`display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;font-size:11px;font-weight:600;background:${c.stBg};color:${c.stColor}`)}>{c.stIcon}{c.stShort}</span></div></div>))}
      </div>
      {V.sVerifyLegend && (
        <div style={s(`display:flex;gap:22px;margin-top:18px;flex-wrap:wrap;font-size:12.5px;color:${t.muted}`)}>
          <div style={s('display:flex;align-items:center;gap:7px')}><span style={s(`width:18px;height:18px;border-radius:50%;background:${t.goodSoft};color:${t.good};display:flex;align-items:center;justify-content:center;font-size:11px`)}>✓</span>ผ่านการรับรองจากสถาบัน</div>
          <div style={s('display:flex;align-items:center;gap:7px')}><span style={s(`width:18px;height:18px;border-radius:50%;background:${t.amberSoft};color:${t.amber};display:flex;align-items:center;justify-content:center;font-size:11px`)}>?</span>ยังไม่ผ่านการตรวจสอบ</div>
          <div style={s('display:flex;align-items:center;gap:7px')}><span style={s(`width:18px;height:18px;border-radius:50%;background:${t.redSoft};color:${t.red};display:flex;align-items:center;justify-content:center;font-size:11px`)}>✕</span>ถูกเพิกถอน</div>
        </div>
      )}
    </div>
  );
}
