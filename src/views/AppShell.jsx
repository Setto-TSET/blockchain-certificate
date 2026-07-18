import { s } from '../lib/style.js';
import CertDetail from './pages/CertDetail.jsx';
import { StudentHome, StudentProfile } from './pages/Student.jsx';
import Upload from './pages/Upload.jsx';
import Docs from './pages/Docs.jsx';
import { InstitutionHome, InstitutionInfo, InstitutionRevoke } from './pages/Institution.jsx';
import { AdminHome, AdminList, AdminRequests } from './pages/Admin.jsx';

export default function AppShell({ V }) {
  const t = V.t;
  return (
    <div style={s('max-width:1280px;margin:0 auto;display:flex;min-height:calc(100vh - 62px)')}>
      {/* sidebar */}
      <div style={s(`width:250px;flex:none;border-right:1px solid ${t.border};padding:26px 16px;background:${t.surface}`)}>
        <div style={s(`padding:0 10px 16px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${t.muted};font-weight:600`)}>{V.me.roleLabel}</div>
        {V.menu.map((m, i) => (
          <div key={i} onClick={m.go} className="row" style={s(`display:flex;align-items:center;gap:12px;padding:11px 12px;border-radius:10px;cursor:pointer;margin-bottom:3px;font-size:14.5px;font-weight:${m.weight};color:${m.color};background:${m.bg}`)}><span style={s('font-size:17px;width:20px;text-align:center')}>{m.icon}</span>{m.label}</div>
        ))}
      </div>

      {/* main */}
      <div style={s('flex:1;min-width:0;padding:30px 34px 70px')}>
        {V.sDetail && <CertDetail V={V} />}
        {V.sStuHome && <StudentHome V={V} />}
        {V.sStuProfile && <StudentProfile V={V} />}
        {V.sUpload && <Upload V={V} />}
        {V.sDocs && <Docs V={V} />}
        {V.sInstInfo && <InstitutionInfo V={V} />}
        {V.sInstHome && <InstitutionHome V={V} />}
        {V.sInstRevoke && <InstitutionRevoke V={V} />}
        {V.sAdmHome && <AdminHome V={V} />}
        {V.sAdmList && <AdminList V={V} />}
        {V.sAdmRequests && <AdminRequests V={V} />}
      </div>
    </div>
  );
}
