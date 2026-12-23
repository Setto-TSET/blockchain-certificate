// Sets the theme before the first paint. A file of our own rather than an inline script, so the CSP stays strict (vercel.json).
// Shares the key and the event name with src/lib/theme.ts.
(function () {
  var KEY = 'certchain-theme'
  var device = window.matchMedia('(prefers-color-scheme: dark)')
  var choice = read()
  function read() { try { return localStorage.getItem(KEY) } catch (e) { return null } }
  function apply() {
    var theme = choice === 'light' || choice === 'dark' ? choice : device.matches ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    var bar = document.querySelector('meta[name="theme-color"]')
    if (bar) bar.setAttribute('content', theme === 'dark' ? '#062423' : '#F0FDFA')
  }
  apply()
  device.addEventListener('change', apply)
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { choice = read(); apply() } }) // another tab
  window.addEventListener('certchain-theme', function (e) { choice = e.detail; apply() })
})()
