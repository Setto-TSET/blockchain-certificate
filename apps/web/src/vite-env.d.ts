/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_API_URL?: string
  readonly VITE_CHAIN_EXPLORER?: string
  readonly VITE_IPFS_GATEWAY?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
  readonly VITE_DEMO_MODE?: string
  readonly VITE_TEST_OTP_BYPASS?: string
  readonly VITE_VERCEL_ENV?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
