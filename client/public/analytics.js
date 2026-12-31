// Per-site settings for the shared cookie consent snippet (consent.js).
// GA4 loads only after the visitor presses Accept, and only on production.
window.dvConsentConfig = {
  disclosure: {
    en: 'Only if you accept, we use Google Analytics (cookies), Vercel Web Analytics and Vercel Speed Insights to measure usage and performance.',
    he: 'רק בהסכמתך נשתמש ב־Google Analytics (עוגיות), ב־Vercel Web Analytics וב־Vercel Speed Insights למדידת השימוש והביצועים.',
  },
  gaId: 'G-GV5DS54H14',
  hosts: ['orbital-breach.vercel.app'],
  privacyUrl: 'https://dotanv.vercel.app/privacy',
};
