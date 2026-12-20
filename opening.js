(() => {
  // Home page hero: the sky "scene" inside the landing frame (Figma 878:17433, 930 × 508).
  // There is no opening sequence any more: the page lands straight on the home screen, and
  // reveal.js plays the entrance (grid lines drawing, content rising) once.

  // ---------- Scene (Figma units) ----------
  // The landing is a 930 × 508 window onto the scene (scene x 0–930, y 25–533). The sky covers
  // that window from the left edge
  const IMG_W = 1672, IMG_H = 941;                  // assets/sky.jpg
  const SKY_H = 533, SKY_W = IMG_W * SKY_H / IMG_H; // 947.1
  const SKY_X = 0;
  const WIN_W = 930, WIN_H = 508;                   // the landing window

  // The grid of the landing frame (Figma 878:17435–17448). Every cell is grey (#1d2325 in
  // Color blend over the sky) except the ones listed as colour at the time
  const CELLS = {
    a: [0, 0, 220, 195],     f: [220, 0, 165, 195],   c: [385, 0, 545, 195],
    b: [0, 195, 220, 167],   p: [220, 195, 165, 167], d: [385, 195, 545, 167],
    g: [0, 362, 255, 171],   e: [255, 362, 130, 171], h: [385, 362, 545, 171],
  };

  // The plane's cell starts alone in colour (as in Figma); from there a second colour cell
  // joins, and then the two take turns moving: every HOP_MS the one that has stayed longest
  // fades back to grey while another cell fades to colour. Colour cells never share an edge
  // (touching at a corner is fine)
  const LANDING_COLOUR = ['p'];
  const HOP_MS = 2400;

  // Cells that share an edge of some length (not just a corner)
  const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0.5;
  function sharesEdge([ax, ay, aw, ah], [bx, by, bw, bh]) {
    const touchX = Math.abs(ax + aw - bx) < 0.5 || Math.abs(bx + bw - ax) < 0.5;
    const touchY = Math.abs(ay + ah - by) < 0.5 || Math.abs(by + bh - ay) < 0.5;
    return (touchX && overlap(ay, ay + ah, by, by + bh)) || (touchY && overlap(ax, ax + aw, bx, bx + bw));
  }
  const NEIGHBOURS = Object.fromEntries(Object.entries(CELLS).map(([k, r]) =>
    [k, Object.keys(CELLS).filter((o) => o !== k && sharesEdge(r, CELLS[o]))]));

  // Plane (Figma "favicon": the coral plane rotated -39.27°, tinted #b73939)
  const PLANE = { cx: 262 + 4.33 + 85.486 / 2, cy: 238.73 + 5.42 + 77.953 / 2, w: 84.596, h: 31.55 };

  // The scene point kept on the window centre
  const A_LAND = [WIN_W / 2, 25 + WIN_H / 2];

  const root = document.documentElement;
  const sceneEl = document.getElementById('scene');
  const slot = document.getElementById('slot');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The new home page (home-v2) has no sky scene: it just lands once the fonts are in, and
  // reveal.js plays the entrance from there
  if (!slot) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    scrollTo(0, 0);
    const toWork = location.hash === '#work';
    if (toWork) history.replaceState(null, '', location.pathname + location.search);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      root.classList.remove('is-booting');
      root.classList.add('is-landed');
      if (toWork) setTimeout(() => window.scrollToWork && window.scrollToWork(), 900);
    });
    return;
  }

  function loadImage(src) {
    const img = new Image();
    img.src = src;
    return img.decode().then(() => img);
  }

  function place(el, x, y, w, h) {
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    return el;
  }

  const greyEls = {};
  let hopTimer;

  async function buildScene() {
    const [sky, plane] = await Promise.all([loadImage('assets/sky.jpg'), loadImage('assets/plane-mask.png')]);
    sky.alt = '';
    sky.className = 'sky';
    const skyEl = place(sky, SKY_X, 0, SKY_W, SKY_H);

    // Grey cells show a pre-made grey copy of the sky (the #1d2325 Color blend from Figma,
    // done once on a canvas) rather than blending live: a live mix-blend-mode breaks in
    // Chrome under the top scrim's backdrop blur, flashing colour through as it scrolls by
    const greySky = await tinted(sky, '#1d2325');
    const greyUrl = URL.createObjectURL(await new Promise((r) => greySky.toBlob(r)));
    const grey = (r) => {
      const d = document.createElement('i');
      d.className = 'grey';
      d.style.backgroundImage = `url(${greyUrl})`;
      d.style.backgroundSize = `${SKY_W}px ${SKY_H}px`;
      d.style.backgroundPosition = `${SKY_X - r[0]}px ${-r[1]}px`;
      return place(d, ...r);
    };
    const greys = Object.entries(CELLS).map(([k, r]) => (greyEls[k] = grey(r)));

    // Tint the plane like Figma (Color blend #b73939, its own alpha kept), plus a grey copy
    // that shows over it whenever its cell is grey
    const c = await tinted(plane, '#b73939');
    c.className = 'plane';
    const planeEl = place(c, PLANE.cx - PLANE.w / 2, PLANE.cy - PLANE.h / 2, PLANE.w, PLANE.h);
    const g = await tinted(c, '#1d2325');
    g.className = 'plane plane--grey';
    const planeGreyEl = place(g, PLANE.cx - PLANE.w / 2, PLANE.cy - PLANE.h / 2, PLANE.w, PLANE.h);
    greyEls.p.extra = planeGreyEl;

    sceneEl.replaceChildren(skyEl, planeEl, ...greys, planeGreyEl);
  }

  // A canvas copy of an image with a "color" blend of the given tint (hue and saturation of
  // the tint, the image's own lightness and alpha), as Figma's Color blend mode does
  async function tinted(img, tint) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'color';
    x.fillStyle = tint;
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(img, 0, 0);
    return c;
  }

  // The window follows the slot (CSS fits it to the viewport) and the scene keeps filling it.
  // offsetHeight, not the bounding box: the slot's content is shifted while it rises
  function setScene() {
    const z = slot.offsetHeight / WIN_H;
    sceneEl.style.transform = `scale(${z}) translate(${-A_LAND[0]}px, ${-A_LAND[1]}px)`;
  }

  function setColour(keys) {
    Object.entries(greyEls).forEach(([k, el]) => {
      el.classList.toggle('is-colour', keys.includes(k));
      if (el.extra) el.extra.classList.toggle('is-colour', keys.includes(k)); // the grey plane
    });
  }

  // The colour cells wander: the oldest of the two fades back to grey while a new cell fades
  // to colour. The new cell is never the one just left, and shares no edge with either colour
  // cell (so not even mid-fade do they touch)
  function startHops() {
    const colour = [...LANDING_COLOUR];
    let left = null;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    sceneEl.classList.add('is-hopping'); // grey cells fade from here on
    clearInterval(hopTimer);
    hopTimer = setInterval(() => {
      const free = Object.keys(CELLS).filter((k) => !colour.includes(k) && k !== left
        && colour.every((c) => !NEIGHBOURS[c].includes(k)));
      if (!free.length) return;
      if (colour.length >= 2) left = colour.shift(); // the second colour cell just joins
      const next = pick(free);
      colour.push(next);
      setColour(colour);
    }, HOP_MS);
  }

  addEventListener('resize', setScene);

  // Start at the top. A "Work" arrival (index.html#work) lands, then slides down to the Work section;
  // the address is cleared so a reload plays the entrance again from the top
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  const toWork = location.hash === '#work';
  if (toWork) history.replaceState(null, '', location.pathname + location.search);

  (document.fonts ? document.fonts.ready : Promise.resolve())
    .then(buildScene)
    .then(() => {
      setScene();
      setColour(LANDING_COLOUR);
      root.classList.remove('is-booting');
      root.classList.add('is-landed'); // reveal.js plays the entrance from here
      if (!reduce) startHops();
      if (toWork) setTimeout(() => window.scrollToWork && window.scrollToWork(), 900);
    });
})();
