(() => {
  // Shared by every page: the nav menu and the breaks in the squiggly underlines.

  // Nav opens on hover or keyboard focus, and on tap (for touch, where there's no hover)
  const nav = document.getElementById('nav');
  const navToggle = document.getElementById('nav-toggle');
  // The links open to exactly their own width (not a generous cap), so the pill grows in one
  // even move instead of overshooting and settling back. Re-measured once the font is in
  const navLinks = document.getElementById('nav-links');
  const measureLinks = () => nav.style.setProperty('--links-w', `${navLinks.scrollWidth}px`);
  measureLinks();
  if (document.fonts) document.fonts.ready.then(measureLinks);
  const setNav = (open) => {
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', open);
  };
  // Going to a page from the open nav: the next page starts with the nav open, then it
  // collapses back. Until the pointer has moved off the nav it won't reopen on its own, even
  // though the cursor is still sitting on it
  const CARRY = 'nav-was-open';
  let holdClosed = false;
  try {
    if (sessionStorage.getItem(CARRY)) {
      sessionStorage.removeItem(CARRY);
      holdClosed = true;
      // already open from the first paint (the head script set .nav-carry); hand that over
      // to .is-open without animating, so it can collapse from there
      nav.classList.add('is-instant', 'is-open');
      document.documentElement.classList.remove('nav-carry');
      nav.getBoundingClientRect();
      nav.classList.remove('is-instant');
      setTimeout(() => setNav(false), 180);
    }
  } catch (e) { /* no storage: just start closed */ }
  nav.querySelectorAll('.nav__link').forEach((a) => a.addEventListener('click', () => {
    if (a.getAttribute('href') === '#') return; // placeholder links don't go anywhere
    try { sessionStorage.setItem(CARRY, '1'); } catch (e) { /* fine */ }
  }));
  document.addEventListener('pointermove', (e) => { if (holdClosed && !nav.contains(e.target)) holdClosed = false; });

  nav.addEventListener('mouseenter', () => { if (!holdClosed) setNav(true); });
  nav.addEventListener('mouseleave', () => { holdClosed = false; if (!nav.contains(document.activeElement)) setNav(false); });
  nav.addEventListener('focusin', () => setNav(true));
  nav.addEventListener('focusout', (e) => { if (!nav.contains(e.relatedTarget) && !nav.matches(':hover')) setNav(false); });
  navToggle.addEventListener('click', () => {
    setNav(true);
    nav.querySelector('.nav__link').focus();
  });
  document.addEventListener('pointerdown', (e) => { if (!nav.contains(e.target)) setNav(false); });

  // "Work" slides the home page down to the Work section (from another page it loads the home page,
  // and opening.js then scrolls down once it has landed)
  window.scrollToWork = () => {
    const head = document.querySelector('.works__head');
    if (!head) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // the layout position (offsetTop ignores the entrance's rise transforms, so it is right mid-entrance too)
    let top = 0;
    for (let el = head; el; el = el.offsetParent) top += el.offsetTop;
    scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  };
  document.querySelectorAll('a[href="index.html#work"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (!document.querySelector('.works__head')) return; // not the home page: follow the link
      e.preventDefault();
      setNav(false);
      window.scrollToWork();
    });
  });


  // Breaks in the squiggles where descenders (p, g, y…) cross them: draw each such letter
  // on a canvas, find its columns of ink below the baseline, and mask those (plus a little
  // air) out of the wave
  const GAP_AIR = 2.5; // px either side of the stem
  const DESCENDERS = /[gjpqy]/;
  const inkCache = new Map();
  function inkBelowBaseline(ch, cs) {
    const font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const key = `${ch}|${font}`;
    if (inkCache.has(key)) return inkCache.get(key);
    const size = parseFloat(cs.fontSize), pad = size;
    const c = document.createElement('canvas');
    c.width = Math.ceil(size * 3); c.height = Math.ceil(size * 3);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = font;
    x.fillText(ch, pad, pad * 1.5);
    const top = Math.ceil(pad * 1.5 + size * 0.06); // just under the baseline
    const d = x.getImageData(0, top, c.width, c.height - top).data;
    let lo = Infinity, hi = -Infinity;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] > 40) {
        const col = ((i - 3) / 4) % c.width;
        lo = Math.min(lo, col); hi = Math.max(hi, col + 1);
      }
    }
    const ink = lo > hi ? null : [lo - pad, hi - pad];
    inkCache.set(key, ink);
    return ink;
  }
  function measureGaps() {
    document.querySelectorAll('.wavy').forEach((w) => {
      const left = w.getBoundingClientRect().left;
      const stops = [];
      const walker = document.createTreeWalker(w, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        for (let i = 0; i < n.data.length; i++) {
          if (!DESCENDERS.test(n.data[i])) continue;
          const ink = inkBelowBaseline(n.data[i], getComputedStyle(n.parentElement));
          if (!ink) continue;
          const r = document.createRange();
          r.setStart(n, i); r.setEnd(n, i + 1);
          const x = r.getBoundingClientRect().left - left;
          const a = (x + ink[0] - GAP_AIR).toFixed(1), b = (x + ink[1] + GAP_AIR).toFixed(1);
          stops.push(`#000 ${a}px, transparent ${a}px, transparent ${b}px, #000 ${b}px`);
        }
      }
      w.style.setProperty('--gap', stops.length ? `linear-gradient(to right, ${stops.join(', ')})` : 'none');
    });
  }

  // The same breaks for .wavy-lines, whose wave is the phrase's background and so runs on
  // along every line it wraps onto: each break is a patch of the background colour, placed
  // by how far along the joined-up lines its letter sits
  function measureLineGaps() {
    document.querySelectorAll('.wavy-lines').forEach((w) => {
      const frags = [...w.getClientRects()];
      const gaps = [];
      const walker = document.createTreeWalker(w, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        for (let i = 0; i < n.data.length; i++) {
          if (!DESCENDERS.test(n.data[i])) continue;
          const ink = inkBelowBaseline(n.data[i], getComputedStyle(n.parentElement));
          if (!ink) continue;
          const r = document.createRange();
          r.setStart(n, i); r.setEnd(n, i + 1);
          const cr = r.getBoundingClientRect();
          const k = frags.findIndex((f) => cr.top >= f.top - 2 && cr.bottom <= f.bottom + 2);
          if (k < 0) continue;
          let x = cr.left - frags[k].left;
          for (let j = 0; j < k; j++) x += frags[j].width;
          gaps.push([x + ink[0] - GAP_AIR, ink[1] - ink[0] + GAP_AIR * 2]);
        }
      }
      if (!gaps.length) {
        ['--gaps', '--gaps-at', '--gaps-size', '--gaps-rep'].forEach((p) => w.style.removeProperty(p));
        return;
      }
      const patch = 'linear-gradient(var(--cover), var(--cover))';
      w.style.setProperty('--gaps', gaps.map(() => patch).join(', '));
      w.style.setProperty('--gaps-at', gaps.map(([x]) => `left ${x.toFixed(1)}px bottom var(--wave-y)`).join(', '));
      w.style.setProperty('--gaps-size', gaps.map(([, g]) => `${g.toFixed(1)}px 6px`).join(', '));
      w.style.setProperty('--gaps-rep', gaps.map(() => 'no-repeat').join(', '));
    });
  }

  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { measureGaps(); measureLineGaps(); });
  // Without the reveal animations (reduced motion), squiggles are simply there
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.wavy, .wavy-lines').forEach((w) => w.classList.add('is-drawn'));
  }
  addEventListener('resize', () => { measureGaps(); measureLineGaps(); });
})();
