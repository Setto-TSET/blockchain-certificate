import { s } from '../../lib/style.js';

export function InstitutionHome({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s(`font-size:13px;color:${t.muted}`)}>แดชบอร์ดสถาบัน</div>
      <h1 style={s(`margin:4px 0 24px;font-size:26px;font-weight:700;color:${t.ink}`)}>มหาวิทยาลัยเทคโนโลยีราชมงคลล้านนา ตาก</h1>
      <div style={s('display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:30px')}>
        {V.instStats.map((st2, i) => (<div key={i} style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:13px;padding:18px 20px;box-shadow:0 1px 3px ${t.cardShadow}`)}><div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:10px')}><span style={s(`font-size:12px;color:${t.muted}`)}>{st2.label}</span><span style={s(`width:28px;height:28px;border-radius:8px;background:${st2.tint};color:${st2.color};display:flex;align-items:center;justify-content:center;font-size:13px`)}>{st2.icon}</span></div><div className="mono" style={s(`font-size:25px;font-weight:600;color:${t.ink}`)}>{st2.value}</div></div>))}
      </div>
      <div style={s(`font-size:16px;font-weight:700;color:${t.ink};margin-bottom:14px`)}>นักศึกษาในระบบ</div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;overflow:hidden;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        {V.instMembers.map((m, i) => (<div key={i} onClick={m.open} className="row" style={s(`display:flex;align-items:center;gap:14px;padding:14px 22px;cursor:pointer;border-top:1px solid ${t.border}`)}><div style={s(`width:40px;height:40px;border-radius:50%;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px`)}>{m.initials}</div><div style={s('flex:1')}><div style={s(`font-size:14px;font-weight:600;color:${t.ink}`)}>{m.name}</div><div style={s(`font-size:12px;color:${t.muted}`)}>{m.email}</div></div><span style={s(`display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:${m.stBg};color:${m.stColor}`)}>{m.stIcon}{m.stLabel}</span></div>))}
      </div>
    </div>
  );
}

export function InstitutionInfo({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:760px')}>
      <h1 style={s(`margin:0 0 22px;font-size:24px;font-weight:700;color:${t.ink}`)}>ข้อมูลสถาบัน</h1>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:16px;padding:28px 30px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        <div style={s(`display:flex;align-items:center;gap:18px;margin-bottom:26px;padding-bottom:24px;border-bottom:1px solid ${t.border}`)}>
          <div style={s(`width:72px;height:72px;border-radius:16px;background:${t.primary};color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:600`)}>มท</div>
          <div className="btnp" style={s(`padding:9px 16px;border-radius:9px;border:1px solid ${t.border};font-size:13px;font-weight:600;cursor:pointer;color:${t.ink}`)}>เปลี่ยนตราสัญลักษณ์</div>
        </div>
        <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:16px 20px')}>
          <div style={s('grid-column:1/3')}><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ชื่อสถาบัน</label><input defaultValue="มหาวิทยาลัยเทคโนโลยีราชมงคลล้านนา ตาก" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>อีเมลติดต่อ</label><input defaultValue="contact@rmutl-tak.ac.th" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>เว็บไซต์</label><input defaultValue="www.rmutl.ac.th" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div style={s('grid-column:1/3')}><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ที่อยู่</label><input defaultValue="41 ม.7 ต.ไม้งาม อ.เมือง จ.ตาก 63000" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
        </div>
        <div style={s('display:flex;justify-content:flex-end;margin-top:22px')}><div onClick={V.saveToast} className="btnp" style={s(`padding:11px 26px;border-radius:11px;background:${t.primary};color:#fff;font-weight:600;font-size:14px;cursor:pointer;box-shadow:0 3px 12px ${t.primaryShadow}`)}>บันทึก</div></div>
      </div>
    </div>
  );
}

export function InstitutionRevoke({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <h1 style={s(`margin:0 0 6px;font-size:24px;font-weight:700;color:${t.ink}`)}>เพิกถอนเกียรติบัตร</h1>
      <p style={s(`margin:0 0 22px;font-size:14px;color:${t.muted}`)}>เลือกเอกสารที่ต้องการเพิกถอน แล้วระบุเหตุผล · เลือกได้หลายรายการ</p>
      <div style={s('display:grid;grid-template-columns:1.4fr 1fr;gap:20px;align-items:start')}>
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;overflow:hidden;box-shadow:0 1px 3px ${t.cardShadow}`)}>
          <div style={s(`display:flex;align-items:center;gap:9px;padding:13px 18px;border-bottom:1px solid ${t.border}`)}><span style={s(`color:${t.muted}`)}>⌕</span><input value={V.search} onChange={V.onSearch} placeholder="ค้นหาชื่อกิจกรรม…" style={s(`border:none;flex:1;font-size:13.5px;background:transparent;color:${t.ink}`)} /></div>
          {V.revokeRows.map((c, i) => (<div key={i} onClick={c.toggle} className="row" style={s(`display:flex;align-items:center;gap:13px;padding:14px 18px;cursor:pointer;border-top:1px solid ${t.border};background:${c.rowBg}`)}><div style={s(`width:20px;height:20px;border-radius:6px;border:2px solid ${c.boxBorder};background:${c.boxBg};display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;flex:none`)}>{c.check}</div><div style={s('flex:1;min-width:0')}><div style={s(`font-size:13.5px;font-weight:600;color:${t.ink}`)}>{c.title}</div><div style={s(`font-size:11.5px;color:${t.muted}`)}>{c.holder} · {c.date}</div></div></div>))}
        </div>
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px 24px;box-shadow:0 1px 3px ${t.cardShadow};position:sticky;top:82px`)}>
          <div style={s(`font-size:14.5px;font-weight:700;color:${t.ink};margin-bottom:6px`)}>รายการที่เลือก</div>
          <div className="mono" style={s(`font-size:26px;font-weight:600;color:${t.primary};margin-bottom:18px`)}>{V.revokeCount}</div>
          <label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>เหตุผลในการเพิกถอน</label>
          <div style={s('display:flex;flex-direction:column;gap:7px;margin-bottom:16px')}>
            {V.revokeReasons.map((r, i) => (<div key={i} onClick={r.go} style={s(`display:flex;align-items:center;gap:9px;padding:9px 12px;border:1px solid ${r.border};border-radius:9px;cursor:pointer;font-size:13px;color:${t.ink};background:${r.bg}`)}><span style={s(`width:15px;height:15px;border-radius:50%;border:2px solid ${r.dotBorder};background:${r.dotBg};flex:none`)}></span>{r.label}</div>))}
          </div>
          <div onClick={V.confirmRevoke} className="btnp" style={s(`width:100%;padding:12px;border-radius:11px;background:${V.revokeBtnBg};color:#fff;font-weight:600;font-size:14px;cursor:pointer;text-align:center;opacity:${V.revokeBtnOpacity}`)}>ยืนยันการเพิกถอน</div>
          <div style={s(`font-size:11px;color:${t.muted};text-align:center;margin-top:10px`)}>ระบบจะบันทึกวันที่เพิกถอน และอัปเดตสถานะบนบล็อกเชนอัตโนมัติ</div>
        </div>
      </div>
    </div>
  );
}
