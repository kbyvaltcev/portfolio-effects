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

    // Holographic foil on the front: a rainbow sheen that shifts as the card swings and twists.
    // false = off, true = full, or a strength from 0 to 1.
    foil: false,
    foilOnPhoto: 0.35,  // how much foil shows over the photo panel (keeps the face readable)

    scrollSwing: false, // scrolling the page jolts the rope; true or a strength from 0 to 1
    strapText: null,    // a word or handle printed along the lanyard instead of the monogram, e.g. 'KOSTYABUILDS'
    backQr: null,       // image of a QR code (PNG or data URI) printed on the back, bottom right
    backQrLabel: 'SCAN ME',
    sound: false,       // a soft plastic clack on flip and a tick on grab (starts after the first click)

    // Layout and motion
    anchorX: 0.5,       // where the lanyard hangs from, 0 = left edge of the container, 1 = right edge
    bleed: 1,           // how far (as a share of the container width) the card may swing past the container's
                        // left and right edges; it never draws past the edge of the page
    scale: 'auto',      // card size; 'auto' = 1.4, or 1.15 when the container is narrower than 560px
    dropIn: true,       // drop in from above on load (skipped when the visitor prefers reduced motion)
    ropeLength: 1.75,
    damping: 0.972,     // air resistance on the strap, closer to 1 = swingier
    wind: true,         // a light draught keeps it gently alive at rest
    brush: true,        // a passing mouse cursor nudges it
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

  function paintBack(cv, o, photoImg, back, qrImg) {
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
    if (qrImg) { // a scannable code, bottom right, on a white tile
      const q = 220, qx = W - 64 - q, qy = 968;
      x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect ? x.roundRect(qx - 14, qy - 14, q + 28, q + 28, 14) : x.rect(qx - 14, qy - 14, q + 28, q + 28); x.fill();
      x.imageSmoothingEnabled = false; x.drawImage(qrImg, qx, qy, q, q); x.imageSmoothingEnabled = true;
      if (o.backQrLabel) { x.textAlign = 'right'; x.fillStyle = C.accent; x.font = '700 22px ' + ff; x.fillText(o.backQrLabel, W - 64, qy - 30); }
    }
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
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); // smooth edges on the card's thin sides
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

    // ---------- The badge: a card on a woven lanyard, simulated as a 3D chain ----------
    scene.add(new THREE_.HemisphereLight(0xffffff, 0xd8d4c8, 0.9));
    const sun = new THREE_.DirectionalLight(0xffffff, 0.7); sun.position.set(-2.5, 3, 4); scene.add(sun);
    const glint = new THREE_.PointLight(0xfff4dd, 0.35, 12); glint.position.set(3, 2, 3); scene.add(glint);
    const CW = 1.62, CH = 2.3, N = 16, ROPE = o.ropeLength;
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
    // Front face: the card artwork, plus optional holographic foil. With foil at 0 it draws
    // exactly like a plain textured face.
    const foilAmt = v => v === true ? 1 : Math.max(0, Math.min(1, +v || 0));
    const frontMat = new THREE_.ShaderMaterial({
      uniforms: { map: { value: fT }, uFoil: { value: foilAmt(o.foil) }, uPhoto: { value: o.foilOnPhoto }, uTime: { value: 0 } },
      vertexShader: `
        varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
          vUv = uv; vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform float uFoil, uPhoto, uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        vec3 hue(float h){ return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
        void main(){
          vec4 c = texture2D(map, vUv);
          if (uFoil > 0.) {
            vec3 N = normalize(vN), V = normalize(vV);
            // the colour depends on where you are on the card and on how the card is turned
            float tilt = N.x * 2.4 + N.y * 1.7 + V.x * 1.3 + V.y * 1.0;
            float lines = sin((vUv.x * 0.7 + vUv.y) * 140.) * 0.5 + 0.5;          // fine diffraction lines
            vec3 rb = hue(fract(vUv.x * 0.55 + vUv.y * 0.85 + tilt + uTime * 0.03 + lines * 0.03));
            // a bright band that sweeps across the card as it twists
            float sweep = smoothstep(0.13, 0.0, abs(fract(vUv.x * 0.6 - vUv.y * 0.45 + N.x * 2.2 + N.y * 0.9) - 0.5));
            float lum = dot(c.rgb, vec3(.3, .59, .11));
            bool inPhoto = vUv.x > 0.057 && vUv.x < 0.943 && vUv.y > 0.2985 && vUv.y < 0.794;
            float k = uFoil * (inPhoto ? uPhoto : 1.);
            float tint = k * (0.16 + 0.75 * sweep) * (0.85 + 0.3 * lines);
            vec3 pastel = mix(vec3(1.), rb, 0.55);
            c.rgb *= mix(vec3(1.), pastel, tint);              // light paper takes a rainbow tint
            c.rgb += rb * (1. - lum) * (0.12 + 0.25 * sweep) * k;               // dark ink gets a coloured sheen
            c.rgb += vec3(1.) * sweep * 0.12 * k;              // and a glint where the band passes
          }
          gl_FragColor = c;
        }`
    });
    const front = new THREE_.Mesh(faceGeo, frontMat); front.position.z = 0.025;
    const back = new THREE_.Mesh(faceGeo, new THREE_.MeshBasicMaterial({ map: bT })); back.position.z = -0.025; back.rotation.y = Math.PI;
    // slot + clip
    const gold = new THREE_.MeshStandardMaterial({ color: new THREE_.Color(o.colors.accent), metalness: 0.7, roughness: 0.46 });
    const goldDark = new THREE_.MeshStandardMaterial({ color: new THREE_.Color(o.colors.accent).multiplyScalar(0.5), metalness: 0.7, roughness: 0.5 });
    const ring = new THREE_.Mesh(new THREE_.TorusGeometry(0.075, 0.016, 10, 28), gold); ring.position.set(0, CH / 2 + 0.06, 0);
    const clasp = new THREE_.Mesh(new THREE_.BoxGeometry(0.11, 0.17, 0.035), gold); clasp.position.set(0, CH / 2 + 0.2, 0);
    const card = new THREE_.Group(); card.add(body, front, back, ring, clasp); g.add(card);
    // strap: two woven tapes (the far one in shade) that meet at a gold ferrule above the clasp
    const sC = document.createElement('canvas'); sC.width = 128; sC.height = 1024;
    function paintStrap() {
      const x = sC.getContext('2d'), SW = 128, SH = 1024;
      x.fillStyle = o.colors.ink; x.fillRect(0, 0, SW, SH);
      for (let y = 0; y < SH; y += 3) { x.fillStyle = (y / 3) % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)'; x.fillRect(0, y, SW, 1.5); } // weave rows
      x.strokeStyle = 'rgba(255,255,255,0.05)'; x.lineWidth = 1;
      for (let q = 6; q < SW; q += 6) { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, SH); x.stroke(); }                                   // threads
      x.strokeStyle = o.colors.accent; x.lineWidth = 3; x.setLineDash([14, 9]);
      [10, SW - 10].forEach(q => { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, SH); x.stroke(); }); x.setLineDash([]);                 // gold stitching
      // print, reading downward: the monogram, or strapText with a dot between repeats
      const word = o.strapText || o.monogram; let fs = o.strapText ? 46 : 56; x.font = '800 ' + fs + 'px ' + o.font;
      let tw = x.measureText(word).width; if (tw > 880) { fs = Math.floor(fs * 880 / tw); x.font = '800 ' + fs + 'px ' + o.font; tw = x.measureText(word).width; }
      const n = Math.max(1, Math.floor(SH / (tw + (o.strapText ? 90 : 200)))), step = SH / n;
      x.fillStyle = o.colors.accent; x.textAlign = 'center';
      for (let i = 0; i < n; i++) { const y = step * (i + 0.5); x.save(); x.translate(SW / 2, y); x.rotate(Math.PI / 2); x.fillText(word, 0, fs * 0.36); x.restore(); if (o.strapText) x.fillRect(SW / 2 - 4, y + step / 2 - 4, 8, 8); }
    }
    paintStrap();
    const sT = new THREE_.CanvasTexture(sC); sT.wrapT = THREE_.RepeatWrapping; sT.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const ROWS = 44; // the tapes are drawn as smooth curves through the chain
    function tape(shade, zOff) {
      const pos = new Float32Array((ROWS + 1) * 6), nor = new Float32Array((ROWS + 1) * 6), uv = new Float32Array((ROWS + 1) * 4), idx = [];
      for (let r = 0; r <= ROWS; r++) { const v = r / ROWS * 4; uv.set([0, v, 1, v], r * 4); nor.set([0, 0, 1, 0, 0, 1], r * 6); if (r < ROWS) { const a = r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const geo = new THREE_.BufferGeometry(); geo.setAttribute('position', new THREE_.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE_.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE_.BufferAttribute(uv, 2)); geo.setIndex(idx);
      const m = new THREE_.Mesh(geo, new THREE_.MeshStandardMaterial({ map: sT, color: new THREE_.Color(shade, shade, shade), roughness: 0.85, side: THREE_.DoubleSide }));
      m.frustumCulled = false; m.userData.z = zOff; g.add(m); return m;
    }
    const tapes = [tape(0.6, -0.014), tape(1, 0.014)];
    // ferrule: a gold sleeve with two bars and a pin, where the tapes are crimped together
    const ferrule = new THREE_.Group();
    { const sleeve = new THREE_.Mesh(new THREE_.BoxGeometry(0.15, 0.13, 0.05), gold); sleeve.position.y = 0.065;
      const bar1 = new THREE_.Mesh(new THREE_.BoxGeometry(0.158, 0.012, 0.058), goldDark); bar1.position.y = 0.028;
      const bar2 = bar1.clone(); bar2.position.y = 0.102;
      const pin = new THREE_.Mesh(new THREE_.CylinderGeometry(0.013, 0.013, 0.072, 14), goldDark); pin.rotation.x = Math.PI / 2; pin.position.y = 0.065;
      ferrule.add(sleeve, bar1, bar2, pin); }
    g.add(ferrule);
    // a soft shadow that follows the card
    const shC = document.createElement('canvas'); shC.width = shC.height = 128;
    { const x = shC.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
    const shadow = new THREE_.Mesh(new THREE_.PlaneGeometry(CW * 1.45, CH * 1.3), new THREE_.MeshBasicMaterial({ map: new THREE_.CanvasTexture(shC), transparent: true, depthWrite: false, opacity: 0.3 }));
    shadow.renderOrder = -1; g.add(shadow);

    // physics: points 0..N are the strap (0 = anchor, N = the clip), C is the card's centre.
    // Fixed 240 Hz steps, drawn interpolated between steps so it stays smooth at any frame rate.
    const C = N + 1, NP = N + 2;
    const X = new Float32Array(NP * 3), L = new Float32Array(NP * 3), V = new Float32Array(NP * 3), R = new Float32Array(NP * 3);
    const seg = ROPE / N, HS = 1 / 240;
    let acc = 0, clock = 0, kickX = 0, kickZ = 0, enter = 0, cardLen = 1, lastScroll = window.scrollY || 0;
    const A = new THREE_.Vector2(); let seeded = false, drag = null, flip = 0, flipV = 0, flipTarget = 0, twist = 0, twistV = 0, ready = false;
    function link(a, b, len, wa, slackOk) {
      const i = a * 3, j = b * 3, dx = X[j] - X[i], dy = X[j + 1] - X[i + 1], dz = X[j + 2] - X[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
      if (slackOk && d < len) return; // a tape can go slack, it just can't stretch
      const f = (d - len) / d, fa = f * wa, fb = f * (1 - wa);
      X[i] += dx * fa; X[i + 1] += dy * fa; X[i + 2] += dz * fa; X[j] -= dx * fb; X[j + 1] -= dy * fb; X[j + 2] -= dz * fb;
    }
    function step() {
      const h = HS; clock += h; L.set(X);
      const w = o.wind ? 1 : 0, bx = (Math.sin(clock * 0.9) + 0.6 * Math.sin(clock * 1.7 + 1.3)) * (narrow ? 0.09 : 0.15) * w, bz = Math.sin(clock * 0.7 + 0.6) * 0.14 * w;
      const dCloth = Math.pow(o.damping, 60 * h), dCard = Math.pow(o.damping, 36 * h); // the card is heavier and carries its swing longer
      V[C * 3] += kickX; V[C * 3 + 2] += kickZ; kickX = kickZ = 0;
      for (let i = 1; i < NP; i++) {
        const k = i * 3, cd = i === C, d = cd ? dCard : dCloth;
        V[k] = (V[k] + bx * h * (cd ? 1 : 0.4)) * d;
        V[k + 1] = (V[k + 1] - 4.9 * h) * d;
        V[k + 2] = (V[k + 2] + (bz - X[k + 2] * 5) * h) * d; // a soft spring keeps it near its plane
        X[k] += V[k] * h; X[k + 1] += V[k + 1] * h; X[k + 2] += V[k + 2] * h;
      }
      for (let it = 0; it < 12; it++) {
        if (drag) { // pull the grabbed spot (somewhere between the clip and the card's centre) toward the pointer
          const u = Math.min(1, drag.u), n3 = N * 3, c3 = C * 3;
          const gx = X[n3] + (X[c3] - X[n3]) * drag.u, gy = X[n3 + 1] + (X[c3 + 1] - X[n3 + 1]) * drag.u, ex = (drag.to.x - gx) * 0.35, ey = (drag.to.y - gy) * 0.35;
          X[n3] += ex * (1 - u); X[n3 + 1] += ey * (1 - u); X[c3] += ex * (0.4 + u); X[c3 + 1] += ey * (0.4 + u);
        }
        X[0] = A.x; X[1] = A.y; X[2] = 0;
        for (let i = 0; i < N; i++) link(i, i + 1, seg, i === 0 ? 0 : 0.5, true);
        link(N, C, cardLen, 0.7, false);
        for (let i = N - 1; i >= 0; i--) link(i, i + 1, seg, i === 0 ? 0 : 0.5, true);
      }
      for (let i = 1; i < NP; i++) { const k = i * 3; V[k] = (X[k] - L[k]) / h; V[k + 1] = (X[k + 1] - L[k + 1]) / h; V[k + 2] = (X[k + 2] - L[k + 2]) / h; }
    }
    const crs = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    const CP = []; for (let i = 0; i <= N; i++) CP.push([0, 0, 0]);
    function layTapes(lift, scale, upx, upy) {
      // the centre line: the chain down to the top of the ferrule
      for (let i = 0; i < N; i++) { CP[i][0] = R[i * 3]; CP[i][1] = R[i * 3 + 1] + lift; CP[i][2] = R[i * 3 + 2]; }
      const fl = 0.125 * scale; CP[N][0] = R[N * 3] + upx * fl; CP[N][1] = R[N * 3 + 1] + lift + upy * fl; CP[N][2] = R[N * 3 + 2];
      const sc = scale / 1.4, hw = 0.042 * sc;
      for (let r = 0; r <= ROWS; r++) {
        const f = r / ROWS * N, i = Math.min(N - 1, Math.floor(f)), t = f - i;
        const p0 = CP[Math.max(0, i - 1)], p1 = CP[i], p2 = CP[i + 1], p3 = CP[Math.min(N, i + 2)];
        const x = crs(p0[0], p1[0], p2[0], p3[0], t), y = crs(p0[1], p1[1], p2[1], p3[1], t), z = crs(p0[2], p1[2], p2[2], p3[2], t);
        const tx = p2[0] - p1[0], ty = p2[1] - p1[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
        const v = r / ROWS, spread = (0.047 + 0.17 * Math.pow(1 - v, 1.6)) * sc; // a V that narrows into the ferrule
        tapes.forEach((m, side) => {
          const sg = side ? 1 : -1, ox = x + nx * spread * sg, oy = y + ny * spread * sg, oz = z + m.userData.z, pa = m.geometry.attributes.position.array;
          pa[r * 6] = ox + nx * hw; pa[r * 6 + 1] = oy + ny * hw; pa[r * 6 + 2] = oz; pa[r * 6 + 3] = ox - nx * hw; pa[r * 6 + 4] = oy - ny * hw; pa[r * 6 + 5] = oz;
        });
      }
      tapes.forEach(m => { m.geometry.attributes.position.needsUpdate = true; });
    }

    // optional sound, made on the fly with Web Audio (no files)
    let ac = null;
    function sfx(kind) {
      if (!o.sound) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
        const t = ac.currentTime, len = kind === 'flip' ? 0.05 : 0.018;
        const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        const src = ac.createBufferSource(); src.buffer = buf;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'flip' ? 2300 : 4200; bp.Q.value = 1.3;
        const gn = ac.createGain(); gn.gain.value = kind === 'flip' ? 0.55 : 0.22;
        src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start(t);
        if (kind === 'flip') { // a little body under the click
          const os = ac.createOscillator(), og = ac.createGain(); os.frequency.setValueAtTime(170, t); os.frequency.exponentialRampToValueAtTime(70, t + 0.09);
          og.gain.setValueAtTime(0.22, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); os.connect(og); og.connect(ac.destination); os.start(t); os.stop(t + 0.12);
        }
      } catch (e) { /* no audio: stay silent */ }
    }
    const toggleFlip = () => { flipTarget = flipTarget ? 0 : Math.PI; sfx('flip'); };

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
    hit.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { hit.setPointerCapture(e.pointerId); e.preventDefault(); } hit.style.cursor = 'grabbing'; sfx('grab');
      const w = toWorld(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      // how far down the card it was grabbed: 0 at the clip, 1 at the card's centre, up to 2 at its foot
      const cx = R[N * 3], cy = R[N * 3 + 1], mx = R[C * 3] - cx, my = R[C * 3 + 1] - cy, m2 = mx * mx + my * my || 1;
      const u = Math.max(0, Math.min(2, ((w.x - cx) * mx + (w.y - cy) * my) / m2)), px = cx + mx * u, py = cy + my * u;
      drag = { u, off: new THREE_.Vector2(px - w.x, py - w.y), to: new THREE_.Vector2(px, py) };
    });
    hit.addEventListener('pointermove', e => {
      if (!drag) { // a passing cursor brushes it
        if (o.brush && e.pointerType === 'mouse' && !reduceMQ.matches) { kickX += Math.max(-0.05, Math.min(0.05, (e.movementX || 0) * 0.0022)); kickZ -= Math.min(0.03, Math.abs(e.movementY || 0) * 0.0012); }
        return;
      }
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true; drag.to = toWorld(e.clientX, e.clientY).add(drag.off);
    });
    const end = () => { hit.style.cursor = 'grab'; if (!drag) return; const tap = !down.moved && performance.now() - down.t < 450; drag = null; if (tap) { toggleFlip(); kickX += (Math.random() - 0.5) * 0.5; kickZ += 0.25; } };
    hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', () => { hit.style.cursor = 'grab'; drag = null; down = null; });
    hit.addEventListener('click', e => { if (e.detail === 0) toggleFlip(); }); // keyboard press
    const corners = [[-CW / 2, CH / 2 + 0.25], [CW / 2, CH / 2 + 0.25], [-CW / 2, -CH / 2], [CW / 2, -CH / 2]], cv = new THREE_.Vector3();

    function update(dt) {
      const reduce = reduceMQ.matches;
      const vh = 2 * 6 * Math.tan(22.5 * Math.PI / 180), vw = vh * camera.aspect;
      const ax = ((bl + o.anchorX * CWpx) / W - 0.5) * vw, ay = vh / 2 + (narrow ? 1.4 : 1.15);
      const scale = o.scale === 'auto' ? (narrow ? 1.15 : 1.4) : o.scale;
      cardLen = (CH / 2 + 0.28) * scale;
      hit.style.display = ready ? 'block' : 'none';
      A.set(ax, ay);
      if (!seeded) { // starts pulled to one side, so it swings in
        seeded = true;
        const a0 = reduce ? 0 : narrow ? 0.17 : 0.32, sx = Math.sin(a0), sy = Math.cos(a0);
        for (let i = 0; i <= N; i++) { X[i * 3] = ax + sx * seg * i; X[i * 3 + 1] = ay - sy * seg * i; X[i * 3 + 2] = 0; }
        X[C * 3] = X[N * 3] + sx * cardLen; X[C * 3 + 1] = X[N * 3 + 1] - sy * cardLen; X[C * 3 + 2] = 0;
        L.set(X); R.set(X); V.fill(0); enter = o.dropIn && !reduce ? 1 : 0;
      }
      // scroll swing: a page scroll jolts the strap, as if the page tugged on it
      const sy = window.scrollY || 0, dScroll = sy - lastScroll; lastScroll = sy;
      const ssw = o.scrollSwing === true ? 1 : Math.max(0, +o.scrollSwing || 0);
      if (ssw && !reduce && dScroll && !drag) {
        const dW = Math.max(-90, Math.min(90, dScroll)) * (vh / H) * ssw;
        kickX += dW * 1.6 * (Math.sign(V[C * 3]) || 1); kickZ -= Math.abs(dW) * 0.5;
      }
      if (reduce) { // a still badge: it hangs straight and nothing is simulated
        for (let i = 0; i <= N; i++) { X[i * 3] = ax; X[i * 3 + 1] = ay - i * seg; X[i * 3 + 2] = 0; }
        X[C * 3] = ax; X[C * 3 + 1] = X[N * 3 + 1] - cardLen; X[C * 3 + 2] = 0; L.set(X); R.set(X); V.fill(0); enter = 0;
      } else {
        acc += Math.min(dt, 0.1); let n = 0;
        while (acc >= HS && n < 48) { step(); acc -= HS; n++; }
        if (n === 48) acc = 0;
        const al = acc / HS; for (let q = 0; q < NP * 3; q++) R[q] = L[q] + (X[q] - L[q]) * al;
        enter = Math.max(0, enter - Math.min(dt, 0.05) * 1.5);
      }
      const lift = enter * enter * enter * 3.4; // the drop-in, eased
      // card: hangs from the clip toward its centre point
      const nx = R[N * 3], ny = R[N * 3 + 1] + lift, nz = R[N * 3 + 2], cx = R[C * 3], cy = R[C * 3 + 1] + lift, cz = R[C * 3 + 2];
      const dx = cx - nx, dy = cy - ny, dz = cz - nz, ang = Math.atan2(dx, -dy), pitch = Math.atan2(dz, Math.hypot(dx, dy));
      const k = Math.min(dt, 1 / 30);
      twistV += (-twist * 30 - twistV * 6 + V[C * 3] * 1.1 - V[C * 3 + 2] * 0.4) * k; twist += twistV * k;
      flipV += ((flipTarget - flip) * 55 - flipV * 9) * k; flip += flipV * k;
      if (reduce) { flip = flipTarget; twist = 0; }
      const yaw = flip + twist * 0.6;
      card.scale.setScalar(scale);
      card.rotation.set(-pitch * 0.5, yaw, ang);
      card.position.set(cx, cy, cz);
      // ferrule: sits on the clip, lined up with the end of the strap
      const ex = R[N * 3] - R[(N - 1) * 3], ey = R[N * 3 + 1] - R[(N - 1) * 3 + 1], angF = Math.atan2(ex, -ey) * 0.5 + ang * 0.5;
      ferrule.scale.setScalar(scale); ferrule.position.set(nx, ny, nz); ferrule.rotation.set(0, twist * 0.3, angF);
      layTapes(lift, scale, -Math.sin(angF), Math.cos(angF));
      // shadow: offset down and right, narrowing as the card turns edge-on
      shadow.position.set(cx + 0.16 * scale, cy - 0.24 * scale, cz - 0.6);
      shadow.rotation.set(0, 0, ang);
      shadow.scale.set(scale * (0.25 + 0.75 * Math.abs(Math.cos(yaw))), scale, 1);
      // screen rect for the hit target
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; card.updateMatrixWorld();
      corners.forEach(c => { cv.set(c[0], c[1], 0).applyMatrix4(card.matrixWorld).project(camera); const sx = (cv.x + 1) / 2 * W, sy = (1 - cv.y) / 2 * H; x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy); });
      // keep the hit target inside the page (and the box's height) so it never widens the page
      x0 = Math.max(x0 - bl, -elLeft); x1 = Math.min(x1 - bl, pageW - elLeft); y0 = Math.max(y0, 0); y1 = Math.min(y1, H);
      Object.assign(hit.style, { left: x0 + 'px', top: y0 + 'px', width: Math.max(0, x1 - x0) + 'px', height: Math.max(0, y1 - y0) + 'px' });
    }

    let photoImg = null, qrImg = null;
    function repaint() { paintFront(fC, o, photoImg); paintBack(bC, o, photoImg, autoBack(el, o.colors), qrImg); paintStrap(); fT.needsUpdate = true; bT.needsUpdate = true; sT.needsUpdate = true; ready = true; }
    Promise.all([loadPhoto(o.photo), fontsReady(o.font), loadPhoto(o.backQr)]).then(([im, , qr]) => { photoImg = im; qrImg = qr; repaint(); requestAnimationFrame(() => { canvas.style.opacity = '1'; }); });

    // run only while the badge is on screen
    let visible = true, raf = 0, lastT = 0, alive = true;
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible && !raf) { lastT = 0; lastScroll = window.scrollY || 0; raf = requestAnimationFrame(loop); } }, { rootMargin: '100px' }) : null;
    if (io) io.observe(el);
    function loop(now) {
      raf = 0; if (!alive) return;
      const t = now / 1000, dt = lastT ? t - lastT : 1 / 60; lastT = t;
      update(dt);
      frontMat.uniforms.uTime.value = reduceMQ.matches ? 0 : t;
      renderer.render(scene, camera);
      if (visible) raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return {
      flip() { toggleFlip(); },
      update(newOptions) {
        const n = newOptions || {};
        Object.assign(o, n, { colors: Object.assign({}, o.colors, n.colors || {}) });
        if (n.firstName && !n.monogram) o.monogram = n.firstName.trim().charAt(0).toUpperCase();
        frontMat.uniforms.uFoil.value = foilAmt(o.foil); frontMat.uniforms.uPhoto.value = o.foilOnPhoto;
        const live = ['foil', 'foilOnPhoto', 'scrollSwing', 'sound', 'damping', 'wind', 'brush'];
        if (Object.keys(n).every(k => live.includes(k))) return; // nothing to repaint
        const jobs = [];
        if ('photo' in n) jobs.push(loadPhoto(o.photo).then(im => { photoImg = im; }));
        if ('backQr' in n) jobs.push(loadPhoto(o.backQr).then(im => { qrImg = im; }));
        Promise.all(jobs).then(() => { if (ready) repaint(); });
      },
      destroy() { alive = false; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); removeEventListener('resize', resize); hit.remove(); canvas.remove(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); }
    };
  }

  window.LanyardBadge = { mount, defaults: DEFAULTS };
})();
