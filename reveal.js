(() => {
  // Case study videos ([data-autoplay]) play, muted and looping, only while they're on
  // screen; with reduced motion they stay on their poster. data-rate speeds one up (1.2 = 20% faster)
  document.querySelectorAll('video[data-rate]').forEach((v) => {
    v.defaultPlaybackRate = v.playbackRate = parseFloat(v.dataset.rate) || 1;
  });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const vo = new IntersectionObserver((entries) => {
      entries.forEach(({ target: v, isIntersecting }) => {
        if (isIntersecting) v.play().catch(() => {});
        else v.pause();
      });
    }, { threshold: 0.25 });
    document.querySelectorAll('video[data-autoplay]').forEach((v) => vo.observe(v));
  }
})();

(() => {
  // Scroll reveals below the hero. Each [data-reveal] block comes in once, as it scrolls into
  // view: its frame expands from the centre like the opening box (CSS, driven by .is-in),
  // then its pieces come in one after another in reading order: "My works" and the
  // case study titles ([data-type]) type in letter by letter like the intro, and everything else ([data-pop]:
  // text, tags, buttons, link lists) appears whole.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.classList.add('reveal');

  // The home page reveals differently below the hero: no typing, no frames opening from the
  // centre. Each grid section's top line draws in left to right, and its content rises up
  // through the section's bottom line, clipped to the section (CSS, driven by .is-in /
  // .is-drawn). The footer keeps its own card opening
  const home = document.body.classList.contains('home');
  if (home) {
    document.querySelectorAll('.more [data-type], .more [data-pop], .footer [data-pop]').forEach((el) => {
      el.removeAttribute('data-type');
      el.removeAttribute('data-pop');
    });
    // how far each section's content starts down, so it begins just under the bottom line
    const setRise = () => document.querySelectorAll('.more [data-reveal], .center [data-reveal]').forEach((b) => b.style.setProperty('--h', `${b.offsetHeight}px`));
    setRise();
    // the footer's white card rises from the bottom edge of the footer
    const setCardRise = () => document.querySelectorAll('.footer__frame').forEach((f) => f.style.setProperty('--fh', `${f.closest('.footer').offsetHeight}px`));
    setCardRise();
    addEventListener('resize', setCardRise);
    addEventListener('resize', setRise);
  }

  // home: the grid lines draw first and the content starts after (the new home has no lines: it starts at once)
  const LINES_MS = document.body.classList.contains('home-v2') ? 150 : 800;
  const LETTER_MS = 14;    // typing pace
  const POP_MS = 120;      // pause after something appears whole, before the next piece
  const FRAME_LEAD = 450;  // a framed block's text starts this far into its frame opening

  // One span per character, nested elements (the squiggle, tags) kept as they are
  function split(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim()) nodes.push(n);
    nodes.forEach((n) => {
      const frag = document.createDocumentFragment();
      for (const ch of n.data) {
        const s = document.createElement('span');
        s.className = 't';
        s.textContent = ch;
        frag.appendChild(s);
      }
      n.replaceWith(frag);
    });
    el.classList.add('is-split');
    return [...el.querySelectorAll('.t')];
  }

  const typed = new Map();
  document.querySelectorAll('[data-type]').forEach((el) => typed.set(el, split(el)));

  // Reveals letters of el at LETTER_MS each; resolves when it's all in
  function type(el) {
    const letters = typed.get(el) || [];
    const wavies = [...el.querySelectorAll('.wavy, .wavy-lines')];
    return new Promise((done) => {
      const t0 = performance.now();
      function frame(now) {
        const n = Math.min(letters.length, Math.floor((now - t0) / LETTER_MS) + 1);
        for (let i = 0; i < n; i++) letters[i].classList.add('is-on');
        // a squiggle draws once all of its words are in
        wavies.forEach((w) => {
          const ts = w.querySelectorAll('.t');
          if (ts.length && ts[ts.length - 1].classList.contains('is-on')) w.classList.add('is-drawn');
        });
        if (n < letters.length) requestAnimationFrame(frame);
        else {
          wavies.forEach((w) => w.classList.add('is-drawn'));
          done();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  async function reveal(block) {
    if (home) {
      block.classList.add('is-in');
      // once its entrance has played, a block marked data-overflow may let content hang outside it
      if (block.hasAttribute('data-overflow')) setTimeout(() => block.classList.add('is-settled'), 2600);
      // a squiggle draws once its words are rising into place
      setTimeout(() => block.querySelectorAll('.wavy, .wavy-lines').forEach((w) => w.classList.add('is-drawn')), 1100);
      return;
    }
    block.classList.add('is-in');
    const framed = block.matches('.framed') || block.querySelector('.framed');
    const pieces = [...block.querySelectorAll('[data-type], [data-pop]')];
    // (data-lead: a block can hold its text back longer, e.g. the footer card opens fully first)
    if (framed) await new Promise((r) => setTimeout(r, +block.dataset.lead || FRAME_LEAD));
    for (const el of pieces) {
      if (el.matches('[data-type]')) await type(el);
      else {
        el.classList.add('is-on');
        // its squiggle draws a beat after the words appear (the delay is in the CSS)
        el.querySelectorAll('.wavy, .wavy-lines').forEach((w) => w.classList.add('is-drawn'));
        await new Promise((r) => setTimeout(r, POP_MS));
      }
    }
  }

  // Starts once the opening has landed (before that the page is covered). On every scroll
  // it reveals each block whose top has come 15% up into the window, or that's already
  // been scrolled past (so a quick jump down never leaves anything hidden behind it). The
  // footer is pinned under the page, so it goes by the end of the page content instead,
  // once that's halfway up the window (the footer is being uncovered).
  function start() {
    // Home: it all plays once, as the page lands, whether or not it's on screen yet: the
    // grid lines draw in and every section's content rises through its bottom line, top to
    // bottom (the footer, under the page, opens too, so nothing animates as you scroll)
    if (home) {
      const blocks = [...document.querySelectorAll('[data-reveal]')].filter((b) => !b.closest('.footer'));
      // 1. every grid line appears at the same moment (the column lines and top rules are
      //    CSS, on landing; the rest here)
      document.querySelectorAll('.more .rule').forEach((r) => r.classList.add('is-drawn'));
      // 2. once they're in, the content rises through its bottom lines, top to bottom, all at
      //    the same speed (the header included)
      blocks.forEach((b, i) => setTimeout(() => reveal(b), LINES_MS + i * 200));
      // The footer sits under the page, so its card rises (once) when the page has slid off it: it would play unseen if it ran with the rest
      const footer = document.querySelector('.footer [data-reveal]');
      const page = document.querySelector('.landing');
      const card = document.querySelector('.footer__card');
      if (footer && card) {
        const watch = () => {
          if (page.getBoundingClientRect().bottom > card.getBoundingClientRect().top + 24) return;
          removeEventListener('scroll', watch);
          removeEventListener('resize', watch);
          reveal(footer);
        };
        addEventListener('scroll', watch, { passive: true });
        addEventListener('resize', watch);
        watch();
      }
      return;
    }
    const content = document.querySelector('.landing');
    let pending = [...document.querySelectorAll('[data-reveal]')];
    // grid lines below the hero draw in left to right as they come into view
    let rules = home ? [...document.querySelectorAll('.more .rule')] : [];
    function check() {
      const vh = innerHeight;
      // the footer card comes in once the page has slid off it (the card is clear of the page
      // above, give or take a hair), so it never opens half under the curtain
      const card = document.querySelector('.footer__card');
      const footerUp = content.getBoundingClientRect().bottom <= (card ? card.getBoundingClientRect().top + 24 : vh * 0.5);
      pending = pending.filter((b) => {
        const r = b.getBoundingClientRect();
        // home sections come in once their bottom line is on screen (or, if taller than the
        // window, once their top is well up it), so the rise is seen through that line
        const show = b.closest('.footer') ? footerUp
          : home ? (r.bottom < vh * 0.95 || r.top < vh * 0.2)
          : r.top < vh * 0.85;
        if (show) reveal(b);
        return !show;
      });
      rules = rules.filter((l) => {
        const show = l.getBoundingClientRect().top < vh * 0.97;
        if (show) l.classList.add('is-drawn');
        return !show;
      });
      if (!pending.length && !rules.length) {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
      }
    }
    let queued = false;
    function onScroll() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; check(); });
    }
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    check();
  }

  if (root.classList.contains('is-landed')) start();
  else {
    const mo = new MutationObserver(() => {
      if (!root.classList.contains('is-landed')) return;
      mo.disconnect();
      start();
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
})();
