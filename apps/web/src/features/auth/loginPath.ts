/** Only our own sign-in pages are allowed as the return target (no open redirect). */
export function loginReturnPath(back: string | null): string {
  if (back && /^\/(admin\/)?login(\?as=(student|institution))?$/.test(back)) return back
  return '/login'
}
