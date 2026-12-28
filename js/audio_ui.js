(() => {
  'use strict';
  const CR = (window.CR = window.CR || {});
  const { AudioEngine, setIcon, hydrateIcons } = CR;

  hydrateIcons();

  function syncAudioUI() {
    const c = AudioEngine.getConfig();

    const setTog = (id, label, on) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = `${label}: ${on ? 'ON' : 'OFF'}`;
      el.classList.toggle('active', on);
    };

    setTog('toggle-bgm', 'MUSIC', c.bgmOn);
    setTog('toggle-sfx', 'SFX', c.sfxOn);
    setTog('toggle-voice', 'RAM VOICE', c.voiceOn);

    const bgmSlider = document.getElementById('slider-bgm-vol');
    const sfxSlider = document.getElementById('slider-sfx-vol');
    if (bgmSlider) bgmSlider.value = Math.round(c.bgmVol * 100);
    if (sfxSlider) sfxSlider.value = Math.round(c.sfxVol * 100);

    const bgmPct = document.getElementById('txt-bgm-vol');
    const sfxPct = document.getElementById('txt-sfx-vol');
    if (bgmPct) bgmPct.textContent = `${Math.round(c.bgmVol * 100)}%`;
    if (sfxPct) sfxPct.textContent = `${Math.round(c.sfxVol * 100)}%`;

    const bgmName = document.getElementById('audio-bgm-name');
    if (bgmName) bgmName.textContent = c.customBgmName ? `CUSTOM: ${c.customBgmName}` : 'BUILT-IN: 128 BPM SYNTHWAVE';

    const voiceName = document.getElementById('audio-voice-name');
    if (voiceName) {
      voiceName.textContent = c.customVoiceName
        ? `CUSTOM: ${c.customVoiceName}`
        : (c.voiceMode === 'tts' ? 'SYSTEM SPEECH (TTS)' : 'BUILT-IN: MEGAPHONE WAV');
    }

    const prevBtn = document.getElementById('btn-preview-bgm');
    if (prevBtn) {
      prevBtn.textContent = c.bgmPreviewing ? 'STOP PREVIEW' : 'PREVIEW';
      prevBtn.classList.toggle('active', c.bgmPreviewing);
    }

    const mBuilt = document.getElementById('voice-mode-builtin');
    const mTts = document.getElementById('voice-mode-tts');
    if (mBuilt) mBuilt.classList.toggle('active', !c.customVoiceName && c.voiceMode === 'builtin');
    if (mTts) mTts.classList.toggle('active', !c.customVoiceName && c.voiceMode === 'tts');

    const muteIco = document.getElementById('mute-ico');
    if (muteIco) setIcon(muteIco, c.muted ? 'soundOff' : 'soundOn', 15);

    const sBgm = document.getElementById('start-bgm-lbl');
    if (sBgm) sBgm.textContent = c.customBgmName ? 'Music: Custom' : 'Custom Music';
    const sVoice = document.getElementById('start-voice-lbl');
    if (sVoice) sVoice.textContent = c.customVoiceName ? 'RAM Voice: Custom' : 'Custom RAM Voice';
  }

  CR.syncAudioUI = syncAudioUI;

  const bind = (id, ev, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(ev, fn);
  };

  bind('toggle-bgm', 'click', () => { AudioEngine.ensure(); AudioEngine.setConfig({ bgmOn: !AudioEngine.getConfig().bgmOn }); });
  bind('toggle-sfx', 'click', () => { AudioEngine.ensure(); AudioEngine.setConfig({ sfxOn: !AudioEngine.getConfig().sfxOn }); });
  bind('toggle-voice', 'click', () => { AudioEngine.ensure(); AudioEngine.setConfig({ voiceOn: !AudioEngine.getConfig().voiceOn }); });

  bind('slider-bgm-vol', 'input', (e) => {
    AudioEngine.setConfig({ bgmVol: parseInt(e.target.value, 10) / 100 });
  });
  bind('slider-sfx-vol', 'input', (e) => {
    AudioEngine.setConfig({ sfxVol: parseInt(e.target.value, 10) / 100 });
  });

  bind('bgm-file-input', 'change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    await AudioEngine.setCustomBgm(file);
    if (CR.showToast) CR.showToast('CUSTOM MUSIC SAVED!', '#22d3ee', 'music');
    e.target.value = '';
  });
  bind('btn-preview-bgm', 'click', () => { AudioEngine.toggleBgmPreview(); });
  bind('btn-reset-bgm', 'click', async () => {
    await AudioEngine.clearCustomBgm();
    if (CR.showToast) CR.showToast('RESTORED SYNTHWAVE BGM', '#22d3ee', 'music');
  });

  bind('voice-file-input', 'change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    await AudioEngine.setCustomVoice(file);
    if (CR.showToast) CR.showToast('CUSTOM RAM VOICE SAVED!', '#fbbf24', 'mic');
    e.target.value = '';
  });
  bind('btn-test-voice', 'click', () => { AudioEngine.playRamVoice('Give me your RAM!'); });
  bind('btn-reset-voice', 'click', async () => {
    await AudioEngine.clearCustomVoice();
    AudioEngine.setConfig({ voiceMode: 'builtin' });
    if (CR.showToast) CR.showToast('RESTORED MEGAPHONE WAV', '#fbbf24', 'mic');
    AudioEngine.playRamVoice('Give me your RAM!');
  });
  bind('voice-mode-builtin', 'click', async () => {
    await AudioEngine.clearCustomVoice();
    AudioEngine.setConfig({ voiceMode: 'builtin' });
    AudioEngine.playRamVoice('Give me your RAM!');
  });
  bind('voice-mode-tts', 'click', async () => {
    await AudioEngine.clearCustomVoice();
    AudioEngine.setConfig({ voiceMode: 'tts' });
    AudioEngine.playRamVoice('Give me your RAM!');
  });

  document.querySelectorAll('#sfx-test-pad [data-sfx]').forEach(btn => {
    btn.addEventListener('click', () => {
      AudioEngine.ensure();
      const k = btn.getAttribute('data-sfx');
      if (k === 'ram') AudioEngine.ram(3, false);
      else if (k === 'skyram') AudioEngine.ram(8, true);
      else if (k === 'gpu') AudioEngine.gpu();
      else if (k === 'ssd') AudioEngine.ssdPickup();
      else if (k === 'magnet') AudioEngine.magnet();
      else if (k === 'scooter') AudioEngine.scooterOn();
      else if (k === 'jetpack') AudioEngine.jetpackOn();
      else if (k === 'box') AudioEngine.mysteryBox();
    });
  });

  syncAudioUI();
})();
