import type { ReactNode } from 'react'
import { BackButton } from '../../components/BackButton'
import { CaptchaWidget } from '../../components/Turnstile'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 md:p-8">
      <BackButton className="-mx-2" />
      <p className="font-display text-xl">CertChain</p>
      <div className="animate-enter flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-card">
        <h1 className="font-display text-2xl">{title}</h1>
        {children}
        <CaptchaWidget />
      </div>
    </main>
  )
}
