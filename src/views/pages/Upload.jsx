import { s } from '../../lib/style.js';

export default function Upload({ V }) {
  const t = V.t;
  return (
    <div className="fade" style={s('max-width:720px')}>
      <h1 style={s(`margin:0 0 4px;font-size:24px;font-weight:700;color:${t.ink}`)}>{V.uploadTitle}</h1>
      <p style={s(`margin:0 0 24px;font-size:14px;color:${t.muted}`)}>{V.uploadSub}</p>
      {V.upInstChain && (
        <div style={s('display:flex;align-items:center;margin-bottom:28px')}>
          {V.upSteps.map((st2, i) => (<div key={i} style={s(`display:flex;align-items:center;flex:${st2.flex}`)}><div style={s('display:flex;flex-direction:column;align-items:center;gap:6px;flex:none')}><div style={s(`width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;background:${st2.circleBg};color:${st2.circleColor};border:2px solid ${st2.circleBorder}`)}>{st2.mark}</div><div style={s(`font-size:11px;color:${st2.labelColor};white-space:nowrap`)}>{st2.label}</div></div>{st2.hasLine && (<div style={s(`flex:1;height:2px;background:${st2.lineColor};margin:0 6px 22px`)}></div>)}</div>))}
        </div>
      )}
      <div style={s(`background:${t.surface};border:1px solid ${t.border};border-radius:16px;padding:30px;box-shadow:0 1px 3px ${t.cardShadow}`)}>
        {V.upDrop && (
          <>
            {V.upNeedActivity && (<div style={s('margin-bottom:18px')}><label style={s(`font-size:12.5px;font-weight:600;color:${t.ink};display:block;margin-bottom:6px`)}>ชื่อกิจกรรม</label><input defaultValue="การแข่งขันพัฒนาโปรแกรมคอมพิวเตอร์" style={s(`width:100%;padding:11px 13px;border:1px solid ${t.border};border-radius:10px;font-size:14px;background:${t.surface};color:${t.ink}`)} /></div>)}
            <div onClick={V.pickFile} className="dropz" style={s(`border:2px dashed ${t.border};border-radius:13px;padding:48px 24px;text-align:center;cursor:pointer;background:${t.surfaceAlt}`)}>
              <div style={s(`width:58px;height:58px;border-radius:15px;background:${t.primarySoft};color:${t.primary};display:flex;align-items:center;justify-content:center;font-size:26px;margin:0 auto 15px`)}>⬆</div>
              <div style={s(`font-size:16px;font-weight:600;color:${t.ink};margin-bottom:5px`)}>ลากไฟล์มาวาง หรือคลิกเพื่อเลือก</div>
              <div style={s(`font-size:12.5px;color:${t.muted}`)}>{V.uploadHint}</div>
            </div>
          </>
        )}
        {V.upList && (
          <>
            {V.upFiles.map((f, i) => (<div key={i} style={s(`display:flex;align-items:center;gap:13px;padding:13px 15px;background:${t.surfaceAlt};border-radius:11px;margin-bottom:9px`)}><div style={s(`width:38px;height:38px;border-radius:9px;background:${t.good};color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px`)}>✓</div><div style={s('flex:1')}><div style={s(`font-weight:600;font-size:13.5px;color:${t.ink}`)}>{f.name}</div><div className="mono" style={s(`font-size:11px;color:${t.muted}`)}>{f.meta}</div></div></div>))}
            <div style={s(`display:flex;justify-content:space-between;margin-top:22px;padding-top:20px;border-top:1px solid ${t.border}`)}>
              <div onClick={V.resetUp} style={s(`padding:11px 20px;border-radius:11px;border:1px solid ${t.border};font-size:13.5px;font-weight:600;cursor:pointer;color:${t.ink}`)}>เพิ่มไฟล์อื่น</div>
              <div onClick={V.confirmUpload} className="btnp" style={s(`padding:11px 24px;border-radius:11px;background:${t.primary};color:#fff;font-size:13.5px;font-weight:600;cursor:pointer;box-shadow:0 3px 12px ${t.primaryShadow}`)}>{V.upConfirmLabel}</div>
            </div>
          </>
        )}
        {V.upRegistering && (
          <div style={s('text-align:center;padding:14px 10px')}>
            <div style={s(`width:60px;height:60px;border-radius:50%;border:4px solid ${t.border};border-top-color:${t.primary};margin:0 auto 20px;animation:spin 1s linear infinite`)}></div>
            <div style={s(`font-size:16px;font-weight:600;color:${t.ink};margin-bottom:22px`)}>กำลังบันทึกลง Smart Contract…</div>
            <div style={s('max-width:400px;margin:0 auto;text-align:left')}>
              {V.chainLog.map((l, i) => (<div key={i} style={s(`display:flex;align-items:center;gap:11px;padding:10px 13px;border-radius:10px;background:${l.bg};margin-bottom:8px`)}><span style={s(`width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;background:${l.dotBg};color:${l.dotColor};flex:none`)}>{l.mark}</span><span style={s(`font-size:13px;color:${t.ink}`)}>{l.text}</span></div>))}
            </div>
          </div>
        )}
        {V.upDone && (
          <div style={s('text-align:center;padding:14px 10px')}>
            <div style={s(`width:70px;height:70px;border-radius:50%;background:${t.good};color:#fff;display:flex;align-items:center;justify-content:center;font-size:34px;margin:0 auto 18px;animation:pulseRing 1.6s ease-out infinite`)}>✓</div>
            <div style={s(`font-size:20px;font-weight:700;color:${t.ink};margin-bottom:6px`)}>บันทึกสำเร็จ · Verified</div>
            <div style={s(`font-size:13.5px;color:${t.muted};margin-bottom:22px`)}>เอกสารได้รับการรับรองบนบล็อกเชนแล้ว</div>
            <div style={s(`max-width:400px;margin:0 auto 22px;background:${t.surfaceAlt};border-radius:11px;padding:16px;text-align:left;font-size:12px`)}><div style={s('display:flex;justify-content:space-between;padding:5px 0')}><span style={s(`color:${t.muted}`)}>IPFS CID</span><span className="mono" style={s(`color:${t.primary}`)}>bafybeih4x…9f2c</span></div><div style={s('display:flex;justify-content:space-between;padding:5px 0')}><span style={s(`color:${t.muted}`)}>Tx Hash</span><span className="mono" style={s(`color:${t.ink}`)}>0x8f3a…c21b</span></div></div>
            <div onClick={V.afterUpload} className="btnp" style={s(`display:inline-block;padding:12px 26px;border-radius:11px;background:${t.primary};color:#fff;font-weight:600;font-size:14px;cursor:pointer;box-shadow:0 3px 12px ${t.primaryShadow}`)}>ดูเอกสารที่อัปโหลด →</div>
          </div>
        )}
      </div>
    </div>
  );
}
