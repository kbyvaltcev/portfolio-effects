/*!
 * Lanyard Badge
 * A conference-style pass hanging on a lanyard. It drops in on load, swings when
 * you drag it, flips over when you tap it, and has an easter egg on the back.
 *
 * Extracted from kostyabuilds.com and made standalone.
 * Requires three.js r128: https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js
 *
 * Usage:
 *   <div id="badge" style="height:100vh"></div>
 *   <script>LanyardBadge.mount(document.getElementById('badge'), { photo: 'me.png', firstName: 'Alex' });</script>
 */
(function () {
  'use strict';

  // ---------- Everything you would want to change lives here ----------
  const DEFAULTS = {
    // A transparent cut-out of you (PNG or WebP with the background removed) works best.
    // Use a data URI or serve the page over http(s): browsers block reading pixels of
    // local files opened with file://, which the stippled portrait on the back needs.
    photo: null,

    // Front of the card
    firstName: 'Alex',                 // the big name
    lastName: 'RIVERA',                // small label, top left
    number: 'NO. 001',                 // small label, top right
    nickname: { prefix: 'a.k.a. ', name: 'Al' }, // green sticker on the photo; set to null to hide
    role: ['Product', 'Designer'],     // one or two lines
    tagline: 'Design systems and side projects',
    coords: '41.88° N, 87.63° W',
    city: 'CHICAGO',

    // Back of the card (the easter egg for people who flip it)
    backLabel: 'ACCESS: ALL AREAS*',
    backHeadline: ['Fully booked.', 'Still curious.'],  // line 1 light, line 2 accent
    listTitle: 'KNOWN SIDE EFFECTS',
    list: ['Opens 40 tabs. Closes none.', 'Says “quick question” and means it.', 'Ships things at 2 a.m.'],
    footnote: '*Some areas still under construction.',
    smallPrint: 'If found, please return to the internet.',

    // Strap: a letter repeated along the lanyard. Defaults to the first letter of firstName.
    monogram: null,

    colors: {
      card: '#fbfaf6',        // front background
      ink: '#121210',         // main text, strap, and the back unless `back` is set
      back: null,             // back background; null = ink, lifted a little when ink is too close to the page
      muted: '#6b6a64',       // small text on the front
      photoTop: '#eceae3',    // photo panel gradient
      photoBottom: '#d9d5ca',
      accent: '#c9a35a',      // clip, ring, strap letters, back highlights
      sticker: '#12a35a',     // nickname sticker
      backText: '#f2f1ec',
      backList: '#e9e7e0',
      backMuted: '#8b8a84'
    },
    font: '"Mona Sans", Inter, Arial, sans-serif',

    // Layout and motion
    anchorX: 0.5,       // where the lanyard hangs from, 0 = left edge of the container, 1 = right edge
    bleed: 1,           // how far (as a share of the container width) the card may swing past the container's
                        // left and right edges; it never draws past the edge of the page
    scale: 'auto',      // card size; 'auto' = 1.4, or 1.15 when the container is narrower than 560px
    dropIn: true,       // drop in from above on load (skipped when the visitor prefers reduced motion)
    ropeLength: 1.75,
    damping: 0.972,     // rope air resistance, closer to 1 = swingier
    ariaLabel: null     // defaults to "<firstName>’s badge. Press to flip it; drag to swing it."
  };

  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');

  function mergeOptions(o) {
    const out = Object.assign({}, DEFAULTS, o || {});
    out.colors = Object.assign({}, DEFAULTS.colors, (o && o.colors) || {});
    if (!out.monogram) out.monogram = (out.firstName || 'K').trim().charAt(0).toUpperCase();
    if (!out.ariaLabel) out.ariaLabel = out.firstName + '’s badge. Press to flip it; drag to swing it.';
    return out;
  }

  // ---------- Colour helpers ----------
  function parseColor(c) { // any CSS colour -> [r,g,b,a]
    const m = String(c).match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    const h = String(c).replace('#', ''); if (/^[0-9a-f]{6}$/i.test(h)) return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1);
    if (/^[0-9a-f]{3}$/i.test(h)) return [0, 1, 2].map(i => parseInt(h[i] + h[i], 16)).concat(1);
    return null;
  }
  function pageBackground(el) { // the first solid background behind el
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = parseColor(getComputedStyle(n).backgroundColor); if (c && c[3] > 0.5) return c; }
    return [255, 255, 255, 1];
  }
  const lum = c => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const mix = (a, b, t) => 'rgb(' + [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)).join(',') + ')';
  // When the page is about as dark as the back of the card, lift the back toward its text colour
  // so the flipped card does not vanish into the page.
  function autoBack(el, C) {
    if (C.back) return C.back;
    const ink = parseColor(C.ink), page = pageBackground(el), txt = parseColor(C.backText) || [242, 241, 236, 1];
    if (!ink) return C.ink;
    return Math.abs(lum(ink) - lum(page)) < 0.12 ? mix(ink, txt, 0.16) : C.ink;
  }

  // ---------- Card artwork (2D canvas, also used as the no-WebGL fallback) ----------
  function paintFront(cv, o, photoImg) {
    const C = o.colors, ff = o.font;
    const x = cv.getContext('2d'); x.setTransform(1.5, 0, 0, 1.5, 0, 0); const W = 1024, H = 1454;
    x.clearRect(0, 0, W, H);
    x.fillStyle = C.card; x.fillRect(0, 0, W, H);
    x.fillStyle = '#d9d6cc'; x.beginPath(); x.roundRect ? x.roundRect(W / 2 - 74, 44, 148, 22, 11) : x.rect(W / 2 - 74, 44, 148, 22); x.fill(); // lanyard slot
    x.textAlign = 'left'; x.fillStyle = C.ink; x.font = '700 26px ' + ff; x.fillText(o.lastName, 64, 124);
    x.fillStyle = C.muted; x.font = '600 26px ' + ff; x.textAlign = 'right'; x.fillText(o.number, W - 64, 124);
    // big first name, shrunk to fit if it is long
    x.fillStyle = C.ink; x.textAlign = 'left'; try { x.fontStretch = 'expanded'; } catch (e) {}
    let fs = 128; x.font = '900 ' + fs + 'px ' + ff;
    const room = W - 116, nw = x.measureText(o.firstName).width;
    if (nw > room) { fs = Math.floor(fs * room / nw); x.font = '900 ' + fs + 'px ' + ff; }
    x.fillText(o.firstName, 58, 262); try { x.fontStretch = 'normal'; } catch (e) {}
    // photo panel
    const px = 58, py = 300, pw = W - 116, ph = 720, R = 26;
    x.save(); x.beginPath(); x.roundRect ? x.roundRect(px, py, pw, ph, R) : x.rect(px, py, pw, ph); x.clip();
    const bg = x.createLinearGradient(0, py, 0, py + ph); bg.addColorStop(0, C.photoTop); bg.addColorStop(1, C.photoBottom); x.fillStyle = bg; x.fillRect(px, py, pw, ph);
    if (photoImg) { x.imageSmoothingQuality = 'high'; const sc = ph / photoImg.height * 1.22, dw = photoImg.width * sc, dh = photoImg.height * sc; x.drawImage(photoImg, px + (pw - dw) / 2, py + 6, dw, dh); }
    x.restore();
    if (o.nickname) { // sticker on the photo
      x.font = '700 38px ' + ff; x.textAlign = 'left'; const t1 = o.nickname.prefix || '', t2 = o.nickname.name || '', w1 = x.measureText(t1).width; x.font = '800 38px ' + ff; const w2 = x.measureText(t2).width;
      const sw = w1 + w2 + 56, sx = px + 26, sy = py + ph - 26 - 66;
      x.save(); x.translate(sx + sw / 2, sy + 33); x.rotate(-0.045); x.translate(-(sx + sw / 2), -(sy + 33));
      x.fillStyle = C.sticker; x.beginPath(); x.roundRect ? x.roundRect(sx, sy, sw, 66, 33) : x.rect(sx, sy, sw, 66); x.fill();
      x.fillStyle = '#ffffff'; x.font = '700 38px ' + ff; x.fillText(t1, sx + 28, sy + 46); x.font = '800 38px ' + ff; x.fillText(t2, sx + 28 + w1, sy + 46);
      x.restore();
    }
    const role = [].concat(o.role || []);
    x.fillStyle = C.ink; x.font = '800 64px ' + ff; x.textAlign = 'left';
    if (role.length > 1) { x.fillText(role[0], 58, 1112); x.fillText(role[1], 58, 1182); } else if (role.length) x.fillText(role[0], 58, 1182);
    x.fillStyle = C.muted; x.font = '600 32px ' + ff; x.fillText(o.tagline, 60, 1238);
    x.strokeStyle = 'rgba(18,18,16,.14)'; x.lineWidth = 2; x.beginPath(); x.moveTo(58, 1290); x.lineTo(W - 58, 1290); x.stroke();
    x.font = '600 26px ' + ff; x.fillText(o.coords, 60, 1352); x.textAlign = 'right'; x.fillText(o.city, W - 60, 1352);
    x.fillStyle = C.ink; for (let i = 0; i < 22; i++) { const w = [2, 4, 6][(i * 5) % 3]; x.fillRect(W - 60 - 300 + i * 13, 1384, w, 30); } // barcode
  }

  function paintBack(cv, o, photoImg, back) {
    const C = o.colors, ff = o.font;
    const x = cv.getContext('2d'); x.setTransform(1.5, 0, 0, 1.5, 0, 0); const W = 1024, H = 1454;
    const bg = back || C.back || C.ink;
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    // a thin rim so the back reads as a card even on a page of the same colour
    x.strokeStyle = C.accent; x.globalAlpha = 0.55; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6); x.globalAlpha = 1;
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.beginPath(); x.roundRect ? x.roundRect(W / 2 - 74, 44, 148, 22, 11) : x.rect(W / 2 - 74, 44, 148, 22); x.fill();
    x.textAlign = 'left'; x.fillStyle = C.accent; x.font = '700 26px ' + ff; x.fillText(o.backLabel, 64, 124);
    x.textAlign = 'right'; x.fillStyle = C.backMuted; x.font = '600 26px ' + ff; x.fillText(o.number, W - 64, 124);
    if (photoImg) { // the photo again, as a halftone of dots
      const gw = 70, gh = 44, cw = (W - 116) / gw, t = document.createElement('canvas'); t.width = gw; t.height = gh; const tx = t.getContext('2d');
      const sc = gw / photoImg.width * 1.0; tx.drawImage(photoImg, (gw - photoImg.width * sc) / 2, -1, photoImg.width * sc, photoImg.height * sc);
      let d = null; try { d = tx.getImageData(0, 0, gw, gh).data; } catch (e) { d = null; } // null when the photo is cross-origin or a file:// image
      if (d) for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const o4 = (j * gw + i) * 4, al = d[o4 + 3] / 255; if (al < 0.1) continue;
        const l = (0.3 * d[o4] + 0.59 * d[o4 + 1] + 0.11 * d[o4 + 2]) / 255, r = cw * 0.5 * Math.min(1, Math.pow(l, 0.9) * 1.15) * al;
        if (r < 0.4) continue; x.fillStyle = C.backText; x.beginPath(); x.arc(58 + (i + 0.5) * cw, 160 + (j + 0.5) * cw, r, 0, 6.2832); x.fill();
      }
    }
    const hl = [].concat(o.backHeadline || []);
    x.textAlign = 'left'; x.font = '800 74px ' + ff; x.fillStyle = C.backText; if (hl[0]) x.fillText(hl[0], 56, 840); x.fillStyle = C.accent; if (hl[1]) x.fillText(hl[1], 56, 922);
    x.fillStyle = C.backMuted; x.font = '700 24px ' + ff; x.fillText(o.listTitle, 60, 1000);
    x.font = '600 31px ' + ff;
    (o.list || []).slice(0, 3).forEach((t, i) => { x.fillStyle = C.accent; x.fillRect(60, 1036 + i * 52, 8, 8); x.fillStyle = C.backList; x.fillText(t, 84, 1048 + i * 52); });
    x.strokeStyle = 'rgba(242,241,236,.14)'; x.lineWidth = 2; x.beginPath(); x.moveTo(58, 1222); x.lineTo(W - 58, 1222); x.stroke();
    x.fillStyle = C.accent; x.font = '600 26px ' + ff; x.fillText(o.footnote, 60, 1270);
    x.fillStyle = C.backMuted; x.font = '500 24px ' + ff; x.fillText(o.smallPrint, 60, 1310);
    x.fillStyle = C.backText; for (let i = 0; i < 24; i++) { const w = [2, 4, 6][(i * 7) % 3]; x.fillRect(W - 60 - 320 + i * 13, 1356, w, 40); }
  }

  const mkCanvas = () => { const c = document.createElement('canvas'); c.width = 1536; c.height = 2181; return c; };

  function loadPhoto(src) {
    return new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }
  function fontsReady(ff) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const fam = ff.split(',')[0];
    return Promise.all(['500', '600', '700', '800', '900'].map(w => document.fonts.load(w + ' 32px ' + fam).catch(() => null))).then(() => document.fonts.ready).catch(() => null);
  }

  // ---------- Fallback: no three.js or no WebGL ----------
  function mountStill(el, o) {
    const cv = mkCanvas(); cv.className = 'lanyard-badge-still';
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', o.firstName + '’s badge');
    Object.assign(cv.style, { display: 'block', width: 'min(100%, 380px)', height: 'auto', margin: '6% auto 0', borderRadius: '14px', boxShadow: '0 20px 60px rgba(0,0,0,.18)' });
    el.appendChild(cv);
    Promise.all([loadPhoto(o.photo), fontsReady(o.font)]).then(([im]) => paintFront(cv, o, im));
    el.classList.add('lanyard-badge--still');
    return { destroy() { cv.remove(); } };
  }

  function mount(el, options) {
    const o = mergeOptions(options);
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    let renderer;
    try {
      if (!window.THREE) throw new Error('three.js not loaded');
      const canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
    } catch (e) { return mountStill(el, o); }
    const THREE_ = window.THREE;
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', display: 'block', opacity: '0', transition: 'opacity 1.2s ease', pointerEvents: 'none' });
    el.appendChild(canvas);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const scene = new THREE_.Scene();
    const camera = new THREE_.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.z = 6;

    // The canvas is wider than the container (by `bleed` on each side, kept inside the page) so a
    // swung card is not clipped at the container's edge. W x H is the canvas, CWpx the container.
    let W = 0, H = 0, CWpx = 0, bl = 0, narrow = false, elLeft = 0, pageW = 0;
    function resize() {
      const r = el.getBoundingClientRect(); pageW = document.documentElement.clientWidth; elLeft = r.left;
      CWpx = Math.max(1, r.width); H = Math.max(1, r.height); narrow = CWpx < 560;
      const want = CWpx * o.bleed;
      bl = Math.max(0, Math.min(want, r.left)); const br = Math.max(0, Math.min(want, pageW - r.right));
      W = CWpx + bl + br;
      Object.assign(canvas.style, { left: -bl + 'px', width: W + 'px', height: H + 'px' });
      renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    }
    resize();
    const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(el); addEventListener('resize', resize);

    // ---------- The badge: card on a verlet rope ----------
    scene.add(new THREE_.HemisphereLight(0xffffff, 0xd8d4c8, 0.9));
    const sun = new THREE_.DirectionalLight(0xffffff, 0.7); sun.position.set(-2.5, 3, 4); scene.add(sun);
    const glint = new THREE_.PointLight(0xfff4dd, 0.35, 12); glint.position.set(3, 2, 3); scene.add(glint);
    const CW = 1.62, CH = 2.3, N = 14, ROPE = o.ropeLength;
    const g = new THREE_.Group(); scene.add(g);
    // card
    const fC = mkCanvas(), bC = mkCanvas(), fT = new THREE_.CanvasTexture(fC), bT = new THREE_.CanvasTexture(bC);
    [fT, bT].forEach(t => { t.anisotropy = renderer.capabilities.getMaxAnisotropy(); });
    const rr = (w, h, r) => { const s = new THREE_.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
    const shape = rr(CW, CH, 0.09);
    const body = new THREE_.Mesh(new THREE_.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), new THREE_.MeshStandardMaterial({ color: 0xf7f6f1, roughness: 0.55 }));
    body.geometry.translate(0, 0, -0.015);
    const faceGeo = new THREE_.ShapeGeometry(shape);
    { const uv = faceGeo.attributes.uv, p = faceGeo.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CW + 0.5, p.getY(i) / CH + 0.5); }
    const front = new THREE_.Mesh(faceGeo, new THREE_.MeshBasicMaterial({ map: fT })); front.position.z = 0.025;
    const back = new THREE_.Mesh(faceGeo, new THREE_.MeshBasicMaterial({ map: bT })); back.position.z = -0.025; back.rotation.y = Math.PI;
    // slot + clip
    const gold = new THREE_.MeshStandardMaterial({ color: new THREE_.Color(o.colors.accent), metalness: 0.9, roughness: 0.28 });
    const ring = new THREE_.Mesh(new THREE_.TorusGeometry(0.075, 0.016, 10, 28), gold); ring.position.set(0, CH / 2 + 0.06, 0);
    const clasp = new THREE_.Mesh(new THREE_.BoxGeometry(0.11, 0.17, 0.035), gold); clasp.position.set(0, CH / 2 + 0.2, 0);
    const card = new THREE_.Group(); card.add(body, front, back, ring, clasp); g.add(card);
    // strap: a ribbon that follows the rope
    const sC = document.createElement('canvas'); sC.width = 64; sC.height = 512;
    function paintStrap() {
      const x = sC.getContext('2d'); x.fillStyle = o.colors.ink; x.fillRect(0, 0, 64, 512); x.fillStyle = o.colors.accent; x.font = '800 30px ' + o.font; x.textAlign = 'center';
      for (let y = 50; y < 512; y += 128) { x.save(); x.translate(32, y); x.rotate(Math.PI / 2); x.fillText(o.monogram, 0, 10); x.restore(); x.fillRect(29, y + 40, 6, 6); }
    }
    paintStrap();
    const sT = new THREE_.CanvasTexture(sC); sT.wrapT = THREE_.RepeatWrapping;
    const sPos = new Float32Array((N + 1) * 2 * 3), sUv = new Float32Array((N + 1) * 2 * 2), sIdx = [];
    for (let i = 0; i <= N; i++) { sUv.set([0, i / N * 3, 1, i / N * 3], i * 4); if (i < N) { const a = i * 2; sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const sGeo = new THREE_.BufferGeometry(); sGeo.setAttribute('position', new THREE_.BufferAttribute(sPos, 3)); sGeo.setAttribute('uv', new THREE_.BufferAttribute(sUv, 2)); sGeo.setIndex(sIdx);
    const strap = new THREE_.Mesh(sGeo, new THREE_.MeshStandardMaterial({ map: sT, roughness: 0.8, side: THREE_.DoubleSide })); strap.frustumCulled = false; g.add(strap);
    // rope (verlet)
    const P = [], Q = []; for (let i = 0; i <= N; i++) { P.push(new THREE_.Vector2(0, 0)); Q.push(new THREE_.Vector2(0, 0)); }
    const A = new THREE_.Vector2(); let seeded = false, drag = null, flip = 0, flipV = 0, flipTarget = 0, twist = 0, twistV = 0, ready = false;
    const seg = ROPE / N;

    // hit target over the card so it can be grabbed (keyboard: Enter or Space flips it)
    const hit = document.createElement('button'); hit.type = 'button'; hit.className = 'lanyard-badge-hit';
    hit.setAttribute('aria-label', o.ariaLabel);
    Object.assign(hit.style, { position: 'absolute', zIndex: '3', display: 'none', padding: '0', border: '0', background: 'transparent', cursor: 'grab', touchAction: 'pan-y', borderRadius: '14px' });
    el.appendChild(hit);
    const v3 = new THREE_.Vector3(), toWorld = (clientX, clientY) => {
      const r = el.getBoundingClientRect(), cx = clientX - r.left + bl, cy = clientY - r.top;
      v3.set(cx / W * 2 - 1, -(cy / H) * 2 + 1, 0.5).unproject(camera); const dir = v3.sub(camera.position).normalize(), d = -camera.position.z / dir.z; return new THREE_.Vector2(camera.position.x + dir.x * d, camera.position.y + dir.y * d);
    };
    let down = null;
    hit.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { hit.setPointerCapture(e.pointerId); e.preventDefault(); } hit.style.cursor = 'grabbing'; const w = toWorld(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; drag = { off: P[N].clone().sub(w), to: P[N].clone() }; });
    hit.addEventListener('pointermove', e => { if (!drag) return; if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true; drag.to = toWorld(e.clientX, e.clientY).add(drag.off); });
    const end = () => { hit.style.cursor = 'grab'; if (!drag) return; const tap = !down.moved && performance.now() - down.t < 450; drag = null; if (tap) flipTarget = flipTarget ? 0 : Math.PI; };
    hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', () => { hit.style.cursor = 'grab'; drag = null; down = null; });
    hit.addEventListener('click', e => { if (e.detail === 0) flipTarget = flipTarget ? 0 : Math.PI; }); // keyboard press
    const corners = [[-CW / 2, CH / 2 + 0.25], [CW / 2, CH / 2 + 0.25], [-CW / 2, -CH / 2], [CW / 2, -CH / 2]], cv = new THREE_.Vector3();

    function update(dt) {
      const reduce = reduceMQ.matches;
      const vh = 2 * 6 * Math.tan(22.5 * Math.PI / 180), vw = vh * camera.aspect;
      const ax = ((bl + o.anchorX * CWpx) / W - 0.5) * vw, ay = vh / 2 + (narrow ? 1.4 : 1.15);
      const scale = o.scale === 'auto' ? (narrow ? 1.15 : 1.4) : o.scale;
      hit.style.display = ready ? 'block' : 'none';
      A.set(ax, ay);
      if (!seeded) {
        seeded = true;
        const drop = o.dropIn && !reduce;
        for (let i = 0; i <= N; i++) { if (drop) P[i].set(ax + (i / N) * 0.25, ay + 4.2 - i * seg * 0.2); else P[i].set(ax, ay - i * seg); Q[i].copy(P[i]); }
      }
      const steps = 2, h = Math.min(dt, 1 / 30) / steps, grav = -9.8 * 0.5;
      for (let st = 0; st < steps; st++) {
        for (let i = 1; i <= N; i++) { const vx = (P[i].x - Q[i].x) * o.damping, vy = (P[i].y - Q[i].y) * o.damping; Q[i].copy(P[i]); P[i].x += vx; P[i].y += vy + grav * h * h * (i === N ? 3 : 1); }
        if (drag) P[N].lerp(drag.to, 0.6);
        for (let it = 0; it < 14; it++) {
          P[0].copy(A);
          for (let i = 0; i < N; i++) {
            const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - seg) / d;
            if (i === 0) { b.x -= dx * diff; b.y -= dy * diff; } else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
          }
        }
      }
      // ribbon
      for (let i = 0; i <= N; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l * 0.06, ny = tx / l * 0.06;
        sPos.set([P[i].x + nx, P[i].y + ny, 0.01, P[i].x - nx, P[i].y - ny, 0.01], i * 6);
      }
      sGeo.attributes.position.needsUpdate = true;
      // card hangs from the clip at the rope end
      const dx = P[N].x - P[N - 1].x, dy = P[N].y - P[N - 1].y, ang = Math.atan2(dx, -dy);
      const velX = (P[N].x - Q[N].x) / Math.max(h, 1e-3);
      const k = Math.min(dt, 1 / 30);
      twistV += (-twist * 30 - twistV * 6 + velX * 1.2) * k; twist += twistV * k;
      flipV += ((flipTarget - flip) * 55 - flipV * 9) * k; flip += flipV * k;
      if (reduce) { flip = flipTarget; twist = 0; }
      card.scale.setScalar(scale);
      card.rotation.set(0, flip + twist * 0.6, ang);
      const off = (CH / 2 + 0.28) * scale; card.position.set(P[N].x + Math.sin(ang) * off, P[N].y - Math.cos(ang) * off, 0);
      // screen rect for the hit target
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; card.updateMatrixWorld();
      corners.forEach(c => { cv.set(c[0], c[1], 0).applyMatrix4(card.matrixWorld).project(camera); const sx = (cv.x + 1) / 2 * W, sy = (1 - cv.y) / 2 * H; x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy); });
      // keep the hit target inside the page (and the box's height) so it never widens the page
      x0 = Math.max(x0 - bl, -elLeft); x1 = Math.min(x1 - bl, pageW - elLeft); y0 = Math.max(y0, 0); y1 = Math.min(y1, H);
      Object.assign(hit.style, { left: x0 + 'px', top: y0 + 'px', width: Math.max(0, x1 - x0) + 'px', height: Math.max(0, y1 - y0) + 'px' });
    }

    let photoImg = null;
    function repaint() { paintFront(fC, o, photoImg); paintBack(bC, o, photoImg, autoBack(el, o.colors)); paintStrap(); fT.needsUpdate = true; bT.needsUpdate = true; sT.needsUpdate = true; ready = true; }
    Promise.all([loadPhoto(o.photo), fontsReady(o.font)]).then(([im]) => { photoImg = im; repaint(); requestAnimationFrame(() => { canvas.style.opacity = '1'; }); });

    // run only while the badge is on screen
    let visible = true, raf = 0, lastT = 0, alive = true;
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible && !raf) { lastT = 0; raf = requestAnimationFrame(loop); } }, { rootMargin: '100px' }) : null;
    if (io) io.observe(el);
    function loop(now) {
      raf = 0; if (!alive) return;
      const t = now / 1000, dt = lastT ? t - lastT : 1 / 60; lastT = t;
      update(dt);
      renderer.render(scene, camera);
      if (visible) raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return {
      flip() { flipTarget = flipTarget ? 0 : Math.PI; },
      update(newOptions) { const n = newOptions || {}; Object.assign(o, n, { colors: Object.assign({}, o.colors, n.colors || {}) }); if (n.firstName && !n.monogram) o.monogram = n.firstName.trim().charAt(0).toUpperCase(); if ('photo' in n) loadPhoto(o.photo).then(im => { photoImg = im; repaint(); }); else if (ready) repaint(); },
      destroy() { alive = false; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); removeEventListener('resize', resize); hit.remove(); canvas.remove(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); }
    };
  }

  window.LanyardBadge = { mount, defaults: DEFAULTS };
})();
