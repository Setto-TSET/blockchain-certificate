import { s } from '../lib/style.js';

export function AuthRole({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:760px;margin:0 auto;padding:56px 26px 70px;text-align:center')}>
      <h1 style={s(`margin:0 0 8px;font-size:30px;font-weight:700;color:${t.ink}`)}>{V.authTitle}</h1>
      <p style={s(`margin:0 0 36px;font-size:15px;color:${t.muted}`)}>เลือกบทบาทของคุณเพื่อดำเนินการต่อ</p>
      <div style={s('display:flex;gap:18px;justify-content:center;flex-wrap:wrap')}>
        {V.roleCards.map((r, i) => (
          <div key={i} onClick={r.go} className="lift cardh" style={s(`width:210px;cursor:pointer;background:${t.surface};border:1px solid ${t.border};border-radius:17px;padding:30px 24px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
            <div style={s(`width:58px;height:58px;border-radius:15px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:26px;margin:0 auto 16px`)}>{r.icon}</div>
            <div style={s(`font-size:17px;font-weight:700;color:${t.ink};margin-bottom:6px`)}>{r.title}</div>
            <div style={s(`font-size:12.5px;line-height:1.5;color:${t.muted}`)}>{r.desc}</div>
          </div>
        ))}
      </div>
      <div style={s(`margin-top:34px;font-size:13.5px;color:${t.muted}`)}>{V.authSwapText} <span onClick={V.authSwap} style={s(`color:${t.primary};font-weight:600;cursor:pointer`)}>{V.authSwapCta}</span></div>
    </div>
  );
}

export function AuthForm({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:460px;margin:0 auto;padding:48px 26px 70px')}>
      <div onClick={V.goAuthRole} style={s(`font-size:13px;color:${t.muted};cursor:pointer;margin-bottom:20px`)}>← เลือกบทบาทอื่น</div>
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:18px;padding:36px 34px;box-shadow:0 8px 30px ${t.cardShadow}`)}>
        <div style={s('display:flex;align-items:center;gap:11px;margin-bottom:24px')}>
          <div style={s(`width:44px;height:44px;border-radius:12px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:20px`)}>{V.formIcon}</div>
          <div><div style={s(`font-size:18px;font-weight:700;color:${t.ink}`)}>{V.formTitle}</div><div style={s(`font-size:12.5px;color:${t.muted}`)}>{V.formSub}</div></div>
        </div>
        {V.officerNote && (
          <div style={s(`padding:14px 16px;background:${t.surfaceAlt};border-radius:11px;font-size:13px;line-height:1.55;color:${t.muted};margin-bottom:20px`)}>บัญชีเจ้าหน้าที่จะได้รับการลงทะเบียนผ่านผู้พัฒนาระบบเท่านั้น เพื่อจำกัดสิทธิ์ให้เฉพาะผู้ดูแลระบบ</div>
        )}
        {V.formFields.map((f, i) => (
          <div key={i} style={s('margin-bottom:15px')}>
            <label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>{f.label}</label>
            <input type={f.type} defaultValue={f.value} placeholder={f.ph} style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} />
          </div>
        ))}
        <div onClick={V.submitAuth} className="btnp" style={s(`margin-top:8px;width:100%;padding:13px;border-radius:11px;background:${t.primary};color:#fff;font-weight:600;font-size:15px;cursor:pointer;text-align:center;box-shadow:0 4px 14px ${t.primaryShadow}`)}>{V.formCta}</div>
      </div>
    </div>
  );
}

export function AuthSuccess({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:440px;margin:0 auto;padding:80px 26px;text-align:center')}>
      <div style={s(`width:84px;height:84px;border-radius:50%;background:${t.good};color:#fff;display:flex;align-items:center;justify-content:center;font-size:42px;margin:0 auto 22px;animation:pulseRing 1.6s ease-out infinite`)}>✓</div>
      <h1 style={s(`margin:0 0 10px;font-size:26px;font-weight:700;color:${t.ink}`)}>ลงทะเบียนสำเร็จ</h1>
      <p style={s(`margin:0 0 30px;font-size:15px;color:${t.muted}`)}>บัญชีของคุณถูกสร้างเรียบร้อยแล้ว เริ่มใช้งานระบบได้ทันที</p>
      <div onClick={V.enterApp} className="btnp" style={s(`display:inline-block;padding:13px 30px;border-radius:11px;background:${t.primary};color:#fff;font-weight:600;font-size:15px;cursor:pointer;box-shadow:0 4px 14px ${t.primaryShadow}`)}>เข้าสู่ระบบ →</div>
    </div>
  );
}
