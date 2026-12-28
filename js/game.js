(() => {
  'use strict';
  const CR = (window.CR = window.CR || {});
  const {
    ICONS, setIcon, AudioEngine,
    save, persistSave,
    scene, camera, renderer, sunLight, skyDome, skyUniforms,
    createRenderTargets, renderSceneWithPost, getScale,
    pPool, particleMesh, spawnParticle, spawnBurst, updateParticlePool,
    updateCloudWisps, applyGfxSettings, syncGfxDrawerUI,
    LANES, TRAIN_HEIGHT, CHUNK_LEN, NUM_CHUNKS,
    clawd, sam, clawdShadowAO, samShadowAO,
    chunks, obstacles, collectibles, attacks,
    spawnServerTrain, spawnPromptBarrier, spawnBug, spawnCyberAttack,
    spawnRamStick, spawnGPU, spawnPowerup
  } = CR;

  /* =========================================================================
   * 1. GAME STATE
   * ========================================================================= */
  const state = {
    screen: 'start',
    playMode: 'escape',
    speed: 25, baseSpeed: 25, maxSpeed: 56,
    score: 0, runRam: 0, ramCombo: 0, ramComboTimer: 0, reviveCount: 0,

    // Player Kinematics
    lane: 1, prevLane: 1, x: 0, y: 0, vy: 0,
    onGround: true, coyoteTimer: 0, jumpBuffer: 0, rollBuffer: 0,
    laneQueue: [], rollTimer: 0, invulnTimer: 0, runCycle: 0,

    // Flight (Cyber Scooter = 5.5s @ y=9.2, Code Jetpack = 12.5s @ y=13.8)
    flightType: null,
    flightTimer: 0,
    flightMax: 1,
    flightTargetY: 0,
    skyNextZ: -24,
    skyPatternIdx: 0,

    // Escape Mode Chaser (Sam)
    samZ: 5.5, samTargetZ: 10.5, samCloseTimer: 0,

    // Policeman Mode Chase (AI Clawd)
    clawdDist: 22, clawdLane: 1, clawdX: 0, clawdY: 0,
    overdrive: 35, arrests: 0, arrestFreezeTimer: 0, clawdTossTimer: 4.5,

    // Powerups & Multipliers
    bubbleTimer: 2.5, bubbleText: 'GIVE ME YOUR RAM!',
    ssdTimer: 0, ssdCooldown: 0,
    magnetTimer: 0, overclockTimer: 0,
    boosterStacks: 0, // 0..3 (+5x each, up to +15x per run!)

    // Spawners & FX
    nextSpawnZ: -35, attackTimer: 7, shakeTimer: 0,
    wavesSincePowerup: 0, flightSpawnCd: 10, scooterCd: 12, jetpackCd: 30,
    lightningFlash: 0, lightningTimer: 4.5,
    prevScreenBeforeModal: 'start'
  };

  /* =========================================================================
   * 2. DETERMINISTIC SURFACE SOLVER (SUBWAY SURFERS TRAIN & RAMP PHYSICS)
   * ========================================================================= */
  function getSurfaceHeightAt(xPos, zPos, currentY) {
    let bestY = 0;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (o.type !== 'train') continue;
      if (Math.abs(LANES[o.lane] - xPos) > 1.42) continue;

      const frontZ = o.z + o.halfLen;
      const backZ = o.z - o.halfLen;

      if (o.hasRamp && zPos >= frontZ - 0.4 && zPos <= frontZ + o.rampLen + 0.4) {
        const prog = Math.max(0, Math.min(1, (frontZ + o.rampLen - zPos) / o.rampLen));
        const rampY = prog * o.height;
        if (currentY >= rampY - 1.25 && rampY > bestY) bestY = rampY;
      }

      if (zPos >= backZ - 0.45 && zPos <= frontZ + 0.45) {
        if (currentY >= o.height - 0.72 && o.height > bestY) bestY = o.height;
      }
    }
    return bestY;
  }

  /* =========================================================================
   * 3. TOASTS, SPEECH BUBBLES, LOOT BANNER & HUD
   * ========================================================================= */
  const worldBubbleEl = document.getElementById('world-bubble');
  const clawdMarkerEl = document.getElementById('clawd-marker');
  const toastEl = document.getElementById('toast');
  const lootBannerEl = document.getElementById('loot-banner');
  let toastTimeout = null;
  let lootTimeout = null;

  function showToast(msg, color = '#22d3ee', iconKey = null) {
    toastEl.innerHTML = '';
    if (iconKey && ICONS[iconKey]) {
      const s = document.createElement('span');
      s.className = 'ico';
      s.innerHTML = ICONS[iconKey](22);
      toastEl.appendChild(s);
    }
    const t = document.createElement('span');
    t.textContent = msg;
    toastEl.appendChild(t);
    toastEl.style.color = color;
    toastEl.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toastEl.classList.remove('show'), 1450);
  }
  CR.showToast = showToast;

  function showLootBanner(title, sub, iconKey, color = '#fbbf24') {
    setIcon(document.getElementById('loot-banner-ico'), iconKey, 24);
    document.getElementById('loot-banner-sub').textContent = sub;
    const titleEl = document.getElementById('loot-banner-title');
    titleEl.textContent = title;
    titleEl.style.color = color;
    lootBannerEl.style.borderColor = color;
    lootBannerEl.classList.add('show');
    clearTimeout(lootTimeout);
    lootTimeout = setTimeout(() => lootBannerEl.classList.remove('show'), 2200);
  }

  function triggerBubble(text, speakText = null) {
    state.bubbleText = text;
    state.bubbleTimer = 2.4;
    worldBubbleEl.textContent = text;
    if (speakText) AudioEngine.speak(speakText);
  }

  function getScoreMultiplier() {
    const base = 1 + state.boosterStacks * 5;
    const oc = state.overclockTimer > 0 ? 2 : 1;
    const pol = state.playMode === 'police' ? (1 + state.arrests) : 1;
    return base * oc * pol;
  }

  function selectPlayMode(mode) {
    state.playMode = mode;
    document.getElementById('card-escape').className = 'mode-card' + (mode === 'escape' ? ' selected-escape' : '');
    document.getElementById('card-police').className = 'mode-card' + (mode === 'police' ? ' selected-police' : '');
    const playBtn = document.getElementById('btn-play');
    const playIco = document.getElementById('btn-play-ico');
    const playTxt = document.getElementById('btn-play-txt');
    if (mode === 'escape') {
      setIcon(playIco, 'play', 14);
      playTxt.textContent = 'START ESCAPE';
      playBtn.className = 'btn';
    } else {
      setIcon(playIco, 'policeCap', 18);
      playTxt.textContent = 'START RAM PATROL';
      playBtn.className = 'btn blue';
    }
  }

  document.getElementById('card-escape').addEventListener('click', () => selectPlayMode('escape'));
  document.getElementById('card-police').addEventListener('click', () => selectPlayMode('police'));

  function updateHUD() {
    const mult = getScoreMultiplier();
    document.getElementById('hud-score').textContent = String(Math.floor(state.score)).padStart(6, '0');
    document.getElementById('hud-mult').textContent = `x${mult}`;
    document.getElementById('hud-ram').textContent = state.runRam;
    document.getElementById('hud-gpu').textContent = save.gpus;
    const best = state.playMode === 'escape' ? save.highScoreEscape : save.highScorePolice;
    document.getElementById('hud-best').textContent = Math.floor(Math.max(best, state.score));
    document.getElementById('hud-speed').textContent = `${(state.speed / state.baseSpeed).toFixed(1)}x`;

    const polHud = document.getElementById('police-hud');
    polHud.classList.toggle('active', state.playMode === 'police' && state.screen === 'playing');
    if (state.playMode === 'police') {
      document.getElementById('hud-dist').textContent = `${state.clawdDist.toFixed(1)}m`;
      document.getElementById('hud-overdrive-fill').style.width = `${Math.min(100, state.overdrive)}%`;
      document.getElementById('hud-arrests').textContent = state.arrests;
    }

    // Score Booster Quick-Activate Button
    const bBtn = document.getElementById('booster-btn');
    const canBoost = state.screen === 'playing' && save.boosters > 0 && state.boosterStacks < 3;
    bBtn.classList.toggle('visible', canBoost);
    document.getElementById('hud-booster-count').textContent = save.boosters;
    document.getElementById('booster-btn-sub').textContent = `KEY B (${state.boosterStacks}/3)`;

    // Right Action Button (NVMe SSD or Overdrive)
    const actBtn = document.getElementById('action-btn');
    const actIco = document.getElementById('action-icon');
    if (state.playMode === 'escape') {
      if (actIco.dataset.cur !== 'ssd') { setIcon(actIco, 'ssd', 22); actIco.dataset.cur = 'ssd'; }
      document.getElementById('action-title').textContent = 'NVMe SSD';
      document.getElementById('hud-ssd-count').textContent = save.ssds;
      actBtn.classList.toggle('cooldown', state.flightTimer > 0 || state.ssdCooldown > 0 || state.ssdTimer > 0 || save.ssds <= 0);
    } else {
      if (actIco.dataset.cur !== 'siren') { setIcon(actIco, 'siren', 22); actIco.dataset.cur = 'siren'; }
      document.getElementById('action-title').textContent = 'OVERDRIVE';
      document.getElementById('hud-ssd-count').textContent = `${Math.floor(state.overdrive)}%`;
      actBtn.classList.toggle('cooldown', state.flightTimer > 0 || state.ssdTimer > 0 || state.overdrive < 50);
    }

    // Powerup Bars
    const setBar = (id, timer, max) => {
      const el = document.getElementById('bar-' + id);
      el.classList.toggle('active', timer > 0);
      if (timer > 0) {
        document.getElementById('txt-' + id).textContent = `${Math.ceil(timer)}s`;
        document.getElementById('fill-' + id).style.width = `${Math.max(0, (timer / max) * 100)}%`;
      }
    };

    if (state.flightTimer > 0) {
      const isJet = state.flightType === 'jetpack';
      const fIco = document.getElementById('ico-flight-bar');
      const key = isJet ? 'jetpack' : 'scooter';
      if (fIco.dataset.cur !== key) { setIcon(fIco, key, 13); fIco.dataset.cur = key; }
      document.getElementById('lbl-flight').textContent = isJet ? 'JETPACK' : 'SCOOTER';
      const col = isJet ? '#D97757' : '#f472b6';
      document.getElementById('lbl-flight-wrap').style.color = col;
      document.getElementById('fill-flight').style.background = col;
    }
    setBar('flight', state.flightTimer, state.flightMax);

    const ssdBarIco = document.getElementById('ico-ssd-bar');
    const ssdBarKey = state.playMode === 'police' ? 'siren' : 'ssd';
    if (ssdBarIco.dataset.cur !== ssdBarKey) { setIcon(ssdBarIco, ssdBarKey, 13); ssdBarIco.dataset.cur = ssdBarKey; }
    document.getElementById('lbl-ssd').textContent = state.playMode === 'police' ? 'SSD PURSUIT' : 'NVMe SSD';

    setBar('ssd', state.ssdTimer, state.playMode === 'police' ? 8 : 20);
    setBar('magnet', state.magnetTimer, 12);
    setBar('overclock', state.overclockTimer, 15);
  }

  function showOnlyOverlay(id) {
    ['overlay-start', 'overlay-pause', 'overlay-shop', 'overlay-gameover', 'overlay-gfx', 'overlay-audio'].forEach(oid => {
      document.getElementById(oid).classList.toggle('hidden', oid !== id);
    });
  }

  /* =========================================================================
   * 4. FLIGHT SYSTEM (SCOOTER 5.5s & JETPACK 12.5s) + NATURAL SKY RAM SPAWNER
   * ========================================================================= */
  function spawnSkyRamWave() {
    const z = state.skyNextZ;
    const alt = state.flightTargetY + 0.45;
    const pat = state.skyPatternIdx++ % 4;

    if (pat === 0) {
      // Classic Subway Surfers 7-stick aerial lane ribbon
      const l = Math.floor(Math.random() * 3);
      for (let k = 0; k < 7; k++) {
        spawnRamStick(l, z - k * 2.5, alt + Math.sin(k * 0.5) * 0.35, true);
      }
      if (Math.random() < 0.22) spawnGPU((l + 1) % 3, z - 8, alt + 0.5, true);
      state.skyNextZ -= 21;
    } else if (pat === 1) {
      // Smooth S-Curve Sky Slalom across all 3 lanes
      const seq = [0, 0, 1, 1, 2, 2, 1, 1];
      for (let k = 0; k < seq.length; k++) {
        spawnRamStick(seq[k], z - k * 2.5, alt + Math.cos(k * 0.6) * 0.3, true);
      }
      if (Math.random() < 0.24) spawnPowerup(1, z - 10, 'mystery_box', alt + 0.4, true);
      state.skyNextZ -= 23;
    } else if (pat === 2) {
      // 3-Lane Sky Chevron / V-Formation (massive haul with GC Magnet!)
      for (let k = 0; k < 5; k++) {
        spawnRamStick(1, z - k * 2.6, alt + 0.2, true);
        if (k >= 1 && k <= 3) {
          spawnRamStick(0, z - k * 2.6 - 1.3, alt, true);
          spawnRamStick(2, z - k * 2.6 - 1.3, alt, true);
        }
      }
      if (Math.random() < 0.16) spawnPowerup(1, z - 15, 'magnet', alt + 0.3, true);
      state.skyNextZ -= 22;
    } else {
      // Twin-Lane Sky Highway + Bonus Mystery Box / GPU
      const open = Math.floor(Math.random() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === open) continue;
        for (let k = 0; k < 5; k++) spawnRamStick(l, z - k * 2.7, alt, true);
      }
      const r = Math.random();
      if (r < 0.35) spawnGPU(open, z - 6, alt + 0.35, true);
      else if (r < 0.65) spawnPowerup(open, z - 6, 'mystery_box', alt + 0.35, true);
      state.skyNextZ -= 19;
    }
  }

  function startFlight(kind) {
    const isJet = kind === 'jetpack';
    state.flightType = kind;
    state.flightMax = isJet ? 12.5 : 5.5;
    state.flightTimer = state.flightMax;
    state.flightTargetY = isJet ? 13.8 : 9.2;
    state.onGround = false;
    state.vy = 0;
    state.rollTimer = 0;

    // Hide SSD while riding Scooter/Jetpack (keeps SSD timer paused cleanly)
    clawd.ssd.group.visible = false;
    sam.ssd.group.visible = false;

    const actor = state.playMode === 'escape' ? clawd : sam;
    actor.scooter.group.visible = !isJet;
    actor.jetpack.group.visible = isJet;

    // Clear old sky collectibles if upgrading Scooter -> Jetpack at different altitude
    for (let i = collectibles.length - 1; i >= 0; i--) {
      if (collectibles[i].isSky) { scene.remove(collectibles[i].mesh); collectibles.splice(i, 1); }
    }

    // Immediately populate rich Sky RAM ahead so the sky lights up right away!
    state.skyNextZ = -22;
    while (state.skyNextZ > -135) spawnSkyRamWave();

    if (isJet) {
      AudioEngine.jetpackOn();
      spawnBurst(state.x, state.y + 1, 0, 0xD97757, 24);
      spawnBurst(state.x, state.y + 1, 0, 0xfbbf24, 16);
      showToast('CODE JETPACK! 12.5s SKY FLIGHT', '#D97757', 'jetpack');
    } else {
      AudioEngine.scooterOn();
      spawnBurst(state.x, state.y + 1, 0, 0xf472b6, 20);
      spawnBurst(state.x, state.y + 1, 0, 0x22d3ee, 14);
      showToast('CYBER SCOOTER! 5.5s FLIGHT', '#f472b6', 'scooter');
    }
    updateHUD();
  }

  function endFlight() {
    state.flightType = null;
    state.flightTimer = 0;
    state.invulnTimer = Math.max(state.invulnTimer, 2.2); // Safe landing shield!
    clawd.scooter.group.visible = false;
    clawd.jetpack.group.visible = false;
    sam.scooter.group.visible = false;
    sam.jetpack.group.visible = false;

    // Restore SSD visual if SSD was active before flight
    if (state.ssdTimer > 0) {
      if (state.playMode === 'escape') clawd.ssd.group.visible = true;
      else sam.ssd.group.visible = true;
    }
    state.flightSpawnCd = Math.max(state.flightSpawnCd, 15);
    showToast('LANDING SHIELD ACTIVE', '#22d3ee', 'shield');
  }

  /* =========================================================================
   * 5. MYSTERY BOX LOOT SYSTEM & SCORE BOOSTER ACTIVATION
   * ========================================================================= */
  function openMysteryBox(inShop = false) {
    AudioEngine.mysteryBox();
    const r = Math.random();
    let title = '', iconKey = 'ram', color = '#34d399';

    if (r < 0.28) {
      if (inShop) save.bankRam += 150; else state.runRam += 150;
      title = '+150 DDR5 RAM'; iconKey = 'ram'; color = '#34d399';
    } else if (r < 0.48) {
      if (inShop) save.bankRam += 350; else state.runRam += 350;
      title = '+350 DDR5 RAM!'; iconKey = 'ram'; color = '#34d399';
    } else if (r < 0.64) {
      save.ssds += 2;
      title = '+2 NVMe SSDs!'; iconKey = 'ssd'; color = '#22d3ee';
    } else if (r < 0.80) {
      save.boosters += 1;
      title = '+1 SCORE BOOSTER (+5x)!'; iconKey = 'booster'; color = '#fbbf24';
    } else if (r < 0.92) {
      save.gpus += 1;
      title = '+1 H100 GPU KEY!'; iconKey = 'gpu'; color = '#fbbf24';
    } else if (r < 0.97) {
      if (inShop) save.bankRam += 750; else state.runRam += 750;
      title = 'JACKPOT! +750 RAM!'; iconKey = 'trophy'; color = '#fbbf24';
    } else {
      save.gpus += 2;
      title = 'MEGA JACKPOT! +2 GPUs!'; iconKey = 'gpu'; color = '#c084fc';
    }

    persistSave();

    if (inShop) {
      const box = document.getElementById('shop-loot-reveal');
      setIcon(document.getElementById('shop-loot-ico'), iconKey, 18);
      const txt = document.getElementById('shop-loot-txt');
      txt.textContent = `OPENED: ${title}`;
      txt.style.color = color;
      box.style.borderColor = color;
      box.classList.add('show');
    } else {
      spawnBurst(state.x, state.y + 1.1, 0, 0xfbbf24, 18);
      spawnBurst(state.x, state.y + 1.1, 0, 0xc084fc, 14);
      showLootBanner(title, 'MYSTERY BOX UNLOCKED', iconKey, color);
    }
    updateHUD();
  }

  function activateScoreBooster() {
    if (state.screen !== 'playing') return;
    if (state.boosterStacks >= 3) { showToast('MAX +15x BOOSTER ACTIVE!', '#fbbf24', 'booster'); return; }
    if (save.boosters <= 0) { showToast('NO SCORE BOOSTERS LEFT!', '#f43f5e', 'booster'); return; }
    save.boosters--;
    state.boosterStacks++;
    persistSave();
    AudioEngine.boosterOn();
    spawnBurst(state.x, state.y + 1.0, 0, 0xfbbf24, 18);
    showToast(`SCORE BOOSTER! +${state.boosterStacks * 5}x MULTIPLIER`, '#fbbf24', 'booster');
    updateHUD();
  }

  /* =========================================================================
   * 6. CORE GAMEPLAY ACTIONS & TRACK WAVE SPAWNER
   * ========================================================================= */
  function clearWorld() {
    for (const o of obstacles) scene.remove(o.mesh);
    obstacles.length = 0;
    for (const c of collectibles) scene.remove(c.mesh);
    collectibles.length = 0;
    for (const a of attacks) { scene.remove(a.strip); scene.remove(a.bolt); }
    attacks.length = 0;
    pPool.count = 0;
    particleMesh.count = 0;
  }

  function startRun() {
    AudioEngine.ensure();
    AudioEngine.stopBgmPreview();
    AudioEngine.startRunMusic();
    clearWorld();

    state.screen = 'playing';
    state.speed = state.baseSpeed;
    state.score = 0; state.runRam = 0; state.ramCombo = 0; state.reviveCount = 0;
    state.lane = 1; state.prevLane = 1; state.x = 0; state.y = 0; state.vy = 0;
    state.onGround = true; state.coyoteTimer = 0; state.jumpBuffer = 0; state.rollBuffer = 0;
    state.laneQueue.length = 0; state.rollTimer = 0; state.invulnTimer = 0;

    state.flightType = null; state.flightTimer = 0; state.flightMax = 1; state.flightTargetY = 0;
    state.skyNextZ = -24; state.skyPatternIdx = 0;

    state.samZ = 4.2; state.samTargetZ = 10.5; state.samCloseTimer = 0;
    state.clawdDist = 22; state.clawdLane = 1; state.clawdX = 0; state.clawdY = 0;
    state.overdrive = 40; state.arrests = 0; state.arrestFreezeTimer = 0; state.clawdTossTimer = 4.5;

    state.ssdTimer = 0; state.ssdCooldown = 0;
    state.magnetTimer = 0; state.overclockTimer = 0;
    state.boosterStacks = 0;
    state.nextSpawnZ = -34; state.attackTimer = 8;
    state.wavesSincePowerup = 0;
    state.flightSpawnCd = 10;
    state.scooterCd = 12;
    state.jetpackCd = 30;

    clawd.ssd.group.visible = false; sam.ssd.group.visible = false;
    clawd.scooter.group.visible = false; sam.scooter.group.visible = false;
    clawd.jetpack.group.visible = false; sam.jetpack.group.visible = false;
    clawd.magnetRing.group.visible = false; sam.magnetRing.group.visible = false;
    clawd.root.visible = true; sam.root.visible = true;

    lootBannerEl.classList.remove('show');
    showOnlyOverlay(null);
    if (state.playMode === 'escape') triggerBubble('GIVE ME YOUR RAM!', 'Give me your RAM!');
    else triggerBubble('MY RAM!!', 'Give me your RAM!');

    for (let i = 0; i < 6; i++) spawnWave();
    updateHUD();
  }

  function activateAction() {
    if (state.screen !== 'playing' || state.flightTimer > 0) return;
    if (state.playMode === 'escape') {
      if (state.ssdTimer > 0 || state.ssdCooldown > 0) return;
      if (save.ssds <= 0) { showToast('NO SSDs LEFT! BUY IN SHOP', '#f43f5e', 'ssd'); return; }
      save.ssds--; persistSave();
      state.ssdTimer = 20;
      clawd.ssd.group.visible = true;
      AudioEngine.ssdOn();
      spawnBurst(state.x, state.y + 0.5, 0, 0x22d3ee, 18);
      showToast('NVMe SSD HOVERBOARD ACTIVE!', '#22d3ee', 'ssd');
    } else {
      if (state.ssdTimer > 0) return;
      if (state.overdrive < 50) { showToast('NEED 50% OVERDRIVE!', '#fbbf24', 'siren'); return; }
      state.overdrive = Math.max(0, state.overdrive - 50);
      state.ssdTimer = 8;
      sam.ssd.group.visible = true;
      AudioEngine.siren(); AudioEngine.ssdOn();
      spawnBurst(state.x, state.y + 0.5, 0, 0x3b82f6, 20);
      showToast('OVERDRIVE SSD PURSUIT!', '#3b82f6', 'siren');
    }
    updateHUD();
  }

  function triggerEMPShield() {
    state.ssdTimer = 0; state.ssdCooldown = 2.5; state.invulnTimer = 1.6; state.shakeTimer = 0.32;
    clawd.ssd.group.visible = false; sam.ssd.group.visible = false;
    AudioEngine.emp();
    spawnBurst(state.x, state.y + 1, 0, 0x22d3ee, 28);
    showToast('SSD EMP SHIELD SAVED YOU!', '#22d3ee', 'shield');

    for (let i = obstacles.length - 1; i >= 0; i--) {
      if (obstacles[i].z > -36 && obstacles[i].z < 12) { scene.remove(obstacles[i].mesh); obstacles.splice(i, 1); }
    }
    for (let i = attacks.length - 1; i >= 0; i--) {
      scene.remove(attacks[i].strip); scene.remove(attacks[i].bolt); attacks.splice(i, 1);
    }
  }

  function handleSideStumble() {
    if (state.invulnTimer > 0 || state.flightTimer > 0) return;
    if (state.ssdTimer > 0) { triggerEMPShield(); return; }
    AudioEngine.stumble(); state.shakeTimer = 0.24; state.lane = state.prevLane;

    if (state.playMode === 'escape') {
      if (state.samCloseTimer > 0) triggerGameOver('Sam caught you after a second stumble!');
      else {
        state.samCloseTimer = 5.5; state.samTargetZ = 3.2; state.invulnTimer = 0.75;
        triggerBubble('GIVE ME YOUR RAM!', 'Give me your RAM!');
        showToast('SIDE STUMBLE! SAM IS RIGHT BEHIND!', '#fbbf24', 'siren');
      }
    } else {
      state.clawdDist += 8.5; state.invulnTimer = 0.75;
      triggerBubble('NICE TRY SAM!', null);
      showToast('STUMBLE! CLAWD GAINED GROUND!', '#fbbf24', 'clawd');
    }
  }

  function handleFrontCrash() {
    if (state.invulnTimer > 0 || state.flightTimer > 0) return;
    if (state.ssdTimer > 0) { triggerEMPShield(); return; }
    if (state.playMode === 'escape') triggerGameOver('"Give me your RAM!" -- Officer Sam Altman');
    else triggerGameOver('You crashed and Clawd escaped with the RAM!');
  }

  function triggerArrest() {
    state.arrests++; state.runRam += 250; save.gpus += 1; persistSave();
    state.score += 1500 * state.arrests; state.arrestFreezeTimer = 1.1; state.shakeTimer = 0.3;
    AudioEngine.arrest(); AudioEngine.speak('Got your RAM!');
    spawnBurst(state.x, state.y + 1.2, -1.5, 0xD97757, 26);
    spawnBurst(state.x, state.y + 1.2, -1.5, 0x22d3ee, 18);
    showToast(`RAM SEIZED! +250 RAM +1 GPU (x${state.arrests + 1})`, '#fbbf24', 'cuffs');
    state.clawdDist = 26;
    state.speed = Math.min(state.maxSpeed, state.speed + 3.5);
    updateHUD();
  }

  function triggerGameOver(reason) {
    state.screen = 'gameover';
    AudioEngine.pauseMusic();
    AudioEngine.caught();
    save.bankRam += state.runRam;
    if (state.playMode === 'escape') { if (state.score > save.highScoreEscape) save.highScoreEscape = Math.floor(state.score); }
    else { if (state.score > save.highScorePolice) save.highScorePolice = Math.floor(state.score); }
    persistSave();

    const gpuCost = Math.pow(2, state.reviveCount);
    document.getElementById('go-title').textContent = state.playMode === 'escape' ? 'CAUGHT! SAM TOOK YOUR RAM!' : 'CLAWD ESCAPED!';
    document.getElementById('go-reason').textContent = reason;
    document.getElementById('go-score').textContent = Math.floor(state.score);
    document.getElementById('go-best').textContent = state.playMode === 'escape' ? save.highScoreEscape : save.highScorePolice;
    document.getElementById('go-stat3-lbl').textContent = state.playMode === 'escape' ? 'RAM COLLECTED' : 'ARRESTS MADE';
    document.getElementById('go-ram').textContent = state.playMode === 'escape' ? state.runRam : state.arrests;
    document.getElementById('go-gpu').textContent = save.gpus;

    const revBtn = document.getElementById('btn-revive');
    const revIco = document.getElementById('btn-revive-ico');
    const revTxt = document.getElementById('btn-revive-txt');
    if (state.playMode === 'escape') { setIcon(revIco, 'gpu', 16); revTxt.textContent = `REVIVE WITH GPU (${gpuCost})`; }
    else { setIcon(revIco, 'drone', 17); revTxt.textContent = `DRONE REINFORCEMENTS (${gpuCost} GPU)`; }
    revBtn.disabled = save.gpus < gpuCost;
    revBtn.style.opacity = save.gpus < gpuCost ? '0.45' : '1';

    showOnlyOverlay('overlay-gameover');
    updateHUD();
  }

  function reviveWithGPU() {
    const gpuCost = Math.pow(2, state.reviveCount);
    if (save.gpus < gpuCost) return;
    save.gpus -= gpuCost; state.reviveCount++; persistSave();

    state.screen = 'playing'; state.invulnTimer = 2.2;
    state.samCloseTimer = 0; state.samTargetZ = 10.5; state.samZ = 9.0;
    state.clawdDist = 20; state.y = 0; state.vy = 0; state.onGround = true;

    for (let i = obstacles.length - 1; i >= 0; i--) {
      if (obstacles[i].z > -50 && obstacles[i].z < 12) { scene.remove(obstacles[i].mesh); obstacles.splice(i, 1); }
    }
    for (let i = attacks.length - 1; i >= 0; i--) {
      scene.remove(attacks[i].strip); scene.remove(attacks[i].bolt); attacks.splice(i, 1);
    }
    AudioEngine.gpu();
    spawnBurst(state.x, 1.2, 0, 0xfbbf24, 24);
    showOnlyOverlay(null);
    showToast('BACK IN ACTION!', '#fbbf24', 'gpu');
    updateHUD();
  }

  function canSpawnFlight(kind) {
    if (state.flightTimer > 0 || state.flightSpawnCd > 0) return false;
    return kind === 'jetpack' ? (state.jetpackCd <= 0) : (state.scooterCd <= 0);
  }

  function markFlightSpawned(kind) {
    if (kind === 'jetpack') {
      state.flightSpawnCd = 26;
      state.jetpackCd = 68; // Rare!
    } else {
      state.flightSpawnCd = 18;
      state.scooterCd = 28; // Uncommon!
    }
  }

  CR.trySpawnRooftopBonus = (laneIdx, zPos, trainH) => {
    const roll = Math.random();
    if (roll < 0.035 && canSpawnFlight('jetpack')) {
      markFlightSpawned('jetpack');
      spawnPowerup(laneIdx, zPos, 'jetpack', trainH + 1.35);
    } else if (roll < 0.115 && canSpawnFlight('scooter')) {
      markFlightSpawned('scooter');
      spawnPowerup(laneIdx, zPos, 'scooter', trainH + 1.25);
    } else if (roll < 0.19) {
      spawnPowerup(laneIdx, zPos, 'mystery_box', trainH + 1.15);
    } else if (roll < 0.30) {
      spawnGPU(laneIdx, zPos, trainH + 1.15);
    }
  };

  function pickTrackPowerupKind() {
    const flightRoll = Math.random();
    if (flightRoll < 0.055 && canSpawnFlight('jetpack')) {
      markFlightSpawned('jetpack');
      return 'jetpack';
    }
    if (flightRoll < 0.17 && canSpawnFlight('scooter')) {
      markFlightSpawned('scooter');
      return 'scooter';
    }
    const r = Math.random();
    if (r < 0.30) return 'magnet';
    if (r < 0.54) return 'overclock';
    if (r < 0.72) return 'mystery_box';
    if (r < 0.86) return 'booster';
    return 'ssd_pickup';
  }

  function spawnWave() {
    const z = state.nextSpawnZ;
    const safeLane = Math.floor(Math.random() * 3);
    const r = Math.random();
    state.wavesSincePowerup++;

    if (r < 0.44) {
      const rampLane = (safeLane + 1) % 3;
      for (let l = 0; l < 3; l++) {
        if (l === safeLane) {
          if (state.wavesSincePowerup >= 2 && Math.random() < 0.15) {
            state.wavesSincePowerup = 0;
            spawnPowerup(l, z - 3, pickTrackPowerupKind(), 1.3);
          } else {
            for (let k = 0; k < 4; k++) spawnRamStick(l, z - k * 2.8, 0.95);
          }
        } else if (l === rampLane) {
          spawnServerTrain(l, z - 4, true);
        } else if (Math.random() < 0.72) {
          spawnServerTrain(l, z - 4, Math.random() < 0.4);
        }
      }
      state.nextSpawnZ -= 29;
    } else if (r < 0.78) {
      for (let l = 0; l < 3; l++) {
        if (l === safeLane) {
          if (state.wavesSincePowerup >= 2 && Math.random() < 0.20) {
            state.wavesSincePowerup = 0;
            spawnPowerup(l, z, pickTrackPowerupKind(), 1.3);
          } else {
            for (let k = 0; k < 3; k++) spawnRamStick(l, z - k * 2.6, 0.95 + (k === 1 ? 1.25 : 0));
          }
        } else if (Math.random() < 0.45) {
          spawnBug(l, z);
        } else {
          spawnPromptBarrier(l, z, Math.random() < 0.5 ? 'low' : 'high');
        }
      }
      state.nextSpawnZ -= 21;
    } else {
      spawnServerTrain(0, z - 3, true);
      spawnServerTrain(1, z - 12, false);
      spawnServerTrain(2, z - 20, false);
      const bonusRoll = Math.random();
      if (bonusRoll < 0.08 && canSpawnFlight('jetpack')) {
        markFlightSpawned('jetpack');
        spawnPowerup(1, z - 12, 'jetpack', TRAIN_HEIGHT + 1.35);
      } else if (bonusRoll < 0.24 && canSpawnFlight('scooter')) {
        markFlightSpawned('scooter');
        spawnPowerup(1, z - 12, 'scooter', TRAIN_HEIGHT + 1.25);
      } else if (bonusRoll < 0.52) {
        spawnPowerup(1, z - 12, 'mystery_box', TRAIN_HEIGHT + 1.15);
      } else {
        spawnGPU(1, z - 12, TRAIN_HEIGHT + 1.2);
      }
      state.nextSpawnZ -= 34;
    }
  }

  /* =========================================================================
   * 7. ZERO-LAG CONTROLS (SWIPE + 160ms BUFFERING + KEY B BOOSTER)
   * ========================================================================= */
  function queueLaneSwitch(dir) {
    if (state.screen !== 'playing') return;
    if (state.laneQueue.length < 2) state.laneQueue.push(dir);
  }

  function processLaneQueue() {
    if (state.laneQueue.length === 0) return;
    const dir = state.laneQueue.shift();
    const next = Math.max(0, Math.min(2, state.lane + dir));
    if (next === state.lane) return;

    if (state.flightTimer <= 0) {
      for (const o of obstacles) {
        if (o.type === 'train' && o.lane === next) {
          const frontZ = o.z + o.halfLen, backZ = o.z - o.halfLen;
          if (0 >= backZ - 0.5 && 0 <= frontZ + 0.5 && state.y < o.height - 0.65) {
            state.prevLane = state.lane;
            handleSideStumble();
            return;
          }
        }
      }
    }
    state.prevLane = state.lane;
    state.lane = next;
    AudioEngine.lane();
  }

  function requestJump() {
    if (state.screen === 'playing' && state.flightTimer <= 0) state.jumpBuffer = 0.16;
  }

  function requestRoll() {
    if (state.screen !== 'playing' || state.flightTimer > 0) return;
    if (!state.onGround) { state.vy = -34; state.rollBuffer = 0.25; AudioEngine.roll(); }
    else { state.rollTimer = 0.6; AudioEngine.roll(); }
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') queueLaneSwitch(-1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') queueLaneSwitch(1);
    if (e.code === 'ArrowUp' || e.code === 'KeyW') requestJump();
    if (e.code === 'ArrowDown' || e.code === 'KeyS') requestRoll();
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') activateAction();
    if (e.code === 'KeyB') activateScoreBooster();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state.screen === 'playing') { state.screen = 'paused'; AudioEngine.pauseMusic(); showOnlyOverlay('overlay-pause'); }
      else if (state.screen === 'paused') { state.screen = 'playing'; showOnlyOverlay(null); }
    }
  });

  let ptrDown = false, ptrX = 0, ptrY = 0, ptrLocked = false, lastTap = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (state.screen !== 'playing') return;
    ptrDown = true; ptrLocked = false; ptrX = e.clientX; ptrY = e.clientY;
    const now = performance.now();
    if (now - lastTap < 270) activateAction();
    lastTap = now;
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!ptrDown || ptrLocked || state.screen !== 'playing') return;
    const dx = e.clientX - ptrX, dy = e.clientY - ptrY;
    if (Math.hypot(dx, dy) < 24) return;
    ptrLocked = true;
    if (Math.abs(dx) > Math.abs(dy)) queueLaneSwitch(dx > 0 ? 1 : -1);
    else { if (dy < 0) requestJump(); else requestRoll(); }
  });
  window.addEventListener('pointerup', () => { ptrDown = false; ptrLocked = false; });
  window.addEventListener('pointercancel', () => { ptrDown = false; ptrLocked = false; });

  // UI Buttons & Shop
  document.getElementById('btn-play').addEventListener('click', startRun);
  document.getElementById('btn-retry').addEventListener('click', startRun);
  document.getElementById('btn-pause-restart').addEventListener('click', startRun);
  document.getElementById('btn-revive').addEventListener('click', reviveWithGPU);
  document.getElementById('action-btn').addEventListener('click', activateAction);
  document.getElementById('booster-btn').addEventListener('click', activateScoreBooster);

  document.getElementById('btn-switch-mode').addEventListener('click', () => {
    selectPlayMode(state.playMode === 'escape' ? 'police' : 'escape');
    startRun();
  });

  document.getElementById('btn-resume').addEventListener('click', () => { state.screen = 'playing'; AudioEngine.startRunMusic(); showOnlyOverlay(null); });
  document.getElementById('btn-pause').addEventListener('click', () => {
    if (state.screen === 'playing') { state.screen = 'paused'; AudioEngine.pauseMusic(); showOnlyOverlay('overlay-pause'); }
    else if (state.screen === 'paused') { state.screen = 'playing'; showOnlyOverlay(null); }
  });
  document.getElementById('btn-mute').addEventListener('click', () => {
    const isMuted = AudioEngine.toggleMute();
    setIcon(document.getElementById('mute-ico'), isMuted ? 'soundOff' : 'soundOn', 15);
  });

  function refreshShopNumbers() {
    document.getElementById('shop-ram').textContent = save.bankRam;
    document.getElementById('shop-ssds').textContent = save.ssds;
    document.getElementById('shop-gpus').textContent = save.gpus;
    document.getElementById('shop-boosters').textContent = save.boosters;
  }

  function openShop(from) {
    state.prevScreenBeforeModal = from;
    document.getElementById('shop-loot-reveal').classList.remove('show');
    refreshShopNumbers();
    showOnlyOverlay('overlay-shop');
  }

  function openGfx(from) {
    state.prevScreenBeforeModal = from;
    if (from === 'playing') { state.screen = 'paused'; AudioEngine.pauseMusic(); }
    syncGfxDrawerUI();
    showOnlyOverlay('overlay-gfx');
  }

  function openAudio(from) {
    state.prevScreenBeforeModal = from;
    if (from === 'playing') { state.screen = 'paused'; AudioEngine.pauseMusic(); }
    if (CR.syncAudioUI) CR.syncAudioUI();
    showOnlyOverlay('overlay-audio');
  }

  document.getElementById('btn-open-shop').addEventListener('click', () => openShop('start'));
  document.getElementById('btn-pause-shop').addEventListener('click', () => openShop('paused'));
  document.getElementById('btn-start-gfx').addEventListener('click', () => openGfx('start'));
  document.getElementById('btn-pause-gfx').addEventListener('click', () => openGfx('paused'));
  document.getElementById('btn-gfx').addEventListener('click', () => openGfx(state.screen));
  document.getElementById('btn-audio').addEventListener('click', () => openAudio(state.screen));
  document.getElementById('btn-start-audio').addEventListener('click', () => openAudio('start'));
  document.getElementById('btn-pause-audio').addEventListener('click', () => openAudio('paused'));
  document.getElementById('btn-close-audio').addEventListener('click', () => {
    AudioEngine.stopBgmPreview();
    if (state.prevScreenBeforeModal === 'playing') { state.screen = 'playing'; AudioEngine.startRunMusic(); showOnlyOverlay(null); }
    else if (state.prevScreenBeforeModal === 'start') showOnlyOverlay('overlay-start');
    else if (state.prevScreenBeforeModal === 'gameover') showOnlyOverlay('overlay-gameover');
    else showOnlyOverlay('overlay-pause');
  });

  document.getElementById('btn-close-shop').addEventListener('click', () => {
    showOnlyOverlay(state.prevScreenBeforeModal === 'start' ? 'overlay-start' : 'overlay-pause');
    updateHUD();
  });
  document.getElementById('btn-close-gfx').addEventListener('click', () => {
    if (state.prevScreenBeforeModal === 'playing') { state.screen = 'playing'; showOnlyOverlay(null); }
    else if (state.prevScreenBeforeModal === 'start') showOnlyOverlay('overlay-start');
    else if (state.prevScreenBeforeModal === 'gameover') showOnlyOverlay('overlay-gameover');
    else showOnlyOverlay('overlay-pause');
  });

  const goMenu = () => { state.screen = 'start'; AudioEngine.pauseMusic(); clearWorld(); showOnlyOverlay('overlay-start'); };
  document.getElementById('btn-go-menu').addEventListener('click', goMenu);
  document.getElementById('btn-pause-menu').addEventListener('click', goMenu);

  document.getElementById('btn-buy-ssd').addEventListener('click', () => {
    if (save.bankRam >= 30) { save.bankRam -= 30; save.ssds += 1; persistSave(); refreshShopNumbers(); AudioEngine.ram(4); }
    else showToast('NOT ENOUGH RAM!', '#f43f5e', 'ram');
  });
  document.getElementById('btn-buy-ssd5').addEventListener('click', () => {
    if (save.bankRam >= 120) { save.bankRam -= 120; save.ssds += 5; persistSave(); refreshShopNumbers(); AudioEngine.gpu(); }
    else showToast('NOT ENOUGH RAM!', '#f43f5e', 'ram');
  });
  document.getElementById('btn-buy-booster').addEventListener('click', () => {
    if (save.bankRam >= 80) { save.bankRam -= 80; save.boosters += 1; persistSave(); refreshShopNumbers(); AudioEngine.boosterOn(); }
    else showToast('NOT ENOUGH RAM!', '#f43f5e', 'ram');
  });
  document.getElementById('btn-buy-box').addEventListener('click', () => {
    if (save.bankRam >= 100) { save.bankRam -= 100; openMysteryBox(true); refreshShopNumbers(); }
    else showToast('NOT ENOUGH RAM!', '#f43f5e', 'ram');
  });
  document.getElementById('btn-buy-gpu').addEventListener('click', () => {
    if (save.bankRam >= 150) { save.bankRam -= 150; save.gpus += 1; persistSave(); refreshShopNumbers(); AudioEngine.gpu(); }
    else showToast('NOT ENOUGH RAM!', '#f43f5e', 'ram');
  });

  /* =========================================================================
   * 8. MAIN UPDATE, ADAPTIVE DRS & RENDER LOOP
   * ========================================================================= */
  const tmpV = new THREE.Vector3();
  function projectToScreen(obj, yOff, el) {
    tmpV.set(obj.position.x, obj.position.y + yOff, obj.position.z);
    tmpV.project(camera);
    if (tmpV.z < 1) {
      el.style.left = `${(tmpV.x * 0.5 + 0.5) * window.innerWidth}px`;
      el.style.top = `${(-tmpV.y * 0.5 + 0.5) * window.innerHeight}px`;
      return true;
    }
    return false;
  }

  let lastTime = 0, fpsFrames = 0, fpsAccum = 0, smoothedFps = 60, drsTimer = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Live FPS & Adaptive DRS
    fpsFrames++; fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      smoothedFps = Math.round(fpsFrames / fpsAccum);
      fpsFrames = 0; fpsAccum = 0;
      const fpsEl = document.getElementById('hud-fps');
      fpsEl.textContent = `${smoothedFps} FPS`;
      fpsEl.style.color = smoothedFps >= 50 ? '#34d399' : (smoothedFps >= 35 ? '#fbbf24' : '#f43f5e');
      document.getElementById('gfx-live-diag').textContent = `${smoothedFps} FPS • ${Math.round(getScale() * 100)}%`;
    }
    if (save.gfx.drs && state.screen === 'playing') {
      drsTimer += dt;
      if (drsTimer >= 1.2) {
        drsTimer = 0;
        const sc = getScale();
        if (smoothedFps < 48 && sc > 0.52) {
          createRenderTargets(Math.max(0.5, sc - 0.08));
          document.getElementById('hud-scale-txt').textContent = `${Math.round(getScale() * 100)}%`;
        } else if (smoothedFps >= 57 && sc < save.gfx.renderScale - 0.02) {
          createRenderTargets(Math.min(save.gfx.renderScale, sc + 0.08));
          document.getElementById('hud-scale-txt').textContent = `${Math.round(getScale() * 100)}%`;
        }
      }
    }

    // Sky Dome, Volumetric Clouds & Neon Storm Weather
    skyUniforms.uTime.value = now * 0.001;
    skyUniforms.uCamY.value = camera.position.y;
    if (save.gfx.atmo === 3) {
      state.lightningTimer -= dt;
      if (state.lightningTimer <= 0) { state.lightningFlash = 1.0; state.lightningTimer = 4.0 + Math.random() * 6.0; }
      state.lightningFlash = Math.max(0, state.lightningFlash - dt * 4.5);
      skyUniforms.uLightning.value = state.lightningFlash;
      if (state.screen === 'playing' && save.gfx.preset !== 'potato') {
        for (let r = 0; r < 2; r++) {
          spawnParticle(
            state.x + (Math.random() - 0.5) * 18, state.y + 11, -Math.random() * 24,
            0, -28, 12, 0.42, 0x7dd3fc, 0.14, 3.2, 0.14, true
          );
        }
      }
    } else {
      skyUniforms.uLightning.value = 0;
    }

    // TITLE SCREEN LIVE 3D SHOWCASE
    if (state.screen === 'start') {
      AudioEngine.updateMusic(dt, false, false);
      const t = now * 0.0022;
      updateCloudWisps(dt, 14);
      clawd.root.position.set(-1.45, Math.abs(Math.sin(t * 2)) * 0.35, 1.4);
      clawd.root.rotation.set(0, Math.sin(t) * 0.25, 0);
      clawd.bodyGroup.scale.set(1, 1, 1);
      clawd.ssd.group.visible = false; clawd.scooter.group.visible = false; clawd.jetpack.group.visible = false; clawd.magnetRing.group.visible = false;
      clawdShadowAO.position.set(-1.45, 0.04, 1.4);

      sam.root.position.set(1.85, 0, -2.0);
      sam.root.rotation.set(0, 0, 0);
      sam.bodyGroup.scale.set(1, 1, 1);
      sam.ssd.group.visible = false; sam.scooter.group.visible = false; sam.jetpack.group.visible = false; sam.magnetRing.group.visible = false;
      sam.armL.rotation.x = Math.sin(t * 4) * 0.6;
      sam.armR.rotation.x = -Math.sin(t * 4) * 0.6;
      sam.legL.rotation.x = -Math.sin(t * 4) * 0.4;
      sam.legR.rotation.x = Math.sin(t * 4) * 0.4;
      samShadowAO.position.set(1.85, 0.04, -2.0);

      camera.position.set(0, 3.6, 8.2);
      camera.lookAt(0, 1.8, -1);
      skyDome.position.copy(camera.position);
      clawdMarkerEl.style.display = 'none';
      worldBubbleEl.textContent = 'GIVE ME YOUR RAM!';
      if (projectToScreen(sam.root, 4.1, worldBubbleEl)) worldBubbleEl.classList.add('show');
      renderSceneWithPost(0);
      return;
    }

    if (state.screen === 'playing') {
      const flying = state.flightTimer > 0;
      AudioEngine.updateMusic(dt, true, flying);
      if (state.arrestFreezeTimer > 0) { state.arrestFreezeTimer -= dt; renderSceneWithPost(0); return; }

      state.speed = Math.min(state.maxSpeed, state.speed + dt * 0.35);
      let boostMult = 1.0;
      if (flying) boostMult = state.flightType === 'jetpack' ? 1.62 : 1.42;
      else if (state.ssdTimer > 0) boostMult = state.playMode === 'police' ? 1.28 : 1.15;

      const effSpeed = state.speed * boostMult;
      const mult = getScoreMultiplier();
      state.score += effSpeed * dt * 1.4 * mult;

      // Update Timers
      if (state.coyoteTimer > 0) state.coyoteTimer -= dt;
      if (state.jumpBuffer > 0) state.jumpBuffer -= dt;
      if (state.rollBuffer > 0) state.rollBuffer -= dt;
      if (state.rollTimer > 0) state.rollTimer -= dt;
      if (state.invulnTimer > 0) state.invulnTimer -= dt;
      if (state.ssdCooldown > 0) state.ssdCooldown -= dt;
      if (state.magnetTimer > 0) state.magnetTimer -= dt;
      if (state.overclockTimer > 0) state.overclockTimer -= dt;
      if (state.ramComboTimer > 0) { state.ramComboTimer -= dt; if (state.ramComboTimer <= 0) state.ramCombo = 0; }
      if (state.bubbleTimer > 0) state.bubbleTimer -= dt;
      if (state.shakeTimer > 0) state.shakeTimer -= dt;
      if (state.flightTimer <= 0) {
        if (state.flightSpawnCd > 0) state.flightSpawnCd -= dt;
        if (state.scooterCd > 0) state.scooterCd -= dt;
        if (state.jetpackCd > 0) state.jetpackCd -= dt;
      }

      // Flight Timer, Exhaust Particles & Dynamic Sky RAM Spawning
      if (flying) {
        state.flightTimer -= dt;
        state.skyNextZ += effSpeed * dt;
        if (state.flightTimer > 0.85) {
          while (state.skyNextZ > -135) spawnSkyRamWave();
        }
        if (Math.random() < 0.72) {
          if (state.flightType === 'jetpack') {
            spawnParticle(state.x - 0.34, state.y + 0.1, 0.5, (Math.random() - 0.5) * 1.4, -7, 14, 0.28, 0xfbbf24, 0.8, 0.8, 1.5, true);
            spawnParticle(state.x + 0.34, state.y + 0.1, 0.5, (Math.random() - 0.5) * 1.4, -7, 14, 0.28, 0x22d3ee, 0.8, 0.8, 1.5, true);
          } else {
            spawnParticle(state.x + (Math.random() - 0.5) * 0.4, state.y + 0.05, 1.5, (Math.random() - 0.5) * 1.6, 0.2, 13, 0.24, 0xf472b6, 0.75, 0.75, 1.6, true);
          }
        }
        if (state.flightTimer <= 0) endFlight();
      } else if (state.ssdTimer > 0) {
        state.ssdTimer -= dt;
        if (Math.random() < 0.45) {
          spawnParticle(state.x + (Math.random() - 0.5) * 0.5, state.y + 0.15, 1.6, (Math.random() - 0.5) * 1.5, 0.5, 10, 0.22, state.playMode === 'police' ? 0x3b82f6 : 0x22d3ee, 0.7, 0.7, 1.4, true);
        }
        if (state.ssdTimer <= 0) {
          clawd.ssd.group.visible = false; sam.ssd.group.visible = false; state.ssdCooldown = 2.5;
        }
      }

      // Scroll Track Chunks & Cloud Wisps
      for (const ch of chunks) {
        ch.position.z += effSpeed * dt;
        if (ch.position.z > 32) ch.position.z -= NUM_CHUNKS * CHUNK_LEN;
      }
      updateCloudWisps(dt, effSpeed);

      state.nextSpawnZ += effSpeed * dt;
      while (state.nextSpawnZ > -145) spawnWave();

      state.attackTimer -= dt;
      if (state.attackTimer <= 0 && !flying) {
        state.attackTimer = Math.max(4.8, 10.5 - (state.speed - 25) * 0.15);
        spawnCyberAttack(Math.floor(Math.random() * 3));
      }

      processLaneQueue();
      const targetX = LANES[state.lane];
      const dx = targetX - state.x;
      state.x += dx * Math.min(1, dt * 22);

      const surfaceY = getSurfaceHeightAt(state.x, 0, state.y);

      // Vertical Physics: Flight Mode vs Ground/Ramp Mode
      if (state.flightTimer > 0) {
        const hoverBob = Math.sin(now * 0.008) * 0.22;
        state.y += (state.flightTargetY + hoverBob - state.y) * Math.min(1, dt * 7.5);
        state.vy = 0;
        state.onGround = false;
      } else {
        if (state.jumpBuffer > 0 && (state.onGround || state.coyoteTimer > 0)) {
          state.vy = 16.8; state.onGround = false; state.coyoteTimer = 0; state.jumpBuffer = 0; state.rollTimer = 0;
          AudioEngine.jump();
        }
        const wasOnGround = state.onGround;
        if (state.onGround && state.vy === 0 && Math.abs(surfaceY - state.y) <= 1.25 && surfaceY >= state.y) {
          state.y = surfaceY;
        } else {
          state.vy -= 46 * dt;
          state.y += state.vy * dt;
          if (state.y <= surfaceY) {
            if (!wasOnGround && state.vy < -6) {
              AudioEngine.land();
              spawnBurst(state.x, surfaceY + 0.1, 0, 0x94a3b8, 5);
            }
            state.y = surfaceY; state.vy = 0; state.onGround = true; state.coyoteTimer = 0.12;
            if (state.rollBuffer > 0) { state.rollTimer = 0.58; state.rollBuffer = 0; }
          } else {
            if (wasOnGround) state.coyoteTimer = 0.12;
            state.onGround = false;
          }
        }
      }

      // Animate Active Character, Gear & NPC
      state.runCycle += dt * effSpeed * 0.65;
      const hoverLift = (state.flightTimer <= 0 && state.ssdTimer > 0) ? (0.36 + Math.sin(now * 0.012) * 0.07) : 0;

      if (state.playMode === 'escape') {
        clawd.root.position.set(state.x, state.y + hoverLift, 0);
        clawd.root.rotation.set(state.flightType === 'jetpack' ? 0.22 : 0, Math.PI, -dx * (state.flightTimer > 0 ? 0.18 : 0.12));
        const sy = state.rollTimer > 0 ? 0.46 : 1, sx = state.rollTimer > 0 ? 1.25 : 1;
        clawd.bodyGroup.scale.y += (sy - clawd.bodyGroup.scale.y) * Math.min(1, dt * 20);
        clawd.bodyGroup.scale.x += (sx - clawd.bodyGroup.scale.x) * Math.min(1, dt * 20);
        clawd.root.visible = !(state.invulnTimer > 0 && Math.floor(now / 55) % 2 === 0);

        clawd.magnetRing.group.visible = state.magnetTimer > 0;
        if (state.magnetTimer > 0) {
          clawd.magnetRing.ring1.rotation.z += dt * 4;
          clawd.magnetRing.ring2.rotation.z -= dt * 6;
        }
        sam.magnetRing.group.visible = false;

        if (state.flightType === 'jetpack') {
          clawd.legs.forEach(l => l.rotation.x = 0.45);
          clawd.jetpack.flames.forEach(f => f.scale.y = 0.75 + Math.random() * 0.55);
        } else if (state.flightType === 'scooter') {
          clawd.legs.forEach(l => l.rotation.x = 0);
          clawd.scooter.thrust.scale.y = 0.75 + Math.random() * 0.5;
        } else if (state.ssdTimer > 0) {
          clawd.legs.forEach(l => l.rotation.x = 0);
          clawd.ssd.tL.scale.y = 0.75 + Math.random() * 0.5; clawd.ssd.tR.scale.y = 0.75 + Math.random() * 0.5;
        } else if (!state.onGround) {
          clawd.legs.forEach(l => l.rotation.x = 0.8);
        } else {
          clawd.legs[0].rotation.x = Math.sin(state.runCycle) * 0.65;
          clawd.legs[1].rotation.x = -Math.sin(state.runCycle) * 0.65;
          clawd.legs[2].rotation.x = Math.sin(state.runCycle) * 0.65;
          clawd.legs[3].rotation.x = -Math.sin(state.runCycle) * 0.65;
        }

        // NPC Sam drops back cleanly while Clawd is flying overhead
        if (state.samCloseTimer > 0) { state.samCloseTimer -= dt; if (state.samCloseTimer <= 0) state.samTargetZ = 10.5; }
        const desiredSamZ = state.flightTimer > 0 ? 15.0 : state.samTargetZ;
        state.samZ += (desiredSamZ - state.samZ) * Math.min(1, dt * 3.5);
        sam.root.position.x += (state.x - sam.root.position.x) * Math.min(1, dt * 7);
        sam.root.position.z = state.samZ;
        sam.root.position.y = Math.abs(Math.sin(state.runCycle * 0.9)) * 0.22;
        sam.root.rotation.set(0, 0, 0);
        sam.armL.rotation.x = Math.sin(state.runCycle * 1.1) * 0.9;
        sam.armR.rotation.x = -Math.sin(state.runCycle * 1.1) * 0.9;
        sam.legL.rotation.x = -Math.sin(state.runCycle * 1.1) * 0.9;
        sam.legR.rotation.x = Math.sin(state.runCycle * 1.1) * 0.9;
        clawdMarkerEl.style.display = 'none';

        clawdShadowAO.position.set(state.x, surfaceY + 0.05, 0);
        const aoScale = Math.max(0.25, 1.0 - (state.y - surfaceY) * 0.07);
        clawdShadowAO.scale.set(aoScale, aoScale, 1);
        samShadowAO.position.set(sam.root.position.x, 0.05, sam.root.position.z);
      } else {
        // POLICEMAN MODE: Player = Sam Altman!
        sam.root.position.set(state.x, state.y + hoverLift, 0);
        sam.root.rotation.set(state.flightType === 'jetpack' ? -0.20 : 0, 0, -dx * (state.flightTimer > 0 ? 0.16 : 0.1));
        const sy = state.rollTimer > 0 ? 0.5 : 1;
        sam.bodyGroup.scale.y += (sy - sam.bodyGroup.scale.y) * Math.min(1, dt * 20);
        sam.root.visible = !(state.invulnTimer > 0 && Math.floor(now / 55) % 2 === 0);

        sam.magnetRing.group.visible = state.magnetTimer > 0;
        if (state.magnetTimer > 0) {
          sam.magnetRing.ring1.rotation.z += dt * 4;
          sam.magnetRing.ring2.rotation.z -= dt * 6;
        }
        clawd.magnetRing.group.visible = false;

        if (state.flightType === 'jetpack') {
          sam.legL.rotation.x = 0.35; sam.legR.rotation.x = 0.35;
          sam.jetpack.flames.forEach(f => f.scale.y = 0.75 + Math.random() * 0.55);
        } else if (state.flightType === 'scooter') {
          sam.legL.rotation.x = 0; sam.legR.rotation.x = 0;
          sam.scooter.thrust.scale.y = 0.75 + Math.random() * 0.5;
        } else if (state.ssdTimer > 0) {
          const flip = Math.floor(now / 120) % 2 === 0;
          sam.ssd.railLMat.color.setHex(flip ? 0xef4444 : 0x3b82f6);
          sam.ssd.railRMat.color.setHex(flip ? 0x3b82f6 : 0xef4444);
          sam.legL.rotation.x = 0; sam.legR.rotation.x = 0;
        } else {
          sam.armL.rotation.x = Math.sin(state.runCycle * 1.1) * 0.9;
          sam.armR.rotation.x = -Math.sin(state.runCycle * 1.1) * 0.9;
          sam.legL.rotation.x = -Math.sin(state.runCycle * 1.1) * 0.9;
          sam.legR.rotation.x = Math.sin(state.runCycle * 1.1) * 0.9;
        }

        const reelRate = state.flightTimer > 0 ? -3.2 : (state.ssdTimer > 0 ? -5.8 : -0.75);
        state.clawdDist = Math.max(4.5, state.clawdDist + reelRate * dt);
        if (state.flightTimer <= 0) state.clawdDist += 0; // allows closing below 4.5m on ground
        if (state.flightTimer <= 0 && (state.ssdTimer > 0 || state.clawdDist < 12)) {
          state.clawdDist += (state.ssdTimer > 0 ? -2.2 : -0.45) * dt;
        }
        state.overdrive = Math.min(100, state.overdrive + dt * 3.5);

        const clawdZ = -state.clawdDist * 0.85;
        let blocked = false;
        for (const o of obstacles) {
          if (o.lane === state.clawdLane && o.z < clawdZ && o.z > clawdZ - 14 && !o.hasRamp) { blocked = true; break; }
        }
        if (blocked) state.clawdLane = (state.clawdLane + 1 + Math.floor(Math.random() * 2)) % 3;

        state.clawdX += (LANES[state.clawdLane] - state.clawdX) * Math.min(1, dt * 10);
        const cSurf = getSurfaceHeightAt(state.clawdX, clawdZ, state.clawdY);
        state.clawdY += (cSurf - state.clawdY) * Math.min(1, dt * 12);

        clawd.root.position.set(state.clawdX, state.clawdY + Math.abs(Math.sin(state.runCycle * 1.3)) * 0.2, clawdZ);
        clawd.root.rotation.set(0, Math.PI, 0);
        clawd.legs[0].rotation.x = Math.sin(state.runCycle * 1.3) * 0.7;
        clawd.legs[1].rotation.x = -Math.sin(state.runCycle * 1.3) * 0.7;
        clawd.legs[2].rotation.x = Math.sin(state.runCycle * 1.3) * 0.7;
        clawd.legs[3].rotation.x = -Math.sin(state.runCycle * 1.3) * 0.7;

        state.clawdTossTimer -= dt;
        if (state.clawdTossTimer <= 0 && state.clawdDist > 10 && state.flightTimer <= 0) {
          state.clawdTossTimer = 5.5 + Math.random() * 3;
          spawnBug(state.clawdLane, clawdZ + 2);
          triggerBubble(['MY RAM!!', '403 FORBIDDEN!', 'NICE TRY SAM!'][Math.floor(Math.random() * 3)], null);
        }

        const catchRange = state.ssdTimer > 0 ? 4.2 : 2.5;
        if (state.flightTimer <= 0 && state.clawdDist <= catchRange && Math.abs(state.clawdX - state.x) < 1.8) triggerArrest();
        else if (state.clawdDist > 65) triggerGameOver('Clawd escaped beyond 65m with all the RAM!');

        clawdMarkerEl.textContent = `CLAWD: ${state.clawdDist.toFixed(1)}m`;
        clawdMarkerEl.style.display = projectToScreen(clawd.root, 2.0, clawdMarkerEl) ? 'block' : 'none';

        samShadowAO.position.set(state.x, surfaceY + 0.05, 0);
        clawdShadowAO.position.set(state.clawdX, cSurf + 0.05, clawdZ);
      }

      // Update Obstacles & Ground Collisions (skipped while flying!)
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.z += (effSpeed + (o.movingSpeed || 0)) * dt;
        o.mesh.position.z = o.z;
        if (o.type === 'bug') {
          o.phase += dt * 14;
          o.mesh.position.x = LANES[o.lane] + Math.sin(o.phase) * 0.12;
        }
        if (state.flightTimer <= 0) {
          const sameLane = Math.abs(LANES[o.lane] - state.x) < 1.15;
          if (sameLane) {
            if (o.type === 'train') {
              const frontZ = o.z + o.halfLen, backZ = o.z - o.halfLen;
              if (0 > backZ + 0.2 && 0 < frontZ - 0.15 && state.y < o.height - 0.65 && !o.hasRamp) handleFrontCrash();
            } else if (Math.abs(o.z) < o.halfLen + 0.5) {
              if ((o.type === 'prompt_low' || o.type === 'bug') && state.y < o.height - 0.18) handleFrontCrash();
              else if (o.type === 'prompt_high' && state.rollTimer <= 0 && state.y < 2.2) handleFrontCrash();
            }
          }
        }
        if (o.z > 24) { scene.remove(o.mesh); obstacles.splice(i, 1); }
      }

      // Update Cyber Attacks
      for (let i = attacks.length - 1; i >= 0; i--) {
        const a = attacks[i];
        if (!a.fired) {
          a.telegraph -= dt;
          a.strip.material.opacity = 0.25 + Math.abs(Math.sin(now * 0.02)) * 0.45;
          if (a.telegraph <= 0) { a.fired = true; a.bolt.visible = true; scene.remove(a.strip); }
        } else {
          a.z += (effSpeed + 46) * dt;
          a.bolt.position.z = a.z;
          a.bolt.rotation.z += dt * 10;
          if (state.flightTimer <= 0 && Math.abs(LANES[a.lane] - state.x) < 1.1 && Math.abs(a.z) < 2.2 && state.y < 1.35) {
            handleFrontCrash();
          }
          if (a.z > 18) { scene.remove(a.bolt); attacks.splice(i, 1); }
        }
      }

      // Update Collectibles (Ground + Sky RAM + 3D Magnet Vacuum!)
      for (let i = collectibles.length - 1; i >= 0; i--) {
        const c = collectibles[i];
        c.z += effSpeed * dt;
        c.mesh.position.z = c.z;
        c.mesh.rotation.y += dt * (c.type === 'mystery_box' ? 2.4 : 3.5);
        if (c.type === 'mystery_box') {
          c.mesh.position.y = c.y + Math.sin(now * 0.005 + c.z) * 0.22;
        }

        // 3D GC RAM Magnet pulls BOTH ground and aerial Sky RAM straight to the player!
        if (c.type === 'ram' && state.magnetTimer > 0 && c.z > -22 && c.z < 5) {
          c.mesh.position.x += (state.x - c.mesh.position.x) * Math.min(1, dt * 16);
          c.mesh.position.y += ((state.y + 0.85) - c.mesh.position.y) * Math.min(1, dt * 16);
        }

        const hitX = Math.abs(c.mesh.position.x - state.x) < 1.48;
        const hitY = Math.abs(c.mesh.position.y - (state.y + 0.8)) < 1.65;
        const hitZ = Math.abs(c.z) < 1.6;

        if (hitX && hitY && hitZ) {
          if (c.type === 'ram') {
            state.runRam++; state.ramCombo++; state.ramComboTimer = 1.6;
            state.score += (c.isSky ? 40 : 25) * mult;
            if (state.playMode === 'police') state.overdrive = Math.min(100, state.overdrive + 4);
            AudioEngine.ram(state.ramCombo, c.isSky);
            spawnBurst(c.mesh.position.x, c.mesh.position.y, 0, c.isSky ? 0xf472b6 : 0x34d399, 5);
          } else if (c.type === 'gpu') {
            save.gpus++; persistSave(); state.score += 250 * mult;
            if (state.playMode === 'police') state.overdrive = Math.min(100, state.overdrive + 35);
            AudioEngine.gpu();
            spawnBurst(c.mesh.position.x, c.mesh.position.y, 0, 0xfbbf24, 14);
            showToast('+1 GPU KEY!', '#fbbf24', 'gpu');
          } else if (c.type === 'ssd_pickup') {
            save.ssds++; persistSave(); AudioEngine.ssdPickup(); showToast('+1 NVMe SSD!', '#22d3ee', 'ssd');
          } else if (c.type === 'magnet') {
            state.magnetTimer = 12; AudioEngine.magnet();
            spawnBurst(state.x, state.y + 1, 0, 0x34d399, 14);
            showToast('GC RAM MAGNET ACTIVE!', '#34d399', 'magnet');
          } else if (c.type === 'overclock') {
            state.overclockTimer = 15; AudioEngine.overclock();
            spawnBurst(state.x, state.y + 1, 0, 0xfbbf24, 14);
            showToast('2x OVERCLOCK!', '#fbbf24', 'overclock');
          } else if (c.type === 'scooter') {
            startFlight('scooter');
          } else if (c.type === 'jetpack') {
            startFlight('jetpack');
          } else if (c.type === 'booster') {
            save.boosters++; persistSave(); AudioEngine.boosterOn();
            spawnBurst(c.mesh.position.x, c.mesh.position.y, 0, 0xfbbf24, 12);
            showToast('+1 SCORE BOOSTER (+5x)! PRESS B', '#fbbf24', 'booster');
          } else if (c.type === 'mystery_box') {
            openMysteryBox(false);
          }
          scene.remove(c.mesh); collectibles.splice(i, 1); continue;
        }
        if (c.z > 14) { scene.remove(c.mesh); collectibles.splice(i, 1); }
      }

      updateParticlePool(dt);

      // Follow-player tight shadow frustum
      sunLight.position.set(state.x + 14, 28 + state.y, 12);
      sunLight.target.position.set(state.x, state.y, -10);

      // Dynamic Flight & Ground Camera Framing (clear upper sightline + dramatic cloud vista!)
      const targetFov = state.flightType === 'jetpack' ? 78
        : (state.flightType === 'scooter' ? 74
        : (state.ssdTimer > 0 ? 72 : 62 + (state.speed - 25) * 0.2));
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5.5);
      camera.updateProjectionMatrix();

      let sx = 0, sy = 0;
      if (state.shakeTimer > 0) { sx = (Math.random() - 0.5) * 0.42; sy = (Math.random() - 0.5) * 0.42; }

      const camTargetY = state.flightTimer > 0 ? (state.y + 3.6) : (5.2 + state.y * 0.80);
      const camTargetZ = state.flightType === 'jetpack' ? 11.4 : (state.flightType === 'scooter' ? 10.2 : 8.8);
      camera.position.x += (state.x * 0.62 - camera.position.x) * Math.min(1, dt * 9) + sx;
      camera.position.y += (camTargetY - camera.position.y) * Math.min(1, dt * 7.5) + sy;
      camera.position.z += (camTargetZ - camera.position.z) * Math.min(1, dt * 6.0);
      camera.lookAt(state.x * 0.4, state.flightTimer > 0 ? (state.y + 0.6) : (1.8 + state.y * 0.72), -20);
      skyDome.position.copy(camera.position);

      const bubbleTarget = state.playMode === 'escape' ? sam.root : clawd.root;
      const bubbleYOff = state.playMode === 'escape' ? 4.1 : 2.3;
      if (state.bubbleTimer > 0 && projectToScreen(bubbleTarget, bubbleYOff, worldBubbleEl)) worldBubbleEl.classList.add('show');
      else worldBubbleEl.classList.remove('show');

      updateHUD();
    } else {
      AudioEngine.updateMusic(dt, false, false);
    }

    const blurAmt = state.flightType === 'jetpack' ? 1.15
      : (state.flightType === 'scooter' ? 0.85 : (state.ssdTimer > 0 ? 0.9 : 0));
    renderSceneWithPost(blurAmt);
  }

  function handleViewportResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    createRenderTargets(getScale());
  }

  function isFullscreenActive() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullscreenUI() {
    const active = isFullscreenActive();
    const key = active ? 'fullscreenExit' : 'fullscreenEnter';
    setIcon(document.getElementById('fs-ico'), key, 15);
    setIcon(document.getElementById('start-fs-ico'), key, 14);
    const st = document.getElementById('start-fs-txt');
    if (st) st.textContent = active ? 'Exit Fullscreen' : 'Fullscreen';
  }

  async function toggleFullscreen() {
    const target = document.getElementById('game-container') || document.documentElement;
    try {
      if (!isFullscreenActive()) {
        if (target.requestFullscreen) await target.requestFullscreen({ navigationUI: 'hide' });
        else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    } catch (e) {
      showToast('FULLSCREEN BLOCKED BY BROWSER', '#fbbf24', 'fullscreenEnter');
    }
    syncFullscreenUI();
    setTimeout(handleViewportResize, 120);
  }

  const btnFs = document.getElementById('btn-fullscreen');
  if (btnFs) btnFs.addEventListener('click', toggleFullscreen);
  const btnStartFs = document.getElementById('btn-start-fs');
  if (btnStartFs) btnStartFs.addEventListener('click', toggleFullscreen);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyF' && !e.repeat) toggleFullscreen();
  });

  document.addEventListener('fullscreenchange', () => {
    syncFullscreenUI();
    handleViewportResize();
    setTimeout(handleViewportResize, 120);
  });
  document.addEventListener('webkitfullscreenchange', () => {
    syncFullscreenUI();
    handleViewportResize();
    setTimeout(handleViewportResize, 120);
  });
  window.addEventListener('resize', handleViewportResize);
  window.addEventListener('orientationchange', () => setTimeout(handleViewportResize, 160));
  syncFullscreenUI();

  // Boot!
  selectPlayMode('escape');
  applyGfxSettings();
  updateHUD();
  requestAnimationFrame(animate);
})();
