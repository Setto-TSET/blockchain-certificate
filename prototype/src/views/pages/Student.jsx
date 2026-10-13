import { s } from '../../lib/style.js';

export function StudentHome({ V }) {
  const t = V.t;
  return (
    <div className="fade">
      <div style={s(`font-size:13px;color:${t.muted}`)}>แฟ้มสะสมผลงานดิจิทัล</div>
      <h1 style={s(`margin:4px 0 24px;font-size:27px;font-weight:700;color:${t.ink}`)}>สวัสดี, {V.me.name}</h1>
      <div style={s('display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:30px')}>
        {V.stuStats.map((st2, i) => (<div key={i} style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:13px;padding:18px 20px;box-shadow:0 1px 3px ${t.cardShadow}`)}><div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:10px')}><span style={s(`font-size:12px;color:${t.muted}`)}>{st2.label}</span><span style={s(`width:28px;height:28px;border-radius:8px;background:${st2.tint};color:${st2.color};display:flex;align-items:center;justify-content:center;font-size:13px`)}>{st2.icon}</span></div><div className="mono" style={s(`font-size:25px;font-weight:600;color:${t.ink}`)}>{st2.value}</div></div>))}
      </div>
      <div style={s(`font-size:16px;font-weight:700;color:${t.ink};margin-bottom:14px`)}>เอกสารล่าสุด</div>
      <div style={s('display:grid;grid-template-columns:repeat(3,1fr);gap:15px')}>
        {V.myCerts.map((c, i) => (<div key={i} onClick={c.open} className="lift cardh" style={s(`cursor:pointer;background:${t.surface};border:1px solid ${t.border};border-radius:14px;overflow:hidden;box-shadow:0 1px 3px ${t.cardShadow}`)}><div style={s(`height:5px;background:${c.accent}`)}></div><div style={s('padding:18px')}><div style={s('display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px')}><div style={s(`width:38px;height:38px;border-radius:10px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:17px`)}>{c.icon}</div><div style={s(`display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;font-size:11px;font-weight:600;background:${c.stBg};color:${c.stColor}`)}>{c.stIcon}{c.stLabel}</div></div><div style={s(`font-size:14.5px;font-weight:700;color:${t.ink};line-height:1.3`)}>{c.title}</div><div style={s(`font-size:12px;color:${t.muted};margin-top:3px`)}>{c.issuer} · {c.date}</div></div></div>))}
      </div>
    </div>
  );
}

export function StudentProfile({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:820px')}>
      <div style={s('display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;flex-wrap:wrap;gap:12px')}>
        <h1 style={s(`margin:0;font-size:24px;font-weight:700;color:${t.ink}`)}>ข้อมูลส่วนตัว</h1>
        <div style={s('display:flex;gap:9px')}>
          <div onClick={V.togglePrivacy} className="btnp" style={s(`padding:9px 16px;border-radius:9px;border:1px solid ${t.border};font-size:13px;font-weight:600;cursor:pointer;color:${t.ink}`)}>⚙ ความเป็นส่วนตัว</div>
          <div onClick={V.shareProfile} className="btnp" style={s(`padding:9px 16px;border-radius:9px;background:${t.primary};color:#fff;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 3px 12px ${t.primaryShadow}`)}>↗ แชร์โปรไฟล์</div>
        </div>
      </div>
      {V.privacyOpen && (
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px 24px;margin-bottom:18px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
          <div style={s(`font-size:14.5px;font-weight:700;color:${t.ink};margin-bottom:14px`)}>ตั้งค่าความเป็นส่วนตัว</div>
          {V.privacyRows.map((p, i) => (<div key={i} style={s(`display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:1px solid ${t.border}`)}><div><div style={s(`font-size:13.5px;font-weight:500;color:${t.ink}`)}>{p.label}</div><div style={s(`font-size:11.5px;color:${t.muted}`)}>{p.desc}</div></div><div onClick={p.toggle} style={s(`width:42px;height:24px;border-radius:999px;background:${p.trackBg};position:relative;cursor:pointer;transition:background .18s ease;flex:none`)}><div style={s(`position:absolute;top:2px;left:${p.knobX};width:20px;height:20px;border-radius:50%;background:#fff;transition:left .18s ease;box-shadow:0 1px 3px rgba(0,0,0,.25)`)}></div></div></div>))}
        </div>
      )}
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:16px;padding:28px 30px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        <div style={s(`display:flex;align-items:center;gap:18px;margin-bottom:26px;padding-bottom:24px;border-bottom:1px solid ${t.border}`)}>
          <div style={s(`width:72px;height:72px;border-radius:50%;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:600`)}>{V.me.initials}</div>
          <div className="btnp" style={s(`padding:9px 16px;border-radius:9px;border:1px solid ${t.border};font-size:13px;font-weight:600;cursor:pointer;color:${t.ink}`)}>เปลี่ยนรูปภาพ</div>
        </div>
        <div style={s('display:grid;grid-template-columns:1fr 1fr;gap:16px 20px')}>
          <div><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ชื่อ-นามสกุล</label><input defaultValue="ธนกร ศรีวัฒน์" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>อีเมล</label><input defaultValue="thanakorn@rmutl.ac.th" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div style={s('grid-column:1/3')}><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ที่อยู่</label><input defaultValue="ตาก, ประเทศไทย" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div style={s('grid-column:1/3')}><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ทักษะความสามารถ</label><input defaultValue="React, Node.js, Solidity, UX Design" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>
          <div style={s('grid-column:1/3')}><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ประวัติโดยย่อ</label><textarea defaultValue="นักศึกษาวิศวกรรมคอมพิวเตอร์ สนใจด้าน Web3 และการพัฒนาเว็บแอปพลิเคชัน" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink};min-height:80px;resize:vertical`)}></textarea></div>
        </div>
        <div style={s('display:flex;justify-content:flex-end;margin-top:22px')}><div onClick={V.saveToast} className="btnp" style={s(`padding:11px 26px;border-radius:11px;background:${t.primary};color:#fff;font-weight:600;font-size:14px;cursor:pointer;box-shadow:0 3px 12px ${t.primaryShadow}`)}>บันทึก</div></div>
      </div>
    </div>
  );
}
