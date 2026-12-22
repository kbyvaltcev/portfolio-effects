/*!
 * Dot Portrait
 * A cloud of glowing dots that, as you scroll it into view, gathers into your portrait,
 * takes on its colours and then hands over to the real photo, which builds up from the
 * top behind a warm edge while the last dots drift toward you. Scroll back and the photo
 * peels away pixel by pixel into dots again. At rest the photo follows the cursor.
 *
 * Extracted from kostyabuilds.com and made standalone.
 * Requires three.js r128: https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js
 *
 * Usage:
 *   <div id="portrait" style="height:100vh"></div>
 *   DotPortrait.mount(document.getElementById('portrait'), { photo: 'me.png' });
 */
(function () {
  'use strict';

  // ---------- Everything you would want to change lives here ----------
  const DEFAULTS = {
    // A transparent cut-out of you (PNG or WebP with the background removed), roughly 4:5 or taller.
    // Use a data URI or serve the page over http(s): browsers block reading pixels of local
    // files opened with file://, and the dots take their positions and colours from the pixels.
    photo: null,
    alt: 'Portrait',

    from: 'dust',            // shape the dots start as: 'dust' (a loose cloud), 'sphere' or 'text'
    fromText: 'Hello',       // with from: 'text', the words the dots spell first; an array gives one line each
    fromFont: '900 220px "Mona Sans", Inter, Arial, sans-serif',
    dotColor: '#d4af5f',     // colour of the dots before they take the photo's colours
    fromAlpha: 0.5,          // how strong the starting cloud is (0 to 1)
    edgeColor: '#fff5e0',    // the warm line where dots turn into photo
    dots: 'auto',            // number of dots; 'auto' = 30000, or 16000 on screens under 760px
    dotSize: 'auto',         // 'auto' = 14 (15 on phones)
    fit: 0.86,               // how much of the box height the finished portrait fills
    smoothing: 5,            // how quickly it follows the scroll; higher = snappier

    hoverDissolve: false,    // the finished photo melts into dots around the cursor (or finger) and heals after
    clickBurst: false,       // a click on the finished portrait blows it apart and it re-forms
    duotone: null,           // two colours, dark then light, e.g. ['#1d1a4a', '#ff9e7a']: dots and photo in your brand
    reveal: 'glow',          // how the photo builds in: 'glow' (warm edge) or 'glitch' (scan lines and RGB split)

    // Scroll mapping: returns 0 when the box starts to enter the screen and 1 when it has
    // "arrived". null = 1 once the middle of the box reaches the middle of the screen (with a
    // text start, the morph waits until the name is well up the screen). Return null from your
    // own function to fall back to the default.
    progress: null
  };

  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const defaultProgress = (rect, vh) => (vh - rect.top) / (vh * 0.5 + rect.height * 0.5);
  // With a text start, the name has to be readable before it breaks apart: the morph waits until
  // the box's middle is at 75% of the screen height, then finishes when it reaches the middle.
  const textProgress = (rect, vh) => (0.75 * vh - (rect.top + rect.height / 2)) / (0.25 * vh);

  function loadPhoto(src) {
    return new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }

  function mountStill(el, o) {
    const img = document.createElement('img'); img.alt = o.alt; if (o.photo) img.src = o.photo;
    Object.assign(img.style, { display: 'block', maxWidth: '100%', maxHeight: '100%', margin: '0 auto', objectFit: 'contain' });
    el.appendChild(img); el.classList.add('dot-portrait--still');
    return { destroy() { img.remove(); }, update() {}, replay() {} };
  }

  function mount(el, options) {
    const o = Object.assign({}, DEFAULTS, options || {});
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    let renderer;
    try { if (!window.THREE) throw 0; renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), alpha: true, antialias: false }); }
    catch (e) { return mountStill(el, o); }
    const T = window.THREE;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', o.alt);
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', opacity: '0', transition: 'opacity 1.2s ease' });
    el.appendChild(canvas);
    const pr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.z = 6;

    const N = o.dots === 'auto' ? (innerWidth < 760 ? 16000 : 30000) : o.dots;
    let seed = 7;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
    const dir = () => { let x = gauss(), y = gauss(), z = gauss(); const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

    // starting shapes
    const sphere = () => { const d = dir(); const r = 1.45 * (1 + 0.05 * gauss()); return [d[0] * r, d[1] * r, d[2] * r]; };
    const dust = () => { const d = dir(), r = 1.6 + Math.pow(rnd(), 0.6) * 2.2; return [d[0] * r * 1.3, d[1] * r * 0.9, d[2] * r * 0.6 - 0.5]; };
    const build = f => { const a = new Float32Array(N * 3); for (let j = 0; j < N; j++) { const p = f(); a[j * 3] = p[0]; a[j * 3 + 1] = p[1]; a[j * 3 + 2] = p[2]; } return a; };
    const shapes = {}; // built once each, so switching back and forth is instant
    const shape = name => shapes[name] || (shapes[name] = build(name === 'sphere' ? sphere : dust));
    let isText = o.from === 'text';
    let FROM = shape(o.from === 'sphere' ? 'sphere' : 'dust');
    let FROM_X = 0, FROM_Y = 0; // 95th-percentile reach of the cloud, used to keep it inside the box
    const measureFrom = () => { const xs = [], ys = []; for (let j = 0; j < N; j += 7) { xs.push(Math.abs(FROM[j * 3])); ys.push(Math.abs(FROM[j * 3 + 1])); }
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); FROM_X = xs[Math.floor(xs.length * 0.95)] || 1; FROM_Y = ys[Math.floor(ys.length * 0.95)] || 1; };
    measureFrom();

    // Text start: draw the words on a canvas and scatter the dots over the letters.
    function textCloud() {
      const lines = [].concat(o.fromText || ''), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      const fs = parseFloat((o.fromFont.match(/([\d.]+)px/) || [0, 220])[1]), lh = fs * 0.98;
      x.font = o.fromFont;
      c.width = Math.ceil(Math.max.apply(null, lines.map(l => x.measureText(l).width))) + 40;
      c.height = Math.ceil(lh * lines.length + fs * 0.3);
      x.font = o.fromFont; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
      lines.forEach((l, i) => x.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * lh));
      const d = x.getImageData(0, 0, c.width, c.height).data, cdf = new Float32Array(c.width * c.height); let tot = 0;
      for (let k = 0; k < cdf.length; k++) { tot += d[k * 4 + 3] / 255; cdf[k] = tot; }
      if (tot <= 0) return null;
      const sc = 4 / c.height, out = new Float32Array(N * 3);
      for (let j = 0; j < N; j++) {
        const r = rnd() * tot; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
        out[j * 3] = (lo % c.width + rnd() - 0.5 - c.width / 2) * sc;
        out[j * 3 + 1] = -(Math.floor(lo / c.width) + rnd() - 0.5 - c.height / 2) * sc;
        out[j * 3 + 2] = gauss() * 0.04;
      }
      return out;
    }

    const COL = new Float32Array(N * 3).fill(0.5);
    const KEY = new Float32Array(N);
    const DOT = hex(o.dotColor);

    const pix = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, im.width, im.height); return x.getImageData(0, 0, im.width, im.height).data; };
    // A small copy of the photo drives the dots: alpha = silhouette, brightness = how densely dots land.
    const small = (im, h) => { const c = document.createElement('canvas'); c.height = h; c.width = Math.round(im.width * h / im.height); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; };

    // Uniforms shared by the dots and the photo, so one change reaches both.
    const U = {
      uTime: { value: 0 }, uDuo: { value: 0 }, uDuoA: { value: new T.Vector3() }, uDuoB: { value: new T.Vector3() },
      uHover: { value: new T.Vector3(0, 0, 0) }, uHoverR: { value: 0.42 }, uGlitch: { value: 0 }
    };
    function applyLook() {
      U.uDuo.value = o.duotone ? 1 : 0;
      if (o.duotone) { const a = hex(o.duotone[0]), b = hex(o.duotone[1]); U.uDuoA.value.set(a[0], a[1], a[2]); U.uDuoB.value.set(b[0], b[1], b[2]); }
      U.uGlitch.value = o.reveal === 'glitch' ? 1 : 0;
      canvas.style.cursor = o.clickBurst ? 'pointer' : '';
    }

    let photo = null, keyTex = null;
    const group = new T.Group(); scene.add(group);

    // The real photo sits sharp at rest. On scroll it peels away pixel by pixel; each pixel becomes a dot of the same colour at the same spot.
    function faceFrom(pIm) {
      const im = small(pIm, 390);
      const cw = im.width, ch = im.height, px = pix(im);
      const key = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        key[y * cw + x] = Math.min(1, 0.5 * h + 0.5 * (1 - y / ch)); // top first, with a grain
      }
      const cdf = new Float32Array(cw * ch); let tot = 0;
      for (let k = 0; k < cw * ch; k++) { const lum = (0.3 * px[4 * k] + 0.59 * px[4 * k + 1] + 0.11 * px[4 * k + 2]) / 255; tot += px[4 * k + 3] > 127 ? 0.55 + 0.45 * lum : 0; cdf[k] = tot; }
      if (tot <= 0) return null;
      const sc = 3.7 / ch, out = new Float32Array(N * 3);
      for (let j = 0; j < N; j++) {
        const r = rnd() * tot; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
        const x = lo % cw + rnd() - 0.5, y = Math.floor(lo / cw) + rnd() - 0.5;
        out[j * 3] = (x - cw / 2) * sc; out[j * 3 + 1] = -(y - ch * 0.5) * sc; out[j * 3 + 2] = 0;
        COL[j * 3] = px[4 * lo] / 255 * 0.92; COL[j * 3 + 1] = px[4 * lo + 1] / 255 * 0.92; COL[j * 3 + 2] = px[4 * lo + 2] / 255 * 0.92;
        KEY[j] = key[lo];
      }
      // key texture (row 0 = bottom)
      const kd = new Uint8Array(cw * ch * 4);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = Math.round(key[y * cw + x] * 255), o4 = ((ch - 1 - y) * cw + x) * 4; kd[o4] = kd[o4 + 1] = kd[o4 + 2] = v; kd[o4 + 3] = 255; }
      keyTex = new T.DataTexture(kd, cw, ch, T.RGBAFormat); keyTex.needsUpdate = true;
      const tex = t => { const x = new T.Texture(t); x.needsUpdate = true; x.minFilter = T.LinearFilter; x.generateMipmaps = false; return x; };
      const pm = new T.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: Object.assign({ map: { value: tex(pIm) }, keyT: { value: keyTex }, uCut: { value: -0.1 }, uEdge: uEdge }, U),
        vertexShader: `varying vec2 vUv; varying vec2 vP; void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `
          uniform sampler2D map, keyT; uniform float uCut, uTime, uDuo, uGlitch, uHoverR; uniform vec3 uEdge, uDuoA, uDuoB, uHover;
          varying vec2 vUv; varying vec2 vP;
          float hash(float n){ return fract(sin(n)*43758.5453); }
          void main(){
            float k = texture2D(keyT, vUv).r; if (k < uCut) discard;
            float g = fract(sin(dot(floor(vUv*vec2(420.,455.)), vec2(12.9898,78.233)))*43758.5453);
            // a hole under the cursor, with a grainy rim (its pixels show as dots instead)
            float hole = (1. - smoothstep(uHoverR*0.42, uHoverR*0.92, distance(vP, uHover.xy))) * uHover.z;
            if (g < hole) discard;
            // glitch reveal: rows just past the cut slip sideways and split into RGB
            float band = uGlitch * (1. - smoothstep(uCut, uCut + 0.24, k)) * step(0.0, uCut);
            float row = floor(vUv.y * 46.), tick = floor(uTime * 14.), hr = hash(row * 1.7 + tick);
            vec2 uv = vUv + vec2((hr - .5) * 0.16 * band * step(0.45, hr), 0.);
            vec4 ph = texture2D(map, uv);
            if (band > 0.) { ph.r = texture2D(map, uv + vec2(0.022*band, 0.)).r; ph.b = texture2D(map, uv - vec2(0.022*band, 0.)).b; ph.a = max(ph.a, texture2D(map, uv + vec2(0.022*band, 0.)).a * band); }
            float a = ph.a; if (a < 0.004) discard;
            if (g > smoothstep(0.0, 0.22, vUv.y)) discard;
            vec3 c = ph.rgb;
            if (uDuo > 0.5) c = mix(uDuoA, uDuoB, smoothstep(0.02, 0.95, dot(c, vec3(.3,.59,.11))));
            c *= 1. - 0.35 * band * step(0.5, fract(vUv.y * 160.));    // scan lines
            float tint = step(0.86, hash(row * 3.1 + tick * 0.7)) * band;  // a few rows flash cyan or magenta
            c = mix(c, hash(row + tick) > 0.5 ? vec3(0.2, 0.95, 1.0) : vec3(1.0, 0.25, 0.75), tint * 0.6);
            float edge = (1. - smoothstep(uCut, uCut + 0.035, k)) * step(0.0, uCut);
            c = mix(c, uEdge, edge * 0.85 * (1. - uGlitch * 0.6));
            gl_FragColor = vec4(c, a);
          }`
      });
      photo = new T.Mesh(new T.PlaneGeometry(cw * sc, ch * sc), pm); photo.renderOrder = -1;
      group.add(photo);
      faceW = cw * sc;
      return out;
    }

    const R = new Float32Array(N), D = new Float32Array(N * 3);
    for (let j = 0; j < N; j++) { R[j] = rnd(); const d = dir(); D[j * 3] = d[0]; D[j * 3 + 1] = d[1]; D[j * 3 + 2] = d[2]; }

    // The scroll morph runs on the GPU: each dot keeps its start (position), its spot in the
    // portrait (aFace), its colour there (aCol) and a burst direction (aDir), and the shader
    // blends them. Scrolling only changes a few numbers, so it stays smooth on slow phones.
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(FROM), 3));
    const faceAttr = new T.BufferAttribute(new Float32Array(FROM), 3);
    geo.setAttribute('aFace', faceAttr);
    geo.setAttribute('aDir', new T.BufferAttribute(D, 3));
    geo.setAttribute('aR', new T.BufferAttribute(R, 1));
    geo.setAttribute('aKey', new T.BufferAttribute(KEY, 1));
    const vcol = new Float32Array(N * 3); for (let j = 0; j < N; j++) vcol.set(DOT, j * 3);
    const colAttr = new T.BufferAttribute(vcol, 3);
    geo.setAttribute('aCol', colAttr);
    const ec0 = hex(o.edgeColor), uEdge = { value: new T.Vector3(ec0[0], ec0[1], ec0[2]) };
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: Object.assign({ uSize: { value: 15 }, uPR: { value: pr }, uAlpha: { value: 0.9 }, uCut: { value: 2 }, uLift: { value: 0 },
        uM: { value: 0 }, uBurst: { value: 0 }, uFrom: { value: 1 }, uDot: { value: new T.Vector3(DOT[0], DOT[1], DOT[2]) } }, U),
      vertexShader: `
        attribute float aR, aKey; attribute vec3 aCol, aFace, aDir;
        uniform float uTime, uSize, uPR, uCut, uLift, uM, uBurst, uFrom, uDuo, uHoverR; uniform vec3 uDot, uDuoA, uDuoB, uHover;
        varying vec3 vCol; varying float vOn, vFade;
        void main(){
          vec3 face = aCol;
          if (uDuo > 0.5) face = mix(uDuoA, uDuoB, smoothstep(0.02, 0.95, dot(aCol / 0.92, vec3(.3,.59,.11))));
          vCol = mix(uDot, face, uM);
          // dots under the cursor wake up and drift off the photo
          float near = (1. - smoothstep(uHoverR*0.42, uHoverR*0.92, distance(aFace.xy, uHover.xy))) * uHover.z * uM;
          vOn = max(step(aKey, uCut), step(0.04, near));
          float lift = clamp(uCut - aKey, 0., 1.) * uLift;
          vec3 p = mix(position * uFrom, aFace, uM) + aDir * (uBurst * (0.35 + aR * 1.4));
          p += 0.022*vec3(sin(uTime*1.3+aR*40.), cos(uTime*1.1+aR*31.), sin(uTime*.9+aR*17.));
          p.xy += normalize(aFace.xy - uHover.xy + 1e-4) * near * 0.035 * (0.4 + aR);
          p += near * 0.03 * vec3(sin(uTime*3.1+aR*50.), cos(uTime*2.7+aR*37.), 0.);   // shimmer in place
          p.z += near * (0.08 + aR * 0.22);
          p.z += lift*(0.9 + aR*0.9); p.xy *= 1. + lift*0.12; p.y += lift*lift*0.35*(aR - 0.3);
          vec4 mv = modelViewMatrix*vec4(p,1.);
          gl_PointSize = uSize*uPR*(.55+aR*.9)/-mv.z;
          gl_Position = projectionMatrix*mv;
          // fade dots out near the edges of the box, so the loose cloud never shows a hard rectangle
          vec2 n = abs(gl_Position.xy / gl_Position.w);
          vFade = (1. - smoothstep(0.8, 1.0, n.x)) * (1. - smoothstep(0.8, 1.0, n.y));
        }`,
      fragmentShader: `
        uniform float uAlpha; varying vec3 vCol; varying float vOn, vFade;
        void main(){
          float d = length(gl_PointCoord-.5); if(d>.5 || vOn < .5 || vFade < .01) discard;
          gl_FragColor = vec4(vCol, smoothstep(.5,.2,d)*uAlpha*vFade);
        }`
    });
    group.add(new T.Points(geo, mat));
    applyLook();

    // the starting shape: swap the dots' start positions (text waits for its font)
    let fromReady = true, fromJob = 0;
    function setFrom() {
      const job = ++fromJob;
      const use = arr => { if (job !== fromJob || !arr) return; FROM = arr; geo.attributes.position.copyArray(arr); geo.attributes.position.needsUpdate = true; measureFrom(); };
      if (!isText) { use(shape(o.from === 'sphere' ? 'sphere' : 'dust')); fromReady = true; return; }
      fromReady = canvas.style.opacity === '1'; // when already showing, keep showing during the swap
      const ready = document.fonts && document.fonts.load ? document.fonts.load(o.fromFont).catch(() => null) : Promise.resolve();
      ready.then(() => { if (job === fromJob) { use(textCloud()); fromReady = true; } });
    }
    if (isText) setFrom();

    let W = 0, H = 0, narrow = false, faceW = 3.4;
    function resize() {
      const r = el.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); narrow = innerWidth < 760;
      renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    }
    const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(el); else addEventListener('resize', resize);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const ptr = { x: 0, y: 0, in: false };
    const onMove = e => {
      ptr.x = e.clientX; ptr.y = e.clientY; const r = canvas.getBoundingClientRect();
      ptr.in = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (e.pointerType === 'touch') return;
      mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1;
    };
    const onLeave = () => { ptr.in = false; };
    addEventListener('pointermove', onMove, { passive: true });
    const onUp = e => { if (e.pointerType === 'touch') onLeave(); };
    addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    // click to burst: jump the build back to the middle and give the dots an extra shove
    let boom = 0, cur = 0, burstAt = 0;
    const onClick = () => { if (!o.clickBurst || !photo || cur < 0.85 || burstAt) return; boom = 1; burstAt = performance.now(); };
    canvas.addEventListener('click', onClick);

    // replay: run the build from the start over `ms`, whatever the scroll position
    let replayAt = 0, replayMs = 3200;
    const target = () => {
      if (replayAt) { const v = (performance.now() - replayAt) / replayMs; if (v < 1) return clamp01(v); replayAt = 0; }
      if (burstAt) { // out fast (0.2 s), back slowly (1.4 s)
        const e = (performance.now() - burstAt) / 1600;
        if (e < 1) return 1 - 0.55 * (e < 0.125 ? ss(0, 0.125, e) : 1 - ss(0.125, 1, e));
        burstAt = 0;
      }
      const r = el.getBoundingClientRect();
      let v = o.progress ? o.progress(r, innerHeight) : null;
      if (v == null || isNaN(v)) v = (isText ? textProgress : defaultProgress)(r, innerHeight);
      return clamp01(v);
    };
    cur = target();
    resize();

    loadPhoto(o.photo).then(im => {
      if (!im) { console.warn('DotPortrait: photo did not load'); return; }
      try { const f = faceFrom(im); if (f) { faceAttr.copyArray(f); faceAttr.needsUpdate = true; colAttr.copyArray(COL); colAttr.needsUpdate = true; geo.attributes.aKey.needsUpdate = true; } }
      catch (e) { console.warn('DotPortrait: could not read the photo pixels. Serve the page over http(s) or pass the photo as a data URI.', e); }
    });

    const ray = new T.Raycaster(), ndc = new T.Vector2();
    let hoverAmt = 0;
    function frame(f, t, dt) {
      const reduce = reduceMQ.matches;
      const m = ss(0.2, 0.8, f);
      mat.uniforms.uM.value = m;
      boom *= Math.exp(-dt * 2.2);
      mat.uniforms.uBurst.value = reduce ? 0 : Math.sin(Math.PI * m) + boom * 1.1;
      // size: fit the finished portrait to the box
      const vh = 2 * 6 * Math.tan(22.5 * Math.PI / 180), vw = vh * camera.aspect;
      const fit = Math.min(vh * o.fit / (3.7 * 1.1), vw * 0.92 / (faceW * 1.1));
      const hero = m;
      group.position.set(0, -0.05 * hero * fit, 0); group.scale.setScalar(fit * (1 + hero * 0.1));
      // shrink the starting cloud to about the size of the box (it is drawn at the portrait's scale);
      // a text start is also stretched up to fill most of the box width, so the name reads big
      const fill = isText ? 0.74 : 1;
      const fromFit = Math.min((vw * 0.5 * fill) / (FROM_X * fit), (vh * 0.5 * fill) / (FROM_Y * fit));
      mat.uniforms.uFrom.value = isText ? fromFit : Math.min(1, fromFit);
      mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
      const a = 1 - f;
      // keep a text start facing the viewer so it stays readable; the sway grows as it morphs
      const calm = isText ? 0.2 + 0.8 * m : 1;
      const sway = reduce ? 0 : Math.sin(t * 0.25) * (0.4 - hero * 0.32) * calm;
      const flat = photo ? 1 - ss(0.0, 0.25, a) : 0;
      group.rotation.y = (sway + mouse.x * (0.45 - hero * 0.2) * calm) * (1 - flat);
      group.position.x += mouse.x * 0.06 * flat; group.position.y -= mouse.y * 0.04 * flat;
      { const on = a < 1 && photo;
        const cut = on ? -0.06 + 1.12 * ss(0.015, 0.3, a) : 2;
        mat.uniforms.uCut.value = cut; mat.uniforms.uLift.value = on ? 1 - ss(0.22, 0.6, a) : 0;
        if (photo) { photo.visible = cut < 1.06; photo.material.uniforms.uCut.value = cut; } }
      group.rotation.x = (mouse.y * 0.25 + (reduce ? 0 : Math.sin(t * 0.2) * 0.06)) * calm * (1 - flat);
      group.updateMatrixWorld();
      // hover dissolve: find where the pointer touches the photo, in the portrait's own coordinates
      let want = 0;
      if (o.hoverDissolve && photo && ptr.in && flat > 0.9) {
        const r = canvas.getBoundingClientRect();
        ndc.set((ptr.x - r.left) / r.width * 2 - 1, -((ptr.y - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObject(photo)[0];
        if (hit) { const lp = group.worldToLocal(hit.point.clone()); U.uHover.value.x = lp.x; U.uHover.value.y = lp.y; want = 1; }
      }
      hoverAmt += (want - hoverAmt) * Math.min(1, dt * (want ? 9 : 2.5));
      U.uHover.value.z = hoverAmt < 0.003 ? 0 : hoverAmt;
      U.uTime.value = reduce ? 0 : t;
      mat.uniforms.uSize.value = o.dotSize === 'auto' ? (narrow ? 15 : 14) : o.dotSize;
      mat.uniforms.uAlpha.value = 0.92 * (o.fromAlpha + (1 - o.fromAlpha) * m);
      renderer.render(scene, camera);
    }

    // run only while the portrait is on screen
    let visible = true, raf = 0, prev = 0, alive = true; const t0 = performance.now();
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible && !raf) { prev = 0; raf = requestAnimationFrame(loop); } }, { rootMargin: '100px' }) : null;
    if (io) io.observe(el);
    function loop(now) {
      raf = 0; if (!alive) return;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60; prev = now;
      const tgt = target();
      cur += (tgt - cur) * (reduceMQ.matches || replayAt || burstAt ? 1 : Math.min(1, dt * o.smoothing));
      frame(cur, (now - t0) / 1000, dt);
      if (canvas.style.opacity === '0' && fromReady) canvas.style.opacity = '1';
      if (visible) raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return {
      // change options live: from, fromText, fromFont, dotColor, edgeColor, fromAlpha, duotone,
      // reveal, hoverDissolve, clickBurst, fit, smoothing, dotSize, progress
      update(newOptions) {
        const n = newOptions || {}; Object.assign(o, n);
        if ('dotColor' in n) { const d = hex(o.dotColor); mat.uniforms.uDot.value.set(d[0], d[1], d[2]); }
        if ('edgeColor' in n) { const e = hex(o.edgeColor); uEdge.value.set(e[0], e[1], e[2]); }
        if ('from' in n || 'fromText' in n || 'fromFont' in n) { isText = o.from === 'text'; setFrom(); }
        applyLook();
      },
      replay(ms) { replayMs = ms || 3200; replayAt = performance.now(); cur = 0; },
      destroy() {
        alive = false; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect();
        removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); document.removeEventListener('pointerleave', onLeave); canvas.removeEventListener('click', onClick);
        canvas.remove(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss();
      }
    };
  }

  window.DotPortrait = { mount, defaults: DEFAULTS };
})();
