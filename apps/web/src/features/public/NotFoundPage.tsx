import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-[1240px] px-6 py-16">
      <h1 className="font-display text-3xl text-ink">ไม่พบหน้าที่ต้องการ</h1>
      <Link to="/" className="mt-4 inline-block text-focus underline">กลับหน้าแรก</Link>
    </main>
  );
}
