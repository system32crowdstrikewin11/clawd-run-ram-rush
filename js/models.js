(() => {
  'use strict';
  const CR = (window.CR = window.CR || {});
  const {
    scene, PBR, makeSignTexture, makeRampChevronTexture, makeMysteryBoxTexture,
    makeContactShadowTexture, createSamFallbackTexture, registerTrackBedMat
  } = CR;

  const LANES = [-3.1, 0, 3.1];
  const TRAIN_HEIGHT = 3.2;
  const RAMP_LEN = 8.0;
  const CHUNK_LEN = 32;
  const NUM_CHUNKS = 8;

  /* =========================================================================
   * 1. SHARED TEXTURES, GEOMETRIES & PBR MATERIALS
   * ========================================================================= */
  const rampChevronTex = makeRampChevronTexture();
  const mysteryBoxTex = makeMysteryBoxTexture();
  const contactShadowTex = makeContactShadowTexture();
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.78
  });
  const promptLowTex = makeSignTexture('IGNORE PREVIOUS INSTRUCTIONS', '#4c0519', '#fda4af', '#f43f5e');
  const promptHighTex = makeSignTexture('SYSTEM OVERRIDE // DUCK!', '#3b0764', '#f0abfc', '#e879f9');
  const trainSigns = [
    makeSignTexture('CUDA-EXPRESS', '#020617', '#22d3ee', '#0ea5e9'),
    makeSignTexture('PROD-MAIN', '#020617', '#34d399', '#10b981'),
    makeSignTexture('K8S-NODE-7', '#020617', '#fbbf24', '#f59e0b')
  ];

  const bedMat = new THREE.MeshStandardMaterial({
    map: PBR.trackAlb, normalMap: PBR.trackNrm, roughnessMap: PBR.trackRgh,
    roughness: 0.82, metalness: 0.14
  });
  registerTrackBedMat(bedMat);

  const railMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.92
  });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.25 });
  const bldgMat = new THREE.MeshStandardMaterial({
    map: PBR.cityAlb, normalMap: PBR.cityNrm, roughnessMap: PBR.cityRgh,
    roughness: 0.32, metalness: 0.72
  });
  const highArchMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45 });

  const trainRoofMat = new THREE.MeshStandardMaterial({ map: PBR.roofAlb, normalMap: PBR.roofNrm, roughness: 0.45, metalness: 0.65 });
  const trainSideMat = new THREE.MeshStandardMaterial({ map: PBR.serverAlb, normalMap: PBR.serverNrm, roughness: 0.38, metalness: 0.55 });
  const trainFrontMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 });
  const rampMat = new THREE.MeshBasicMaterial({ map: rampChevronTex });
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
  const windMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.92 });
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.6 });
  const bugShellMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.25, metalness: 0.35 });
  const bugStripeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.6 });
  const bugEyeMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
  const ramPcbMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x064e3b, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.5 });
  const gpuShroudMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x78350f, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.88 });
  const gpuFanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const mysteryBoxMat = new THREE.MeshStandardMaterial({ map: mysteryBoxTex, emissive: 0x4c1d95, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.4 });

  const sharedTrainBodyGeo = new THREE.BoxGeometry(2.45, TRAIN_HEIGHT, 15.0);
  const sharedRamPcbGeo = new THREE.BoxGeometry(1.15, 0.42, 0.14);
  const sharedGpuShroudGeo = new THREE.BoxGeometry(1.5, 0.68, 0.3);
  const sharedContactGeo = new THREE.PlaneGeometry(1.8, 1.8);

  /* =========================================================================
   * 2. RIDEABLE & WEARABLE 3D GEAR (NVMe SSD, CYBER SCOOTER, CODE JETPACK, MAGNET)
   * ========================================================================= */
  function buildNVMeSSD(isPolice = false) {
    const g = new THREE.Group();
    const pcb = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.14, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.78 })
    );
    pcb.castShadow = true;
    g.add(pcb);

    const finMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.22, metalness: 0.92 });
    for (let fz = -0.8; fz <= 0.7; fz += 0.35) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.18), finMat);
      fin.position.set(0, 0.1, fz);
      g.add(fin);
    }

    const pins = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.15, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.18, metalness: 0.95 })
    );
    pins.position.z = -1.34;
    g.add(pins);

    const railLMat = new THREE.MeshBasicMaterial({ color: isPolice ? 0xef4444 : 0x22d3ee });
    const railRMat = new THREE.MeshBasicMaterial({ color: isPolice ? 0x3b82f6 : 0x22d3ee });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 2.82), railLMat);
    railL.position.x = -0.6;
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 2.82), railRMat);
    railR.position.x = 0.6;
    g.add(railL, railR);

    const thrustMat = new THREE.MeshBasicMaterial({ color: isPolice ? 0x60a5fa : 0x22d3ee, transparent: true, opacity: 0.85 });
    const tL = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.95, 8), thrustMat);
    tL.rotation.x = Math.PI / 2;
    tL.position.set(-0.28, -0.02, 1.85);
    const tR = tL.clone(); tR.position.x = 0.28;
    g.add(tL, tR);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.04, 8, 20),
      new THREE.MeshBasicMaterial({ color: isPolice ? 0x3b82f6 : 0x22d3ee, transparent: true, opacity: 0.7 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.14;
    g.add(ring);

    return { group: g, railLMat, railRMat, tL, tR };
  }

  function buildCyberScooter() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0x831843, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.72 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.85 });

    // Hover Deck + Neon Side Strips
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 2.25), deckMat);
    deck.position.y = 0.0;
    g.add(deck);

    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.2), neonMat);
    trimL.position.set(-0.48, 0.02, 0);
    const trimR = trimL.clone(); trimR.position.x = 0.48;
    g.add(trimL, trimR);

    // Front Fairing + Stem + Handlebars (forward is -Z in world / local aligned when riding)
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.85, 0.42), bodyMat);
    fairing.position.set(0, 0.48, -0.92);
    fairing.rotation.x = 0.22;
    g.add(fairing);

    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.08), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    headlight.position.set(0, 0.62, -1.16);
    g.add(headlight);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.05, 8), deckMat);
    stem.position.set(0, 0.82, -0.82);
    stem.rotation.x = 0.2;
    g.add(stem);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.24, 8), neonMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.32, -0.74);
    g.add(bar);

    // Folded Hover Wheels (tilted horizontally like a flying hover-scooter!)
    const wheelF = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 16), wheelMat);
    wheelF.rotation.x = Math.PI / 2; wheelF.position.set(0, -0.18, -0.85);
    const wheelB = wheelF.clone(); wheelB.position.z = 0.85;
    const glowF = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 14), neonMat);
    glowF.rotation.x = Math.PI / 2; glowF.position.set(0, -0.22, -0.85);
    const glowB = glowF.clone(); glowB.position.z = 0.85;
    g.add(wheelF, wheelB, glowF, glowB);

    // Rear Boost Thruster Cone
    const thrust = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 1.25, 8),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.85 })
    );
    thrust.rotation.x = Math.PI / 2;
    thrust.position.set(0, 0.06, 1.65);
    g.add(thrust);

    return { group: g, thrust };
  }

  function buildCodeJetpack() {
    const g = new THREE.Group();
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xD97757, roughness: 0.25, metalness: 0.78 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 });
    const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });

    const flames = [];
    for (const sx of [-0.34, 0.34]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.05, 10), tankMat);
      tank.position.set(sx, 0, 0);
      g.add(tank);

      const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), capMat);
      topCap.position.set(sx, 0.52, 0);
      g.add(topCap);

      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, 0.24, 10), capMat);
      nozzle.position.set(sx, -0.62, 0);
      g.add(nozzle);

      const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.35, 8), flameMat);
      fOuter.rotation.x = Math.PI;
      fOuter.position.set(sx, -1.35, 0);
      const fInner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 8), flameInnerMat);
      fInner.rotation.x = Math.PI;
      fInner.position.set(sx, -1.15, 0);
      g.add(fOuter, fInner);
      flames.push(fOuter, fInner);
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.26), capMat);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.3), coreMat);
    g.add(bridge, core);

    return { group: g, flames };
  }

  function buildMagnetRing() {
    const g = new THREE.Group();
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72 })
    );
    ring1.rotation.x = Math.PI / 2;
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.035, 6, 22),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 })
    );
    ring2.rotation.x = Math.PI / 2.6;
    g.add(ring1, ring2);
    g.visible = false;
    return { group: g, ring1, ring2 };
  }

  /* =========================================================================
   * 3. CHARACTERS: EXACT 1:1 3D VOXEL CLAWD & POLICEMAN SAM ALTMAN
   * ========================================================================= */
  function buildClawdModel() {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const s = 0.148;
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xD97757, roughness: 0.42, metalness: 0.08 });
    const bevelMat = new THREE.MeshStandardMaterial({ color: 0xe68868, roughness: 0.34, metalness: 0.12 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.12, metalness: 0.3 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    function addBlock(colStart, colCount, rowStart, rowCount, depth = 3, mat = orangeMat) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(colCount * s, rowCount * s, depth * s), mat);
      mesh.position.set((colStart + colCount / 2 - 6) * s, (8 - (rowStart + rowCount / 2)) * s, 0);
      mesh.castShadow = true;
      bodyGroup.add(mesh);
      return mesh;
    }

    addBlock(2, 8, 0, 6, 3, orangeMat);
    addBlock(2.2, 7.6, 0, 0.25, 2.7, bevelMat);

    const armL = new THREE.Group(); armL.position.set(-4 * s, 5 * s, 0);
    const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(2 * s, 2 * s, 3 * s), orangeMat);
    armLMesh.position.x = -s; armLMesh.castShadow = true; armL.add(armLMesh); bodyGroup.add(armL);

    const armR = new THREE.Group(); armR.position.set(4 * s, 5 * s, 0);
    const armRMesh = new THREE.Mesh(new THREE.BoxGeometry(2 * s, 2 * s, 3 * s), orangeMat);
    armRMesh.position.x = s; armRMesh.castShadow = true; armR.add(armRMesh); bodyGroup.add(armR);

    for (const col of [3, 8]) {
      addBlock(col, 1, 1, 1, 3.22, eyeMat);
      const cx = (col + 0.35 - 6) * s, cy = (8 - 1.32) * s;
      const glintF = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.24 * s, 0.08 * s), glintMat);
      glintF.position.set(cx, cy, 1.63 * s);
      const glintB = glintF.clone(); glintB.position.z = -1.63 * s;
      bodyGroup.add(glintF, glintB);
    }

    const legs = [];
    for (const col of [2, 4, 7, 9]) {
      const piv = new THREE.Group();
      piv.position.set((col + 0.5 - 6) * s, 2 * s, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, 2 * s, 2.6 * s), orangeMat);
      m.position.y = -s; m.castShadow = true;
      piv.add(m); bodyGroup.add(piv); legs.push(piv);
    }

    // Attach NVMe SSD, Cyber Scooter (rotated to face +Z local = forward when clawd.rotation.y = PI), Code Jetpack & Magnet Ring
    const ssd = buildNVMeSSD(false);
    ssd.group.position.y = -0.24;
    ssd.group.visible = false;
    root.add(ssd.group);

    const scooter = buildCyberScooter();
    scooter.group.position.set(0, -0.18, 0.15);
    scooter.group.rotation.y = Math.PI; // Clawd root rotates PI during run so scooter faces -Z!
    scooter.group.visible = false;
    root.add(scooter.group);

    const jetpack = buildCodeJetpack();
    jetpack.group.position.set(0, 0.72, -0.44); // Sits on Clawd's back (facing viewer)
    jetpack.group.visible = false;
    bodyGroup.add(jetpack.group);

    const magnetRing = buildMagnetRing();
    magnetRing.group.position.y = 0.75;
    root.add(magnetRing.group);

    return { root, bodyGroup, legs, armL, armR, ssd, scooter, jetpack, magnetRing };
  }

  let samFaceMat = null;

  function buildSamPoliceman() {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const suitMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.12 });
    const lapelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.45, metalness: 0.25 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78, metalness: 0.0 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55, metalness: 0.1 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.92 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.2 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.38, 0.66), suitMat);
    torso.position.y = 1.66; torso.castShadow = true; bodyGroup.add(torso);

    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.69), shirtMat);
    shirt.position.set(0, 1.98, 0); bodyGroup.add(shirt);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.72), tieMat);
    tie.position.set(0, 1.82, 0); bodyGroup.add(tie);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.7), lapelMat);
    belt.position.y = 1.05; bodyGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.74), goldMat);
    buckle.position.y = 1.05; bodyGroup.add(buckle);

    samFaceMat = new THREE.MeshBasicMaterial({ map: createSamFallbackTexture() });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.85 });
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 1.08, 1.08),
      [hairMat, hairMat, hairMat, hairMat, samFaceMat, samFaceMat]
    );
    head.position.y = 2.9; head.castShadow = true; bodyGroup.add(head);

    new THREE.TextureLoader().load('91548.webp', (tex) => {
      samFaceMat.map = tex; samFaceMat.needsUpdate = true;
    }, undefined, () => {});

    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.36, 1.26), capMat);
    crown.position.y = 3.6; crown.castShadow = true; bodyGroup.add(crown);

    const visorF = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.56), lapelMat);
    visorF.position.set(0, 3.44, -0.74);
    const visorB = visorF.clone(); visorB.position.z = 0.74;
    bodyGroup.add(visorF, visorB);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.06, 1.28), goldMat);
    strap.position.y = 3.48; bodyGroup.add(strap);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 1.32), goldMat);
    badge.position.set(0, 3.64, 0); bodyGroup.add(badge);

    function makeLimb(w, h, d, x, y, mat = suitMat) {
      const piv = new THREE.Group();
      piv.position.set(x, y, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.y = -h / 2; m.castShadow = true;
      piv.add(m); bodyGroup.add(piv);
      return piv;
    }

    const armL = makeLimb(0.32, 1.1, 0.32, -0.78, 2.26);
    const armR = makeLimb(0.32, 1.1, 0.32, 0.78, 2.26);
    const legL = makeLimb(0.38, 1.0, 0.38, -0.32, 1.0);
    const legR = makeLimb(0.38, 1.0, 0.38, 0.32, 1.0);

    const baton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.95, 8),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    baton.rotation.x = Math.PI / 2;
    baton.position.set(0, -1.0, -0.42);
    armR.add(baton);

    const ssd = buildNVMeSSD(true);
    ssd.group.position.y = -0.22;
    ssd.group.visible = false;
    root.add(ssd.group);

    const scooter = buildCyberScooter();
    scooter.group.position.set(0, -0.18, -0.15);
    scooter.group.visible = false;
    root.add(scooter.group);

    const jetpack = buildCodeJetpack();
    jetpack.group.position.set(0, 1.75, 0.52);
    jetpack.group.visible = false;
    bodyGroup.add(jetpack.group);

    const magnetRing = buildMagnetRing();
    magnetRing.group.position.y = 1.65;
    root.add(magnetRing.group);

    return { root, bodyGroup, armL, armR, legL, legR, ssd, scooter, jetpack, magnetRing };
  }

  document.getElementById('cop-file-input').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !samFaceMat) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const tex = new THREE.Texture(img);
        tex.needsUpdate = true;
        samFaceMat.map = tex; samFaceMat.needsUpdate = true;
        if (CR.showToast) CR.showToast('CUSTOM COP FACE LOADED!', '#22d3ee', 'camera');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  const clawd = buildClawdModel();
  scene.add(clawd.root);

  const sam = buildSamPoliceman();
  scene.add(sam.root);

  const clawdShadowAO = new THREE.Mesh(sharedContactGeo, contactShadowMat);
  clawdShadowAO.rotation.x = -Math.PI / 2;
  scene.add(clawdShadowAO);

  const samShadowAO = new THREE.Mesh(sharedContactGeo, contactShadowMat);
  samShadowAO.rotation.x = -Math.PI / 2;
  scene.add(samShadowAO);

  /* =========================================================================
   * 4. ENVIRONMENT CHUNKS (CLEAR UPPER SIGHTLINE)
   * ========================================================================= */
  const chunks = [];
  const BILLBOARDS = [
    'chmod 777 /ram', 'git push --force', 'OOM KILLER',
    'DDR5 6400MHz', 'RAM REQUIRED', 'sudo rm -rf /',
    'CUDA_OUT_OF_MEM', 'while(running)'
  ];

  function createChunk(zPos, idx) {
    const grp = new THREE.Group();
    grp.position.z = zPos;

    const bed = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.4, CHUNK_LEN), bedMat);
    bed.position.y = -0.2; bed.receiveShadow = true; grp.add(bed);

    for (const lx of LANES) {
      const rL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, CHUNK_LEN), railMat);
      rL.position.set(lx - 0.88, 0.04, 0);
      const rR = rL.clone(); rR.position.x = lx + 0.88;
      grp.add(rL, rR);

      for (let tz = -CHUNK_LEN / 2 + 2; tz < CHUNK_LEN / 2; tz += 3.5) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 0.25), tieMat);
        tie.position.set(lx, 0.02, tz); tie.receiveShadow = true; grp.add(tie);
      }
    }

    const ledCols = [0x22d3ee, 0x34d399, 0xfbbf24, 0xD97757];
    for (const side of [-1, 1]) {
      for (let rz = -CHUNK_LEN / 2 + 4; rz < CHUNK_LEN / 2; rz += 10) {
        const h = 11 + ((idx + Math.abs(rz)) % 5) * 2.0;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, h, 4.6), bldgMat);
        tower.position.set(side * 9.5, h / 2 - 0.2, rz);
        grp.add(tower);

        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, h - 1.4, 0.36),
          new THREE.MeshBasicMaterial({ color: ledCols[(idx + Math.floor(Math.abs(rz))) % ledCols.length] })
        );
        strip.position.set(side * 7.65, h / 2 - 0.2, rz);
        grp.add(strip);
      }
    }

    const highArch = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.22, 0.26), highArchMat);
    highArch.position.set(0, 19.5, 0); // Raised even higher for clean Scooter/Jetpack flight skyway!
    grp.add(highArch);

    const sideSign = idx % 2 === 0 ? -1 : 1;
    const holo = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.35),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture(BILLBOARDS[idx % BILLBOARDS.length], '#090d16', '#38bdf8', '#22d3ee'),
        transparent: true, opacity: 0.92, side: THREE.DoubleSide
      })
    );
    holo.position.set(sideSign * 7.5, 4.9, 0);
    holo.rotation.y = sideSign === -1 ? Math.PI * 0.36 : -Math.PI * 0.36;
    grp.add(holo);

    scene.add(grp);
    return grp;
  }

  for (let i = 0; i < NUM_CHUNKS; i++) chunks.push(createChunk(16 - i * CHUNK_LEN, i));

  /* =========================================================================
   * 5. OBSTACLES & COLLECTIBLES SPAWNERS
   * ========================================================================= */
  const obstacles = [];
  const collectibles = [];
  const attacks = [];

  function spawnServerTrain(laneIdx, zPos, hasRamp) {
    const grp = new THREE.Group();
    const len = 15.0, halfLen = len / 2;

    const body = new THREE.Mesh(
      sharedTrainBodyGeo,
      [trainSideMat, trainSideMat, trainRoofMat, trainFrontMat, trainFrontMat, trainFrontMat]
    );
    body.position.y = TRAIN_HEIGHT / 2; body.castShadow = true; body.receiveShadow = true;
    grp.add(body);

    const guideMat = new THREE.MeshBasicMaterial({ color: hasRamp ? 0x22d3ee : 0xD97757 });
    const gL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, len + 0.04), guideMat);
    gL.position.set(-1.18, TRAIN_HEIGHT + 0.04, 0);
    const gR = gL.clone(); gR.position.x = 1.18;
    grp.add(gL, gR);

    for (const hz of [-4.2, 3.2]) {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 1.8), hvacMat);
      hvac.position.set(0, TRAIN_HEIGHT + 0.11, hz);
      grp.add(hvac);
    }

    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.1, 0.1), windMat);
    wind.position.set(0, 2.0, halfLen + 0.04);
    grp.add(wind);

    const dest = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.44),
      new THREE.MeshBasicMaterial({ map: trainSigns[Math.floor(Math.random() * trainSigns.length)] })
    );
    dest.position.set(0, 2.84, halfLen + 0.06);
    grp.add(dest);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.12), hlMat);
    hlL.position.set(-0.78, 0.85, halfLen + 0.05);
    const hlR = hlL.clone(); hlR.position.x = 0.78;
    grp.add(hlL, hlR);

    if (hasRamp) {
      const slopeLen = Math.hypot(RAMP_LEN, TRAIN_HEIGHT);
      const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.24, slopeLen), rampMat);
      rampDeck.rotation.x = Math.atan2(TRAIN_HEIGHT, RAMP_LEN);
      rampDeck.position.set(0, TRAIN_HEIGHT / 2 - 0.08, halfLen + RAMP_LEN / 2);
      rampDeck.receiveShadow = true;
      grp.add(rampDeck);

      const railRampL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, slopeLen), guideMat);
      railRampL.rotation.x = rampDeck.rotation.x;
      railRampL.position.set(-1.18, TRAIN_HEIGHT / 2 + 0.1, halfLen + RAMP_LEN / 2);
      const railRampR = railRampL.clone(); railRampR.position.x = 1.18;
      grp.add(railRampL, railRampR);
    }

    grp.position.set(LANES[laneIdx], 0, zPos);
    scene.add(grp);

    obstacles.push({
      type: 'train', mesh: grp, lane: laneIdx, z: zPos, halfLen,
      height: TRAIN_HEIGHT, hasRamp, rampLen: hasRamp ? RAMP_LEN : 0,
      movingSpeed: hasRamp ? 0 : (Math.random() < 0.3 ? 9 : 0)
    });

    if (hasRamp || Math.random() < 0.55) {
      for (let rz = -5; rz <= 5; rz += 2.5) spawnRamStick(laneIdx, zPos + rz, TRAIN_HEIGHT + 0.9);
      const rooftopRoll = Math.random();
      if (rooftopRoll < 0.14) spawnPowerup(laneIdx, zPos, 'jetpack', TRAIN_HEIGHT + 1.35);
      else if (rooftopRoll < 0.28) spawnPowerup(laneIdx, zPos, 'scooter', TRAIN_HEIGHT + 1.25);
      else if (rooftopRoll < 0.40) spawnPowerup(laneIdx, zPos, 'mystery_box', TRAIN_HEIGHT + 1.15);
      else if (rooftopRoll < 0.56) spawnGPU(laneIdx, zPos, TRAIN_HEIGHT + 1.15);
    }
  }

  function spawnPromptBarrier(laneIdx, zPos, variant) {
    const grp = new THREE.Group();
    if (variant === 'low') {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 0.22), postMat);
      pL.position.set(-1.18, 0.62, 0); pL.castShadow = true;
      const pR = pL.clone(); pR.position.x = 1.18;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 0.28), new THREE.MeshBasicMaterial({ map: promptLowTex }));
      panel.position.y = 0.68; panel.castShadow = true;
      grp.add(pL, pR, panel);
    } else {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.24), postMat);
      pL.position.set(-1.22, 1.6, 0); pL.castShadow = true;
      const pR = pL.clone(); pR.position.x = 1.22;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.3, 0.34), new THREE.MeshBasicMaterial({ map: promptHighTex }));
      beam.position.y = 2.2; beam.castShadow = true;
      grp.add(pL, pR, beam);
    }

    grp.position.set(LANES[laneIdx], 0, zPos);
    scene.add(grp);
    obstacles.push({
      type: 'prompt_' + variant, mesh: grp, lane: laneIdx, z: zPos,
      halfLen: 0.45, height: variant === 'low' ? 1.2 : 3.2
    });
  }

  function spawnBug(laneIdx, zPos) {
    const grp = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 1.25), bugShellMat);
    shell.position.y = 0.62; shell.castShadow = true; grp.add(shell);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.76, 1.28), bugStripeMat);
    stripe.position.y = 0.62; grp.add(stripe);

    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.2), bugEyeMat);
    eL.position.set(-0.35, 0.74, 0.62);
    const eR = eL.clone(); eR.position.x = 0.35; grp.add(eL, eR);

    for (const sx of [-0.82, 0.82]) {
      for (const sz of [-0.38, 0, 0.38]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), bugEyeMat);
        l.position.set(sx, 0.32, sz); grp.add(l);
      }
    }
    const ao = new THREE.Mesh(sharedContactGeo, contactShadowMat);
    ao.rotation.x = -Math.PI / 2; ao.position.y = 0.04; ao.scale.set(0.95, 0.95, 1);
    grp.add(ao);

    grp.position.set(LANES[laneIdx], 0, zPos);
    scene.add(grp);
    obstacles.push({
      type: 'bug', mesh: grp, lane: laneIdx, z: zPos,
      halfLen: 0.75, height: 1.05, phase: Math.random() * Math.PI * 2
    });
  }

  function spawnCyberAttack(laneIdx) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 68),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(LANES[laneIdx], 0.08, -28);
    scene.add(strip);

    const bolt = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 4.6), new THREE.MeshBasicMaterial({ color: 0xff1e56 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 6, 8), new THREE.MeshBasicMaterial({ color: 0xfda4af }));
    bolt.add(core, ring);
    bolt.position.set(LANES[laneIdx], 0.95, -98);
    bolt.visible = false;
    scene.add(bolt);

    CR.AudioEngine.attackWarn();
    attacks.push({ lane: laneIdx, strip, bolt, telegraph: 1.05, fired: false, z: -98 });
  }

  function spawnRamStick(laneIdx, zPos, yPos = 0.95, isSky = false) {
    const grp = new THREE.Group();
    const pcb = new THREE.Mesh(sharedRamPcbGeo, ramPcbMat); grp.add(pcb);
    const pins = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.1, 0.16), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    pins.position.y = -0.22; grp.add(pins);
    const rgb = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.16), new THREE.MeshBasicMaterial({ color: isSky ? 0xf472b6 : 0x22d3ee }));
    rgb.position.y = 0.22; grp.add(rgb);
    grp.position.set(LANES[laneIdx], yPos, zPos);
    scene.add(grp);
    collectibles.push({ type: 'ram', mesh: grp, lane: laneIdx, z: zPos, y: yPos, isSky });
  }

  function spawnGPU(laneIdx, zPos, yPos = 1.2, isSky = false) {
    const grp = new THREE.Group();
    const shroud = new THREE.Mesh(sharedGpuShroudGeo, gpuShroudMat); grp.add(shroud);
    for (const fx of [-0.45, 0, 0.45]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 10), gpuFanMat);
      f.rotation.x = Math.PI / 2; f.position.x = fx; grp.add(f);
    }
    grp.position.set(LANES[laneIdx], yPos, zPos);
    scene.add(grp);
    collectibles.push({ type: 'gpu', mesh: grp, lane: laneIdx, z: zPos, y: yPos, isSky });
  }

  function spawnPowerup(laneIdx, zPos, kind, yPos = 1.3, isSky = false) {
    const grp = new THREE.Group();

    if (kind === 'magnet') {
      const u = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.15, 8, 16, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, roughness: 0.25, metalness: 0.8 })
      );
      u.rotation.z = Math.PI;
      const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
      tipL.position.set(-0.48, 0.14, 0);
      const tipR = tipL.clone(); tipR.position.x = 0.48;
      grp.add(u, tipL, tipR);
    } else if (kind === 'scooter') {
      const mini = buildCyberScooter();
      mini.group.scale.setScalar(0.55);
      mini.group.rotation.y = Math.PI * 0.25;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.04, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.65 })
      );
      halo.rotation.x = Math.PI / 2; halo.position.y = -0.25;
      grp.add(mini.group, halo);
    } else if (kind === 'jetpack') {
      const mini = buildCodeJetpack();
      mini.group.scale.setScalar(0.75);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.04, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xD97757, transparent: true, opacity: 0.72 })
      );
      halo.rotation.x = Math.PI / 2; halo.position.y = -0.4;
      grp.add(mini.group, halo);
    } else if (kind === 'mystery_box') {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), mysteryBoxMat);
      cube.castShadow = true;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.82, 0.045, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      ring.rotation.x = Math.PI / 3;
      grp.add(cube, ring);
    } else if (kind === 'booster') {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65, 0),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.85 })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.78, 0.05, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xD97757 })
      );
      ring.rotation.x = Math.PI / 2;
      grp.add(star, ring);
    } else if (kind === 'ssd_pickup') {
      const mini = buildNVMeSSD(false);
      mini.group.scale.setScalar(0.45);
      mini.group.rotation.z = 0.25;
      grp.add(mini.group);
    } else {
      // overclock (2x)
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xfbbf24, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.7 })
      );
      grp.add(m);
    }

    grp.position.set(LANES[laneIdx], yPos, zPos);
    scene.add(grp);
    collectibles.push({ type: kind, mesh: grp, lane: laneIdx, z: zPos, y: yPos, isSky });
  }

  Object.assign(CR, {
    LANES, TRAIN_HEIGHT, RAMP_LEN, CHUNK_LEN, NUM_CHUNKS,
    clawd, sam, clawdShadowAO, samShadowAO,
    chunks, obstacles, collectibles, attacks,
    spawnServerTrain, spawnPromptBarrier, spawnBug, spawnCyberAttack,
    spawnRamStick, spawnGPU, spawnPowerup
  });
})();
