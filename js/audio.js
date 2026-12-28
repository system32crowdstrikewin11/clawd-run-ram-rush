(() => {
  'use strict';
  const CR = (window.CR = window.CR || {});

  const CFG_KEY = 'clawd_run_audio_cfg_v1';
  const DB_NAME = 'clawd_run_audio_db';
  const STORE_NAME = 'clips';

  let cfg = {
    muted: false,
    bgmOn: true,
    sfxOn: true,
    voiceOn: true,
    bgmVol: 0.65,
    sfxVol: 0.85,
    voiceMode: 'builtin' // 'builtin' | 'tts'
  };

  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) cfg = { ...cfg, ...JSON.parse(raw) };
  } catch (e) {}

  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  /* =========================================================================
   * INDEXEDDB PERSISTENCE FOR CUSTOM BGM & CUSTOM VOICE AUDIO FILES
   * ========================================================================= */
  function openAudioDB() {
    return new Promise((resolve) => {
      try {
        if (!window.indexedDB) { resolve(null); return; }
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function dbPut(key, val) {
    const db = await openAudioDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function dbGet(key) {
    const db = await openAudioDB();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async function dbDel(key) {
    const db = await openAudioDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  /* =========================================================================
   * AUDIO ENGINE (MULTI-TRACK SYNTHWAVE BGM + COLLECTIBLE SFX + CUSTOM AUDIO)
   * ========================================================================= */
  const AudioEngine = (() => {
    let ctx = null;
    let sfxGain = null;
    let bgmGain = null;
    let noiseBuffer = null;

    // Ready-made & Custom Audio Elements
    let defaultVoiceEl = null;
    let customVoiceEl = null;
    let customVoiceUrl = null;
    let customVoiceName = null;

    let customBgmEl = null;
    let customBgmUrl = null;
    let customBgmName = null;
    let bgmPreviewing = false;
    let duckTimer = 0;

    // 128 BPM 4-bar (64-step) Synthwave Sequencer State
    let musicTimer = 0;
    let step = 0;
    // Am -> F -> C -> G (frequencies in Hz)
    const bassRoots = [55.0, 43.65, 65.41, 49.0];
    const arpChords = [
      [220.0, 261.63, 329.63, 440.0], // Am
      [174.61, 220.0, 261.63, 349.23], // F
      [196.0, 261.63, 329.63, 392.0],  // C
      [196.0, 246.94, 293.66, 392.0]   // G
    ];
    // Catchy 16-step per bar melodic hook (0 = rest)
    const leadMelody = [
      // Bar 1 (Am)
      440, 0, 523.25, 0, 659.25, 0, 587.33, 523.25, 440, 0, 392, 0, 440, 0, 0, 0,
      // Bar 2 (F)
      349.23, 0, 440, 0, 523.25, 0, 659.25, 0, 587.33, 0, 523.25, 440, 523.25, 0, 0, 0,
      // Bar 3 (C)
      523.25, 0, 659.25, 0, 783.99, 0, 659.25, 587.33, 523.25, 0, 440, 0, 523.25, 0, 0, 0,
      // Bar 4 (G)
      587.33, 0, 659.25, 0, 587.33, 493.88, 392, 0, 493.88, 0, 587.33, 0, 659.25, 0, 587.33, 0
    ];

    function syncGains() {
      const duck = duckTimer > 0 ? 0.38 : 1.0;
      const effSfx = (cfg.muted || !cfg.sfxOn) ? 0 : cfg.sfxVol;
      const effBgm = (cfg.muted || !cfg.bgmOn) ? 0 : cfg.bgmVol * duck;
      if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(effSfx, ctx.currentTime, 0.02);
      if (bgmGain && ctx) bgmGain.gain.setTargetAtTime(effBgm, ctx.currentTime, 0.03);
      if (customBgmEl) {
        customBgmEl.volume = Math.max(0, Math.min(1, effBgm));
        if (effBgm <= 0.001 && !customBgmEl.paused) customBgmEl.pause();
      }
    }

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          ctx = new AC();
          sfxGain = ctx.createGain();
          bgmGain = ctx.createGain();
          sfxGain.connect(ctx.destination);
          bgmGain.connect(ctx.destination);

          // Pre-bake 0.5s white noise buffer for snare, hi-hat & jetpack thrust
          const len = Math.floor(ctx.sampleRate * 0.5);
          noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
          const ch = noiseBuffer.getChannelData(0);
          for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        }
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (!defaultVoiceEl && CR.DEFAULT_RAM_VOICE_B64) {
        defaultVoiceEl = new Audio(CR.DEFAULT_RAM_VOICE_B64);
        defaultVoiceEl.preload = 'auto';
      }
      syncGains();
    }

    // Unlock Web Audio automatically on first user tap/key (crucial for Android Chrome/WebView!)
    const unlockOnce = () => { ensure(); };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    // Load persisted custom audio files from IndexedDB on startup
    (async () => {
      try {
        const savedBgm = await dbGet('bgm');
        if (savedBgm && savedBgm.blob) {
          applyCustomBgmBlob(savedBgm.blob, savedBgm.name);
        }
        const savedVoice = await dbGet('ramVoice');
        if (savedVoice && savedVoice.blob) {
          applyCustomVoiceBlob(savedVoice.blob, savedVoice.name);
        }
        if (CR.syncAudioUI) CR.syncAudioUI();
      } catch (e) {}
    })();

    function applyCustomBgmBlob(blob, name) {
      if (customBgmEl) { customBgmEl.pause(); }
      if (customBgmUrl) { URL.revokeObjectURL(customBgmUrl); }
      customBgmUrl = URL.createObjectURL(blob);
      customBgmEl = new Audio(customBgmUrl);
      customBgmEl.loop = true;
      customBgmEl.preload = 'auto';
      customBgmName = name || 'Custom Track';
      syncGains();
    }

    function applyCustomVoiceBlob(blob, name) {
      if (customVoiceUrl) { URL.revokeObjectURL(customVoiceUrl); }
      customVoiceUrl = URL.createObjectURL(blob);
      customVoiceEl = new Audio(customVoiceUrl);
      customVoiceEl.preload = 'auto';
      customVoiceName = name || 'Custom Voice';
    }

    function tone(freq, dur, type = 'square', vol = 0.14, slideTo = null, delay = 0, bus = 'sfx', cutoff = 0) {
      if (cfg.muted) return;
      if (bus === 'sfx' && !cfg.sfxOn) return;
      if (bus === 'bgm' && !cfg.bgmOn) return;
      ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      const dest = bus === 'bgm' ? bgmGain : sfxGain;
      if (cutoff > 0) {
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(cutoff, now);
        flt.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.35), now + dur);
        osc.connect(flt);
        flt.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.025);
    }

    function noiseBurst(dur, filterType, freq, vol = 0.12, delay = 0, bus = 'sfx') {
      if (cfg.muted) return;
      if (bus === 'sfx' && !cfg.sfxOn) return;
      if (bus === 'bgm' && !cfg.bgmOn) return;
      ensure();
      if (!ctx || !noiseBuffer) return;
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(freq, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(bus === 'bgm' ? bgmGain : sfxGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    function triggerSynthwaveStep(st, flying) {
      const bar = Math.floor(st / 16) % 4;
      const s16 = st % 16;

      // 1) Punchy 4-on-the-floor Kick
      if (s16 % 4 === 0) {
        tone(145, 0.12, 'sine', 0.30, 40, 0, 'bgm');
      }
      // 2) Crisp Snare on beats 2 & 4
      if (s16 === 4 || s16 === 12) {
        noiseBurst(0.11, 'bandpass', 1850, 0.16, 0, 'bgm');
        tone(195, 0.08, 'triangle', 0.14, 95, 0, 'bgm');
      }
      // 3) 16th-note Hi-hat groove
      if (s16 % 2 === 1) {
        noiseBurst(0.032, 'highpass', 7500, s16 % 4 === 3 ? 0.075 : 0.045, 0, 'bgm');
      }
      // 4) Driving Synthwave 8th-note Bassline
      if (s16 % 2 === 0) {
        const root = bassRoots[bar];
        const oct = (s16 % 4 === 2) ? root * 2.0 : root;
        tone(oct, 0.14, 'sawtooth', 0.145, oct * 0.99, 0, 'bgm', 680);
      }
      // 5) Neon Arpeggio (lifts +1 octave during Scooter/Jetpack flight!)
      const chord = arpChords[bar];
      const arpNote = chord[s16 % 4] * (flying ? 2.0 : 1.0);
      tone(arpNote, 0.095, 'triangle', flying ? 0.095 : 0.075, null, 0, 'bgm');

      // 6) Catchy Lead Melody Hook
      const mel = leadMelody[st % 64];
      if (mel > 0) {
        const mFreq = mel * (flying ? 1.5 : 1.0);
        tone(mFreq, 0.17, 'square', 0.068, null, 0, 'bgm', 2200);
        tone(mFreq * 1.005, 0.17, 'sawtooth', 0.04, null, 0, 'bgm', 1800);
      }
    }

    function playRamVoice(fallbackText = 'Give me your RAM!') {
      if (cfg.muted || !cfg.voiceOn) return;
      ensure();
      duckTimer = 1.65;
      syncGains();
      const vol = Math.max(0, Math.min(1, cfg.sfxVol));

      // Priority 1: User's Custom Uploaded Audio Clip
      if (customVoiceEl) {
        try {
          customVoiceEl.pause();
          customVoiceEl.currentTime = 0;
          customVoiceEl.volume = vol;
          customVoiceEl.play().catch(() => {});
          return;
        } catch (e) {}
      }

      // Priority 2: System TTS (only if user explicitly chose System TTS)
      if (cfg.voiceMode === 'tts' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(fallbackText);
          u.rate = 1.12; u.pitch = 0.94; u.volume = vol;
          window.speechSynthesis.speak(u);
          return;
        } catch (e) {}
      }

      // Priority 3 (Default): Built-in Ready-Made Police Megaphone WAV!
      if (defaultVoiceEl) {
        try {
          defaultVoiceEl.pause();
          defaultVoiceEl.currentTime = 0;
          defaultVoiceEl.volume = vol;
          defaultVoiceEl.play().catch(() => {});
          return;
        } catch (e) {}
      }

      // Fallback if WAV missing
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(fallbackText);
          u.rate = 1.12; u.pitch = 0.94; u.volume = vol;
          window.speechSynthesis.speak(u);
        } catch (e) {}
      }
    }

    return {
      ensure,
      getConfig: () => ({
        ...cfg,
        customBgmName,
        customVoiceName,
        bgmPreviewing
      }),
      setConfig(patch) {
        cfg = { ...cfg, ...patch };
        saveCfg();
        syncGains();
        if ((cfg.muted || !cfg.bgmOn) && customBgmEl && !customBgmEl.paused) {
          customBgmEl.pause();
        }
        if (CR.syncAudioUI) CR.syncAudioUI();
      },
      toggleMute() {
        cfg.muted = !cfg.muted;
        saveCfg();
        if (cfg.muted) {
          if (customBgmEl) customBgmEl.pause();
          if (customVoiceEl) customVoiceEl.pause();
          if (defaultVoiceEl) defaultVoiceEl.pause();
          if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
        }
        syncGains();
        if (CR.syncAudioUI) CR.syncAudioUI();
        return cfg.muted;
      },

      // Custom BGM & Voice File Management (Persisted in IndexedDB!)
      async setCustomBgm(file) {
        ensure();
        const blob = new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' });
        applyCustomBgmBlob(blob, file.name);
        await dbPut('bgm', { blob, name: file.name });
        if (CR.syncAudioUI) CR.syncAudioUI();
      },
      async clearCustomBgm() {
        if (customBgmEl) { customBgmEl.pause(); customBgmEl = null; }
        if (customBgmUrl) { URL.revokeObjectURL(customBgmUrl); customBgmUrl = null; }
        customBgmName = null;
        bgmPreviewing = false;
        await dbDel('bgm');
        if (CR.syncAudioUI) CR.syncAudioUI();
      },
      async setCustomVoice(file) {
        ensure();
        const blob = new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' });
        applyCustomVoiceBlob(blob, file.name);
        await dbPut('ramVoice', { blob, name: file.name });
        if (CR.syncAudioUI) CR.syncAudioUI();
        playRamVoice();
      },
      async clearCustomVoice() {
        if (customVoiceEl) { customVoiceEl.pause(); customVoiceEl = null; }
        if (customVoiceUrl) { URL.revokeObjectURL(customVoiceUrl); customVoiceUrl = null; }
        customVoiceName = null;
        await dbDel('ramVoice');
        if (CR.syncAudioUI) CR.syncAudioUI();
      },
      toggleBgmPreview() {
        ensure();
        bgmPreviewing = !bgmPreviewing;
        if (bgmPreviewing && customBgmEl && !cfg.muted && cfg.bgmOn) {
          customBgmEl.volume = Math.max(0, Math.min(1, cfg.bgmVol));
          customBgmEl.play().catch(() => {});
        } else if (!bgmPreviewing && customBgmEl) {
          customBgmEl.pause();
        }
        if (CR.syncAudioUI) CR.syncAudioUI();
        return bgmPreviewing;
      },
      stopBgmPreview() {
        bgmPreviewing = false;
        if (CR.syncAudioUI) CR.syncAudioUI();
      },
      startRunMusic() {
        ensure();
        if (!cfg.muted && cfg.bgmOn && customBgmEl) {
          customBgmEl.volume = Math.max(0, Math.min(1, cfg.bgmVol));
          customBgmEl.play().catch(() => {});
        }
      },
      pauseMusic() {
        if (customBgmEl && !customBgmEl.paused && !bgmPreviewing) customBgmEl.pause();
      },

      speak: playRamVoice,
      playRamVoice,

      updateMusic(dt, active, flying = false) {
        if (duckTimer > 0) {
          duckTimer = Math.max(0, duckTimer - dt);
          if (duckTimer <= 0) syncGains();
        }
        const shouldPlay = (active || bgmPreviewing) && !cfg.muted && cfg.bgmOn;
        if (!shouldPlay) {
          if (customBgmEl && !customBgmEl.paused) customBgmEl.pause();
          return;
        }
        ensure();
        if (customBgmEl) {
          customBgmEl.volume = Math.max(0, Math.min(1, cfg.bgmVol * (duckTimer > 0 ? 0.38 : 1.0)));
          if (customBgmEl.paused) customBgmEl.play().catch(() => {});
          return;
        }
        if (!ctx) return;
        musicTimer -= dt;
        if (musicTimer <= 0) {
          musicTimer = flying ? 0.104 : 0.117; // 128 BPM (faster during flight!)
          triggerSynthwaveStep(step++, flying);
        }
      },

      // ---- MOVEMENT SFX ----
      lane() { tone(360, 0.06, 'triangle', 0.14, 560); },
      jump() { tone(270, 0.13, 'square', 0.13, 690); },
      roll() { tone(230, 0.11, 'sawtooth', 0.13, 85, 0, 'sfx', 900); },
      land() { tone(125, 0.07, 'triangle', 0.15, 55); },

      // ---- COLLECTIBLE SFX (DISTINCT & PUNCHY!) ----
      ram(combo = 1, isSky = false) {
        const base = (isSky ? 880 : 680) + Math.min(combo, 14) * 46;
        tone(base, 0.075, 'square', 0.13, base * 1.03);
        tone(base * 1.5, 0.105, 'triangle', 0.12, null, 0.032);
        if (isSky) tone(base * 2.0, 0.09, 'sine', 0.09, null, 0.055);
      },
      gpu() {
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
          tone(n, 0.13, 'square', 0.14, null, i * 0.055);
          tone(n * 0.5, 0.12, 'triangle', 0.10, null, i * 0.055);
        });
      },
      ssdPickup() {
        tone(420, 0.11, 'triangle', 0.15, 980);
        tone(840, 0.14, 'sine', 0.13, 1480, 0.06);
      },
      magnet() {
        tone(180, 0.22, 'sawtooth', 0.13, 520, 0, 'sfx', 1400);
        tone(523.25, 0.12, 'triangle', 0.14, null, 0.07);
        tone(783.99, 0.16, 'triangle', 0.14, null, 0.13);
      },
      overclock() {
        tone(330, 0.12, 'sawtooth', 0.14, 880, 0, 'sfx', 2400);
        tone(660, 0.18, 'square', 0.13, 1320, 0.09);
      },
      ssdOn() {
        tone(220, 0.17, 'sawtooth', 0.16, 880, 0, 'sfx', 2000);
        tone(440, 0.22, 'triangle', 0.14, 1180, 0.05);
      },
      scooterOn() {
        tone(175, 0.18, 'sawtooth', 0.15, 580, 0, 'sfx', 1800);
        tone(392, 0.14, 'square', 0.12, 784, 0.07);
        tone(587.33, 0.18, 'triangle', 0.13, 988, 0.13);
      },
      jetpackOn() {
        noiseBurst(0.32, 'bandpass', 650, 0.22, 0);
        tone(150, 0.26, 'sawtooth', 0.16, 760, 0, 'sfx', 1900);
        tone(523.25, 0.14, 'square', 0.13, null, 0.09);
        tone(783.99, 0.16, 'square', 0.13, null, 0.16);
        tone(1046.5, 0.22, 'triangle', 0.15, null, 0.23);
      },
      boosterOn() {
        [440, 554.37, 659.25, 880, 1108.73].forEach((n, i) => {
          tone(n, 0.12, 'triangle', 0.14, n * 1.04, i * 0.048);
        });
      },
      mysteryBox() {
        [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((n, i) => {
          tone(n, 0.12, 'square', 0.13, null, i * 0.052);
        });
      },
      siren() {
        tone(740, 0.13, 'square', 0.11, 980);
        tone(980, 0.13, 'square', 0.11, 740, 0.13);
      },
      emp() {
        noiseBurst(0.24, 'lowpass', 900, 0.22, 0);
        tone(620, 0.25, 'sawtooth', 0.18, 55);
        tone(300, 0.22, 'square', 0.14, 40, 0.05);
      },
      stumble() {
        noiseBurst(0.10, 'lowpass', 550, 0.16, 0);
        tone(185, 0.16, 'sawtooth', 0.17, 62);
      },
      attackWarn() {
        tone(920, 0.07, 'square', 0.11);
        tone(920, 0.07, 'square', 0.11, null, 0.11);
      },
      arrest() {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => tone(n, 0.14, 'square', 0.15, null, i * 0.065));
      },
      caught() {
        [320, 260, 200, 135].forEach((n, i) => tone(n, 0.16, 'sawtooth', 0.16, null, i * 0.12));
      }
    };
  })();

  CR.AudioEngine = AudioEngine;
})();
