// Who the showcase is about. Everything person-specific on the page lives here, so a site can
// drop the showcase in and point it at its own photo and details without touching index.html.
window.SHOWCASE = {
  photo: window.DEMO_PORTRAIT,          // a transparent cut-out (PNG/WebP), as a URL or data URI
  alt: 'Portrait of Alex Rivera',
  badge: {                               // any Lanyard Badge option (see lanyard-badge.js)
    firstName: 'Alex', lastName: 'RIVERA', nickname: { prefix: 'a.k.a. ', name: 'Al' },
    role: ['Product', 'Designer'], tagline: 'Design systems and side projects', city: 'CHICAGO', coords: '41.88° N, 87.63° W'
  },
  strapText: '@ALEXRIVERA',              // shown by the "Wordmark strap" remix
  name: ['ALEX', 'RIVERA'],              // spelled by the "Name to face" remix, one line each
  qr: window.DEMO_QR,                    // shown by the "Scan-me back" remix
  footnote: 'Demo person and photo are placeholders.'
};
