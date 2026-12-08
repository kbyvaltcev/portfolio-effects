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
 *   <script>DotPortrait.mount(document.getElementById('portrait'), { photo: 'me.png' });</script>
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

    from: 'dust',            // shape the dots start as: 'dust' (a loose cloud) or 'sphere'
    dotColor: '#d4af5f',     // colour of the dots before they take the photo's colours
    fromAlpha: 0.5,          // how strong the starting cloud is (0 to 1)
    edgeColor: '#fff5e0',    // the warm line where dots turn into photo
    dots: 'auto',            // number of dots; 'auto' = 30000, or 16000 on screens under 760px
    dotSize: 'auto',         // 'auto' = 14 (15 on phones)
    fit: 0.86,               // how much of the box height the finished portrait fills
    smoothing: 5,            // how quickly it follows the scroll; higher = snappier

    // Scroll mapping: returns 0 when the box starts to enter the screen and 1 when it has
    // "arrived". Default: 1 once the middle of the box reaches the middle of the screen.
    progress: (rect, vh) => (vh - rect.top) / (vh * 0.5 + rect.height * 0.5)
  };

  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const clamp01 = v => Math.min(1, Math.max(0, v));

  function loadPhoto(src) {
    return new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }

  function mountStill(el, o) {
    const img = document.createElement('img'); img.alt = o.alt; if (o.photo) img.src = o.photo;
    Object.assign(img.style, { display: 'block', maxWidth: '100%', maxHeight: '100%', margin: '0 auto', objectFit: 'contain' });
    el.appendChild(img); el.classList.add('dot-portrait--still');
    return { destroy() { img.remove(); } };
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
    const FROM = build(o.from === 'sphere' ? sphere : dust);
    let FROM_X = 0, FROM_Y = 0; // 95th-percentile reach of the cloud, used to keep it inside the box
    { const xs = [], ys = []; for (let j = 0; j < N; j += 7) { xs.push(Math.abs(FROM[j * 3])); ys.push(Math.abs(FROM[j * 3 + 1])); }
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); FROM_X = xs[Math.floor(xs.length * 0.95)] || 1; FROM_Y = ys[Math.floor(ys.length * 0.95)] || 1; }
    let FACE = FROM;
    const COL = new Float32Array(N * 3).fill(0.5);
    const KEY = new Float32Array(N);
    const DOT = hex(o.dotColor);

    const pix = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, im.width, im.height); return x.getImageData(0, 0, im.width, im.height).data; };
    // A small copy of the photo drives the dots: alpha = silhouette, brightness = how densely dots land.
    const small = (im, h) => { const c = document.createElement('canvas'); c.height = h; c.width = Math.round(im.width * h / im.height); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; };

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
      const ec = hex(o.edgeColor);
      const pm = new T.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { map: { value: tex(pIm) }, keyT: { value: keyTex }, uCut: { value: -0.1 }, uEdge: { value: new T.Vector3(ec[0], ec[1], ec[2]) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `
          uniform sampler2D map, keyT; uniform float uCut; uniform vec3 uEdge; varying vec2 vUv;
          void main(){
            vec4 ph = texture2D(map, vUv); float a = ph.a; if (a < 0.004) discard;
            float g = fract(sin(dot(floor(vUv*vec2(420.,455.)), vec2(12.9898,78.233)))*43758.5453);
            if (g > smoothstep(0.0, 0.22, vUv.y)) discard;
            float k = texture2D(keyT, vUv).r; if (k < uCut) discard;
            vec3 c = ph.rgb;
            float edge = (1. - smoothstep(uCut, uCut + 0.035, k)) * step(0.0, uCut);
            c = mix(c, uEdge, edge*0.85);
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
    geo.setAttribute('position', new T.BufferAttribute(FROM, 3));
    const faceAttr = new T.BufferAttribute(new Float32Array(FROM), 3);
    geo.setAttribute('aFace', faceAttr);
    geo.setAttribute('aDir', new T.BufferAttribute(D, 3));
    geo.setAttribute('aR', new T.BufferAttribute(R, 1));
    geo.setAttribute('aKey', new T.BufferAttribute(KEY, 1));
    const vcol = new Float32Array(N * 3); for (let j = 0; j < N; j++) vcol.set(DOT, j * 3);
    const colAttr = new T.BufferAttribute(vcol, 3);
    geo.setAttribute('aCol', colAttr);
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uSize: { value: 15 }, uPR: { value: pr }, uAlpha: { value: 0.9 }, uCut: { value: 2 }, uLift: { value: 0 },
        uM: { value: 0 }, uBurst: { value: 0 }, uFrom: { value: 1 }, uDot: { value: new T.Vector3(DOT[0], DOT[1], DOT[2]) } },
      vertexShader: `
        attribute float aR, aKey; attribute vec3 aCol, aFace, aDir; uniform float uTime, uSize, uPR, uCut, uLift, uM, uBurst, uFrom; uniform vec3 uDot;
        varying vec3 vCol; varying float vOn, vFade;
        void main(){
          vCol = mix(uDot, aCol, uM);
          vOn = step(aKey, uCut);
          float lift = clamp(uCut - aKey, 0., 1.) * uLift;
          vec3 p = mix(position * uFrom, aFace, uM) + aDir * (uBurst * (0.35 + aR * 1.4));
          p += 0.022*vec3(sin(uTime*1.3+aR*40.), cos(uTime*1.1+aR*31.), sin(uTime*.9+aR*17.));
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

    let W = 0, H = 0, narrow = false, faceW = 3.4;
    function resize() {
      const r = el.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); narrow = innerWidth < 760;
      renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    }
    const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(el); else addEventListener('resize', resize);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = e => { if (e.pointerType === 'touch') return; mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; };
    addEventListener('pointermove', onMove, { passive: true });

    const target = () => { const r = el.getBoundingClientRect(); return clamp01(o.progress(r, innerHeight)); };
    let cur = target();
    resize();

    loadPhoto(o.photo).then(im => {
      if (!im) { console.warn('DotPortrait: photo did not load'); return; }
      try { const f = faceFrom(im); if (f) { FACE = f; faceAttr.copyArray(f); faceAttr.needsUpdate = true; colAttr.copyArray(COL); colAttr.needsUpdate = true; geo.attributes.aKey.needsUpdate = true; } }
      catch (e) { console.warn('DotPortrait: could not read the photo pixels. Serve the page over http(s) or pass the photo as a data URI.', e); }
    });

    function frame(f, t) {
      const reduce = reduceMQ.matches;
      const m = ss(0.2, 0.8, f);
      mat.uniforms.uM.value = m;
      mat.uniforms.uBurst.value = reduce ? 0 : Math.sin(Math.PI * m);
      // size: fit the finished portrait to the box
      const vh = 2 * 6 * Math.tan(22.5 * Math.PI / 180), vw = vh * camera.aspect;
      const fit = Math.min(vh * o.fit / (3.7 * 1.1), vw * 0.92 / (faceW * 1.1));
      const hero = m;
      group.position.set(0, -0.05 * hero * fit, 0); group.scale.setScalar(fit * (1 + hero * 0.1));
      // shrink the starting cloud to about the size of the box (it is drawn at the portrait's scale)
      mat.uniforms.uFrom.value = Math.min(1, (vw * 0.5) / (FROM_X * fit), (vh * 0.5) / (FROM_Y * fit));
      mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
      const a = 1 - f;
      const sway = reduce ? 0 : Math.sin(t * 0.25) * (0.4 - hero * 0.32);
      const flat = photo ? 1 - ss(0.0, 0.25, a) : 0;
      group.rotation.y = (sway + mouse.x * (0.45 - hero * 0.2)) * (1 - flat);
      group.position.x += mouse.x * 0.06 * flat; group.position.y -= mouse.y * 0.04 * flat;
      { const on = a < 1 && photo;
        const cut = on ? -0.06 + 1.12 * ss(0.015, 0.3, a) : 2;
        mat.uniforms.uCut.value = cut; mat.uniforms.uLift.value = on ? 1 - ss(0.22, 0.6, a) : 0;
        if (photo) { photo.visible = cut < 1.06; photo.material.uniforms.uCut.value = cut; } }
      group.rotation.x = (mouse.y * 0.25 + (reduce ? 0 : Math.sin(t * 0.2) * 0.06)) * (1 - flat);
      mat.uniforms.uTime.value = reduce ? 0 : t;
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
      cur += (tgt - cur) * (reduceMQ.matches ? 1 : Math.min(1, dt * o.smoothing));
      frame(cur, (now - t0) / 1000);
      if (canvas.style.opacity === '0') canvas.style.opacity = '1';
      if (visible) raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return {
      destroy() { alive = false; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); removeEventListener('pointermove', onMove); canvas.remove(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); }
    };
  }

  window.DotPortrait = { mount, defaults: DEFAULTS };
})();
