/**
 * MiLi の Live House — Creative Coding & Awwwards Interaction Lab
 * Powers:
 * 1. Floating Top Dynamic Island (Scroll-triggered morphing capsule dropdown)
 * 2. Live House Real-Time Web Audio DSP Mixer, Draggable Vinyl Turntable & 3-Mode FFT Visualizer
 * 3. Custom 60fps 2D Rigid-Body Physics Playground (Drag/Throw/Zero-G/Orbit/Beat-Bounce)
 * 4. Interactive 3D Works Coverflow Gallery
 * 5. Magnetic Cursor Pull & Linear-style Spotlight Glow Cards
 */
(function (global) {
  'use strict';

  /* ---------- 1. Floating Dynamic Island ---------- */
  let islandExpanded = false;

  function toggleDynamicIsland(force) {
    const card = document.getElementById('dynamicIslandDropdown');
    const chev = document.getElementById('dynamicIslandChev');
    const btn = document.getElementById('dynamicIslandPill');
    if (!card) return;
    const next = typeof force === 'boolean' ? force : !islandExpanded;
    islandExpanded = next;
    if (next) {
      card.classList.remove('hidden');
      requestAnimationFrame(() => {
        card.classList.remove('opacity-0', 'scale-90', '-translate-y-2');
        card.classList.add('opacity-100', 'scale-100', 'translate-y-0');
      });
      if (chev) chev.classList.add('rotate-180');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    } else {
      card.classList.remove('opacity-100', 'scale-100', 'translate-y-0');
      card.classList.add('opacity-0', 'scale-90', '-translate-y-2');
      if (chev) chev.classList.remove('rotate-180');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      setTimeout(() => {
        if (!islandExpanded) card.classList.add('hidden');
      }, 220);
    }
  }

  function initDynamicIsland() {
    const shell = document.getElementById('miliDynamicIsland');
    if (!shell) return;

    const sectionNames = {
      home: '🏠 首頁大廳',
      about: '🐱 關於 MiLi',
      schedule: '📅 直播行程',
      'vtuber-studio': '🎛️ 互動音樂台',
      works: '🎠 精選作品',
      playground: '🎡 物理遊樂場',
      marshmallow: '🍡 棉花糖箱',
      news: '📰 最新消息',
      contact: '✉️ 聯絡合作',
      social: '🌐 社群連結'
    };

    const sectionIds = Object.keys(sectionNames);

    function onScroll() {
      const show = window.scrollY > 240 || islandExpanded;
      shell.classList.toggle('-translate-y-24', !show);
      shell.classList.toggle('opacity-0', !show);
      shell.classList.toggle('pointer-events-none', !show);
      shell.classList.toggle('translate-y-0', show);
      shell.classList.toggle('opacity-100', show);

      let current = 'home';
      const offset = window.scrollY + 240;
      sectionIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= offset) current = id;
      });
      const label = document.getElementById('islandSectionLabel');
      if (label) label.textContent = sectionNames[current] || '🏠 甜點嶼';
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    document.addEventListener('click', (e) => {
      if (islandExpanded && !shell.contains(e.target)) {
        toggleDynamicIsland(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && islandExpanded) toggleDynamicIsland(false);
    });
  }

  /* ---------- 2. Real-Time Web Audio DSP Mixer + Draggable Vinyl + 3-Mode FFT ---------- */
  let dspCtx = null;
  let dspSource = null;
  let bassFilter = null;
  let toneFilter = null;
  let delayNode = null;
  let delayFeedback = null;
  let wetGain = null;
  let dryGain = null;
  let masterAnalyser = null;
  let dspConnected = false;
  let vizMode = 'bars'; // 'bars' | 'wave' | 'radial'
  let dspVizRaf = null;
  let vinylAngle = 0;
  let vinylDragging = false;
  let vinylLastPointerAngle = 0;
  let lastScratchTime = 0;

  const DSP_PRESETS = {
    stage: {
      name: '🏟️ Live House 舞台',
      desc: '清澈寬闊的現場舞台人聲與樂器平衡',
      bass: 3,
      cutoff: 18000,
      echo: 18,
      speed: 1.0
    },
    bar: {
      name: '🍸 深夜酒吧 Lo-Fi',
      desc: '柔和低通濾波＋0.88x 微醺慢速＋琥珀殘響',
      bass: 5,
      cutoff: 2400,
      echo: 38,
      speed: 0.88
    },
    bassboost: {
      name: '🎸 貝斯低音強化',
      desc: '突出 140Hz 低頻律動，專為 Slap Bass 調校',
      bass: 11,
      cutoff: 14000,
      echo: 10,
      speed: 1.0
    },
    nightcore: {
      name: '⚡ 元氣甜點 Nightcore',
      desc: '1.16x 輕快提速，滿點元氣直播節奏！',
      bass: 2,
      cutoff: 18000,
      echo: 14,
      speed: 1.16
    }
  };

  function getSharedAudio() {
    if (global.MiLiVTuber && typeof global.MiLiVTuber.getBgmAudio === 'function') {
      return global.MiLiVTuber.getBgmAudio();
    }
    return document.getElementById('miliGlobalBgmAudio');
  }

  function ensureDspGraph() {
    const audio = getSharedAudio();
    if (!audio) return null;
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!dspCtx) dspCtx = new Ctx();
      if (dspCtx.state === 'suspended') dspCtx.resume();
      if (dspConnected) return dspCtx;

      dspSource = dspCtx.createMediaElementSource(audio);

      bassFilter = dspCtx.createBiquadFilter();
      bassFilter.type = 'lowshelf';
      bassFilter.frequency.value = 140;
      bassFilter.gain.value = 3;

      toneFilter = dspCtx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.value = 18000;
      toneFilter.Q.value = 0.85;

      delayNode = dspCtx.createDelay(1.0);
      delayNode.delayTime.value = 0.24;
      delayFeedback = dspCtx.createGain();
      delayFeedback.gain.value = 0.34;
      wetGain = dspCtx.createGain();
      wetGain.gain.value = 0.18;
      dryGain = dspCtx.createGain();
      dryGain.gain.value = 0.92;

      masterAnalyser = dspCtx.createAnalyser();
      masterAnalyser.fftSize = 128;
      masterAnalyser.smoothingTimeConstant = 0.82;

      dspSource.connect(bassFilter);
      bassFilter.connect(toneFilter);

      // Dry path
      toneFilter.connect(dryGain);
      dryGain.connect(masterAnalyser);

      // Wet echo loop
      toneFilter.connect(delayNode);
      delayNode.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayNode.connect(wetGain);
      wetGain.connect(masterAnalyser);

      masterAnalyser.connect(dspCtx.destination);
      dspConnected = true;

      // Apply current UI slider settings immediately
      applySliderValuesToDsp();
      return dspCtx;
    } catch (_) {
      return null;
    }
  }

  function applySliderValuesToDsp() {
    const bassEl = document.getElementById('dspBassSlider');
    const cutEl = document.getElementById('dspCutoffSlider');
    const echoEl = document.getElementById('dspEchoSlider');
    const speedEl = document.getElementById('dspSpeedSlider');

    const bassVal = bassEl ? Number(bassEl.value) : 3;
    const cutVal = cutEl ? Number(cutEl.value) : 18000;
    const echoVal = echoEl ? Number(echoEl.value) : 18;
    const speedVal = speedEl ? Number(speedEl.value) : 1.0;

    if (bassFilter && dspCtx) bassFilter.gain.setTargetAtTime(bassVal, dspCtx.currentTime, 0.04);
    if (toneFilter && dspCtx) toneFilter.frequency.setTargetAtTime(cutVal, dspCtx.currentTime, 0.05);
    if (wetGain && dspCtx) wetGain.gain.setTargetAtTime((echoVal / 100) * 0.65, dspCtx.currentTime, 0.05);

    const audio = getSharedAudio();
    if (audio) {
      audio.playbackRate = speedVal;
      if ('preservesPitch' in audio) audio.preservesPitch = false;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = false;
    }

    const bassLbl = document.getElementById('dspBassVal');
    const cutLbl = document.getElementById('dspCutoffVal');
    const echoLbl = document.getElementById('dspEchoVal');
    const speedLbl = document.getElementById('dspSpeedVal');
    if (bassLbl) bassLbl.textContent = `${bassVal >= 0 ? '+' : ''}${bassVal} dB`;
    if (cutLbl) cutLbl.textContent = cutVal >= 1000 ? `${(cutVal / 1000).toFixed(1)} kHz` : `${cutVal} Hz`;
    if (echoLbl) echoLbl.textContent = `${echoVal}%`;
    if (speedLbl) speedLbl.textContent = `${speedVal.toFixed(2)}x`;
  }

  function updateDspParam() {
    ensureDspGraph();
    applySliderValuesToDsp();
  }

  function toggleDspPresetMenu(force) {
    const menu = document.getElementById('dspPresetMenu');
    const chev = document.getElementById('dspPresetChev');
    if (!menu) return;
    const isOpen = !menu.classList.contains('hidden');
    const open = typeof force === 'boolean' ? force : !isOpen;
    menu.classList.toggle('hidden', !open);
    if (chev) chev.classList.toggle('rotate-180', open);
  }

  function applyDspPreset(presetKey) {
    const preset = DSP_PRESETS[presetKey];
    if (!preset) return;
    const bassEl = document.getElementById('dspBassSlider');
    const cutEl = document.getElementById('dspCutoffSlider');
    const echoEl = document.getElementById('dspEchoSlider');
    const speedEl = document.getElementById('dspSpeedSlider');
    if (bassEl) bassEl.value = String(preset.bass);
    if (cutEl) cutEl.value = String(preset.cutoff);
    if (echoEl) echoEl.value = String(preset.echo);
    if (speedEl) speedEl.value = String(preset.speed);

    const lbl = document.getElementById('dspPresetLabel');
    if (lbl) lbl.textContent = preset.name;
    toggleDspPresetMenu(false);

    ensureDspGraph();
    applySliderValuesToDsp();

    if (global.MiLiVTuber) {
      global.MiLiVTuber.showToast(`調音台已套用：${preset.name}`, '🎛️');
    }
  }

  function toggleLabPlay() {
    ensureDspGraph();
    if (global.MiLiVTuber) global.MiLiVTuber.toggleBgmPlay();
    syncLabAndIslandUI();
    ensureDspVizLoop();
  }

  function switchVizMode(mode, btn) {
    vizMode = mode;
    document.querySelectorAll('.viz-mode-btn').forEach((b) => {
      const active = b.getAttribute('data-viz-mode') === mode;
      b.classList.toggle('bg-[#D84339]', active);
      b.classList.toggle('text-white', active);
      b.classList.toggle('bg-[#FFF9ED]', !active);
      b.classList.toggle('text-[#5D4037]', !active);
    });
    if (btn) btn.blur();
    ensureDspVizLoop();
  }

  function playVinylScratchBlip(speed) {
    try {
      const ctx = ensureDspGraph();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - lastScratchTime < 0.08) return;
      lastScratchTime = now;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const base = Math.min(720, Math.max(160, 260 + Math.abs(speed) * 420));
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.055);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } catch (_) {}
  }

  function initDraggableVinyl() {
    const disc = document.getElementById('vinylDiscInteractive');
    if (!disc) return;

    function getAngle(e) {
      const rect = disc.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.atan2(e.clientY - cy, e.clientX - cx);
    }

    disc.addEventListener('pointerdown', (e) => {
      vinylDragging = true;
      vinylLastPointerAngle = getAngle(e);
      disc.setPointerCapture && disc.setPointerCapture(e.pointerId);
      ensureDspGraph();
    });

    disc.addEventListener('pointermove', (e) => {
      if (!vinylDragging) return;
      const cur = getAngle(e);
      let delta = cur - vinylLastPointerAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      vinylLastPointerAngle = cur;

      vinylAngle += (delta * 180) / Math.PI;
      disc.style.transform = `rotate(${vinylAngle.toFixed(1)}deg)`;

      const audio = getSharedAudio();
      if (audio && isFinite(audio.duration) && audio.duration > 0) {
        const nextTime = (audio.currentTime + delta * 1.4 + audio.duration) % audio.duration;
        audio.currentTime = nextTime;
      }
      if (Math.abs(delta) > 0.09) playVinylScratchBlip(delta);
    });

    function endDrag() {
      vinylDragging = false;
    }
    disc.addEventListener('pointerup', endDrag);
    disc.addEventListener('pointercancel', endDrag);
  }

  function syncLabAndIslandUI() {
    const audio = getSharedAudio();
    const isPlaying = !!(audio && !audio.paused);
    const track = global.MiLiVTuber && typeof global.MiLiVTuber.getCurrentTrack === 'function'
      ? global.MiLiVTuber.getCurrentTrack()
      : { title: '甜點嶼的微風', subtitle: '108 BPM', cover: 'assets/work_sweet_breeze.jpg' };

    const tonearm = document.getElementById('vinylTonearm');
    const labCover = document.getElementById('vinylCenterCover');
    const labPlay = document.getElementById('labPlayBtn');
    const labTitle = document.getElementById('labTrackTitle');
    if (tonearm) tonearm.style.transform = isPlaying ? 'rotate(12deg)' : 'rotate(-16deg)';
    if (labCover && track.cover) labCover.src = track.cover;
    if (labPlay) labPlay.textContent = isPlaying ? '⏸ 暫停唱盤' : '▶ 啟動黑膠唱盤';
    if (labTitle) labTitle.textContent = track.title;

    // Sync Dynamic Island
    const islandTrack = document.getElementById('islandTrackTitle');
    const islandExpandedTrack = document.getElementById('islandExpandedTrack');
    const islandPlay = document.getElementById('islandPlayBtn');
    const islandVinyl = document.getElementById('islandVinyl');
    const islandEq = document.getElementById('islandEqBars');
    if (islandTrack) islandTrack.textContent = isPlaying ? track.title.split(' (')[0] : 'MiLi 互動動態島';
    if (islandExpandedTrack) islandExpandedTrack.textContent = track.title;
    if (islandPlay) islandPlay.textContent = isPlaying ? '⏸' : '▶';
    if (islandVinyl) islandVinyl.style.animationPlayState = isPlaying ? 'running' : 'paused';
    if (islandEq) islandEq.classList.toggle('eq-playing', isPlaying);
  }

  function getLiveBeatEnergy() {
    if (!masterAnalyser) return 0;
    const data = new Uint8Array(masterAnalyser.frequencyBinCount);
    masterAnalyser.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < 8; i++) sum += data[i];
    return sum / (8 * 255);
  }

  function ensureDspVizLoop() {
    if (dspVizRaf) return;
    const canvas = document.getElementById('dspVizCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let phase = 0;
    const freqData = new Uint8Array(64);
    const timeData = new Uint8Array(128);

    function render() {
      const panel = document.getElementById('studioPanel-lab');
      const visible = panel && !panel.classList.contains('hidden');
      const audio = getSharedAudio();
      const playing = !!(audio && !audio.paused);

      // Spin vinyl smoothly while playing and not dragged
      if (playing && !vinylDragging) {
        const disc = document.getElementById('vinylDiscInteractive');
        if (disc) {
          vinylAngle = (vinylAngle + 1.15 * (audio.playbackRate || 1)) % 360;
          disc.style.transform = `rotate(${vinylAngle.toFixed(1)}deg)`;
        }
      }

      if (visible) {
        const w = canvas.width;
        const h = canvas.height;
        const isNight = document.body.classList.contains('night-livehouse');
        ctx.clearRect(0, 0, w, h);

        // Background gradient
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, isNight ? '#1D1411' : '#FFFDF8');
        bg.addColorStop(1, isNight ? '#2B1D17' : '#FFF4D6');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        phase += playing ? 0.11 : 0.03;

        if (masterAnalyser && playing) {
          masterAnalyser.getByteFrequencyData(freqData);
          masterAnalyser.getByteTimeDomainData(timeData);
        }

        if (vizMode === 'bars') {
          const count = 32;
          const gap = 5;
          const barW = (w - 28 - gap * (count - 1)) / count;
          for (let i = 0; i < count; i++) {
            let norm = (Math.sin(phase + i * 0.36) * 0.5 + 0.5) * 0.22 + 0.08;
            if (masterAnalyser && playing) {
              norm = Math.max(0.08, freqData[i] / 255);
            } else if (playing) {
              norm = 0.18 + (Math.sin(phase * 1.4 + i * 0.5) * 0.5 + 0.5) * 0.55;
            }
            const bh = Math.max(6, norm * (h - 24));
            const x = 14 + i * (barW + gap);
            const y = h - 10 - bh;
            const grad = ctx.createLinearGradient(0, y, 0, h);
            grad.addColorStop(0, '#D84339');
            grad.addColorStop(0.5, '#FDB833');
            grad.addColorStop(1, isNight ? '#8D6E63' : '#FFE49E');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, y, barW, bh, 4) : ctx.fillRect(x, y, barW, bh);
            ctx.fill();
          }
        } else if (vizMode === 'wave') {
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#FDB833';
          ctx.shadowColor = 'rgba(253, 184, 51, 0.55)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          const len = 96;
          for (let i = 0; i < len; i++) {
            const x = (i / (len - 1)) * w;
            let amp = Math.sin(phase * 1.6 + i * 0.22) * (playing ? 26 : 10) + Math.cos(phase + i * 0.09) * 6;
            if (masterAnalyser && playing) {
              const sample = (timeData[i] - 128) / 128;
              amp = sample * (h * 0.44);
            }
            const y = h / 2 + amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Radial star ring
          const cx = w / 2;
          const cy = h / 2;
          const baseR = 32;
          const spokes = 36;
          ctx.strokeStyle = isNight ? 'rgba(253,184,51,0.35)' : 'rgba(216,67,57,0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
          ctx.stroke();

          for (let i = 0; i < spokes; i++) {
            const a = (i / spokes) * Math.PI * 2 - Math.PI / 2;
            let val = (Math.sin(phase * 1.3 + i * 0.5) * 0.5 + 0.5) * 0.3 + 0.1;
            if (masterAnalyser && playing) {
              val = Math.max(0.1, freqData[i % 32] / 255);
            } else if (playing) {
              val = 0.25 + (Math.cos(phase * 1.7 - i * 0.4) * 0.5 + 0.5) * 0.5;
            }
            const r2 = baseR + 8 + val * 32;
            ctx.strokeStyle = i % 3 === 0 ? '#D84339' : '#FDB833';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * (baseR + 3), cy + Math.sin(a) * (baseR + 3));
            ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
            ctx.stroke();
          }
        }
      }
      dspVizRaf = requestAnimationFrame(render);
    }
    dspVizRaf = requestAnimationFrame(render);
  }

  /* ---------- 3. 2D Rigid-Body Physics Playground (#physicsStage) ---------- */
  const PHYSICS_MODES = {
    normal: { name: '🌍 甜點嶼標準重力', desc: '真實重力彈跳・可抓起任意徽章大力拋擲！' },
    zero: { name: '🪐 外太空無重力漂浮', desc: '失重飄浮宇宙・輕推就會彈射碰撞！' },
    orbit: { name: '🧲 滑鼠引力黑洞', desc: '移動滑鼠，所有小幽靈與甜點將繞著游標公轉！' },
    beat: { name: '⚡ 音樂節拍彈跳模式', desc: '配合背景音樂低音節奏自動彈跳狂歡！' }
  };

  const STICKER_TEMPLATES = [
    { kind: 'avatar', label: 'MiLi', bg: '#FDB833', border: '#FFFFFF', r: 30 },
    { kind: 'emoji', icon: '👻', bg: '#FFF9ED', border: '#FDB833', r: 24 },
    { kind: 'emoji', icon: '🍊', bg: '#FFE0B2', border: '#FF8800', r: 23 },
    { kind: 'emoji', icon: '🎸', bg: '#3D261D', border: '#FDB833', r: 26 },
    { kind: 'emoji', icon: '🍰', bg: '#FFE4E6', border: '#D84339', r: 24 },
    { kind: 'emoji', icon: '🎵', bg: '#FFF0C7', border: '#D84339', r: 22 },
    { kind: 'emoji', icon: '🍭', bg: '#E0F2FE', border: '#38BDF8', r: 24 },
    { kind: 'emoji', icon: '✨', bg: '#FEF3C7', border: '#FDB833', r: 21 }
  ];

  let physCanvas = null;
  let physCtx = null;
  let physBodies = [];
  let physMode = 'normal';
  let physRunning = false;
  let physRaf = null;
  let physDragBody = null;
  let physPointer = { x: 0, y: 0, vx: 0, vy: 0, inside: false };
  let physAvatarImg = null;
  let physBeatTick = 0;

  function spawnStickerBody(tpl, x, y) {
    return {
      ...tpl,
      x: x !== undefined ? x : 60 + Math.random() * ((physCanvas ? physCanvas.width : 720) - 120),
      y: y !== undefined ? y : 30 + Math.random() * 110,
      vx: (Math.random() - 0.5) * 4,
      vy: (Math.random() - 0.5) * 2,
      angle: (Math.random() - 0.5) * 0.6,
      vAngle: (Math.random() - 0.5) * 0.04
    };
  }

  function resetPhysicsPlayground() {
    if (!physCanvas) return;
    physBodies = [];
    for (let i = 0; i < 14; i++) {
      const tpl = STICKER_TEMPLATES[i % STICKER_TEMPLATES.length];
      physBodies.push(spawnStickerBody(tpl));
    }
    updatePhysicsCounter();
  }

  function dropMoreStickers() {
    if (!physCanvas) return;
    if (physBodies.length >= 28) {
      if (global.MiLiVTuber) global.MiLiVTuber.showToast('桌面已經滿滿的 28 顆甜點小幽靈囉！試著搖晃桌面吧 💥', '🍰');
      return;
    }
    for (let i = 0; i < 3; i++) {
      const tpl = STICKER_TEMPLATES[Math.floor(Math.random() * STICKER_TEMPLATES.length)];
      physBodies.push(spawnStickerBody(tpl, 80 + Math.random() * (physCanvas.width - 160), 28));
    }
    updatePhysicsCounter();
    if (global.MiLiVTuber) global.MiLiVTuber.showToast('又投下 3 顆互動貼紙囉！直接抓起來丟看看 ✨', '🎡');
  }

  function shakePhysicsPlayground() {
    physBodies.forEach((b) => {
      b.vx += (Math.random() - 0.5) * 18;
      b.vy -= 8 + Math.random() * 12;
      b.vAngle += (Math.random() - 0.5) * 0.35;
    });
    if (global.MiLiVTuber) global.MiLiVTuber.showToast('轟隆隆！甜點嶼桌面大搖晃 💥', '💥');
  }

  function togglePhysicsModeMenu(force) {
    const menu = document.getElementById('physicsModeMenu');
    const chev = document.getElementById('physicsModeChev');
    if (!menu) return;
    const isOpen = !menu.classList.contains('hidden');
    const open = typeof force === 'boolean' ? force : !isOpen;
    menu.classList.toggle('hidden', !open);
    if (chev) chev.classList.toggle('rotate-180', open);
  }

  function setPhysicsMode(modeKey) {
    if (!PHYSICS_MODES[modeKey]) return;
    physMode = modeKey;
    const lbl = document.getElementById('physicsModeLabel');
    const desc = document.getElementById('physicsModeDesc');
    if (lbl) lbl.textContent = PHYSICS_MODES[modeKey].name;
    if (desc) desc.textContent = PHYSICS_MODES[modeKey].desc;
    togglePhysicsModeMenu(false);

    if (modeKey === 'zero') {
      physBodies.forEach((b) => {
        b.vx += (Math.random() - 0.5) * 5;
        b.vy -= 2 + Math.random() * 4;
      });
    } else if (modeKey === 'beat') {
      shakePhysicsPlayground();
    }
    if (global.MiLiVTuber) global.MiLiVTuber.showToast(`物理世界切換為：${PHYSICS_MODES[modeKey].name}`, '🎡');
  }

  function updatePhysicsCounter() {
    const el = document.getElementById('physicsCountBadge');
    if (el) el.textContent = `${physBodies.length} 個物件`;
  }

  function stepPhysics() {
    if (!physCanvas || !physCtx) return;
    const w = physCanvas.width;
    const h = physCanvas.height;
    const isNight = document.body.classList.contains('night-livehouse');

    // Clear & warm styled backdrop
    physCtx.clearRect(0, 0, w, h);
    const bg = physCtx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, isNight ? '#1D1411' : '#FFFDF8');
    bg.addColorStop(1, isNight ? '#2C1E18' : '#FFF3D1');
    physCtx.fillStyle = bg;
    physCtx.fillRect(0, 0, w, h);

    // Subtle decorative center watermark
    physCtx.save();
    physCtx.fillStyle = isNight ? 'rgba(253, 184, 51, 0.08)' : 'rgba(216, 67, 57, 0.06)';
    physCtx.font = '900 28px "Varela Round", "Noto Sans TC", sans-serif';
    physCtx.textAlign = 'center';
    physCtx.fillText('MiLi SWEET ISLAND PHYSICS', w / 2, h / 2 + 10);
    physCtx.restore();

    // Beat impulse check
    physBeatTick += 1;
    let beatKick = 0;
    if (physMode === 'beat') {
      const energy = getLiveBeatEnergy();
      if (energy > 0.48 && physBeatTick % 10 === 0) {
        beatKick = 7 + energy * 10;
      } else if (energy === 0 && physBeatTick % 36 === 0) {
        beatKick = 9.5;
      }
    }

    // Integrate forces
    for (let i = 0; i < physBodies.length; i++) {
      const b = physBodies[i];
      if (b === physDragBody) {
        b.x = Math.max(b.r, Math.min(w - b.r, physPointer.x));
        b.y = Math.max(b.r, Math.min(h - b.r, physPointer.y));
        b.vx = physPointer.vx * 0.65;
        b.vy = physPointer.vy * 0.65;
        continue;
      }

      if (physMode === 'normal' || physMode === 'beat') {
        b.vy += 0.36;
        b.vx *= 0.992;
        b.vy *= 0.994;
        if (beatKick > 0 && b.y > h - b.r - 45) {
          b.vy -= beatKick * (0.7 + Math.random() * 0.5);
          b.vx += (Math.random() - 0.5) * 4;
        }
      } else if (physMode === 'zero') {
        b.vx *= 0.998;
        b.vy *= 0.998;
        if (Math.hypot(b.vx, b.vy) < 0.4) {
          b.vx += (Math.random() - 0.5) * 0.2;
          b.vy += (Math.random() - 0.5) * 0.2;
        }
      } else if (physMode === 'orbit') {
        const tx = physPointer.inside ? physPointer.x : w / 2;
        const ty = physPointer.inside ? physPointer.y : h / 2;
        const dx = tx - b.x;
        const dy = ty - b.y;
        const dist = Math.max(26, Math.hypot(dx, dy));
        // Pull + tangential swirl
        b.vx += (dx / dist) * 0.45 - (dy / dist) * 0.18;
        b.vy += (dy / dist) * 0.45 + (dx / dist) * 0.18;
        b.vx *= 0.965;
        b.vy *= 0.965;
      }

      b.x += b.vx;
      b.y += b.vy;
      b.angle += b.vAngle;
      b.vAngle *= 0.985;

      // Wall bounce
      const bounce = physMode === 'zero' ? 0.94 : 0.72;
      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * bounce;
      } else if (b.x + b.r > w) {
        b.x = w - b.r;
        b.vx = -Math.abs(b.vx) * bounce;
      }
      if (b.y - b.r < 0) {
        b.y = b.r;
        b.vy = Math.abs(b.vy) * bounce;
      } else if (b.y + b.r > h) {
        b.y = h - b.r;
        b.vy = -Math.abs(b.vy) * bounce;
        b.vAngle += b.vx * 0.004;
      }
    }

    // Circle-circle elastic collisions
    for (let i = 0; i < physBodies.length; i++) {
      for (let j = i + 1; j < physBodies.length; j++) {
        const a = physBodies[i];
        const b = physBodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.52;
          if (a !== physDragBody) { a.x -= nx * overlap; a.y -= ny * overlap; }
          if (b !== physDragBody) { b.x += nx * overlap; b.y += ny * overlap; }

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const impulse = -(1 + 0.76) * vn * 0.5;
            if (a !== physDragBody) { a.vx -= impulse * nx; a.vy -= impulse * ny; }
            if (b !== physDragBody) { b.vx += impulse * nx; b.vy += impulse * ny; }
          }
        }
      }
    }

    // Orbit cursor halo
    if (physMode === 'orbit' && physPointer.inside) {
      physCtx.save();
      const grad = physCtx.createRadialGradient(physPointer.x, physPointer.y, 4, physPointer.x, physPointer.y, 68);
      grad.addColorStop(0, 'rgba(253, 184, 51, 0.45)');
      grad.addColorStop(1, 'rgba(253, 184, 51, 0)');
      physCtx.fillStyle = grad;
      physCtx.beginPath();
      physCtx.arc(physPointer.x, physPointer.y, 68, 0, Math.PI * 2);
      physCtx.fill();
      physCtx.restore();
    }

    // Draw bodies
    for (let i = 0; i < physBodies.length; i++) {
      const b = physBodies[i];
      physCtx.save();
      physCtx.translate(b.x, b.y);
      physCtx.rotate(b.angle);

      physCtx.shadowColor = isNight ? 'rgba(0,0,0,0.45)' : 'rgba(93,64,55,0.18)';
      physCtx.shadowBlur = 8;
      physCtx.shadowOffsetY = 3;

      physCtx.beginPath();
      physCtx.arc(0, 0, b.r, 0, Math.PI * 2);
      physCtx.fillStyle = b.bg;
      physCtx.fill();
      physCtx.lineWidth = 3;
      physCtx.strokeStyle = b.border;
      physCtx.stroke();
      physCtx.shadowBlur = 0;
      physCtx.shadowOffsetY = 0;

      if (b.kind === 'avatar' && physAvatarImg && physAvatarImg.complete && physAvatarImg.naturalWidth > 0) {
        physCtx.save();
        physCtx.beginPath();
        physCtx.arc(0, 0, b.r - 2, 0, Math.PI * 2);
        physCtx.clip();
        physCtx.drawImage(physAvatarImg, -(b.r - 2), -(b.r - 2), (b.r - 2) * 2, (b.r - 2) * 2);
        physCtx.restore();
      } else {
        physCtx.font = `${Math.round(b.r * 1.05)}px sans-serif`;
        physCtx.textAlign = 'center';
        physCtx.textBaseline = 'middle';
        physCtx.fillText(b.icon || '✨', 0, 1);
      }

      physCtx.restore();
    }

    if (physRunning) physRaf = requestAnimationFrame(stepPhysics);
  }

  function initPhysicsPlayground() {
    physCanvas = document.getElementById('physicsStage');
    if (!physCanvas) return;
    physCtx = physCanvas.getContext('2d');

    physAvatarImg = new Image();
    physAvatarImg.src = 'assets/mili-avatar.jpg';

    function fitCanvas() {
      const wrap = physCanvas.parentElement;
      if (!wrap) return;
      const targetW = Math.max(300, Math.min(820, wrap.clientWidth));
      physCanvas.width = targetW;
      physCanvas.height = window.innerWidth < 640 ? 270 : 320;
    }
    fitCanvas();
    resetPhysicsPlayground();

    window.addEventListener('resize', () => {
      fitCanvas();
      physBodies.forEach((b) => {
        b.x = Math.min(b.x, physCanvas.width - b.r);
        b.y = Math.min(b.y, physCanvas.height - b.r);
      });
    }, { passive: true });

    function getCanvasPt(e) {
      const rect = physCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * physCanvas.width,
        y: ((e.clientY - rect.top) / rect.height) * physCanvas.height
      };
    }

    physCanvas.addEventListener('pointerdown', (e) => {
      const pt = getCanvasPt(e);
      physPointer.x = pt.x;
      physPointer.y = pt.y;
      physPointer.vx = 0;
      physPointer.vy = 0;
      physPointer.inside = true;
      for (let i = physBodies.length - 1; i >= 0; i--) {
        const b = physBodies[i];
        if (Math.hypot(b.x - pt.x, b.y - pt.y) <= b.r + 8) {
          physDragBody = b;
          physCanvas.setPointerCapture && physCanvas.setPointerCapture(e.pointerId);
          break;
        }
      }
      if (!physDragBody) {
        // Click empty space to spawn a bouncy ripple kick!
        physBodies.forEach((b) => {
          const dx = b.x - pt.x;
          const dy = b.y - pt.y;
          const d = Math.max(20, Math.hypot(dx, dy));
          if (d < 150) {
            b.vx += (dx / d) * 9;
            b.vy += (dy / d) * 9 - 4;
          }
        });
      }
    });

    physCanvas.addEventListener('pointermove', (e) => {
      const pt = getCanvasPt(e);
      physPointer.vx = pt.x - physPointer.x;
      physPointer.vy = pt.y - physPointer.y;
      physPointer.x = pt.x;
      physPointer.y = pt.y;
      physPointer.inside = true;
    });

    function releaseDrag() {
      physDragBody = null;
    }
    physCanvas.addEventListener('pointerup', releaseDrag);
    physCanvas.addEventListener('pointercancel', releaseDrag);
    physCanvas.addEventListener('pointerleave', () => {
      physPointer.inside = false;
      physDragBody = null;
    });

    // Only animate while visible on screen for crisp performance
    if ('IntersectionObserver' in global) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !physRunning) {
            physRunning = true;
            physRaf = requestAnimationFrame(stepPhysics);
          } else if (!entry.isIntersecting && physRunning) {
            physRunning = false;
            if (physRaf) cancelAnimationFrame(physRaf);
          }
        });
      }, { threshold: 0.05 });
      io.observe(physCanvas);
    } else {
      physRunning = true;
      physRaf = requestAnimationFrame(stepPhysics);
    }
  }

  /* ---------- 4. 3D Works Coverflow Gallery ---------- */
  const COVERFLOW_WORKS = [
    { id: 'live-concert-2027', type: 'showcase', title: '甜點嶼初配信 Live 演唱會', badge: '✨ 特別公演 Live', img: 'assets/work_live_concert.jpg', desc: '金色蜂蜜舞台與麻糬小幽靈合唱的感動瞬間，收錄《甜點嶼的微風》現場版。' },
    { id: 'cover-love-trial', type: 'showcase', title: '戀愛裁判 (Bass & Vocal Cover)', badge: '🎸 貝斯翻彈 MV', img: 'assets/work_bass_cover.jpg', desc: '親自錄製電貝斯低音線與活潑和聲編排，人氣翻彈代表作！' },
    { id: 'orig-sweet-breeze', type: 'showcase', title: '甜點嶼的微風 (1st Original)', badge: '🎵 原創單曲', img: 'assets/work_sweet_breeze.jpg', desc: '詞曲・貝斯編曲：MiLi｜描繪午後海風與甜點香氣的原創主打。' },
    { id: 'orig-citrus-soda', type: 'showcase', title: '柑橘汽水夜曲 (City-Pop)', badge: '🍊 2nd Original', img: 'assets/work_citrus_soda.jpg', desc: '獻給深夜小星星的都會律動貝斯＆氣泡電鋼琴原創曲。' },
    { id: 'summer-art', type: 'image', title: '全新插畫系列「夏日祭典」', badge: '🎆 原創插畫', img: 'assets/work_summer_festival.jpg', desc: '柑橘花紋浴衣與煙火祭典企劃主視覺，預計印製活動限定明信片。' },
    { id: 'anim-overture', type: 'showcase', title: '甜點嶼星光序曲 (動畫短片)', badge: '🎬 原創動畫', img: 'assets/work_animation_short.jpg', desc: '以棒棒糖化作指揮棒喚起金色樂譜與麻糬小幽靈共舞的形象動畫。' },
    { id: 'stream-rhythm', type: 'showcase', title: '世界計畫 Master FULL COMBO', badge: '🎮 音遊實況', img: 'assets/work_game_rhythm.jpg', desc: '戴上柑橘貓耳耳機挑戰高速譜面的高能實況精華！' },
    { id: 'merch-art', type: 'image', title: '官方原創周邊第一彈設計', badge: '🛍️ 官方周邊', img: 'assets/work_merch_showcase.jpg', desc: '包含 Q 版棒棒糖壓克力立牌、柑橘小幽靈胸章與手繪帆布提袋。' },
    { id: 'live-marshmallow', type: 'showcase', title: '週末棉花糖雜談＆繪圖台', badge: '🎙️ LIVE 存檔', img: 'assets/work_cozy_marshmallow.jpg', desc: '邊喝榛果拿鐵邊畫新圖、回覆小星星棉花糖的治癒存檔。' }
  ];

  let cfIndex = 1;
  let cfTouchStartX = 0;

  function switchWorksViewMode(mode) {
    const folderView = document.getElementById('folder-view');
    const itemsView = document.getElementById('items-view');
    const portfolioHeader = document.getElementById('portfolio-header');
    const cfView = document.getElementById('worksCoverflowView');

    document.querySelectorAll('.works-mode-btn').forEach((btn) => {
      const active = btn.getAttribute('data-works-mode') === mode;
      btn.classList.toggle('bg-[#D84339]', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('shadow-sm', active);
      btn.classList.toggle('bg-white', !active);
      btn.classList.toggle('text-[#5D4037]', !active);
    });

    if (mode === 'folders') {
      if (cfView) cfView.classList.add('hidden');
      if (itemsView) itemsView.classList.add('hidden');
      if (portfolioHeader) portfolioHeader.classList.add('hidden');
      if (folderView) folderView.classList.remove('hidden');
    } else if (mode === 'all') {
      if (cfView) cfView.classList.add('hidden');
      if (typeof global.openAllWorksView === 'function') global.openAllWorksView();
    } else if (mode === 'coverflow') {
      if (folderView) folderView.classList.add('hidden');
      if (itemsView) itemsView.classList.add('hidden');
      if (portfolioHeader) portfolioHeader.classList.add('hidden');
      if (cfView) cfView.classList.remove('hidden');
      renderCoverflow();
    }
  }

  function renderCoverflow() {
    const stage = document.getElementById('coverflowStage');
    const titleEl = document.getElementById('coverflowActiveTitle');
    const descEl = document.getElementById('coverflowActiveDesc');
    const badgeEl = document.getElementById('coverflowActiveBadge');
    const dotsEl = document.getElementById('coverflowDots');
    if (!stage) return;

    const total = COVERFLOW_WORKS.length;
    if (!stage.dataset.built) {
      stage.dataset.built = '1';
      stage.innerHTML = COVERFLOW_WORKS.map((w, idx) => `
        <button type="button" data-cf-idx="${idx}" onclick="window.MiLiCreativeLab.selectCoverflow(${idx})" class="cf-card cursor-hover-target absolute top-1/2 left-1/2 w-[230px] sm:w-[270px] h-[175px] sm:h-[205px] rounded-2xl overflow-hidden border-4 border-white shadow-2xl transition-all duration-500 ease-out focus:outline-none">
          <img src="${w.img}" alt="${w.title}" class="w-full h-full object-cover pointer-events-none">
          <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3 text-left">
            <span class="inline-block text-[10px] font-black bg-[#FDB833] text-[#241712] px-2 py-0.5 rounded-full mb-1">${w.badge}</span>
            <div class="text-xs sm:text-sm font-black text-white truncate">${w.title}</div>
          </div>
        </button>
      `).join('');

      stage.addEventListener('pointerdown', (e) => { cfTouchStartX = e.clientX; });
      stage.addEventListener('pointerup', (e) => {
        const diff = e.clientX - cfTouchStartX;
        if (Math.abs(diff) > 45) stepCoverflow(diff < 0 ? 1 : -1);
      });
    }

    const cards = stage.querySelectorAll('.cf-card');
    const spacing = window.innerWidth < 640 ? 115 : 170;
    cards.forEach((card, idx) => {
      let offset = idx - cfIndex;
      if (offset > total / 2) offset -= total;
      if (offset < -total / 2) offset += total;
      const abs = Math.abs(offset);
      const visible = abs <= 2;
      const tx = offset * spacing;
      const tz = -abs * 120;
      const ry = Math.max(-42, Math.min(42, -offset * 28));
      const scale = abs === 0 ? 1.06 : Math.max(0.72, 1 - abs * 0.16);
      card.style.transform = `translate(-50%, -50%) translateX(${tx}px) translateZ(${tz}px) rotateY(${ry}deg) scale(${scale})`;
      card.style.zIndex = String(30 - abs * 5);
      card.style.opacity = visible ? String(abs === 0 ? 1 : Math.max(0.42, 0.85 - abs * 0.22)) : '0';
      card.style.pointerEvents = visible ? 'auto' : 'none';
      card.style.borderColor = abs === 0 ? '#FDB833' : '#FFFFFF';
    });

    const cur = COVERFLOW_WORKS[cfIndex];
    if (titleEl) titleEl.textContent = cur.title;
    if (descEl) descEl.textContent = cur.desc;
    if (badgeEl) badgeEl.textContent = cur.badge;
    if (dotsEl) {
      dotsEl.innerHTML = COVERFLOW_WORKS.map((_, i) => `
        <button type="button" onclick="window.MiLiCreativeLab.selectCoverflow(${i})" aria-label="作品 ${i + 1}" class="cursor-hover-target h-2 rounded-full transition-all ${i === cfIndex ? 'w-6 bg-[#D84339]' : 'w-2 bg-[#FDB833]/55 hover:bg-[#FDB833]'}"></button>
      `).join('');
    }
  }

  function selectCoverflow(idx) {
    if (idx === cfIndex) {
      openActiveCoverflowWork();
      return;
    }
    cfIndex = ((idx % COVERFLOW_WORKS.length) + COVERFLOW_WORKS.length) % COVERFLOW_WORKS.length;
    renderCoverflow();
  }

  function stepCoverflow(delta) {
    cfIndex = ((cfIndex + delta) % COVERFLOW_WORKS.length + COVERFLOW_WORKS.length) % COVERFLOW_WORKS.length;
    renderCoverflow();
  }

  function openActiveCoverflowWork() {
    const cur = COVERFLOW_WORKS[cfIndex];
    if (!cur) return;
    if (cur.type === 'image' && typeof global.openImageLightbox === 'function') {
      global.openImageLightbox(cur.img, cur.title, cur.desc);
    } else if (typeof global.openShowcaseModal === 'function') {
      global.openShowcaseModal(cur.id);
    }
  }

  /* ---------- 5. Magnetic Pull Buttons & Linear Spotlight Cards ---------- */
  function initMicroInteractions() {
    if (!window.matchMedia('(pointer: fine)').matches) return;

    // Magnetic Pull
    document.querySelectorAll('.magnetic-btn').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.18;
        const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
        btn.style.transform = `translate3d(${Math.max(-8, Math.min(8, dx)).toFixed(1)}px, ${Math.max(-6, Math.min(6, dy)).toFixed(1)}px, 0)`;
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });

    // Spotlight radial hover glow tracking
    document.addEventListener('mousemove', (e) => {
      const card = e.target && e.target.closest ? e.target.closest('.spotlight-card') : null;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
    }, { passive: true });
  }

  function initDropdownDismiss() {
    document.addEventListener('click', (e) => {
      const dspWrap = document.getElementById('dspPresetWrap');
      if (dspWrap && !dspWrap.contains(e.target)) toggleDspPresetMenu(false);
      const physWrap = document.getElementById('physicsModeWrap');
      if (physWrap && !physWrap.contains(e.target)) togglePhysicsModeMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        toggleDspPresetMenu(false);
        togglePhysicsModeMenu(false);
      }
    });
  }

  /* ---------- Boot ---------- */
  function init() {
    initDynamicIsland();
    initDraggableVinyl();
    initPhysicsPlayground();
    initMicroInteractions();
    initDropdownDismiss();
    renderCoverflow();
    window.addEventListener('resize', () => {
      const cfView = document.getElementById('worksCoverflowView');
      if (cfView && !cfView.classList.contains('hidden')) renderCoverflow();
    }, { passive: true });
    syncLabAndIslandUI();
    ensureDspVizLoop();

    // Keep Lab & Dynamic Island synced whenever global BGM plays/pauses/switches
    const hookAudio = () => {
      const audio = getSharedAudio();
      if (audio && !audio.dataset.labHooked) {
        audio.dataset.labHooked = '1';
        audio.addEventListener('play', () => {
          ensureDspGraph();
          syncLabAndIslandUI();
        });
        audio.addEventListener('pause', syncLabAndIslandUI);
        audio.addEventListener('loadedmetadata', syncLabAndIslandUI);
      }
    };
    hookAudio();
    document.addEventListener('mili:bgm-sync', () => {
      hookAudio();
      syncLabAndIslandUI();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.MiLiCreativeLab = {
    toggleDynamicIsland,
    toggleDspPresetMenu,
    applyDspPreset,
    updateDspParam,
    toggleLabPlay,
    switchVizMode,
    togglePhysicsModeMenu,
    setPhysicsMode,
    dropMoreStickers,
    shakePhysicsPlayground,
    resetPhysicsPlayground,
    switchWorksViewMode,
    selectCoverflow,
    stepCoverflow,
    openActiveCoverflowWork,
    syncLabAndIslandUI
  };
})(window);
