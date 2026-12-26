'use strict';
/* Turns the app into its website version. Loaded before app.js, on the website only. */

const HELPER = 'https://search.aciathumbnails.workers.dev/'; // the search helper's address, ending in "/"

// The arrow, one letter per pixel: outline, light, red, dark.
const PIXELS = [
  '......#......',
  '.....#h#.....',
  '....#hod#....',
  '...#hoood#...',
  '..#hoooood#..',
  '.#hoooooood#.',
  '#hoooooooood#',
  '#####hod#####',
  '....#hod#....',
  '....#hod#....',
  '....#hod#....',
  '....#hod#....',
  '....#####....',
];
const COLOURS = { '#': '#2a0605', h: '#ff7a70', o: '#e8221b', d: '#97100b' };
const ARROW = `<svg viewBox="0 0 13 13">${PIXELS.flatMap((row, y) => [...row].map((pixel, x) =>
  COLOURS[pixel] ? `<path fill="${COLOURS[pixel]}" d="M${x} ${y}h1v1h-1z"/>` : '')).join('')}</svg>`;

window.WEB = {
  // On this PC, preview.py answers searches, so trying the page doesn't use up the day's searches.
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
  /** Points out the three places to start. The arrows fade away by themselves. */
  point() {
    for (const [id, down] of [['query', false], ['channelName', false], ['add', true]]) {
      const box = document.getElementById(id).getBoundingClientRect();
      const arrow = document.createElement('div');
      arrow.className = `point${down ? ' down' : ''}`;
      arrow.ariaHidden = 'true';
      arrow.innerHTML = ARROW;
      arrow.addEventListener('animationend', event => { if (event.animationName === 'point-fade') arrow.remove(); });
      document.body.append(arrow);
      arrow.style.left = `${box.left + Math.min(box.width / 2, 110) - arrow.offsetWidth / 2}px`;
      arrow.style.top = `${down ? box.top - arrow.offsetHeight - 6 : box.bottom + 10}px`;
    }
  },
};
