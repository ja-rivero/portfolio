(() => {
  const root = document.documentElement;

  // Always start at the top, including on a reload (and when the browser restores a page from its
  // back / forward cache)
  addEventListener('pageshow', (e) => { if (e.persisted) scrollTo(0, 0); });
  addEventListener('load', () => { if (!window.glideTo) scrollTo(0, 0); });

  // The page lands once the fonts are in: that starts the entrance (the grid lines draw, then
  // each section's content rises through its bottom line; reveal.js and home.css)
  (document.fonts ? document.fonts.ready : Promise.resolve())
    .then(() => requestAnimationFrame(() => root.classList.add('is-landed')));

  // Arriving on about.html#ai (the head script took the hash off so the browser wouldn't jump):
  // once the entrance has played, glide down so the AI section sits in the middle of the window.
  // With reduced motion it just goes there
  if (window.glideTo && document.getElementById(window.glideTo)) {
    const target = document.getElementById(window.glideTo);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const go = () => {
      const r = target.getBoundingClientRect();
      const top = scrollY + r.top - Math.max(120, (innerHeight - r.height) / 2);
      scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    };
    (document.fonts ? document.fonts.ready : Promise.resolve())
      .then(() => setTimeout(go, reduce ? 0 : 2600));
  }

  // Flip circles: hover or keyboard focus flips them (CSS); a tap or click toggles them too,
  // so they work on touch screens
  document.querySelectorAll('.flip').forEach((f) => {
    f.addEventListener('click', () => f.classList.toggle('is-flipped'));
    f.addEventListener('mouseleave', () => f.classList.remove('is-flipped'));
  });

  // Staircase: every beat each icon hops up one step (top one first, the rest a moment after,
  // like a queue moving up). The top icon hops off the edge and fades; it then pops back in on
  // the bottom step, so the climb never ends. Runs only while the section is on screen; with
  // reduced motion the icons just sit on their steps
  const stairs = document.getElementById('stairs');
  if (!stairs) return;
  const STEP = { x: 69, y: -50.5 };       // one step: across and up
  const FIRST = { x: 72.8, y: 208.3 };    // centre of the icon on the bottom step (Figma 877:8977)
  const HOP_MS = 620, STAGGER_MS = 90, BEAT_MS = 1900;
  const at = (slot) => ({ x: FIRST.x + STEP.x * slot, y: FIRST.y + STEP.y * slot });
  const pose = (p, tilt, sx = 1, sy = 1) =>
    `translate(${p.x}px, ${p.y}px) rotate(${tilt}deg) scale(${sx}, ${sy})`;
  // bottom to top
  let order = [...stairs.querySelectorAll('.tool')];
  const tilt = (el) => parseFloat(el.dataset.tilt) || 0;
  order.forEach((el, slot) => { el.style.transform = pose(at(slot), tilt(el)); });

  // Animate el and leave it at its final pose
  function run(el, frames, opts) {
    const a = el.animate(frames, { fill: 'forwards', ...opts });
    return a.finished.then(() => {
      const last = frames[frames.length - 1];
      el.style.transform = last.transform;
      if ('opacity' in last) el.style.opacity = last.opacity;
      a.cancel();
    }).catch(() => {});
  }
  // A hop with a crouch, an arc 24px above the higher step, and a squashed landing
  function hop(el, from, to, delay, fade) {
    const t = tilt(el), top = Math.min(from.y, to.y) - 24;
    const mid = { x: (from.x + to.x) / 2, y: top };
    return run(el, [
      { transform: pose(from, t), opacity: 1 },
      { transform: pose(from, t, 1.06, 0.9), offset: 0.14, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      { transform: pose(mid, t + 6, 0.95, 1.06), offset: 0.55, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)' },
      { transform: pose(to, t, 1.05, 0.93), offset: 0.86, easing: 'ease-out', opacity: fade ? 0 : 1 },
      { transform: pose(to, t), opacity: fade ? 0 : 1 },
    ], { duration: HOP_MS, delay });
  }
  // The returning icon pops in on the bottom step
  function popIn(el, delay) {
    const t = tilt(el), p = at(0);
    return run(el, [
      { transform: pose({ x: p.x, y: p.y + 14 }, t, 0.6, 0.6), opacity: 0 },
      { transform: pose(p, t, 1.06, 1.06), opacity: 1, offset: 0.7, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      { transform: pose(p, t), opacity: 1 },
    ], { duration: 420, delay });
  }

  let timer = null, busy = false;
  function beat() {
    if (busy) return;
    busy = true;
    const n = order.length;
    const top = order[n - 1];
    const hops = order.map((el, slot) =>
      hop(el, at(slot), at(slot + 1), (n - 1 - slot) * STAGGER_MS, el === top));
    // once the top icon is gone, it comes back at the bottom after the others have moved up
    hops[n - 1].then(() => popIn(top, (n - 1) * STAGGER_MS));
    order = [top, ...order.slice(0, n - 1)];
    Promise.all(hops).then(() => { busy = false; });
  }
  const start = () => { if (!timer) { beat(); timer = setInterval(beat, BEAT_MS); } };
  const stop = () => { clearInterval(timer); timer = null; };

  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()))
      .observe(stairs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else if (stairs.getBoundingClientRect().top < innerHeight) start();
    });
  }
})();
