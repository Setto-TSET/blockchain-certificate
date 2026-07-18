import React from 'react';
import { s } from './lib/style.js';
import { themes } from './lib/themes.js';
import { buildData, thDate } from './lib/data.js';
import { qrCells } from './lib/qr.js';

import TopBar from './components/TopBar.jsx';
import Toast from './components/Toast.jsx';
import Landing from './views/Landing.jsx';
import { PublicProfile, PublicInstitution } from './views/Public.jsx';
import { AuthRole, AuthForm, AuthSuccess } from './views/Auth.jsx';
import AppShell from './views/AppShell.jsx';

// Top-level container: owns all app state and derives the flat `V` (view-values)
// object each render. Every presentational component consumes `V` and stays
// stateless, mirroring the original design's `renderVals()` model.
export default class App extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      screen: 'landing',      // landing|pubProfile|pubInst|authRole|authForm|authSuccess|app
      theme: null, lang: 'th',
      authMode: 'login', authRole: null,   // register|login ; student|institution|officer
      role: null, page: 'home',            // student|institution|admin
      dir: 'members',                       // members|institutions (landing)
      search: '', pubIdx: 0, detail: null,
      privacyOpen: false, privacy: { profile: true, email: false, certs: true },
      upStep: 0, upKind: null,             // student|institution
      revokeSel: {}, revokeReason: null,
      reqSel: {},
      toast: '', copied: false,
    };
  }
  componentWillUnmount() { if (this._t) clearTimeout(this._t); if (this._to) clearTimeout(this._to); if (this._c) clearTimeout(this._c); }

  go(sc) { this.setState({ screen: sc, search: '' }); window.scrollTo(0, 0); }
  setPage(p) { this.setState({ page: p, detail: null, search: '', upStep: 0 }); window.scrollTo(0, 0); }
  toast(m) { this.setState({ toast: m }); clearTimeout(this._to); this._to = setTimeout(() => this.setState({ toast: '' }), 2200); }

  renderVals() {
    const T = themes; const t = T[this.state.theme || 'navy'];
    const en = this.state.lang === 'en'; const S = this.state;
    const D = buildData(t); const { stat } = D;
    const screen = S.screen; const inApp = screen === 'app';
    const roleLabels = { student: 'นักเรียน / นักศึกษา', institution: 'สถาบันการศึกษา', admin: 'ผู้ดูแลระบบ' };

    // theme dots
    const cur = S.theme || 'navy';
    const themeDots = Object.keys(T).map(k => ({ name: T[k].name, color: T[k].swatch, ring: cur === k ? t.ink : 'transparent', go: () => this.setState({ theme: k }) }));

    // status helper
    const badge = (st) => ({ stLabel: stat[st].label, stShort: stat[st].short, stBg: stat[st].bg, stColor: stat[st].color, stIcon: React.createElement('span', { style: { fontSize: '10px' } }, stat[st].icon) });

    const openCert = (i) => () => { this.setState({ screen: 'app', role: S.role || 'student', detail: i }); window.scrollTo(0, 0); };

    // ---------- landing ----------
    const q = S.search.trim().toLowerCase();
    const visMembers = D.members.map((m, i) => ({ ...m, ...badge(m.status), open: () => { this.setState({ screen: 'pubProfile', pubIdx: i }); window.scrollTo(0, 0); } })).filter(m => !q || (m.name + m.inst).toLowerCase().includes(q));
    const visInsts = D.insts.map((i, idx) => ({ ...i, ...badge(i.status), open: () => { this.setState({ screen: 'pubInst', pubIdx: idx }); window.scrollTo(0, 0); } })).filter(i => !q || (i.name + i.loc).toLowerCase().includes(q));
    const dirTabs = [['members', 'สมาชิก'], ['institutions', 'สถาบัน']].map(([id, label]) => ({ label, go: () => this.setState({ dir: id }), color: S.dir === id ? '#fff' : t.muted, bg: S.dir === id ? t.primary : 'transparent' }));

    // public profile
    const pm = D.members[S.pubIdx] || D.members[0];
    const pub = { ...pm, ...badge(pm.status), certN: 4 };
    const pubCerts = D.certs.slice(0, 4).map((c, i) => ({ ...c, ...badge(c.status), open: openCert(i) }));
    // public institution
    const pi = D.insts[S.pubIdx] || D.insts[0];
    const pubI = { ...pi, ...badge(pi.status) };
    const pubIStats = [{ v: pi.count, l: 'ใบรับรองที่ออก' }, { v: '128', l: 'นักศึกษา' }, { v: '2568', l: 'เข้าร่วมเมื่อ' }];

    // ---------- auth ----------
    const authTitle = S.authMode === 'register' ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ';
    const rc = [
      { id: 'student', icon: '🎓', title: 'นักเรียน / นักศึกษา', desc: 'สร้างแฟ้มสะสมผลงานและเก็บใบเกียรติบัตร' },
      { id: 'institution', icon: '🏛', title: 'สถาบันการศึกษา', desc: 'ออกและรับรองเกียรติบัตรบนบล็อกเชน' },
    ];
    if (S.authMode === 'login') rc.push({ id: 'officer', icon: '🛡', title: 'เจ้าหน้าที่', desc: 'ดูแลและตรวจสอบระบบ (สำหรับผู้ดูแล)' });
    const roleCards = rc.map(r => ({ ...r, go: () => { this.setState({ authRole: r.id, screen: 'authForm' }); window.scrollTo(0, 0); } }));

    // auth form
    const ar = S.authRole || 'student';
    const fIcon = { student: '🎓', institution: '🏛', officer: '🛡' }[ar];
    let formFields = [];
    if (S.authMode === 'register' && ar === 'student') formFields = [{ label: 'ชื่อ', type: 'text', ph: 'ธนกร', value: '' }, { label: 'นามสกุล', type: 'text', ph: 'ศรีวัฒน์', value: '' }, { label: 'อีเมล', type: 'email', ph: 'you@example.com', value: '' }, { label: 'มหาวิทยาลัย (ไม่บังคับ)', type: 'text', ph: 'ระบุภายหลังได้', value: '' }, { label: 'รหัสผ่าน', type: 'password', ph: '', value: 'password' }];
    else if (S.authMode === 'register' && ar === 'institution') formFields = [{ label: 'ชื่อสถาบัน', type: 'text', ph: 'มหาวิทยาลัย…', value: '' }, { label: 'ที่ตั้งของสถาบัน', type: 'text', ph: 'จังหวัด (ใช้ยืนยันสถาบัน)', value: '' }, { label: 'อีเมลติดต่อ', type: 'email', ph: 'contact@…', value: '' }, { label: 'รหัสผ่าน', type: 'password', ph: '', value: 'password' }];
    else if (ar === 'institution') formFields = [{ label: 'ชื่อสถาบัน หรืออีเมล', type: 'text', ph: 'มหาวิทยาลัย…', value: '' }, { label: 'รหัสผ่าน', type: 'password', ph: '', value: 'password' }];
    else formFields = [{ label: 'อีเมล', type: 'email', ph: 'you@example.com', value: '' }, { label: 'รหัสผ่าน', type: 'password', ph: '', value: 'password' }];
    const formTitle = (S.authMode === 'register' ? 'สมัคร' : 'เข้าสู่ระบบ') + ' · ' + roleLabels[ar === 'officer' ? 'admin' : ar];
    const enterRole = ar === 'officer' ? 'admin' : ar;

    // ---------- app menus ----------
    const menuDefs = {
      student: [['home', 'หน้าหลัก', '⌂'], ['profile', 'ข้อมูลส่วนตัว', '👤'], ['upload', 'อัปโหลดเกียรติบัตร', '⬆'], ['docs', 'เอกสารที่อัปโหลด', '▤'], ['verify', 'ตรวจสอบเอกสาร', '✓']],
      institution: [['home', 'หน้าหลัก', '⌂'], ['info', 'ข้อมูลสถาบัน', '🏛'], ['upload', 'อัปโหลดเกียรติบัตร', '⬆'], ['docs', 'เอกสารที่อัปโหลด', '▤'], ['revoke', 'เพิกถอนเกียรติบัตร', '⊘']],
      admin: [['home', 'หน้าหลัก', '⌂'], ['institutions', 'รายชื่อสถาบัน', '🏛'], ['members', 'รายชื่อสมาชิก', '👥'], ['requests', 'คำขอยืนยันสถานะ', '✚']],
    };
    const role = S.role || 'student';
    const menu = (menuDefs[role] || []).map(([id, label, icon]) => { const on = S.page === id && !S.detail; return { label, icon, go: () => this.setPage(id), weight: on ? 600 : 500, color: on ? t.primary : t.ink, bg: on ? t.primarySoft : 'transparent' }; });
    const me = { student: { name: 'ธนกร ศรีวัฒน์', initials: 'ธก' }, institution: { name: 'มทร.ล้านนา ตาก', initials: 'มท' }, admin: { name: 'ผู้ดูแลระบบ', initials: 'AD' } }[role];
    me.roleLabel = roleLabels[role];

    const pg = S.page; const det = S.detail != null;
    const page = (p) => role && pg === p && !det;

    // student data
    const myCerts = D.certs.map((c, i) => ({ ...c, ...badge(c.status), date: thDate(c.date), open: openCert(i) }));
    const stuStats = [{ label: 'เอกสารทั้งหมด', value: '12', icon: '▤', tint: t.primarySoft, color: t.primary }, { label: 'รับรองแล้ว', value: '9', icon: '✓', tint: t.goodSoft, color: t.good }, { label: 'รอตรวจสอบ', value: '2', icon: '?', tint: t.amberSoft, color: t.amber }, { label: 'ถูกเพิกถอน', value: '1', icon: '✕', tint: t.redSoft, color: t.red }];

    // privacy
    const privacyRows = [
      { key: 'profile', label: 'เปิดเผยโปรไฟล์สาธารณะ', desc: 'ให้ทุกคนค้นหาและดูโปรไฟล์ได้' },
      { key: 'email', label: 'แสดงอีเมล', desc: 'แสดงอีเมลในหน้าโปรไฟล์สาธารณะ' },
      { key: 'certs', label: 'เปิดเผยใบเกียรติบัตร', desc: 'แสดงรายการเอกสารที่รับรองแล้ว' },
    ].map(r => { const on = S.privacy[r.key]; return { ...r, trackBg: on ? t.primary : t.border, knobX: on ? '20px' : '2px', toggle: () => this.setState(st => ({ privacy: { ...st.privacy, [r.key]: !st.privacy[r.key] } })) }; });

    // upload (shared)
    const upKind = role === 'institution' ? 'institution' : 'student';
    const upInstChain = upKind === 'institution';
    const up = S.upStep;
    const upSteps = ['รายละเอียด', 'บันทึกบนเชน', 'สำเร็จ'].map((label, i) => { const done = i < up, active = i === up; return { label, flex: i < 2 ? 1 : 'none', hasLine: i < 2, mark: done ? '✓' : String(i + 1), circleBg: (done || active) ? t.primary : t.surface, circleColor: (done || active) ? '#fff' : t.muted, circleBorder: (done || active) ? t.primary : t.border, labelColor: active ? t.ink : t.muted, lineColor: i < up ? t.primary : t.border }; });
    const chainLog = [{ text: 'อัปโหลดไฟล์ขึ้น IPFS สำเร็จ', done: true }, { text: 'สร้าง hash SHA-256 ของเอกสาร', done: true }, { text: 'ส่งธุรกรรมไปยัง Smart Contract…', done: false }].map(l => ({ text: l.text, bg: l.done ? t.goodSoft : t.surfaceAlt, dotBg: l.done ? t.good : t.primarySoft, dotColor: l.done ? '#fff' : t.primary, mark: l.done ? '✓' : React.createElement('span', { style: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', border: `2px solid ${t.primary}`, borderTopColor: 'transparent', animation: 'spin .8s linear infinite' } }) }));
    const upFiles = upKind === 'institution' ? [{ name: 'certificate_activity.pdf', meta: '1.4 MB · sha256 a3f9…c1d2' }] : [{ name: 'workshop_ux.pdf', meta: '0.9 MB' }, { name: 'award_robotics.jpg', meta: '2.1 MB' }];

    // docs / verify list
    const docList = myCerts;
    const isVerifyPage = page('verify');
    const docRows = docList.filter(c => !q || (c.title + c.issuer).toLowerCase().includes(q)).map(c => ({ ...c, cid: 'bafybeih4x…' + (c.title.length) + 'f2c' }));

    // institution
    const instStats = [{ label: 'ใบรับรองที่ออก', value: '342', icon: '▤', tint: t.primarySoft, color: t.primary }, { label: 'รับรองแล้ว', value: '338', icon: '✓', tint: t.goodSoft, color: t.good }, { label: 'เพิกถอน', value: '4', icon: '✕', tint: t.redSoft, color: t.red }, { label: 'นักศึกษา', value: '128', icon: '👥', tint: t.primarySoft, color: t.primary }];
    const instMembers = D.members.slice(0, 5).map((m, i) => ({ ...m, ...badge(m.status), open: () => { } }));

    // revoke
    const revokeRows = D.certs.filter(c => c.status !== 'revoked').filter(c => !q || c.title.toLowerCase().includes(q)).map((c, i) => { const sel = !!S.revokeSel[c.title]; return { title: c.title, holder: c.holder, date: thDate(c.date), rowBg: sel ? t.primarySoft : 'transparent', boxBorder: sel ? t.primary : t.border, boxBg: sel ? t.primary : 'transparent', check: sel ? '✓' : '', toggle: () => this.setState(st => ({ revokeSel: { ...st.revokeSel, [c.title]: !st.revokeSel[c.title] } })) }; });
    const revokeCount = Object.values(S.revokeSel).filter(Boolean).length;
    const revokeReasons = ['ออกเอกสารผิดพลาด', 'ข้อมูลไม่ถูกต้อง', 'ตามคำร้องขอ', 'อื่น ๆ'].map(label => { const on = S.revokeReason === label; return { label, go: () => this.setState({ revokeReason: label }), border: on ? t.primary : t.border, bg: on ? t.primarySoft : 'transparent', dotBorder: on ? t.primary : t.border, dotBg: on ? t.primary : 'transparent' }; });
    const canRevoke = revokeCount > 0 && S.revokeReason;

    // admin
    const admStats = [{ label: 'ผู้ใช้ทั้งหมด', value: '1,342', icon: '👥', tint: t.primarySoft, color: t.primary }, { label: 'สถาบัน', value: '48', icon: '🏛', tint: t.primarySoft, color: t.primary }, { label: 'นักศึกษา', value: '1,294', icon: '🎓', tint: t.goodSoft, color: t.good }, { label: 'รออนุมัติ', value: '12', icon: '◐', tint: t.amberSoft, color: t.amber }];
    const admBars = [{ label: 'สถาบันการศึกษา', value: '48 (3.6%)', w: '20%', color: t.primary }, { label: 'นักเรียน / นักศึกษา', value: '1,294 (96.4%)', w: '96%', color: t.good }];
    const admIsInst = page('institutions');
    const admRows = (admIsInst ? D.insts : D.members).filter(r => !q || r.name.toLowerCase().includes(q)).map((r, i) => ({ initials: r.initials, name: r.name, sub: admIsInst ? r.loc : r.email, ...badge(r.status), avatarRadius: admIsInst ? '11px' : '50%', avatarBg: admIsInst ? t.primary : t.primarySoft, avatarColor: admIsInst ? '#fff' : t.primary, actLabel: admIsInst ? 'ยกเลิกสถานะ' : 'ลบบัญชี', act: () => this.toast(admIsInst ? 'เปลี่ยนสถานะเรียบร้อย' : 'ลบบัญชีเรียบร้อย') }));
    const admListTitle = admIsInst ? 'รายชื่อสถาบัน' : 'รายชื่อสมาชิก';

    // requests
    const reqData = [{ initials: 'สท', name: 'สถาบันเทคโนโลยีตัวอย่าง', sub: 'กรุงเทพฯ · ยื่นเมื่อ 2 วันก่อน', type: 'สถาบัน', inst: true }, { initials: 'มพ', name: 'มูลนิธิพัฒนาทักษะดิจิทัล', sub: 'กรุงเทพฯ · ยื่นเมื่อ 3 วันก่อน', type: 'สถาบัน', inst: true }, { initials: 'ศก', name: 'ศุภกร ใจงาม', sub: 'supakorn@cmu.ac.th', type: 'สมาชิก', inst: false }, { initials: 'จร', name: 'จิราพร แสงทอง', sub: 'jiraporn@tu.ac.th', type: 'สมาชิก', inst: false }];
    const reqRows = reqData.map((r, i) => { const sel = !!S.reqSel[i]; return { ...r, typeLabel: r.type, avatarRadius: r.inst ? '11px' : '50%', avatarBg: r.inst ? t.primary : t.primarySoft, avatarColor: r.inst ? '#fff' : t.primary, rowBg: sel ? t.primarySoft : 'transparent', boxBorder: sel ? t.primary : t.border, boxBg: sel ? t.primary : 'transparent', check: sel ? '✓' : '', toggle: () => this.setState(st => ({ reqSel: { ...st.reqSel, [i]: !st.reqSel[i] } })) }; });
    const reqCount = Object.values(S.reqSel).filter(Boolean).length;

    // detail
    const dc = D.certs[S.detail != null ? S.detail : 0];
    const dCert = { ...dc, ...badge(dc.status), revoked: dc.status === 'revoked', reason: dc.reason || '—' };
    const dMeta = [{ label: 'ผู้รับ', value: dc.holder, color: t.ink }, { label: 'ผู้ออก', value: dc.issuer, color: t.ink }, { label: 'IPFS CID', value: 'bafybeih4x7q2m…d3e9f2c1', color: t.primary }, { label: 'Tx Hash', value: '0x8f3a91c…4d2c21b', color: t.ink }, { label: 'เครือข่าย · Block', value: 'Polygon · #61,204,873', color: t.ink }];

    return {
      t, inApp, notInApp: !inApp, themeDots, me,
      langLabel: en ? 'TH' : 'EN', toggleLang: () => this.setState({ lang: en ? 'th' : 'en' }),
      goHome: () => { this.setState({ role: null, detail: null }); this.go('landing'); },
      goLogin: () => { this.setState({ authMode: 'login', authRole: null }); this.go('authRole'); },
      tx: { signin: 'เข้าสู่ระบบ', badge: 'ป้องกันการปลอมแปลง · IPFS + Blockchain', heroTitle: 'แฟ้มสะสมผลงานและใบรับรองที่ปลอมแปลงไม่ได้', heroSub: 'จัดเก็บเอกสารบน IPFS รับรองด้วยบล็อกเชน ค้นหาและตรวจสอบความถูกต้องของผลงานได้ในไม่กี่วินาที' },
      search: S.search, onSearch: (e) => this.setState({ search: e.target.value }),

      isLanding: screen === 'landing', dirMembers: S.dir === 'members', dirInsts: S.dir === 'institutions', dirTabs, visMembers, visInsts, dirCount: S.dir === 'members' ? visMembers.length : visInsts.length,
      isPubProfile: screen === 'pubProfile', pub, pubCerts,
      isPubInst: screen === 'pubInst', pubI, pubIStats,

      isAuthRole: screen === 'authRole', authTitle, roleCards,
      authSwapText: S.authMode === 'login' ? 'ยังไม่มีบัญชี?' : 'มีบัญชีอยู่แล้ว?', authSwapCta: S.authMode === 'login' ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ', authSwap: () => this.setState({ authMode: S.authMode === 'login' ? 'register' : 'login', authRole: null }),
      isAuthForm: screen === 'authForm', formIcon: fIcon, formTitle, formSub: 'กรอกข้อมูลเพื่อดำเนินการต่อ', officerNote: ar === 'officer', formFields, formCta: S.authMode === 'register' ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ',
      goAuthRole: () => this.go('authRole'),
      submitAuth: () => { if (S.authMode === 'register') { this.go('authSuccess'); } else { this.setState({ screen: 'app', role: enterRole, page: 'home', detail: null }); window.scrollTo(0, 0); } },
      isAuthSuccess: screen === 'authSuccess', enterApp: () => { this.setState({ screen: 'app', role: enterRole, page: 'home', detail: null }); window.scrollTo(0, 0); },

      menu,
      sDetail: det, dCert, dMeta, dQr: qrCells(21, 'cert' + S.detail, t.ink, '#fff'), closeDetail: () => this.setState({ detail: null }),
      copyLink: () => { this.setState({ copied: true }); clearTimeout(this._c); this._c = setTimeout(() => this.setState({ copied: false }), 1800); this.toast('คัดลอกลิงก์ตรวจสอบแล้ว'); }, shareLabel: S.copied ? '✓ คัดลอกแล้ว' : 'คัดลอกลิงก์ตรวจสอบ',

      sStuHome: page('home') && role === 'student', stuStats, myCerts,
      sStuProfile: page('profile'), privacyOpen: S.privacyOpen, togglePrivacy: () => this.setState({ privacyOpen: !S.privacyOpen }), privacyRows,
      shareProfile: () => this.toast('คัดลอกลิงก์โปรไฟล์สำเร็จ'), saveToast: () => this.toast('บันทึกข้อมูลเรียบร้อย'),

      sUpload: page('upload'), uploadTitle: role === 'institution' ? 'อัปโหลดเกียรติบัตร' : 'อัปโหลดเกียรติบัตร',
      uploadSub: role === 'institution' ? 'ระบุชื่อกิจกรรมและอัปโหลดไฟล์ ระบบจะสร้างธุรกรรมและบันทึกลงบล็อกเชน' : 'นำเข้าผลงานหรือเกียรติบัตรจากภายนอกเพื่อเก็บในแฟ้มสะสมงาน',
      uploadHint: role === 'institution' ? 'รองรับ PDF, PNG, JPG · จะถูกรับรองบนบล็อกเชน' : 'รองรับ PDF, PNG, JPG · อัปโหลดพร้อมกันได้หลายไฟล์',
      upInstChain, upNeedActivity: role === 'institution', upSteps,
      upDrop: up === 0, upList: up === 1, upRegistering: up === 2, upDone: up === 3,
      upFiles, chainLog, upConfirmLabel: role === 'institution' ? 'บันทึก & รับรองบนเชน' : 'บันทึกลงแฟ้มสะสมงาน',
      pickFile: () => this.setState({ upStep: 1 }), resetUp: () => this.setState({ upStep: 0 }),
      confirmUpload: () => { if (role === 'institution') { this.setState({ upStep: 2 }); this._t = setTimeout(() => this.setState({ upStep: 3 }), 2600); } else { this.toast('บันทึกลงแฟ้มสะสมงานแล้ว'); this.setPage('docs'); } },
      afterUpload: () => this.setPage('docs'),

      sDocs: (page('docs') || page('verify')), docsTitle: isVerifyPage ? 'ตรวจสอบเอกสาร' : 'เอกสารที่อัปโหลด', sVerifyLegend: isVerifyPage, docRows,

      sInstInfo: page('info'), sInstHome: page('home') && role === 'institution', instStats, instMembers,
      sInstRevoke: page('revoke'), revokeRows, revokeCount, revokeReasons, canRevoke, revokeBtnBg: canRevoke ? t.red : t.muted, revokeBtnOpacity: canRevoke ? '1' : '.55',
      confirmRevoke: () => { if (canRevoke) { this.setState({ revokeSel: {}, revokeReason: null }); this.toast('เพิกถอนเรียบร้อย · อัปเดตบนบล็อกเชนแล้ว'); } },

      sAdmHome: page('home') && role === 'admin', admStats, admBars,
      sAdmList: page('institutions') || page('members'), admRows, admListTitle,
      sAdmRequests: page('requests'), reqRows, reqCount, approveBtnBg: reqCount > 0 ? t.primary : t.muted, approveOpacity: reqCount > 0 ? '1' : '.55', approveSelected: () => { if (reqCount > 0) { this.setState({ reqSel: {} }); this.toast('ยืนยันสถานะเรียบร้อย'); } },

      toastShow: !!S.toast, toastMsg: S.toast,
    };
  }

  render() {
    const V = this.renderVals();
    const t = V.t;
    const rootStyle = {
      ...s(`min-height:100vh;background:${t.bg};color:${t.ink}`),
      '--primary': t.primary, '--primary-soft': t.primarySoft, '--border': t.border, '--card-shadow': t.cardShadow, '--surface-alt': t.surfaceAlt,
    };
    return (
      <div style={rootStyle}>
        <TopBar V={V} />
        {V.isLanding && <Landing V={V} />}
        {V.isPubProfile && <PublicProfile V={V} />}
        {V.isPubInst && <PublicInstitution V={V} />}
        {V.isAuthRole && <AuthRole V={V} />}
        {V.isAuthForm && <AuthForm V={V} />}
        {V.isAuthSuccess && <AuthSuccess V={V} />}
        {V.inApp && <AppShell V={V} />}
        {V.toastShow && <Toast V={V} />}
      </div>
    );
  }
}
