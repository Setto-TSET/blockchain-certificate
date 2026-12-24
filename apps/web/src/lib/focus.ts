/** After a button (`from`) went away with what it changed: its focus goes to the page heading. A person who moved on keeps their place. */
export function focusHeading(from?: Element | null) {
  const at = document.activeElement
  if (!at || at === document.body || at === from) document.getElementById('page-heading')?.focus()
}
