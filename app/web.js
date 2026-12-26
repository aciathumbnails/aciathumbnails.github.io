'use strict';
/* Turns the app into its website version. Loaded before app.js, on the website only. */

const HELPER = 'https://search.aciathumbnails.workers.dev/'; // the search helper's address, once it exists, ending in "/"

window.WEB = {
  // On this PC, preview.py answers searches, so the page can be tried before the helper is online.
  helper: location.hostname === 'localhost' ? '/api/' : HELPER,
  // Nothing is searched until the visitor has agreed.
  ready: new Promise(resolve => {
    let agreed = false;
    try { agreed = localStorage.getItem('agreed') === '1'; } catch { /* Saving is blocked: ask every time. */ }
    if (agreed) return resolve();
    const dialog = document.getElementById('welcome');
    dialog.addEventListener('close', () => {
      // Browsers let Escape close this box. Only pressing Start counts as agreeing.
      if (dialog.returnValue !== 'agree') return dialog.showModal();
      try { localStorage.setItem('agreed', '1'); } catch { /* Same as above. */ }
      resolve();
    });
    dialog.showModal();
  }),
};
