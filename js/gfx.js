(() => {
  'use strict';
  const CR = (window.CR = window.CR || {});

  if (typeof THREE === 'undefined') {
    console.error('Three.js failed to load.');
    return;
  }

  /* =========================================================================
   * 1. PERSISTENT SAVE DATA + APEX GFX SETTINGS
   * ========================================================================= */
  const STORAGE_KEY = 'clawd_run_ram_rush_v4_sky';
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768;

  let save = {
    highScoreEscape: 0,
    highScorePolice: 0,
    bankRam: 0,
    gpus: 2,
    ssds: 5,
    boosters: 2,
    gfx: {
      preset: isMobile ? 'med' : 'high',
      atmo: 0,           // 0=CYBER NIGHT, 1=GOLDEN HOUR, 2=BLUE HOUR, 3=NEON STORM
      grade: 0,          // 0=CINEMA, 1=VIVID, 2=NOIR, 3=CLEAN
      renderScale: isMobile ? 0.85 : 1.0,
      drs: isMobile,
      volClouds: true,
      bloom: true,
      shadows: !isMobile,
      sky: true,
      ibl: true,
      rcas: true,
      mblur: true
    }
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      save = { ...save, ...parsed, gfx: { ...save.gfx, ...(parsed.gfx || {}) } };
    }
  } catch (e) {}

  function persistSave() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  /* =========================================================================
   * 2. THREE.JS SCENE, RENDERER, PMREM IBL & SOFT SHADOWS
   * ========================================================================= */
  const container = document.getElementById('game-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x081022);
  scene.fog = new THREE.FogExp2(0x081022, 0.0054);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 320);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  container.insertBefore(renderer.domElement, container.firstChild);

  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.58);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.58);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 1.35);
  sunLight.position.set(16, 30, 14);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 76;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.045;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimCyan = new THREE.PointLight(0x22d3ee, 1.35, 44);
  rimCyan.position.set(-9, 7, -10);
  scene.add(rimCyan);

  const rimWarm = new THREE.PointLight(0xD97757, 1.15, 36);
  rimWarm.position.set(9, 6, -4);
  scene.add(rimWarm);

  // Bake Procedural PMREM Cubemap IBL once at startup
  let envMapPMREM = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0d1b33);
    const envGeo = new THREE.SphereGeometry(20, 16, 12);
    const envMat = new THREE.MeshBasicMaterial({ color: 0x16294a, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
    p1.position.set(-10, 6, -6); p1.lookAt(0, 0, 0); envScene.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }));
    p2.position.set(10, 5, -4); p2.lookAt(0, 0, 0); envScene.add(p2);
    const p3 = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide }));
    p3.position.set(0, 12, 0); p3.rotation.x = Math.PI / 2; envScene.add(p3);
    envMapPMREM = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose(); envGeo.dispose(); envMat.dispose();
  } catch (e) {}

  /* =========================================================================
   * 3. PROCEDURAL PBR TEXTURES (pFbm + SOBEL NORMALS + SIGNS + CLOUDS)
   * ========================================================================= */
  function pHash(ix, iy, p, seed) {
    const x = ((ix % p) + p) % p;
    const y = ((iy % p) + p) % p;
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    n = (n ^ (n >>> 16)) >>> 0;
    return n / 4294967295.0;
  }

  function pNoise(u, v, p, seed) {
    const x = u * p, y = v * p;
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = pHash(ix, iy, p, seed), b = pHash(ix + 1, iy, p, seed);
    const c = pHash(ix, iy + 1, p, seed), d = pHash(ix + 1, iy + 1, p, seed);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  }

  function pFbm(u, v, baseP, seed) {
    return pNoise(u, v, baseP, seed) * 0.54
         + pNoise(u, v, baseP * 2, seed + 17) * 0.28
         + pNoise(u, v, baseP * 4, seed + 41) * 0.18;
  }

  function heightToSobelNormal(hmap, w, h, strength) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const at = (x, y) => hmap[(((y % h) + h) % h) * w + (((x % w) + w) % w)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1))
                 - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
        const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1))
                 - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
        let nx = -gx * strength, ny = -gy * strength, nz = 1.0;
        const invL = 1.0 / Math.hypot(nx, ny, nz);
        nx *= invL; ny *= invL; nz *= invL;
        const o = (y * w + x) * 4;
        d[o]     = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
        d[o + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
        d[o + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  }

  function makePbrTextureSet() {
    // 1) Track Bed (256x256 Albedo + Sobel Normal + Roughness)
    const tw = 256, th = 256;
    const tAlbC = document.createElement('canvas'); tAlbC.width = tw; tAlbC.height = th;
    const tRghC = document.createElement('canvas'); tRghC.width = tw; tRghC.height = th;
    const tAlbCtx = tAlbC.getContext('2d'), tRghCtx = tRghC.getContext('2d');
    const tAlbImg = tAlbCtx.createImageData(tw, th), tRghImg = tRghCtx.createImageData(tw, th);
    const tH = new Float32Array(tw * th);
    for (let y = 0; y < th; y++) {
      const v = y / th;
      for (let x = 0; x < tw; x++) {
        const u = x / tw;
        const i = y * tw + x, o = i * 4;
        const n = pFbm(u, v, 8, 11);
        const fine = pNoise(u, v, 32, 37);
        const seam = (x % 64 <= 1 || y % 64 <= 1) ? 1 : 0;
        const crack = Math.abs(pFbm(u + Math.sin(v * 6.283) * 0.04, v, 8, 71) - 0.5) < 0.008 ? 1 : 0;
        const lum = Math.max(18, Math.min(92, 30 + (n - 0.5) * 26 + (fine - 0.5) * 16 - seam * 12 - crack * 14));
        tAlbImg.data[o] = lum * 0.85; tAlbImg.data[o + 1] = lum * 0.96; tAlbImg.data[o + 2] = lum * 1.25; tAlbImg.data[o + 3] = 255;
        const rVal = Math.max(70, Math.min(240, 175 + (0.5 - n) * 50 - crack * 55));
        tRghImg.data[o] = tRghImg.data[o + 1] = tRghImg.data[o + 2] = rVal; tRghImg.data[o + 3] = 255;
        tH[i] = n * 0.55 + fine * 0.35 - seam * 0.38 - crack * 0.32;
      }
    }
    tAlbCtx.putImageData(tAlbImg, 0, 0); tRghCtx.putImageData(tRghImg, 0, 0);
    const trackAlb = new THREE.CanvasTexture(tAlbC); trackAlb.wrapS = trackAlb.wrapT = THREE.RepeatWrapping; trackAlb.repeat.set(2, 4); trackAlb.anisotropy = maxAniso;
    const trackRgh = new THREE.CanvasTexture(tRghC); trackRgh.wrapS = trackRgh.wrapT = THREE.RepeatWrapping; trackRgh.repeat.set(2, 4); trackRgh.anisotropy = maxAniso;
    const trackNrm = heightToSobelNormal(tH, tw, th, 1.5); trackNrm.repeat.set(2, 4);

    // 2) Glass-Curtain Cyber Skyscraper Facade (256x256)
    const cw = 256, ch = 256;
    const cAlbC = document.createElement('canvas'); cAlbC.width = cw; cAlbC.height = ch;
    const cRghC = document.createElement('canvas'); cRghC.width = cw; cRghC.height = ch;
    const cAlbCtx = cAlbC.getContext('2d'), cRghCtx = cRghC.getContext('2d');
    const cAlbImg = cAlbCtx.createImageData(cw, ch), cRghImg = cRghCtx.createImageData(cw, ch);
    const cH = new Float32Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const i = y * cw + x, o = i * 4;
        const cx = Math.floor(x / 16), cy = Math.floor(y / 24);
        const lx = x % 16, ly = y % 24;
        const mullion = (lx < 2 || lx >= 15 || ly < 3 || ly >= 22);
        const spandrel = (ly < 6 || ly >= 20);
        const cellRnd = pHash(cx, cy, 64, 131);
        if (mullion) {
          cAlbImg.data[o] = 36; cAlbImg.data[o + 1] = 44; cAlbImg.data[o + 2] = 62;
          cRghImg.data[o] = cRghImg.data[o + 1] = cRghImg.data[o + 2] = 140;
          cH[i] = 0.85;
        } else if (spandrel) {
          cAlbImg.data[o] = 24; cAlbImg.data[o + 1] = 30; cAlbImg.data[o + 2] = 46;
          cRghImg.data[o] = cRghImg.data[o + 1] = cRghImg.data[o + 2] = 110;
          cH[i] = 0.62;
        } else {
          const warm = cellRnd > 0.78, cyanWin = cellRnd < 0.16;
          const grad = 0.78 + 0.22 * (ly / 24);
          cAlbImg.data[o]     = (warm ? 210 : (cyanWin ? 54 : 20)) * grad;
          cAlbImg.data[o + 1] = (warm ? 156 : (cyanWin ? 185 : 36)) * grad;
          cAlbImg.data[o + 2] = (warm ? 88  : (cyanWin ? 225 : 64)) * grad;
          cRghImg.data[o] = cRghImg.data[o + 1] = cRghImg.data[o + 2] = 22;
          cH[i] = 0.14;
        }
        cAlbImg.data[o + 3] = cRghImg.data[o + 3] = 255;
      }
    }
    cAlbCtx.putImageData(cAlbImg, 0, 0); cRghCtx.putImageData(cRghImg, 0, 0);
    const cityAlb = new THREE.CanvasTexture(cAlbC); cityAlb.wrapS = cityAlb.wrapT = THREE.RepeatWrapping; cityAlb.anisotropy = maxAniso;
    const cityRgh = new THREE.CanvasTexture(cRghC); cityRgh.wrapS = cityRgh.wrapT = THREE.RepeatWrapping; cityRgh.anisotropy = maxAniso;
    const cityNrm = heightToSobelNormal(cH, cw, ch, 1.9);

    // 3) Server Train Chassis & LED Rack Trim (256x128)
    const sw = 256, sh = 128;
    const sAlbC = document.createElement('canvas'); sAlbC.width = sw; sAlbC.height = sh;
    const sCtx = sAlbC.getContext('2d');
    sCtx.fillStyle = '#0f172a'; sCtx.fillRect(0, 0, sw, sh);
    const sH = new Float32Array(sw * sh).fill(0.5);
    for (let bx = 4; bx < sw - 4; bx += 22) {
      sCtx.fillStyle = '#1e293b'; sCtx.fillRect(bx, 10, 18, 108);
      for (let by = 16; by < 108; by += 12) {
        sCtx.fillStyle = '#090d16'; sCtx.fillRect(bx + 2, by, 14, 7);
        sCtx.fillStyle = (bx + by) % 3 === 0 ? '#22d3ee' : ((bx + by) % 2 === 0 ? '#34d399' : '#f59e0b');
        sCtx.fillRect(bx + 4, by + 2, 3, 3);
        for (let py = by; py < by + 7 && py < sh; py++) {
          for (let px = bx + 2; px < bx + 16 && px < sw; px++) sH[py * sw + px] = 0.2;
        }
      }
    }
    const serverAlb = new THREE.CanvasTexture(sAlbC); serverAlb.anisotropy = maxAniso;
    const serverNrm = heightToSobelNormal(sH, sw, sh, 1.8);

    // 4) Train Roof Ribbed Metal Trim (128x128)
    const rw = 128, rh = 128;
    const rAlbC = document.createElement('canvas'); rAlbC.width = rw; rAlbC.height = rh;
    const rCtx = rAlbC.getContext('2d');
    const rImg = rCtx.createImageData(rw, rh);
    const rH = new Float32Array(rw * rh);
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        const rib = 0.5 + 0.5 * Math.cos((x / rw) * Math.PI * 16);
        const seam = (y % 32 <= 1) ? 1 : 0;
        const lum = 48 + rib * 24 - seam * 18;
        const o = (y * rw + x) * 4;
        rImg.data[o] = lum * 0.9; rImg.data[o + 1] = lum * 1.02; rImg.data[o + 2] = lum * 1.2; rImg.data[o + 3] = 255;
        rH[y * rw + x] = rib * 0.55 - seam * 0.35;
      }
    }
    rCtx.putImageData(rImg, 0, 0);
    const roofAlb = new THREE.CanvasTexture(rAlbC); roofAlb.wrapS = roofAlb.wrapT = THREE.RepeatWrapping; roofAlb.repeat.set(1, 5); roofAlb.anisotropy = maxAniso;
    const roofNrm = heightToSobelNormal(rH, rw, rh, 1.6); roofNrm.repeat.set(1, 5);

    return { trackAlb, trackNrm, trackRgh, cityAlb, cityNrm, cityRgh, serverAlb, serverNrm, roofAlb, roofNrm };
  }

  function makeSignTexture(text, bg, fg, border) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < 128; y += 6) g.fillRect(0, y, 512, 2);
    if (border) { g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(5, 5, 502, 118); }
    g.fillStyle = fg;
    g.font = 'bold 38px "JetBrains Mono", monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = maxAniso;
    return tex;
  }

  function makeRampChevronTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#22d3ee'; g.lineWidth = 10;
    for (let y = 32; y < 256; y += 52) {
      g.beginPath(); g.moveTo(20, y + 24); g.lineTo(64, y); g.lineTo(108, y + 24); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = maxAniso;
    return tex;
  }

  function makeMysteryBoxTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 128, 128);
    gr.addColorStop(0, '#581c87'); gr.addColorStop(1, '#312e81');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#fbbf24'; g.lineWidth = 10; g.strokeRect(5, 5, 118, 118);
    g.strokeStyle = '#c084fc'; g.lineWidth = 3; g.strokeRect(14, 14, 100, 100);
    g.fillStyle = '#fef08a';
    g.font = '900 76px "Orbitron", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = maxAniso;
    return tex;
  }

  function makeContactShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.68)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  function makeCloudWispTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const blobs = [
      [64, 64, 44, 0.55], [40, 66, 30, 0.42], [88, 66, 30, 0.42],
      [54, 48, 28, 0.45], [76, 52, 26, 0.40]
    ];
    for (const [bx, by, br, ba] of blobs) {
      const gr = g.createRadialGradient(bx, by, 4, bx, by, br);
      gr.addColorStop(0, `rgba(255,255,255,${ba})`);
      gr.addColorStop(0.6, `rgba(215,235,255,${ba * 0.45})`);
      gr.addColorStop(1, 'rgba(200,225,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  }

  function createSamFallbackTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#242938'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#11131a'; g.fillRect(16, 198, 224, 58);
    g.fillStyle = '#f8fafc';
    g.beginPath(); g.moveTo(92, 196); g.lineTo(164, 196); g.lineTo(128, 256); g.closePath(); g.fill();
    g.fillStyle = '#172554';
    g.beginPath(); g.moveTo(118, 204); g.lineTo(138, 204); g.lineTo(144, 256); g.lineTo(112, 256); g.closePath(); g.fill();
    g.fillStyle = '#e2b59c'; g.fillRect(108, 174, 40, 30);
    g.fillStyle = '#edc3ab'; g.beginPath(); g.ellipse(128, 122, 54, 66, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4b443f'; g.beginPath(); g.ellipse(128, 70, 58, 34, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#6b645e';
    for (let i = 0; i < 14; i++) g.fillRect(76 + i * 7.5, 48 + (i % 3) * 6, 8, 16);
    g.fillStyle = '#4b443f'; g.fillRect(92, 102, 24, 5); g.fillRect(140, 102, 24, 5);
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(104, 116, 11, 6, 0, 0, Math.PI * 2); g.ellipse(152, 116, 11, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#60a5fa';
    g.beginPath(); g.arc(104, 116, 4.5, 0, Math.PI * 2); g.arc(152, 116, 4.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0f172a';
    g.beginPath(); g.arc(104, 116, 2, 0, Math.PI * 2); g.arc(152, 116, 2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#9f5f52'; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(108, 156); g.quadraticCurveTo(128, 164, 148, 154); g.stroke();
    return new THREE.CanvasTexture(c);
  }

  const PBR = makePbrTextureSet();

  /* =========================================================================
   * 4. RAYMARCHED 3D VOLUMETRIC CLOUDS + ATMOSPHERIC SKY DOME + 3D CLOUD WISPS
   * ========================================================================= */
  const ATMOSPHERES = [
    {
      name: 'CYBER NIGHT',
      bg: 0x070d1e, fogDens: 0.0052,
      zenith: [0.02, 0.05, 0.16], horizon: [0.08, 0.19, 0.38],
      sunDir: [-0.35, 0.28, -0.88], sunCol: [0.55, 0.86, 1.0], sunInt: 1.25,
      cloudLit: [0.34, 0.62, 0.92], cloudShade: [0.05, 0.09, 0.20], starAlpha: 0.95,
      ambCol: 0x93c5fd, ambInt: 0.58, hemiSky: 0x22d3ee, hemiGnd: 0x090d16, wet: 0.0,
      wispCol: 0x7dd3fc
    },
    {
      name: 'GOLDEN HOUR',
      bg: 0x261724, fogDens: 0.0046,
      zenith: [0.10, 0.22, 0.48], horizon: [0.95, 0.50, 0.28],
      sunDir: [-0.22, 0.19, -0.95], sunCol: [1.0, 0.72, 0.42], sunInt: 1.65,
      cloudLit: [1.0, 0.82, 0.56], cloudShade: [0.30, 0.19, 0.28], starAlpha: 0.15,
      ambCol: 0xfde68a, ambInt: 0.65, hemiSky: 0xfb923c, hemiGnd: 0x1e1b2e, wet: 0.0,
      wispCol: 0xfdba74
    },
    {
      name: 'BLUE HOUR',
      bg: 0x0b1330, fogDens: 0.0052,
      zenith: [0.04, 0.08, 0.28], horizon: [0.24, 0.30, 0.58],
      sunDir: [0.30, 0.22, -0.92], sunCol: [0.76, 0.84, 1.0], sunInt: 1.30,
      cloudLit: [0.56, 0.64, 0.92], cloudShade: [0.09, 0.13, 0.28], starAlpha: 0.65,
      ambCol: 0xc7d2fe, ambInt: 0.60, hemiSky: 0x60a5fa, hemiGnd: 0x101428, wet: 0.0,
      wispCol: 0xa5b4fc
    },
    {
      name: 'NEON STORM',
      bg: 0x051118, fogDens: 0.0070,
      zenith: [0.02, 0.07, 0.11], horizon: [0.07, 0.22, 0.28],
      sunDir: [0.15, 0.32, -0.90], sunCol: [0.48, 0.90, 0.96], sunInt: 1.05,
      cloudLit: [0.22, 0.48, 0.58], cloudShade: [0.03, 0.06, 0.10], starAlpha: 0.0,
      ambCol: 0x67e8f9, ambInt: 0.54, hemiSky: 0x14b8a6, hemiGnd: 0x050a10, wet: 0.85,
      wispCol: 0x5eead4
    }
  ];

  const skyUniforms = {
    uTime: { value: 0 },
    uCamY: { value: 5.2 },
    uCloudSteps: { value: 12.0 },
    uZenith: { value: new THREE.Vector3(0.02, 0.05, 0.16) },
    uHorizon: { value: new THREE.Vector3(0.08, 0.19, 0.38) },
    uSunDir: { value: new THREE.Vector3(-0.35, 0.28, -0.88).normalize() },
    uSunCol: { value: new THREE.Vector3(0.55, 0.86, 1.0) },
    uCloudLit: { value: new THREE.Vector3(0.34, 0.62, 0.92) },
    uCloudShade: { value: new THREE.Vector3(0.05, 0.09, 0.20) },
    uStarAlpha: { value: 0.95 },
    uLightning: { value: 0.0 }
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform float uTime;
      uniform float uCamY;
      uniform float uCloudSteps;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform float uStarAlpha;
      uniform float uLightning;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }

      float cloudDensity(vec3 p, float hFrac) {
        vec3 q = p * vec3(0.055, 0.11, 0.055) + vec3(uTime * 0.06, 0.0, -uTime * 0.18);
        float n = noise3(q) * 0.62 + noise3(q * 2.15 + 3.7) * 0.28 + noise3(q * 4.3 + 8.1) * 0.10;
        // Rounded cumulus vertical profile (flat bottom, billowy top)
        float vShape = smoothstep(0.0, 0.22, hFrac) * smoothstep(1.0, 0.42, hFrac);
        return clamp((n * vShape - 0.26) * 2.4, 0.0, 1.0);
      }

      float hgPhase(float mu, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159 * pow(max(0.05, 1.0 + g2 - 2.0 * g * mu), 1.5));
      }

      void main() {
        vec3 rd = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float h = clamp(rd.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(max(h, 0.0001), 0.48));

        // Sun / Moon Disk + Mie Halo
        float mu = max(dot(rd, sunD), 0.0);
        col += uSunCol * pow(mu, 8.0) * 0.24;
        col += uSunCol * pow(mu, 64.0) * 0.62;
        col += uSunCol * smoothstep(0.9972, 0.9992, mu) * 2.1;

        // Twinkling Starfield
        if (uStarAlpha > 0.02 && rd.y > 0.06) {
          vec3 sp = floor(rd * 145.0);
          float st = hash31(sp);
          if (st > 0.9945) {
            float tw = 0.62 + 0.38 * sin(uTime * 3.2 + st * 400.0);
            col += vec3(0.86, 0.94, 1.0) * uStarAlpha * tw * smoothstep(0.06, 0.25, rd.y);
          }
        }

        // True 3D Raymarched Volumetric Cloud Slab (y = 26..48 world units)
        if (uCloudSteps > 0.5 && rd.y > 0.045) {
          float yMin = 26.0;
          float yMax = 48.0;
          float tStart = max(0.0, (yMin - uCamY) / rd.y);
          float tEnd = max(tStart + 1.0, (yMax - uCamY) / rd.y);
          tEnd = min(tEnd, 240.0);

          float steps = uCloudSteps;
          float dt = (tEnd - tStart) / steps;
          float jitter = hash31(floor(rd * 420.0) + fract(uTime));
          float t = tStart + dt * jitter;

          float trans = 1.0;
          vec3 lightAcc = vec3(0.0);
          float phase = mix(0.45, 1.85, clamp(hgPhase(mu, 0.62) * 1.4, 0.0, 1.0));

          for (int i = 0; i < 14; i++) {
            if (float(i) >= steps || trans < 0.04) break;
            vec3 pos = vec3(0.0, uCamY, 0.0) + rd * t;
            float hFrac = clamp((pos.y - yMin) / (yMax - yMin), 0.0, 1.0);
            float dens = cloudDensity(pos, hFrac);

            if (dens > 0.008) {
              // Single directional sun-march tap for 3D volumetric self-shadowing
              vec3 sunPos = pos + sunD * 6.5;
              float sunH = clamp((sunPos.y - yMin) / (yMax - yMin), 0.0, 1.0);
              float sunDens = cloudDensity(sunPos, sunH);
              float direct = exp(-sunDens * 2.2);
              float powder = 1.0 - exp(-dens * 2.6);

              vec3 cSample = mix(uCloudShade, uCloudLit, clamp(hFrac * 0.55 + direct * 0.65, 0.0, 1.0));
              cSample += uSunCol * direct * phase * powder * 0.42;
              cSample += vec3(0.60, 0.90, 1.0) * uLightning * 0.9;

              float stepAlpha = 1.0 - exp(-dens * dt * 0.082);
              lightAcc += trans * cSample * stepAlpha;
              trans *= (1.0 - stepAlpha);
            }
            t += dt;
          }

          float horizFade = smoothstep(0.045, 0.22, rd.y);
          float cloudAlpha = (1.0 - trans) * horizFade * 0.92;
          col = col * (1.0 - cloudAlpha) + lightAcc * horizFade;
        }

        col += vec3(0.28, 0.44, 0.58) * uLightning * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(240, 24, 14), skyMat);
  scene.add(skyDome);

  // Drifting High-Altitude 3D Volumetric Cloud Wisps (visible while flying on Scooter / Jetpack!)
  const cloudWispTex = makeCloudWispTexture();
  const cloudWispMat = new THREE.MeshBasicMaterial({
    map: cloudWispTex, color: 0x7dd3fc, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide
  });
  const cloudWisps = [];
  const wispGeo = new THREE.PlaneGeometry(18, 9);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(wispGeo, cloudWispMat);
    const side = (i % 2 === 0 ? -1 : 1);
    m.position.set(
      side * (9 + Math.random() * 24),
      15.5 + Math.random() * 11.5,
      10 - i * 16 - Math.random() * 10
    );
    const sc = 0.8 + Math.random() * 1.1;
    m.scale.set(sc, sc * 0.72, 1);
    scene.add(m);
    cloudWisps.push(m);
  }

  function updateCloudWisps(dt, effSpeed) {
    const show = save.gfx.volClouds && save.gfx.sky && save.gfx.preset !== 'potato';
    for (let i = 0; i < cloudWisps.length; i++) {
      const w = cloudWisps[i];
      w.visible = show;
      if (!show) continue;
      w.position.z += effSpeed * 0.48 * dt;
      if (w.position.z > 24) {
        w.position.z -= 256;
        const side = Math.random() < 0.5 ? -1 : 1;
        w.position.x = side * (8 + Math.random() * 26);
        w.position.y = 15.5 + Math.random() * 11.5;
      }
    }
  }

  /* =========================================================================
   * 5. ZERO-DEPENDENCY POST-FX PIPELINE (KAWASE BLOOM + RCAS + MOTION BLUR + ACES)
   * ========================================================================= */
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  let rtScene = null, rtBloomA = null, rtBloomB = null;
  let internalW = window.innerWidth, internalH = window.innerHeight;
  let currentScale = save.gfx.renderScale;

  const fullVS = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const brightMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uTex: { value: null } },
    vertexShader: fullVS,
    fragmentShader: `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      void main() {
        vec3 c = texture2D(uTex, vUv).rgb;
        float mx = max(c.r, max(c.g, c.b));
        float soft = smoothstep(0.66, 0.98, mx);
        gl_FragColor = vec4(c * soft * 1.15, 1.0);
      }
    `
  });

  const kawaseMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uTex: { value: null }, uTexel: { value: new THREE.Vector2(1 / 480, 1 / 270) }, uOff: { value: 1.5 } },
    vertexShader: fullVS,
    fragmentShader: `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform vec2 uTexel;
      uniform float uOff;
      void main() {
        vec2 o = uTexel * uOff;
        vec3 s = texture2D(uTex, vUv + vec2( o.x,  o.y)).rgb
               + texture2D(uTex, vUv + vec2(-o.x,  o.y)).rgb
               + texture2D(uTex, vUv + vec2( o.x, -o.y)).rgb
               + texture2D(uTex, vUv + vec2(-o.x, -o.y)).rgb;
        gl_FragColor = vec4(s * 0.25, 1.0);
      }
    `
  });

  const compMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      uScene: { value: null },
      uBloom: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 960, 1 / 540) },
      uBloomOn: { value: 1.0 },
      uRcasOn: { value: 1.0 },
      uBlurAmt: { value: 0.0 },
      uGrade: { value: 0.0 }
    },
    vertexShader: fullVS,
    fragmentShader: `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uScene;
      uniform sampler2D uBloom;
      uniform vec2 uTexel;
      uniform float uBloomOn;
      uniform float uRcasOn;
      uniform float uBlurAmt;
      uniform float uGrade;

      vec3 aces(vec3 x) {
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }

      void main() {
        vec2 cen = vUv - 0.5;
        float dist = length(cen);
        vec3 col = texture2D(uScene, vUv).rgb;

        if (uRcasOn > 0.5) {
          vec3 n = texture2D(uScene, vUv + vec2(0.0, uTexel.y)).rgb;
          vec3 s = texture2D(uScene, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 e = texture2D(uScene, vUv + vec2(uTexel.x, 0.0)).rgb;
          vec3 w = texture2D(uScene, vUv - vec2(uTexel.x, 0.0)).rgb;
          vec3 mn = min(col, min(min(n, s), min(e, w)));
          vec3 mx = max(col, max(max(n, s), max(e, w)));
          vec3 sharp = col * 1.48 - (n + s + e + w) * 0.12;
          col = clamp(sharp, mn * 0.92, mx * 1.06);
        }

        if (uBlurAmt > 0.01) {
          vec2 dir = cen * (0.018 * uBlurAmt * smoothstep(0.14, 0.68, dist));
          col = col * 0.46
              + texture2D(uScene, vUv - dir).rgb * 0.30
              + texture2D(uScene, vUv - dir * 2.0).rgb * 0.24;
        }

        if (uBloomOn > 0.5) {
          col += texture2D(uBloom, vUv).rgb * 0.42;
        }

        col = aces(col * 1.12);

        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        if (uGrade < 0.5) {
          col *= mix(vec3(0.92, 0.98, 1.08), vec3(1.06, 1.01, 0.94), smoothstep(0.15, 0.82, lum));
          col = mix(vec3(lum), col, 1.12);
          col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
        } else if (uGrade < 1.5) {
          col = mix(vec3(lum), col, 1.32);
          col = mix(col, col * col * (3.0 - 2.0 * col), 0.26);
        } else if (uGrade < 2.5) {
          float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
          col = mix(vec3(lum) * vec3(0.92, 0.97, 1.08), col, smoothstep(0.28, 0.75, sat) * 0.85);
          col = mix(col, col * col * (3.0 - 2.0 * col), 0.35);
        }

        float vig = smoothstep(1.04, 0.34, dist * (0.94 + uBlurAmt * 0.22));
        col *= mix(0.80, 1.0, vig);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `
  });

  const postQuad = new THREE.Mesh(quadGeo, compMat);
  postScene.add(postQuad);

  function createRenderTargets(scale) {
    currentScale = Math.max(0.5, Math.min(1.0, scale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    internalW = Math.max(240, Math.floor(window.innerWidth * dpr * currentScale));
    internalH = Math.max(135, Math.floor(window.innerHeight * dpr * currentScale));
    const bw = Math.max(120, internalW >> 1);
    const bh = Math.max(68, internalH >> 1);

    if (rtScene) rtScene.dispose();
    if (rtBloomA) rtBloomA.dispose();
    if (rtBloomB) rtBloomB.dispose();

    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType };
    rtScene = new THREE.WebGLRenderTarget(internalW, internalH, { ...opts, depthBuffer: true });
    rtBloomA = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    rtBloomB = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });

    brightMat.uniforms.uTex.value = rtScene.texture;
    kawaseMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    compMat.uniforms.uScene.value = rtScene.texture;
    compMat.uniforms.uBloom.value = rtBloomA.texture;
    compMat.uniforms.uTexel.value.set(1 / internalW, 1 / internalH);
  }
  createRenderTargets(save.gfx.renderScale);

  function renderSceneWithPost(blurFactor = 0) {
    const g = save.gfx;
    const needPost = g.bloom || g.rcas || (g.mblur && blurFactor > 0.01) || g.grade !== 3 || currentScale < 0.99;
    if (!needPost || g.preset === 'potato') {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);

    if (g.bloom) {
      postQuad.material = brightMat;
      renderer.setRenderTarget(rtBloomA);
      renderer.render(postScene, postCam);

      postQuad.material = kawaseMat;
      kawaseMat.uniforms.uTex.value = rtBloomA.texture;
      kawaseMat.uniforms.uOff.value = 1.25;
      renderer.setRenderTarget(rtBloomB);
      renderer.render(postScene, postCam);

      kawaseMat.uniforms.uTex.value = rtBloomB.texture;
      kawaseMat.uniforms.uOff.value = 2.25;
      renderer.setRenderTarget(rtBloomA);
      renderer.render(postScene, postCam);
    }

    compMat.uniforms.uBlurAmt.value = g.mblur ? blurFactor : 0.0;
    postQuad.material = compMat;
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }

  /* =========================================================================
   * 6. ZERO-GC INSTANCED PARTICLE POOL (320 INSTANCES, O(1) SWAP-POP)
   * ========================================================================= */
  const MAX_PARTICLES = 320;
  const pGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  particleMesh.frustumCulled = false;
  const pDummy = new THREE.Object3D();
  const pColor = new THREE.Color(0xffffff);
  particleMesh.setMatrixAt(0, pDummy.matrix);
  particleMesh.setColorAt(0, pColor); // Pre-allocate instanceColor attribute
  particleMesh.count = 0;
  scene.add(particleMesh);

  const pPool = {
    count: 0,
    x: new Float32Array(MAX_PARTICLES), y: new Float32Array(MAX_PARTICLES), z: new Float32Array(MAX_PARTICLES),
    vx: new Float32Array(MAX_PARTICLES), vy: new Float32Array(MAX_PARTICLES), vz: new Float32Array(MAX_PARTICLES),
    life: new Float32Array(MAX_PARTICLES), maxLife: new Float32Array(MAX_PARTICLES),
    sx: new Float32Array(MAX_PARTICLES), sy: new Float32Array(MAX_PARTICLES), sz: new Float32Array(MAX_PARTICLES),
    r: new Float32Array(MAX_PARTICLES), g: new Float32Array(MAX_PARTICLES), b: new Float32Array(MAX_PARTICLES),
    noGrav: new Uint8Array(MAX_PARTICLES)
  };

  function spawnParticle(x, y, z, vx, vy, vz, life, colorHex, sx = 1, sy = 1, sz = 1, noGrav = false) {
    if (pPool.count >= MAX_PARTICLES) return;
    const i = pPool.count++;
    pPool.x[i] = x; pPool.y[i] = y; pPool.z[i] = z;
    pPool.vx[i] = vx; pPool.vy[i] = vy; pPool.vz[i] = vz;
    pPool.life[i] = life; pPool.maxLife[i] = life;
    pPool.sx[i] = sx; pPool.sy[i] = sy; pPool.sz[i] = sz;
    pColor.setHex(colorHex);
    pPool.r[i] = pColor.r; pPool.g[i] = pColor.g; pPool.b[i] = pColor.b;
    pPool.noGrav[i] = noGrav ? 1 : 0;
  }

  function spawnBurst(x, y, z, colorHex, count = 14) {
    for (let i = 0; i < count; i++) {
      spawnParticle(
        x, y, z,
        (Math.random() - 0.5) * 14, Math.random() * 10 + 2, (Math.random() - 0.5) * 14,
        0.48, colorHex, 1, 1, 1, false
      );
    }
  }

  function updateParticlePool(dt) {
    let i = 0;
    while (i < pPool.count) {
      pPool.life[i] -= dt;
      if (pPool.life[i] <= 0) {
        const last = --pPool.count;
        if (i !== last) {
          pPool.x[i] = pPool.x[last]; pPool.y[i] = pPool.y[last]; pPool.z[i] = pPool.z[last];
          pPool.vx[i] = pPool.vx[last]; pPool.vy[i] = pPool.vy[last]; pPool.vz[i] = pPool.vz[last];
          pPool.life[i] = pPool.life[last]; pPool.maxLife[i] = pPool.maxLife[last];
          pPool.sx[i] = pPool.sx[last]; pPool.sy[i] = pPool.sy[last]; pPool.sz[i] = pPool.sz[last];
          pPool.r[i] = pPool.r[last]; pPool.g[i] = pPool.g[last]; pPool.b[i] = pPool.b[last];
          pPool.noGrav[i] = pPool.noGrav[last];
        }
        continue;
      }
      pPool.x[i] += pPool.vx[i] * dt;
      pPool.y[i] += pPool.vy[i] * dt;
      pPool.z[i] += pPool.vz[i] * dt;
      if (!pPool.noGrav[i]) pPool.vy[i] -= 22 * dt;
      const t = Math.max(0.05, pPool.life[i] / pPool.maxLife[i]);
      pDummy.position.set(pPool.x[i], pPool.y[i], pPool.z[i]);
      pDummy.scale.set(pPool.sx[i] * t, pPool.sy[i] * (pPool.noGrav[i] ? 1 : t), pPool.sz[i] * t);
      pDummy.updateMatrix();
      particleMesh.setMatrixAt(i, pDummy.matrix);
      pColor.setRGB(pPool.r[i], pPool.g[i], pPool.b[i]);
      particleMesh.setColorAt(i, pColor);
      i++;
    }
    particleMesh.count = pPool.count;
    particleMesh.instanceMatrix.needsUpdate = true;
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  }

  /* =========================================================================
   * 7. APEX GFX APPLY & DRAWER BINDINGS
   * ========================================================================= */
  let trackBedMatRef = null;
  function registerTrackBedMat(mat) { trackBedMatRef = mat; applyAtmosphere(save.gfx.atmo); }

  function applyAtmosphere(idx) {
    const a = ATMOSPHERES[idx] || ATMOSPHERES[0];
    scene.background.setHex(a.bg);
    scene.fog.color.setHex(a.bg);
    scene.fog.density = a.fogDens;
    ambientLight.color.setHex(a.ambCol); ambientLight.intensity = a.ambInt;
    hemiLight.color.setHex(a.hemiSky); hemiLight.groundColor.setHex(a.hemiGnd);
    sunLight.color.setRGB(a.sunCol[0], a.sunCol[1], a.sunCol[2]);
    sunLight.intensity = a.sunInt;

    skyUniforms.uZenith.value.set(a.zenith[0], a.zenith[1], a.zenith[2]);
    skyUniforms.uHorizon.value.set(a.horizon[0], a.horizon[1], a.horizon[2]);
    skyUniforms.uSunDir.value.set(a.sunDir[0], a.sunDir[1], a.sunDir[2]).normalize();
    skyUniforms.uSunCol.value.set(a.sunCol[0], a.sunCol[1], a.sunCol[2]);
    skyUniforms.uCloudLit.value.set(a.cloudLit[0], a.cloudLit[1], a.cloudLit[2]);
    skyUniforms.uCloudShade.value.set(a.cloudShade[0], a.cloudShade[1], a.cloudShade[2]);
    skyUniforms.uStarAlpha.value = a.starAlpha;
    cloudWispMat.color.setHex(a.wispCol);

    if (trackBedMatRef) {
      trackBedMatRef.roughness = a.wet > 0.5 ? 0.24 : 0.82;
      trackBedMatRef.metalness = a.wet > 0.5 ? 0.55 : 0.14;
    }
  }

  function applyGfxSettings() {
    const g = save.gfx;
    applyAtmosphere(g.atmo);
    scene.environment = g.ibl ? envMapPMREM : null;
    skyDome.visible = g.sky;
    const stepCount = (!g.volClouds || g.preset === 'potato') ? 0.0
      : (g.preset === 'low' ? 6.0 : (g.preset === 'med' ? 10.0 : 14.0));
    skyUniforms.uCloudSteps.value = stepCount;

    renderer.shadowMap.enabled = g.shadows;
    sunLight.castShadow = g.shadows;
    const smRes = g.preset === 'high' ? 1024 : 512;
    if (sunLight.shadow.mapSize.width !== smRes) {
      sunLight.shadow.mapSize.set(smRes, smRes);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
    compMat.uniforms.uBloomOn.value = g.bloom ? 1.0 : 0.0;
    compMat.uniforms.uRcasOn.value = g.rcas ? 1.0 : 0.0;
    compMat.uniforms.uGrade.value = g.grade;
    if (Math.abs(currentScale - g.renderScale) > 0.01) {
      createRenderTargets(g.renderScale);
    }
    syncGfxDrawerUI();
    persistSave();
  }

  function applyQualityPreset(p) {
    const g = save.gfx;
    g.preset = p;
    if (p === 'potato') {
      g.renderScale = 0.67; g.volClouds = false; g.bloom = false; g.shadows = false; g.sky = false; g.ibl = false; g.rcas = false; g.mblur = false;
    } else if (p === 'low') {
      g.renderScale = 0.75; g.volClouds = true; g.bloom = false; g.shadows = false; g.sky = true; g.ibl = false; g.rcas = true; g.mblur = false;
    } else if (p === 'med') {
      g.renderScale = 0.85; g.volClouds = true; g.bloom = true; g.shadows = true; g.sky = true; g.ibl = true; g.rcas = true; g.mblur = true;
    } else {
      g.renderScale = 1.0; g.volClouds = true; g.bloom = true; g.shadows = true; g.sky = true; g.ibl = true; g.rcas = true; g.mblur = true;
    }
    applyGfxSettings();
  }

  function syncGfxDrawerUI() {
    const g = save.gfx;
    document.querySelectorAll('#gfx-presets .gfx-chip').forEach(b => b.classList.toggle('active-warm', b.dataset.preset === g.preset));
    document.querySelectorAll('#gfx-atmo .gfx-chip').forEach(b => b.classList.toggle('active', parseInt(b.dataset.atmo, 10) === g.atmo));
    document.querySelectorAll('#gfx-grade .gfx-chip').forEach(b => b.classList.toggle('active', parseInt(b.dataset.grade, 10) === g.grade));
    document.querySelectorAll('#gfx-scale .gfx-chip[data-scale]').forEach(b => b.classList.toggle('active', Math.abs(parseFloat(b.dataset.scale) - g.renderScale) < 0.03));

    const drsBtn = document.getElementById('toggle-drs');
    if (drsBtn) { drsBtn.textContent = `ADAPTIVE DRS: ${g.drs ? 'ON' : 'OFF'}`; drsBtn.classList.toggle('active', g.drs); }

    const setTog = (id, on) => { const el = document.getElementById(id); if (el) el.classList.toggle('active', on); };
    setTog('toggle-volclouds', g.volClouds);
    setTog('toggle-bloom', g.bloom);
    setTog('toggle-shadows', g.shadows);
    setTog('toggle-sky', g.sky);
    setTog('toggle-ibl', g.ibl);
    setTog('toggle-rcas', g.rcas);
    setTog('toggle-mblur', g.mblur);
    const st = document.getElementById('hud-scale-txt');
    if (st) st.textContent = `${Math.round(currentScale * 100)}%`;
  }

  document.querySelectorAll('#gfx-presets .gfx-chip').forEach(b => b.addEventListener('click', () => applyQualityPreset(b.dataset.preset)));
  document.querySelectorAll('#gfx-atmo .gfx-chip').forEach(b => b.addEventListener('click', () => { save.gfx.atmo = parseInt(b.dataset.atmo, 10); applyGfxSettings(); }));
  document.querySelectorAll('#gfx-grade .gfx-chip').forEach(b => b.addEventListener('click', () => { save.gfx.grade = parseInt(b.dataset.grade, 10); applyGfxSettings(); }));
  document.querySelectorAll('#gfx-scale .gfx-chip[data-scale]').forEach(b => b.addEventListener('click', () => { save.gfx.renderScale = parseFloat(b.dataset.scale); applyGfxSettings(); }));
  document.getElementById('toggle-drs').addEventListener('click', () => { save.gfx.drs = !save.gfx.drs; applyGfxSettings(); });
  document.getElementById('toggle-volclouds').addEventListener('click', () => { save.gfx.volClouds = !save.gfx.volClouds; save.gfx.preset = 'custom'; applyGfxSettings(); });
  document.getElementById('toggle-bloom').addEventListener('click', () => { save.gfx.bloom = !save.gfx.bloom; save.gfx.preset = 'custom'; applyGfxSettings(); });
  document.getElementById('toggle-shadows').addEventListener('click', () => { save.gfx.shadows = !save.gfx.shadows; save.gfx.preset = 'custom'; applyGfxSettings(); });
  document.getElementById('toggle-sky').addEventListener('click', () => { save.gfx.sky = !save.gfx.sky; save.gfx.preset = 'custom'; applyGfxSettings(); });
  document.getElementById('toggle-ibl').addEventListener('click', () => { save.gfx.ibl = !save.gfx.ibl; save.gfx.preset = 'custom'; applyGfxSettings(); });
  document.getElementById('toggle-rcas').addEventListener('click', () => { save.gfx.rcas = !save.gfx.rcas; save.gfx.preset = 'custom'; applyGfxSettings(); });
  document.getElementById('toggle-mblur').addEventListener('click', () => { save.gfx.mblur = !save.gfx.mblur; save.gfx.preset = 'custom'; applyGfxSettings(); });

  Object.assign(CR, {
    save, persistSave,
    scene, camera, renderer, sunLight, skyDome, skyUniforms,
    PBR, makeSignTexture, makeRampChevronTexture, makeMysteryBoxTexture,
    makeContactShadowTexture, createSamFallbackTexture,
    createRenderTargets, renderSceneWithPost, getScale: () => currentScale,
    pPool, particleMesh, spawnParticle, spawnBurst, updateParticlePool,
    updateCloudWisps, registerTrackBedMat, applyGfxSettings, syncGfxDrawerUI
  });
})();
