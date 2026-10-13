// Sample/mock domain data for CertChain. `buildData(t)` derives status
// styles from the active theme; the raw records are theme-independent.
export function buildData(t) {
  const stat = {
    verified: { label: 'ตรวจสอบแล้ว', short: 'ตรวจสอบแล้ว', bg: t.goodSoft, color: t.good, icon: '✓' },
    pending: { label: 'รออนุมัติ', short: 'รออนุมัติ', bg: t.amberSoft, color: t.amber, icon: '◐' },
    unverified: { label: 'ไม่พบข้อมูล', short: 'ไม่พบข้อมูล', bg: t.amberSoft, color: t.amber, icon: '?' },
    revoked: { label: 'ถูกเพิกถอน', short: 'ถูกเพิกถอน', bg: t.redSoft, color: t.red, icon: '✕' },
  };
  const accents = [t.primary, '#1f7a54', '#a9772a', '#4b3aa0', '#0d6d70', '#b23b4e'];
  const members = [
    { name: 'ธนกร ศรีวัฒน์', initials: 'ธก', inst: 'มทร.ล้านนา ตาก', status: 'verified', email: 'thanakorn@rmutl.ac.th', skills: ['React', 'Node.js', 'Solidity', 'UX'], bio: 'นักศึกษาวิศวกรรมคอมพิวเตอร์ สนใจ Web3 และการพัฒนาเว็บ' },
    { name: 'ปาริชาติ ทองดี', initials: 'ปช', inst: 'มทร.ล้านนา ตาก', status: 'verified', email: 'parichat@rmutl.ac.th', skills: ['UI Design', 'Figma', 'Research'], bio: 'นักออกแบบประสบการณ์ผู้ใช้' },
    { name: 'ศุภกร ใจงาม', initials: 'ศก', inst: 'ม.เชียงใหม่', status: 'pending', email: 'supakorn@cmu.ac.th', skills: ['Data', 'Python'], bio: 'นักวิเคราะห์ข้อมูล' },
    { name: 'อรุณี พูนสุข', initials: 'อณ', inst: 'ม.ขอนแก่น', status: 'verified', email: 'arunee@kku.ac.th', skills: ['Marketing', 'Content'], bio: 'นักการตลาดดิจิทัล' },
    { name: 'วีรภัทร กิจเจริญ', initials: 'วภ', inst: 'มทร.ล้านนา ตาก', status: 'verified', email: 'weeraphat@rmutl.ac.th', skills: ['DevOps', 'Cloud'], bio: 'วิศวกรระบบคลาวด์' },
    { name: 'จิราพร แสงทอง', initials: 'จร', inst: 'ม.ธรรมศาสตร์', status: 'pending', email: 'jiraporn@tu.ac.th', skills: ['Law', 'Policy'], bio: 'นักศึกษานิติศาสตร์' },
    { name: 'ณัฐพงษ์ วังคำ', initials: 'ณพ', inst: 'มทร.ล้านนา ตาก', status: 'verified', email: 'nattapong@rmutl.ac.th', skills: ['IoT', 'Embedded'], bio: 'นักพัฒนาระบบสมองกลฝังตัว' },
    { name: 'กมลชนก ดีมาก', initials: 'กช', inst: 'ม.มหิดล', status: 'verified', email: 'kamon@mahidol.ac.th', skills: ['Biotech'], bio: 'นักวิจัยชีวเวช' },
  ];
  const insts = [
    { name: 'มหาวิทยาลัยเทคโนโลยีราชมงคลล้านนา ตาก', initials: 'มท', loc: 'ตาก, ประเทศไทย', status: 'verified', count: 342 },
    { name: 'มหาวิทยาลัยเชียงใหม่', initials: 'มช', loc: 'เชียงใหม่, ประเทศไทย', status: 'verified', count: 1204 },
    { name: 'มหาวิทยาลัยขอนแก่น', initials: 'มข', loc: 'ขอนแก่น, ประเทศไทย', status: 'verified', count: 876 },
    { name: 'สถาบันเทคโนโลยีตัวอย่าง', initials: 'สท', loc: 'กรุงเทพฯ, ประเทศไทย', status: 'pending', count: 58 },
    { name: 'มหาวิทยาลัยธรรมศาสตร์', initials: 'มธ', loc: 'ปทุมธานี, ประเทศไทย', status: 'verified', count: 1533 },
    { name: 'มูลนิธิพัฒนาทักษะดิจิทัล', initials: 'มพ', loc: 'กรุงเทพฯ, ประเทศไทย', status: 'pending', count: 23 },
  ];
  const certs = [
    { title: 'การแข่งขันพัฒนาโปรแกรมคอมพิวเตอร์', issuer: 'มทร.ล้านนา ตาก', holder: 'ธนกร ศรีวัฒน์', date: '2569-06-12', status: 'verified', icon: '🏆' },
    { title: 'ใบรับรอง AWS Solutions Architect', issuer: 'Amazon', holder: 'ธนกร ศรีวัฒน์', date: '2569-03-04', status: 'verified', icon: '☁' },
    { title: 'อบรมความปลอดภัยข้อมูล PDPA', issuer: 'บ.ตัวอย่าง จำกัด', holder: 'ธนกร ศรีวัฒน์', date: '2568-11-20', status: 'unverified', icon: '🛡' },
    { title: 'ใบรับรองอาสาสมัครพัฒนาชุมชน', issuer: 'มูลนิธิตัวอย่าง', holder: 'ธนกร ศรีวัฒน์', date: '2568-09-08', status: 'revoked', icon: '🌱', reason: 'ออกเอกสารซ้ำซ้อน' },
    { title: 'หลักสูตรระยะสั้น Fintech & Blockchain', issuer: 'มทร.ล้านนา ตาก', holder: 'ธนกร ศรีวัฒน์', date: '2568-05-30', status: 'verified', icon: '📜' },
    { title: 'การแข่งขันหุ่นยนต์ระดับประเทศ', issuer: 'สสวท.', holder: 'ธนกร ศรีวัฒน์', date: '2568-02-14', status: 'verified', icon: '🤖' },
  ].map((c, i) => ({ ...c, accent: accents[i % accents.length] }));
  return { stat, members, insts, certs };
}

export function thDate(str) {
  const [y, m, d] = str.split('-');
  const mm = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${parseInt(d)} ${mm[parseInt(m) - 1]} ${y}`;
}
