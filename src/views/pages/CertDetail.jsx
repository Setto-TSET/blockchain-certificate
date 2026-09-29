import { s } from '../../lib/style.js';

export default function CertDetail({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:760px')}>
      <div onClick={V.closeDetail} style={s(`font-size:13px;color:${t.muted};cursor:pointer;margin-bottom:18px`)}>← กลับ</div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:18px;overflow:hidden;box-shadow:0 8px 30px ${t.cardShadow}`)}>
        <div style={s(`height:8px;background:${V.dCert.accent}`)}></div>
        <div style={s('padding:34px 38px;position:relative')}>
          <div style={s(`position:absolute;inset:0;background-image:radial-gradient(${t.dot} 1px,transparent 1px);background-size:22px 22px;opacity:.35`)}></div>
          <div style={s('position:relative;text-align:center')}>
            <div style={s(`font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${t.muted}`)}>Certificate</div>
            <div style={s(`width:50px;height:2px;background:${V.dCert.accent};margin:12px auto 22px`)}></div>
            <div style={s(`font-size:13px;color:${t.muted};margin-bottom:6px`)}>มอบให้แก่</div>
            <div style={s(`font-size:26px;font-weight:700;color:${t.ink};margin-bottom:16px`)}>{V.dCert.holder}</div>
            <div style={s(`font-size:19px;font-weight:600;color:${V.dCert.accent};margin-bottom:22px`)}>{V.dCert.title}</div>
            <div style={s(`display:inline-flex;align-items:center;gap:8px;padding:9px 18px;border-radius:999px;font-size:14px;font-weight:600;background:${V.dCert.stBg};color:${V.dCert.stColor}`)}><span style={s('font-size:16px')}>{V.dCert.stIcon}</span>{V.dCert.stLabel}</div>
          </div>
        </div>
      </div>
      {V.dCert.revoked && (
        <div style={s(`margin-top:16px;padding:16px 20px;background:${t.redSoft};border:1px solid ${t.redBorder};border-radius:13px;display:flex;gap:12px;align-items:flex-start`)}>
          <span style={s(`color:${t.red};font-size:18px`)}>⚠</span>
          <div><div style={s(`font-size:14px;font-weight:600;color:${t.red}`)}>เอกสารนี้ถูกเพิกถอนโดยสถาบันต้นทาง</div><div style={s(`font-size:12.5px;color:${t.muted};margin-top:3px`)}>เหตุผล: {V.dCert.reason}</div></div>
        </div>
      )}
      <div style={s('display:grid;grid-template-columns:1.3fr .9fr;gap:16px;margin-top:16px')}>
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px 24px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
          <div style={s(`font-size:14px;font-weight:700;color:${t.ink};margin-bottom:16px`)}>ข้อมูลการรับรอง</div>
          <div style={s('display:grid;gap:13px;font-size:12.5px')}>
            {V.dMeta.map((m, i) => (<div key={i}><div style={s(`color:${t.muted};margin-bottom:3px`)}>{m.label}</div><div className="mono" style={s(`font-size:12px;color:${m.color};word-break:break-all`)}>{m.value}</div></div>))}
          </div>
        </div>
        <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:15px;padding:22px;box-shadow:0 1px 3px ${t.cardShadow};text-align:center`)}>
          <div style={s(`font-size:13px;font-weight:700;color:${t.ink};margin-bottom:14px`)}>ลิงก์และการตรวจสอบ</div>
          <div style={s(`width:130px;height:130px;margin:0 auto 14px;background:#fff;border:1px solid ${t.border};border-radius:11px;padding:9px;display:grid;grid-template-columns:repeat(21,1fr);grid-template-rows:repeat(21,1fr)`)}>
            {V.dQr.map((c, i) => (<div key={i} style={{ background: c.bg }}></div>))}
          </div>
          <div onClick={V.copyLink} className="btnp" style={s(`width:100%;padding:10px;border-radius:9px;background:${t.primary};color:#fff;font-weight:600;font-size:13px;cursor:pointer;margin-bottom:8px;box-shadow:0 3px 12px ${t.primaryShadow}`)}>{V.shareLabel}</div>
          <div className="btnp" style={s(`width:100%;padding:9px;border-radius:9px;border:1px solid ${t.border};font-size:12.5px;font-weight:600;cursor:pointer;color:${t.ink}`)}>ดาวน์โหลด PDF</div>
        </div>
      </div>
    </div>
  );
}
