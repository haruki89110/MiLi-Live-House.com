/**
 * MiLi の Live House — Interactive VTuber Portal Engine
 * Powers the sidebar navigation, live countdown, Day/Night Live House theme,
 * persistent BGM jukebox + canvas visualizer, voice/SFX soundboard, playable 4-string bass,
 * weekly schedule with timezone conversion & .ics export, marshmallow Q&A wall,
 * official Fan ID Card PNG generator, Omikuji fortune gacha, and merch wishlist.
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    theme: 'mili_theme_v1',
    patCount: 'mili_pat_count_v1',
    cheerCount: 'mili_cheer_count_v1',
    cheerColor: 'mili_cheer_color_v1',
    reminders: 'mili_schedule_reminders_v1',
    marshmallows: 'mili_marshmallows_v1',
    marshmallowLikes: 'mili_marshmallow_likes_v1',
    merchWish: 'mili_merch_wish_v1'
  };

  /* ---------- Utilities ---------- */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  let toastTimer = null;
  function showToast(msg, icon) {
    const el = document.getElementById('miliToast');
    if (!el) return;
    el.innerHTML = `<span class="text-lg leading-none">${icon || '✨'}</span><span>${escapeHtml(msg)}</span>`;
    el.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
    el.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('opacity-100', 'translate-y-0');
      el.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
    }, 3200);
  }

  function copyTag(text) {
    const done = () => {
      playSimpleChime(880, 1174.66, 0.14);
      showToast(`已複製「${text}」到剪貼簿！`, '📋');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, onDone) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      onDone();
    } catch (_) {
      showToast(`標籤：${text}`, '📋');
    }
  }

  /* ---------- Web Audio Engine (Zero-Latency SFX & Electric Bass) ---------- */
  let audioCtx = null;
  function getAudioCtx() {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playSimpleChime(freqA, freqB, duration) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [freqA, freqB].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.06 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + (duration || 0.2));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + (duration || 0.2) + 0.02);
    });
  }

  function synthBassTone(freq, duration, isSlap) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = duration || 0.72;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(isSlap ? 6.5 : 3.2, now);
    filter.frequency.setValueAtTime(isSlap ? Math.min(freq * 14, 2800) : Math.min(freq * 8, 1200), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 2.1, 180), now + (isSlap ? 0.14 : 0.22));

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isSlap ? 0.34 : 0.28, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.08, now + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = isSlap ? 0.42 : 0.25;

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.03);
    osc2.stop(now + dur + 0.03);
  }

  /* ---------- Sidebar Drawer, Scroll Progress, ScrollSpy & Theme ---------- */
  function toggleSidebarDrawer(force) {
    const sidebar = document.getElementById('miliSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!sidebar || !backdrop) return;
    const isOpen = !sidebar.classList.contains('-translate-x-full');
    const shouldOpen = typeof force === 'boolean' ? force : !isOpen;
    if (shouldOpen) {
      sidebar.classList.remove('-translate-x-full');
      sidebar.classList.add('translate-x-0');
      backdrop.classList.remove('hidden');
      requestAnimationFrame(() => backdrop.classList.remove('opacity-0'));
    } else {
      sidebar.classList.add('-translate-x-full');
      sidebar.classList.remove('translate-x-0');
      backdrop.classList.add('opacity-0');
      setTimeout(() => backdrop.classList.add('hidden'), 250);
    }
  }

  function applyTheme(isNight) {
    document.body.classList.toggle('night-livehouse', isNight);
    document.querySelectorAll('.theme-toggle-label').forEach((el) => {
      el.textContent = isNight ? '深夜 Live 模式' : '午後甜點模式';
    });
    document.querySelectorAll('.theme-toggle-icon').forEach((el) => {
      el.textContent = isNight ? '🌙' : '☀️';
    });
  }

  function toggleLiveHouseTheme() {
    const isNight = !document.body.classList.contains('night-livehouse');
    applyTheme(isNight);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, isNight ? 'night' : 'day');
    } catch (_) {}
    playSimpleChime(isNight ? 523.25 : 659.25, isNight ? 392 : 880, 0.22);
    showToast(isNight ? '已切換為「深夜 Live House」暖燈模式！' : '已切換為「午後甜點嶼」陽光模式！', isNight ? '🌙' : '☀️');
  }

  function initScrollTracking() {
    const bar = document.getElementById('scrollProgressBar');
    const navLinks = Array.from(document.querySelectorAll('.sidebar-nav-link[data-section]'));
    const sections = navLinks
      .map((a) => document.getElementById(a.getAttribute('data-section')))
      .filter(Boolean);

    function updateScroll() {
      if (bar) {
        const docH = document.documentElement.scrollHeight - window.innerHeight;
        const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
        bar.style.width = pct.toFixed(1) + '%';
      }
      let currentId = sections[0] ? sections[0].id : 'home';
      const offset = window.scrollY + 210;
      sections.forEach((sec) => {
        if (sec.offsetTop <= offset) currentId = sec.id;
      });
      navLinks.forEach((link) => {
        const active = link.getAttribute('data-section') === currentId;
        link.classList.toggle('sidebar-nav-active', active);
      });
    }

    window.addEventListener('scroll', updateScroll, { passive: true });
    updateScroll();

    // Auto-close mobile drawer when clicking a sidebar link
    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        if (window.innerWidth < 1024) toggleSidebarDrawer(false);
      });
    });
  }

  /* ---------- Live Countdown Timer (Sidebar Widget) ---------- */
  const NEXT_STREAMS_ROTATION = [
    { day: 1, hour: 21, title: '週一療癒雜談＆棉花糖回覆', platform: 'youtube.html', label: 'YouTube 待機室' },
    { day: 2, hour: 20, title: '《夏日祭典》厚塗電繪直播', platform: 'youtube.html', label: 'YouTube 待機室' },
    { day: 3, hour: 21, title: '電貝斯 Slap 練習＆點歌回', platform: 'twitch.html', label: 'Twitch 實況台' },
    { day: 5, hour: 20, title: '甜點嶼週末 Live 歌回 ✨', platform: 'youtube.html', label: 'YouTube 待機室' },
    { day: 6, hour: 21, title: '觀眾音遊 Master 協奏挑戰', platform: 'twitch.html', label: 'Twitch 實況台' },
    { day: 0, hour: 20, title: '週日深夜不插電組曲＆聯動預告', platform: 'youtube.html', label: 'YouTube 待機室' }
  ];

  function getNextStreamSlot(now) {
    let best = null;
    let bestDiff = Infinity;
    NEXT_STREAMS_ROTATION.forEach((slot) => {
      const candidate = new Date(now.getTime());
      const dayDiff = (slot.day - now.getDay() + 7) % 7;
      candidate.setDate(now.getDate() + dayDiff);
      candidate.setHours(slot.hour, 0, 0, 0);
      if (candidate.getTime() <= now.getTime()) {
        candidate.setDate(candidate.getDate() + 7);
      }
      const diff = candidate.getTime() - now.getTime();
      if (diff < bestDiff) {
        bestDiff = diff;
        best = { slot, target: candidate, diff };
      }
    });
    return best;
  }

  function initLiveCountdown() {
    const timerEl = document.getElementById('sidebarCountdown');
    const titleEl = document.getElementById('sidebarNextStreamTitle');
    const linkEl = document.getElementById('sidebarWaitingRoomLink');
    if (!timerEl) return;

    function tick() {
      const now = new Date();
      const next = getNextStreamSlot(now);
      if (!next) return;
      const totalSec = Math.max(0, Math.floor(next.diff / 1000));
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      const pad = (n) => String(n).padStart(2, '0');
      timerEl.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
      if (titleEl) titleEl.textContent = next.slot.title;
      if (linkEl) {
        linkEl.href = next.slot.platform;
        linkEl.textContent = `前往 ${next.slot.label} →`;
      }
    }
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- Hero Headpat Egg & Penlight Oshi-Cheer ---------- */
  const PAT_QUOTES = [
    '喵嗚～摸頭很舒服耶，再多摸兩下嘛 🧡',
    '歡迎來到甜點嶼！今天想聽貝斯還是看我畫畫呢？🎸',
    '欸嘿～摸頭的代價是一顆柑橘軟糖唷 🍊',
    '小星星今天也辛苦了，在這裡充飽電再出發吧 ✨',
    '悄悄告訴你，點開下面的電貝斯台真的可以彈喔！🎵',
    '麻糬小幽靈們也在旁邊幫你打 Call 呢 👻💛'
  ];
  let patIdx = 0;
  let patBubbleTimer = null;

  function patMiLiAvatar(event) {
    const count = (parseInt(localStorage.getItem(STORAGE_KEYS.patCount) || '0', 10) || 0) + 1;
    try { localStorage.setItem(STORAGE_KEYS.patCount, String(count)); } catch (_) {}

    const countEl = document.getElementById('miliPatCount');
    if (countEl) countEl.textContent = String(count);

    const bubble = document.getElementById('miliSpeechBubble');
    if (bubble) {
      bubble.textContent = PAT_QUOTES[patIdx % PAT_QUOTES.length];
      patIdx += 1;
      bubble.classList.remove('opacity-0', 'scale-90', 'pointer-events-none');
      bubble.classList.add('opacity-100', 'scale-100');
      clearTimeout(patBubbleTimer);
      patBubbleTimer = setTimeout(() => {
        bubble.classList.remove('opacity-100', 'scale-100');
        bubble.classList.add('opacity-0', 'scale-90', 'pointer-events-none');
      }, 4200);
    }

    // Play cute cat chime
    playSimpleChime(659.25 + (count % 4) * 55, 987.77 + (count % 3) * 60, 0.18);

    // Spawn floating hearts near click or avatar center
    const avatarWrap = document.getElementById('heroAvatarInteractive');
    const rect = avatarWrap ? avatarWrap.getBoundingClientRect() : null;
    const baseX = event && event.clientX ? event.clientX : (rect ? rect.left + rect.width / 2 : window.innerWidth / 2);
    const baseY = event && event.clientY ? event.clientY : (rect ? rect.top + rect.height / 2 : 240);
    spawnBurstParticles(baseX, baseY, ['🧡', '✨', '🎵', '🐾', '🍊'], 6);
  }

  function spawnBurstParticles(x, y, symbols, qty, colorHex) {
    for (let i = 0; i < (qty || 6); i++) {
      const p = document.createElement('span');
      p.textContent = symbols[i % symbols.length];
      p.style.position = 'fixed';
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.zIndex = '99995';
      p.style.pointerEvents = 'none';
      p.style.fontSize = (16 + Math.random() * 10) + 'px';
      if (colorHex) p.style.textShadow = `0 0 10px ${colorHex}`;
      p.style.transition = 'transform 0.85s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.85s ease-out';
      document.body.appendChild(p);
      const angle = (Math.PI * 2 * i) / (qty || 6) + (Math.random() - 0.5) * 0.5;
      const dist = 42 + Math.random() * 44;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 26;
      requestAnimationFrame(() => {
        p.style.transform = `translate(${dx}px, ${dy}px) scale(1.25) rotate(${(Math.random() - 0.5) * 40}deg)`;
        p.style.opacity = '0';
      });
      setTimeout(() => p.remove(), 900);
    }
  }

  const BASE_CHEERS = 12840;
  let currentPenlightColor = '#FDB833';
  let currentPenlightName = '蜂蜜金';

  function getOshiRank(userClicks) {
    if (userClicks >= 50) return '👑 傳說級黃金小星星';
    if (userClicks >= 20) return '🎸 貝斯應援隊長';
    if (userClicks >= 8) return '🍰 甜點嶼常客';
    return '✨ 見習小星星';
  }

  function updateCheerUI() {
    const userClicks = parseInt(localStorage.getItem(STORAGE_KEYS.cheerCount) || '0', 10) || 0;
    const totalEl = document.getElementById('oshiCheerCount');
    const rankEl = document.getElementById('oshiRankBadge');
    const btnEl = document.getElementById('oshiCheerBtn');
    const glowDot = document.getElementById('penlightActiveDot');
    if (totalEl) totalEl.textContent = (BASE_CHEERS + userClicks).toLocaleString('en-US');
    if (rankEl) rankEl.textContent = getOshiRank(userClicks);
    if (glowDot) {
      glowDot.style.backgroundColor = currentPenlightColor;
      glowDot.style.boxShadow = `0 0 12px ${currentPenlightColor}`;
    }
    if (btnEl) {
      btnEl.style.borderColor = currentPenlightColor;
    }
  }

  function setPenlightColor(hex, name, btn) {
    currentPenlightColor = hex;
    currentPenlightName = name;
    saveJSON(STORAGE_KEYS.cheerColor, { hex, name });
    document.querySelectorAll('.penlight-swatch').forEach((el) => {
      el.classList.remove('ring-2', 'ring-offset-2', 'ring-[#5D4037]', 'scale-110');
    });
    if (btn) btn.classList.add('ring-2', 'ring-offset-2', 'ring-[#5D4037]', 'scale-110');
    updateCheerUI();
    playSimpleChime(784, 1046.5, 0.12);
    showToast(`螢光棒已切換為「${name}」！`, '🪄');
  }

  function sendOshiCheer(event) {
    const userClicks = (parseInt(localStorage.getItem(STORAGE_KEYS.cheerCount) || '0', 10) || 0) + 1;
    try { localStorage.setItem(STORAGE_KEYS.cheerCount, String(userClicks)); } catch (_) {}
    updateCheerUI();

    const btn = document.getElementById('oshiCheerBtn');
    const rect = btn ? btn.getBoundingClientRect() : null;
    const x = event && event.clientX ? event.clientX : (rect ? rect.left + rect.width / 2 : window.innerWidth / 2);
    const y = event && event.clientY ? event.clientY : (rect ? rect.top : 300);
    spawnBurstParticles(x, y, ['✦', '★', '♪', '🧡'], 8, currentPenlightColor);
    playSimpleChime(587.33 + (userClicks % 5) * 40, 880 + (userClicks % 5) * 50, 0.15);

    if (userClicks === 8 || userClicks === 20 || userClicks === 50) {
      showToast(`恭喜升級應援稱號：${getOshiRank(userClicks)}！`, '🎉');
    }
  }

  /* ---------- About Section Mood Switcher ---------- */
  const MILI_MOODS = {
    happy: {
      img: 'assets/mili-lifestyle.jpg',
      badge: '☀️ 元氣日常模式',
      quote: '「今天陽光超好！剛泡好一杯榛果拿鐵，準備來畫新的甜點嶼風景～」'
    },
    bass: {
      img: 'assets/work_bass_cover.jpg',
      badge: '🎸 貝斯專注模式',
      quote: '「戴上耳機、調好低音 EQ！這段 Slap Bass 段落練了超久，快來聽聽看！」'
    },
    festival: {
      img: 'assets/work_summer_festival.jpg',
      badge: '🎆 祭典出遊模式',
      quote: '「柑橘浴衣配上撈金魚跟煙火，小幽靈們別偷吃我的章魚燒啦！」'
    },
    night: {
      img: 'assets/work_cozy_marshmallow.jpg',
      badge: '🌙 深夜雜談模式',
      quote: '「深夜的 Live House 最安靜溫柔，歡迎把煩惱投進棉花糖箱裡喔。」'
    }
  };

  function selectMiLiMood(key, btn) {
    const mood = MILI_MOODS[key];
    if (!mood) return;
    const imgEl = document.getElementById('aboutMoodImg');
    const badgeEl = document.getElementById('aboutMoodBadge');
    const quoteEl = document.getElementById('aboutMoodQuote');
    if (imgEl) imgEl.src = mood.img;
    if (badgeEl) badgeEl.textContent = mood.badge;
    if (quoteEl) quoteEl.textContent = mood.quote;
    document.querySelectorAll('.mood-btn').forEach((b) => {
      b.classList.remove('mood-btn-active', 'bg-[#FDB833]', 'text-[#5D4037]', 'border-[#D84339]', 'shadow-sm');
      b.classList.add('bg-white', 'text-[#8D6E63]', 'border-[#FFF0C7]');
    });
    if (btn) {
      btn.classList.remove('bg-white', 'text-[#8D6E63]', 'border-[#FFF0C7]');
      btn.classList.add('mood-btn-active', 'bg-[#FDB833]', 'text-[#5D4037]', 'border-[#D84339]', 'shadow-sm');
    }
    playSimpleChime(523.25, 659.25, 0.14);
  }

  /* ---------- Weekly Live Schedule (#schedule) ---------- */
  const SCHEDULE_ITEMS = [
    { id: 'mon', weekday: 1, dayLabel: 'MON 週一', baseHour: 21, baseMin: 0, type: '雜談回', icon: '💬', color: '#FDB833', title: '週一充電棉花糖雜談＆近況報告', platform: 'YouTube', href: 'youtube.html', rest: false },
    { id: 'tue', weekday: 2, dayLabel: 'TUE 週二', baseHour: 20, baseMin: 30, type: '繪圖台', icon: '🎨', color: '#82D0CB', title: '「夏日祭典」角色插畫完稿直播', platform: 'YouTube', href: 'youtube.html', rest: false },
    { id: 'wed', weekday: 3, dayLabel: 'WED 週三', baseHour: 21, baseMin: 0, type: '貝斯實錄', icon: '🎸', color: '#9146FF', title: '電貝斯 Slap 翻彈練習＆觀眾點歌', platform: 'Twitch', href: 'twitch.html', rest: false },
    { id: 'thu', weekday: 4, dayLabel: 'THU 週四', baseHour: 0, baseMin: 0, type: '充電日', icon: '💤', color: '#BCAAA4', title: '貓貓休假充電・社群不定時發圖', platform: 'X (Twitter)', href: 'x.html', rest: true },
    { id: 'fri', weekday: 5, dayLabel: 'FRI 週五', baseHour: 20, baseMin: 0, type: 'Live 歌回', icon: '🎤', color: '#D84339', title: '甜點嶼 Live House 週末不插電歌回', platform: 'YouTube', href: 'youtube.html', rest: false },
    { id: 'sat', weekday: 6, dayLabel: 'SAT 週六', baseHour: 21, baseMin: 0, type: '音遊挑戰', icon: '🎮', color: '#FF9A8B', title: '世界計畫 Master FC 觀眾協奏房', platform: 'Twitch', href: 'twitch.html', rest: false },
    { id: 'sun', weekday: 0, dayLabel: 'SUN 週日', baseHour: 20, baseMin: 0, type: '特別企劃', icon: '🌟', color: '#E07A5F', title: 'Pei Pei 聯動預熱＆會員語音茶會', platform: 'Discord', href: 'discord.html', rest: false }
  ];
  let currentTzOffset = 8; // UTC+8 default

  function formatShiftedTime(baseHour, baseMin, tzOffset) {
    const diff = tzOffset - 8;
    let h = baseHour + diff;
    let dayNote = '';
    if (h >= 24) {
      h -= 24;
      dayNote = ' (+1日)';
    } else if (h < 0) {
      h += 24;
      dayNote = ' (-1日)';
    }
    return `${String(h).padStart(2, '0')}:${String(baseMin).padStart(2, '0')}${dayNote}`;
  }

  function renderSchedule() {
    const grid = document.getElementById('scheduleGrid');
    if (!grid) return;
    const reminders = loadJSON(STORAGE_KEYS.reminders, []);
    const todayDay = new Date().getDay();

    grid.innerHTML = SCHEDULE_ITEMS.map((item) => {
      const isToday = item.weekday === todayDay;
      const isReminded = reminders.includes(item.id);
      const timeStr = item.rest ? '全天休播' : formatShiftedTime(item.baseHour, item.baseMin, currentTzOffset);
      return `
        <div class="schedule-card bg-white rounded-2xl p-4 border-2 ${isToday ? 'border-[#D84339] shadow-md' : 'border-[#FFF0C7] shadow-sm'} flex flex-col justify-between gap-3 transition-all hover:-translate-y-1 hover:border-[#FDB833]">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="text-xs font-black tracking-wider ${isToday ? 'text-[#D84339]' : 'text-[#8D6E63]'}">${item.dayLabel}${isToday ? '・TODAY' : ''}</span>
              <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full text-white" style="background-color:${item.color}">${item.icon} ${item.type}</span>
            </div>
            <div class="text-xl font-black text-[#5D4037] title-font mb-1">${timeStr}</div>
            <h3 class="text-sm font-bold text-[#5D4037] leading-snug">${item.title}</h3>
          </div>
          <div class="pt-2 border-t border-[#FFF0C7] flex flex-wrap items-center justify-between gap-2">
            <a href="${item.href}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-[#D84339] hover:underline">${item.platform} →</a>
            ${item.rest ? '<span class="text-[11px] font-bold text-[#A1887F]">甜點補充中 🍰</span>' : `
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="window.MiLiVTuber.toggleScheduleReminder('${item.id}')" class="cursor-hover-target text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all ${isReminded ? 'bg-[#D84339] text-white border-[#D84339]' : 'bg-[#FFF9ED] text-[#5D4037] border-[#FDB833]/60 hover:bg-[#FFF0C7]'}">${isReminded ? '🔔 已預約' : '🔔 提醒'}</button>
                <button type="button" onclick="window.MiLiVTuber.downloadScheduleICS('${item.id}')" title="匯出至行事曆 (.ics)" class="cursor-hover-target text-[11px] font-bold px-2 py-1 rounded-lg bg-[#FFF0C7] hover:bg-[#FDB833] text-[#5D4037] transition-all">📅 .ics</button>
              </div>
            `}
          </div>
        </div>
      `;
    }).join('');
  }

  function setScheduleTimezone(offset, btn) {
    currentTzOffset = Number(offset);
    document.querySelectorAll('.tz-btn').forEach((b) => {
      b.classList.remove('bg-[#D84339]', 'text-white');
      b.classList.add('bg-white', 'text-[#8D6E63]');
    });
    if (btn) {
      btn.classList.remove('bg-white', 'text-[#8D6E63]');
      btn.classList.add('bg-[#D84339]', 'text-white');
    }
    renderSchedule();
    const label = offset === 8 ? 'UTC+8 台北/香港' : offset === 9 ? 'UTC+9 東京' : 'UTC-8 美西';
    showToast(`行程表已切換為 ${label} 時區！`, '🌐');
  }

  function toggleScheduleReminder(id) {
    const reminders = loadJSON(STORAGE_KEYS.reminders, []);
    const idx = reminders.indexOf(id);
    let added = false;
    if (idx === -1) {
      reminders.push(id);
      added = true;
    } else {
      reminders.splice(idx, 1);
    }
    saveJSON(STORAGE_KEYS.reminders, reminders);
    renderSchedule();
    const item = SCHEDULE_ITEMS.find((s) => s.id === id);
    playSimpleChime(added ? 784 : 523.25, added ? 1046.5 : 392, 0.16);
    showToast(added ? `已預約「${item ? item.title : '直播'}」開台提醒！` : '已取消該場提醒', added ? '🔔' : '🔕');
  }

  function downloadScheduleICS(id) {
    const item = SCHEDULE_ITEMS.find((s) => s.id === id);
    if (!item || item.rest) return;
    const now = new Date();
    const target = new Date(now.getTime());
    const diffDays = (item.weekday - now.getDay() + 7) % 7;
    target.setDate(now.getDate() + (diffDays === 0 ? 7 : diffDays));
    // Convert UTC+8 base hour to UTC for ICS
    const utcStart = new Date(Date.UTC(
      target.getFullYear(),
      target.getMonth(),
      target.getDate(),
      item.baseHour - 8,
      item.baseMin,
      0
    ));
    const utcEnd = new Date(utcStart.getTime() + 90 * 60 * 1000);
    const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//MiLi Live House//VTuber Schedule//ZH',
      'BEGIN:VEVENT',
      `UID:mili-${item.id}-${utcStart.getTime()}@mililivehouse.com`,
      `DTSTAMP:${fmt(now)}`,
      `DTSTART:${fmt(utcStart)}`,
      `DTEND:${fmt(utcEnd)}`,
      `SUMMARY:[MiLi 直播] ${item.title}`,
      `DESCRIPTION:MiLi の Live House ${item.type} — 直播平台：${item.platform}`,
      'LOCATION:https://haruki89110.github.io/MiLi-Live-House.com/',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MiLi_Live_${item.id}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    playSimpleChime(659.25, 987.77, 0.16);
    showToast(`已匯出「${item.title}」行事曆檔案 (.ics)！`, '📅');
  }

  /* ---------- VTuber Studio: Voice Soundboard, Playable 4-String Bass, Jukebox ---------- */
  function switchStudioTab(tabName) {
    ['soundboard', 'bass', 'jukebox'].forEach((name) => {
      const panel = document.getElementById(`studioPanel-${name}`);
      const tabBtn = document.getElementById(`studioTab-${name}`);
      if (panel) panel.classList.toggle('hidden', name !== tabName);
      if (tabBtn) {
        if (name === tabName) {
          tabBtn.classList.add('bg-[#D84339]', 'text-white', 'shadow-md');
          tabBtn.classList.remove('bg-white', 'text-[#5D4037]');
        } else {
          tabBtn.classList.remove('bg-[#D84339]', 'text-white', 'shadow-md');
          tabBtn.classList.add('bg-white', 'text-[#5D4037]');
        }
      }
    });
    if (tabName === 'jukebox') {
      ensureVisualizerLoop();
    }
  }

  const VOICE_PADS = {
    'meow-morning': {
      caption: '🐱「早安小星星們！今天甜點嶼的天氣也是滿分甜度唷～喵嗚！」',
      play: (ctx) => {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(580, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(740, now + 0.3);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      }
    },
    'slap-bass': {
      caption: '🎸「聽好了！這就是甜點嶼貓貓的招牌 Slap Bass 滑音！」',
      play: () => {
        [110, 146.83, 164.81, 220].forEach((f, i) => {
          setTimeout(() => synthBassTone(f, 0.35, i === 0 || i === 3), i * 105);
        });
      }
    },
    'sc-fanfare': {
      caption: '🎉「哇啊！！感謝小星星的 Super Chat 贊助！比個大愛心給你 💖」',
      play: (ctx) => {
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + i * 0.08);
          gain.gain.setValueAtTime(0.001, now + i * 0.08);
          gain.gain.linearRampToValueAtTime(0.16, now + i * 0.08 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.32);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.08);
          osc.stop(now + i * 0.08 + 0.34);
        });
      }
    },
    'dessert-box': {
      caption: '🍰「叮咚～下午茶甜點時間到囉！放下手邊工作來塊柑橘塔吧！」',
      play: (ctx) => {
        const now = ctx.currentTime;
        [880, 1174.66, 1318.51, 1046.5].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + i * 0.13);
          gain.gain.setValueAtTime(0.001, now + i * 0.13);
          gain.gain.linearRampToValueAtTime(0.13, now + i * 0.13 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.13 + 0.38);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.13);
          osc.stop(now + i * 0.13 + 0.4);
        });
      }
    },
    'rhythm-fc': {
      caption: '🎮「ALL PERFECT ＆ FULL COMBO 達成！！手速跟上節拍啦！」',
      play: (ctx) => {
        const now = ctx.currentTime;
        [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(f, now + i * 0.065);
          gain.gain.setValueAtTime(0.001, now + i * 0.065);
          gain.gain.linearRampToValueAtTime(0.075, now + i * 0.065 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.065);
          osc.stop(now + i * 0.065 + 0.24);
        });
      }
    },
    'layer-oops': {
      caption: '💨「欸嘿～等一下！我剛才把草稿跟線稿畫在同一個圖層了啦！Ctrl+Z 救命！」',
      play: (ctx) => {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.28);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1100;
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.32);
      }
    },
    'goodnight-rhodes': {
      caption: '🌙「晚安小星星，把今天的疲憊留在 Live House，夢裡見囉～」',
      play: (ctx) => {
        const now = ctx.currentTime;
        [261.63, 329.63, 392.0, 493.88].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + i * 0.05);
          gain.gain.setValueAtTime(0.001, now + i * 0.05);
          gain.gain.linearRampToValueAtTime(0.09, now + i * 0.05 + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.05);
          osc.stop(now + 0.95);
        });
      }
    },
    'island-magic': {
      caption: '✨「棒棒糖指揮棒揮一下～甜點嶼星光魔法，發動！」',
      play: (ctx) => {
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + i * 0.045);
          gain.gain.setValueAtTime(0.001, now + i * 0.045);
          gain.gain.linearRampToValueAtTime(0.11, now + i * 0.045 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.045);
          osc.stop(now + i * 0.045 + 0.48);
        });
      }
    }
  };

  let soundboardCombo = 0;
  function playVoicePad(id, btnEl) {
    const pad = VOICE_PADS[id];
    if (!pad) return;
    const ctx = getAudioCtx();
    if (ctx) pad.play(ctx);
    soundboardCombo += 1;
    const capEl = document.getElementById('soundboardCaption');
    const comboEl = document.getElementById('soundboardCombo');
    if (capEl) capEl.textContent = pad.caption;
    if (comboEl) comboEl.textContent = `${soundboardCombo} HIT`;
    const targetBtn = btnEl || document.querySelector(`[data-voice-pad="${id}"]`);
    if (targetBtn) {
      targetBtn.classList.add('scale-95', 'ring-4', 'ring-[#FDB833]');
      setTimeout(() => targetBtn.classList.remove('scale-95', 'ring-4', 'ring-[#FDB833]'), 220);
    }
  }

  function playRandomVoicePad() {
    const keys = Object.keys(VOICE_PADS);
    const pick = keys[Math.floor(Math.random() * keys.length)];
    playVoicePad(pick);
  }

  /* ---------- Playable 4-String Electric Bass ---------- */
  const BASS_NOTES = [
    { key: 'a', note: 'E2', string: 'E 弦', freq: 82.41 },
    { key: 's', note: 'G2', string: 'E 弦 3格', freq: 98.00 },
    { key: 'd', note: 'A2', string: 'A 弦', freq: 110.00 },
    { key: 'f', note: 'B2', string: 'A 弦 2格', freq: 123.47 },
    { key: 'g', note: 'C3', string: 'A 弦 3格', freq: 130.81 },
    { key: 'h', note: 'D3', string: 'D 弦', freq: 146.83 },
    { key: 'j', note: 'E3', string: 'D 弦 2格', freq: 164.81 },
    { key: 'k', note: 'G3', string: 'G 弦', freq: 196.00 }
  ];

  const BASS_RIFFS = {
    'love-trial': [
      { note: 'A2', ms: 0, slap: true },
      { note: 'E2', ms: 220, slap: false },
      { note: 'A2', ms: 440, slap: true },
      { note: 'C3', ms: 660, slap: false },
      { note: 'D3', ms: 880, slap: true },
      { note: 'E3', ms: 1100, slap: false },
      { note: 'G3', ms: 1320, slap: true },
      { note: 'E3', ms: 1540, slap: false }
    ],
    'citrus-soda': [
      { note: 'D3', ms: 0, slap: false },
      { note: 'A2', ms: 240, slap: false },
      { note: 'B2', ms: 480, slap: true },
      { note: 'E2', ms: 720, slap: false },
      { note: 'G2', ms: 960, slap: true },
      { note: 'D3', ms: 1200, slap: false },
      { note: 'E3', ms: 1440, slap: true },
      { note: 'A2', ms: 1680, slap: false }
    ]
  };

  let bassRiffTimers = [];
  function pluckBassNote(noteName, isSlap) {
    const found = BASS_NOTES.find((n) => n.note === noteName);
    if (!found) return;
    synthBassTone(found.freq, 0.78, !!isSlap);
    const readout = document.getElementById('bassNowNote');
    if (readout) {
      readout.textContent = `${found.note} (${found.string})${isSlap ? ' ⚡ SLAP' : ''}`;
    }
    const pad = document.querySelector(`[data-bass-note="${noteName}"]`);
    if (pad) {
      pad.classList.add('bass-pad-active');
      setTimeout(() => pad.classList.remove('bass-pad-active'), 260);
    }
  }

  function playBassDemoRiff(riffName) {
    bassRiffTimers.forEach((t) => clearTimeout(t));
    bassRiffTimers = [];
    const seq = BASS_RIFFS[riffName];
    if (!seq) return;
    showToast(riffName === 'love-trial' ? '示範彈奏：《戀愛裁判》貝斯 Groove 🎸' : '示範彈奏：《柑橘汽水夜曲》City-Pop 貝斯線 🍊', '🎸');
    seq.forEach((step) => {
      const t = setTimeout(() => pluckBassNote(step.note, step.slap), step.ms);
      bassRiffTimers.push(t);
    });
  }

  function initBassKeyboard() {
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
      const panel = document.getElementById('studioPanel-bass');
      if (!panel || panel.classList.contains('hidden')) return;
      const found = BASS_NOTES.find((n) => n.key === e.key.toLowerCase());
      if (found) {
        pluckBassNote(found.note, e.shiftKey);
      }
    });
  }

  /* ---------- Unified BGM Jukebox & Sidebar Mini Player ---------- */
  const BGM_PLAYLIST = [
    {
      id: 'sweet-breeze',
      title: '甜點嶼的微風 (1st Original)',
      subtitle: '108 BPM・溫暖電鋼琴＆原音旋律',
      cover: 'assets/work_sweet_breeze.jpg',
      liner: '詞曲・貝斯編曲：MiLi｜描寫午後海風吹過甜點嶼木棧道的清爽原創主打 Demo。'
    },
    {
      id: 'citrus-soda',
      title: '柑橘汽水夜曲 (City-Pop)',
      subtitle: '114 BPM・都會律動貝斯＆氣泡和弦',
      cover: 'assets/work_citrus_soda.jpg',
      liner: '深夜 Live House 定番曲！融合彈性貝斯與微甜柑橘氣泡感的 City-Pop 試聽。'
    },
    {
      id: 'love-trial-bass',
      title: '戀愛裁判 (Bass Cover)',
      subtitle: '124 BPM・Slap Bass 實錄改編',
      cover: 'assets/work_bass_cover.jpg',
      liner: '人氣翻彈代表作！突出電貝斯低音律動與活潑切分音的舞台改編版本。'
    },
    {
      id: 'starlight-acoustic',
      title: '星光甜點歌回 (Acoustic)',
      subtitle: '94 BPM・木吉他＆深夜治癒組曲',
      cover: 'assets/work_live_concert.jpg',
      liner: '適合配著繪圖、讀書或寫作業反覆聆聽的星光不插電療癒旋律。'
    }
  ];

  let bgmIndex = 0;
  let bgmAudio = null;
  let bgmInitialized = false;
  let vizAnimId = null;

  function ensureBgmAudio() {
    if (!bgmAudio) {
      bgmAudio = document.getElementById('miliGlobalBgmAudio');
      if (!bgmAudio) {
        bgmAudio = document.createElement('audio');
        bgmAudio.id = 'miliGlobalBgmAudio';
        bgmAudio.loop = true;
        document.body.appendChild(bgmAudio);
      }
      bgmAudio.addEventListener('play', syncBgmUI);
      bgmAudio.addEventListener('pause', syncBgmUI);
      bgmAudio.addEventListener('timeupdate', updateBgmProgress);
      bgmAudio.addEventListener('ended', () => nextBgmTrack(true));
    }
    if (!bgmInitialized && global.MiLiAudio) {
      bgmAudio.src = global.MiLiAudio.getTrackUrl(BGM_PLAYLIST[bgmIndex].id);
      bgmInitialized = true;
    }
    return bgmAudio;
  }

  function formatSec(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function updateBgmProgress() {
    if (!bgmAudio) return;
    const dur = bgmAudio.duration || 0;
    const cur = bgmAudio.currentTime || 0;
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    const bar = document.getElementById('jukeboxProgressFill');
    const sideBar = document.getElementById('sidebarProgressFill');
    const timeEl = document.getElementById('jukeboxTime');
    if (bar) bar.style.width = pct + '%';
    if (sideBar) sideBar.style.width = pct + '%';
    if (timeEl) timeEl.textContent = `${formatSec(cur)} / ${formatSec(dur)}`;
  }

  function syncBgmUI() {
    const track = BGM_PLAYLIST[bgmIndex];
    const isPlaying = !!(bgmAudio && !bgmAudio.paused);

    const sideTitle = document.getElementById('sidebarTrackTitle');
    const sideSub = document.getElementById('sidebarTrackSub');
    const sidePlay = document.getElementById('sidebarPlayBtn');
    const sideVinyl = document.getElementById('sidebarVinyl');
    if (sideTitle) sideTitle.textContent = track.title;
    if (sideSub) sideSub.textContent = isPlaying ? '♪ 播放中・甜點嶼電台' : track.subtitle;
    if (sidePlay) sidePlay.textContent = isPlaying ? '⏸' : '▶';
    if (sideVinyl) sideVinyl.style.animationPlayState = isPlaying ? 'running' : 'paused';

    const jbTitle = document.getElementById('jukeboxTrackTitle');
    const jbSub = document.getElementById('jukeboxTrackSub');
    const jbCover = document.getElementById('jukeboxCover');
    const jbLiner = document.getElementById('jukeboxLiner');
    const jbPlay = document.getElementById('jukeboxPlayBtn');
    if (jbTitle) jbTitle.textContent = track.title;
    if (jbSub) jbSub.textContent = track.subtitle;
    if (jbCover) jbCover.src = track.cover;
    if (jbLiner) jbLiner.textContent = track.liner;
    if (jbPlay) jbPlay.textContent = isPlaying ? '⏸ 暫停播放' : '▶ 立即播放';

    document.querySelectorAll('.jukebox-track-row').forEach((row) => {
      const active = row.getAttribute('data-track-id') === track.id;
      row.classList.toggle('bg-[#FFF0C7]', active);
      row.classList.toggle('border-[#FDB833]', active);
      row.classList.toggle('bg-white', !active);
      row.classList.toggle('border-[#FFF0C7]', !active);
    });
  }

  function selectBgmTrack(trackId, autoPlay) {
    const idx = BGM_PLAYLIST.findIndex((t) => t.id === trackId);
    if (idx === -1) return;
    bgmIndex = idx;
    const audio = ensureBgmAudio();
    if (global.MiLiAudio) {
      audio.src = global.MiLiAudio.getTrackUrl(trackId);
      bgmInitialized = true;
    }
    syncBgmUI();
    if (autoPlay) {
      audio.play().catch(() => {});
      showToast(`正在播放：${BGM_PLAYLIST[bgmIndex].title}`, '🎵');
    }
  }

  function toggleBgmPlay() {
    const audio = ensureBgmAudio();
    if (!audio.src && global.MiLiAudio) {
      audio.src = global.MiLiAudio.getTrackUrl(BGM_PLAYLIST[bgmIndex].id);
      bgmInitialized = true;
    }
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
    syncBgmUI();
  }

  function prevBgmTrack(autoPlay) {
    bgmIndex = (bgmIndex - 1 + BGM_PLAYLIST.length) % BGM_PLAYLIST.length;
    const wasPlaying = autoPlay || !!(bgmAudio && !bgmAudio.paused);
    selectBgmTrack(BGM_PLAYLIST[bgmIndex].id, wasPlaying);
  }

  function nextBgmTrack(autoPlay) {
    bgmIndex = (bgmIndex + 1) % BGM_PLAYLIST.length;
    const wasPlaying = autoPlay || !!(bgmAudio && !bgmAudio.paused);
    selectBgmTrack(BGM_PLAYLIST[bgmIndex].id, wasPlaying);
  }

  function seekBgm(event) {
    const audio = ensureBgmAudio();
    if (!audio || !audio.duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
    updateBgmProgress();
  }

  function ensureVisualizerLoop() {
    if (vizAnimId) return;
    const canvas = document.getElementById('jukeboxVisualizer');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const barCount = 28;
    let phase = 0;

    function draw() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const playing = !!(bgmAudio && !bgmAudio.paused);
      phase += playing ? 0.14 : 0.03;

      const gap = 4;
      const barW = (w - gap * (barCount - 1)) / barCount;
      for (let i = 0; i < barCount; i++) {
        const wave = Math.sin(phase + i * 0.45) * 0.5 + 0.5;
        const wave2 = Math.cos(phase * 1.3 - i * 0.28) * 0.5 + 0.5;
        const level = playing ? (0.22 + wave * 0.48 + wave2 * 0.28) : (0.12 + wave * 0.12);
        const bh = Math.max(6, level * (h - 8));
        const x = i * (barW + gap);
        const y = h - bh;
        const grad = ctx.createLinearGradient(0, y, 0, h);
        grad.addColorStop(0, '#D84339');
        grad.addColorStop(0.55, '#FDB833');
        grad.addColorStop(1, '#FFF0C7');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x, y, barW, bh, 4) : ctx.fillRect(x, y, barW, bh);
        ctx.fill();
      }
      vizAnimId = requestAnimationFrame(draw);
    }
    draw();
  }

  /* ---------- Marshmallow Anonymous Q&A Wall (#marshmallow) ---------- */
  const DEFAULT_MARSHMALLOWS = [
    {
      id: 'm1',
      tag: 'music',
      tagLabel: '🎵 歌回點歌',
      date: '2026.12.29',
      question: 'MiLi 彈《戀愛裁判》的貝斯低音線超帥！下次歌回可以唱 City-Pop 風格的夜曲嗎？',
      reply: '謝謝小星星喜歡！《柑橘汽水夜曲》已經排進週五歌回歌單囉，記得帶蘇打飲料一起聽 🍊🎸',
      likes: 42
    },
    {
      id: 'm2',
      tag: 'art',
      tagLabel: '🎨 繪圖靈感',
      date: '2026.12.28',
      question: '請問 MiLi 畫油畫跟電繪時最喜歡用什麼色調？好喜歡甜點嶼暖暖的感覺！',
      reply: '最喜歡奶油白、蜂蜜金跟溫暖的焦糖橘！畫畫卡關時吃一口柑橘塔靈感就會回來～🎨🍰',
      likes: 35
    },
    {
      id: 'm3',
      tag: 'daily',
      tagLabel: '💬 日常提問',
      date: '2026.12.27',
      question: 'MiLi 頭上的三顆柑橘髮夾跟旁邊的麻糬小幽靈有名字嗎？好可愛！',
      reply: '小幽靈們是大家應援的能量變成的「麻糬小幽靈」喔！他們最愛在開台時幫大家舉螢光棒 👻💛',
      likes: 58
    },
    {
      id: 'm4',
      tag: 'love',
      tagLabel: '💌 暖心告白',
      date: '2026.12.26',
      question: '加班到好晚的時候點開 MiLi 的初配信影片整個被治癒了，謝謝你來到甜點嶼！',
      reply: '抱抱辛苦的小星星！不管多晚，MiLi の Live House 的暖燈永遠為你亮著喔 🧡✨',
      likes: 64
    }
  ];

  const MARSHMALLOW_AUTO_REPLIES = {
    daily: '收到你的棉花糖啦！週一雜談台一定會唸出來好好回覆你喔 ☕✨',
    music: '歌單小本本已經記下囉！下次 Live House 歌回敬請期待 🎤🎸',
    art: '哇～這個繪圖點子超棒的！週二繪圖台來一起畫看看吧 🎨🧡',
    love: '心臟爆擊！！謝謝小星星的暖心應援，MiLi 充滿能量啦 💖🍰'
  };

  const MARSHMALLOW_TAG_LABELS = {
    daily: '💬 日常提問',
    music: '🎵 歌回點歌',
    art: '🎨 繪圖靈感',
    love: '💌 暖心告白'
  };

  let currentMarshmallowFilter = 'all';

  function getAllMarshmallows() {
    const userItems = loadJSON(STORAGE_KEYS.marshmallows, []);
    return [...userItems, ...DEFAULT_MARSHMALLOWS];
  }

  function renderMarshmallows() {
    const listEl = document.getElementById('marshmallowWall');
    if (!listEl) return;
    const likesMap = loadJSON(STORAGE_KEYS.marshmallowLikes, {});
    const all = getAllMarshmallows().filter((m) => currentMarshmallowFilter === 'all' || m.tag === currentMarshmallowFilter);

    const countEl = document.getElementById('marshmallowTotalCount');
    if (countEl) countEl.textContent = String(getAllMarshmallows().length);

    if (all.length === 0) {
      listEl.innerHTML = '<div class="col-span-full text-center py-8 text-sm font-bold text-[#8D6E63]">這個分類目前還沒有棉花糖，快來投下第一顆吧！🍡</div>';
      return;
    }

    listEl.innerHTML = all.map((m) => {
      const liked = !!likesMap[m.id];
      const likeCount = (m.likes || 0) + (liked ? 1 : 0);
      return `
        <article class="marshmallow-card bg-white rounded-2xl p-4 border-2 border-[#FFF0C7] shadow-sm flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="text-xs font-bold bg-[#FFF0C7] text-[#D84339] px-2.5 py-0.5 rounded-full">${escapeHtml(m.tagLabel)}</span>
              <span class="text-[11px] text-[#A1887F] font-bold">${escapeHtml(m.date)}</span>
            </div>
            <p class="text-sm font-bold text-[#5D4037] leading-relaxed mb-3">「${escapeHtml(m.question)}」</p>
            <div class="bg-[#FFF9ED] rounded-xl p-3 border border-[#FDB833]/40 flex items-start gap-2.5">
              <img src="assets/mili-avatar.jpg" alt="MiLi" class="w-7 h-7 rounded-full object-cover border border-[#FDB833] shrink-0 mt-0.5">
              <p class="text-xs text-[#6D4C41] leading-relaxed font-medium"><span class="font-bold text-[#D84339]">MiLi 回覆：</span>${escapeHtml(m.reply)}</p>
            </div>
          </div>
          <div class="flex items-center justify-between pt-1">
            <span class="text-[11px] font-bold text-[#A1887F]">匿名小星星 🍡</span>
            <button type="button" onclick="window.MiLiVTuber.likeMarshmallow('${m.id}')" class="cursor-hover-target text-xs font-bold px-3 py-1 rounded-full border transition-all ${liked ? 'bg-[#FFE4E6] text-[#D84339] border-[#D84339]' : 'bg-[#FFFDF8] text-[#8D6E63] border-[#FFF0C7] hover:border-[#FDB833]'}">
              ${liked ? '❤️' : '🤍'} ${likeCount}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function filterMarshmallows(tag, btn) {
    currentMarshmallowFilter = tag;
    document.querySelectorAll('.mm-filter-btn').forEach((b) => {
      b.classList.remove('bg-[#D84339]', 'text-white');
      b.classList.add('bg-white', 'text-[#8D6E63]');
    });
    if (btn) {
      btn.classList.remove('bg-white', 'text-[#8D6E63]');
      btn.classList.add('bg-[#D84339]', 'text-white');
    }
    renderMarshmallows();
  }

  function submitMarshmallow(event) {
    event.preventDefault();
    const input = document.getElementById('marshmallowInput');
    const tagSel = document.getElementById('marshmallowTag');
    if (!input || !tagSel) return;
    const text = input.value.trim();
    if (!text) return;
    const tag = tagSel.value || 'daily';
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const newItem = {
      id: 'u-' + Date.now(),
      tag,
      tagLabel: MARSHMALLOW_TAG_LABELS[tag] || '💬 日常提問',
      date: dateStr,
      question: text,
      reply: MARSHMALLOW_AUTO_REPLIES[tag] || MARSHMALLOW_AUTO_REPLIES.daily,
      likes: 1
    };
    const userItems = loadJSON(STORAGE_KEYS.marshmallows, []);
    userItems.unshift(newItem);
    saveJSON(STORAGE_KEYS.marshmallows, userItems.slice(0, 20));
    input.value = '';
    currentMarshmallowFilter = 'all';
    document.querySelectorAll('.mm-filter-btn').forEach((b) => {
      const isAll = b.getAttribute('data-filter') === 'all';
      b.classList.toggle('bg-[#D84339]', isAll);
      b.classList.toggle('text-white', isAll);
      b.classList.toggle('bg-white', !isAll);
      b.classList.toggle('text-[#8D6E63]', !isAll);
    });
    renderMarshmallows();
    playSimpleChime(659.25, 1046.5, 0.22);
    showToast('棉花糖已送達甜點嶼！MiLi 已立刻留下回覆囉 🍡', '💌');
  }

  function likeMarshmallow(id) {
    const likesMap = loadJSON(STORAGE_KEYS.marshmallowLikes, {});
    likesMap[id] = !likesMap[id];
    saveJSON(STORAGE_KEYS.marshmallowLikes, likesMap);
    renderMarshmallows();
    if (likesMap[id]) playSimpleChime(784, 987.77, 0.12);
  }

  /* ---------- Sidebar Modals Helper ---------- */
  function openCustomModal(modalId) {
    if (window.innerWidth < 1024) toggleSidebarDrawer(false);
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const panel = modal.querySelector('.custom-modal-panel');
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      modal.classList.remove('opacity-0');
      modal.classList.add('opacity-100');
      if (panel) {
        panel.classList.remove('scale-95');
        panel.classList.add('scale-100');
      }
    });
    document.body.style.overflow = 'hidden';

    if (modalId === 'fanCardModal') renderFanCardCanvas();
    if (modalId === 'merchModal') renderMerchModal();
  }

  function closeCustomModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const panel = modal.querySelector('.custom-modal-panel');
    modal.classList.remove('opacity-100');
    modal.classList.add('opacity-0');
    if (panel) {
      panel.classList.remove('scale-100');
      panel.classList.add('scale-95');
    }
    setTimeout(() => {
      modal.classList.add('hidden');
      document.body.style.overflow = '';
    }, 260);
  }

  /* ---------- Official Fan ID Card Generator (HTML5 Canvas PNG) ---------- */
  let fanCardSerial = 'MILI-2026-' + String(Math.floor(1000 + Math.random() * 8999));
  let fanCardTheme = 'honey';
  let cachedAvatarImg = null;

  const FAN_CARD_THEMES = {
    honey: { bg1: '#FFF9ED', bg2: '#FFE7A3', accent: '#FDB833', title: '#D84339', text: '#5D4037', chip: '#FFF0C7' },
    berry: { bg1: '#FFF5F7', bg2: '#FFD6DF', accent: '#E85D75', title: '#B91C4A', text: '#5D2A38', chip: '#FFE4EB' },
    espresso: { bg1: '#241814', bg2: '#3B2821', accent: '#FDB833', title: '#FFD166', text: '#FFF3D6', chip: '#4B332A' },
    matcha: { bg1: '#F4FBF7', bg2: '#D0F0DF', accent: '#3DA37D', title: '#1F6E54', text: '#244A3D', chip: '#E2F6EC' }
  };

  function setFanCardTheme(themeKey, btn) {
    fanCardTheme = themeKey;
    document.querySelectorAll('.fancard-theme-btn').forEach((b) => {
      b.classList.remove('ring-2', 'ring-[#D84339]', 'scale-105');
    });
    if (btn) btn.classList.add('ring-2', 'ring-[#D84339]', 'scale-105');
    renderFanCardCanvas();
  }

  function randomizeFanSerial() {
    fanCardSerial = 'MILI-2026-' + String(Math.floor(1000 + Math.random() * 8999));
    renderFanCardCanvas();
    playSimpleChime(659.25, 880, 0.14);
  }

  function renderFanCardCanvas() {
    const canvas = document.getElementById('fanCardCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const nameInput = document.getElementById('fanCardName');
    const roleSelect = document.getElementById('fanCardRole');
    const fanName = (nameInput && nameInput.value.trim()) || '甜點嶼小星星';
    const fanRole = (roleSelect && roleSelect.value) || '甜點品鑑師';
    const t = FAN_CARD_THEMES[fanCardTheme] || FAN_CARD_THEMES.honey;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Card Background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, t.bg1);
    bgGrad.addColorStop(1, t.bg2);
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(12, 12, w - 24, h - 24, 30) : ctx.fillRect(12, 12, w - 24, h - 24);
    ctx.fill();

    // Decorative diagonal ribbon
    ctx.save();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(12, 12, w - 24, h - 24, 30) : ctx.rect(12, 12, w - 24, h - 24);
    ctx.clip();
    ctx.fillStyle = t.accent;
    ctx.fillRect(12, 12, w - 24, 72);
    ctx.globalAlpha = 0.14;
    for (let i = -h; i < w; i += 44) {
      ctx.fillStyle = t.accent;
      ctx.beginPath();
      ctx.moveTo(i, h);
      ctx.lineTo(i + 20, h);
      ctx.lineTo(i + 100, 84);
      ctx.lineTo(i + 80, 84);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Outer border
    ctx.lineWidth = 5;
    ctx.strokeStyle = t.accent;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(12, 12, w - 24, h - 24, 30) : ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.stroke();

    // Header Text
    ctx.fillStyle = fanCardTheme === 'espresso' ? '#241814' : '#FFFFFF';
    ctx.font = 'bold 26px "Varela Round", "Noto Sans TC", sans-serif';
    ctx.fillText('MiLi の Live House  ★  OFFICIAL FAN PASS', 42, 58);

    // Avatar Circle
    const cx = 148;
    const cy = 248;
    const r = 92;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = t.accent;
    ctx.stroke();
    ctx.restore();

    const drawAvatar = (img) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    };

    if (cachedAvatarImg && cachedAvatarImg.complete && cachedAvatarImg.naturalWidth > 0) {
      drawAvatar(cachedAvatarImg);
    } else {
      const img = new Image();
      img.onload = () => {
        cachedAvatarImg = img;
        drawAvatar(img);
      };
      img.src = 'assets/mili-avatar.jpg';
    }

    // Member Info
    ctx.fillStyle = t.title;
    ctx.font = 'bold 18px "Noto Sans TC", sans-serif';
    ctx.fillText('LITTLE STAR MEMBER', 284, 152);

    ctx.fillStyle = t.text;
    ctx.font = '900 42px "Noto Sans TC", sans-serif';
    ctx.fillText(fanName.slice(0, 14), 284, 206);

    // Role Pill
    ctx.fillStyle = t.chip;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(284, 226, 260, 42, 21) : ctx.fillRect(284, 226, 260, 42);
    ctx.fill();
    ctx.fillStyle = t.title;
    ctx.font = 'bold 20px "Noto Sans TC", sans-serif';
    ctx.fillText(`✦ 擔當：${fanRole}`, 304, 254);

    // Details Grid
    ctx.fillStyle = t.text;
    ctx.font = 'bold 18px "Noto Sans TC", sans-serif';
    ctx.fillText(`NO.  ${fanCardSerial}`, 284, 316);
    ctx.fillText('OSHI MARK:  🍊 🐾 🎸', 284, 352);
    const today = new Date();
    const issue = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
    ctx.fillText(`ISSUED:  ${issue}  ｜  甜點嶼入島證`, 284, 388);

    // Bottom Stamp
    ctx.fillStyle = t.accent;
    ctx.font = 'bold 15px "Varela Round", "Noto Sans TC", sans-serif';
    ctx.fillText('haruki89110.github.io/MiLi-Live-House.com', 42, 434);
  }

  function downloadFanCardPNG() {
    const canvas = document.getElementById('fanCardCanvas');
    if (!canvas) return;
    renderFanCardCanvas();
    const nameInput = document.getElementById('fanCardName');
    const safeName = ((nameInput && nameInput.value.trim()) || 'LittleStar').replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, '_');
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `MiLi_FanPass_${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    playSimpleChime(784, 1174.66, 0.22);
    showToast('專屬小星星粉絲證 (PNG) 已下載完成！', '🎴');
  }

  /* ---------- Omikuji Dessert Fortune Gacha ---------- */
  const OMIKUJI_RESULTS = [
    {
      tier: '超大吉 ★',
      dessert: '黃金蜂蜜柑橘塔 🍊🥧',
      color: '#FDB833',
      advice: '今日靈感大爆發！無論創作、工作還是打音遊都能輕鬆 FULL COMBO，快去跟 MiLi 分享好消息吧！',
      trackId: 'sweet-breeze',
      trackLabel: '甜點嶼的微風'
    },
    {
      tier: '大吉 ✨',
      dessert: '氣泡柑橘冰蘇打 🍹✨',
      color: '#FF8800',
      advice: '清爽又充滿節奏感的一天！遇到小煩惱就戴上耳機聽一段 City-Pop 貝斯，好運馬上跟著節拍來！',
      trackId: 'citrus-soda',
      trackLabel: '柑橘汽水夜曲'
    },
    {
      tier: '隱藏吉 👻',
      dessert: '限定麻糬小幽靈聖代 🍨👻',
      color: '#D84339',
      advice: '竟然抽到超稀有的小幽靈隱藏籤！今天容易遇見意想不到的驚喜，別忘了買一份喜歡的甜點犒賞自己！',
      trackId: 'love-trial-bass',
      trackLabel: '戀愛裁判 (Bass Cover)'
    },
    {
      tier: '中吉 🍰',
      dessert: '焦糖榛果熱拿鐵 ☕🍮',
      color: '#8D6E63',
      advice: '穩穩向前走的溫柔日子。放慢步調喝杯熱飲，把還沒完成的小計畫拆成小步驟，晚上就能安心聽歌回囉！',
      trackId: 'starlight-acoustic',
      trackLabel: '星光甜點歌回 (Acoustic)'
    }
  ];

  function drawOmikuji() {
    const shaker = document.getElementById('omikujiShaker');
    const resultBox = document.getElementById('omikujiResult');
    const btn = document.getElementById('omikujiDrawBtn');
    if (!shaker || !resultBox) return;
    if (btn) btn.disabled = true;
    resultBox.classList.add('hidden');
    shaker.classList.remove('hidden');
    shaker.classList.add('animate-bounce');
    playSimpleChime(523.25, 659.25, 0.16);

    setTimeout(() => {
      shaker.classList.remove('animate-bounce');
      shaker.classList.add('hidden');
      const pick = OMIKUJI_RESULTS[Math.floor(Math.random() * OMIKUJI_RESULTS.length)];
      document.getElementById('omikujiTier').textContent = pick.tier;
      document.getElementById('omikujiTier').style.backgroundColor = pick.color;
      document.getElementById('omikujiDessert').textContent = pick.dessert;
      document.getElementById('omikujiAdvice').textContent = pick.advice;
      const playBtn = document.getElementById('omikujiPlayTrackBtn');
      if (playBtn) {
        playBtn.textContent = `🎵 播放今日幸運曲《${pick.trackLabel}》`;
        playBtn.onclick = () => {
          selectBgmTrack(pick.trackId, true);
          closeCustomModal('omikujiModal');
        };
      }
      resultBox.classList.remove('hidden');
      if (btn) btn.disabled = false;
      playSimpleChime(783.99, 1174.66, 0.25);
    }, 620);
  }

  /* ---------- Official Merch Wishlist Modal ---------- */
  const MERCH_CATALOG = [
    { id: 'acrylic', name: 'MiLi 棒棒糖 Q版壓克力立牌', price: 380, img: 'assets/work_merch_showcase.jpg', tag: '人氣第一' },
    { id: 'badge', name: '柑橘＆麻糬小幽靈造型胸章組 (3入)', price: 220, img: 'assets/mili-avatar.jpg', tag: '通販熱賣' },
    { id: 'tote', name: '甜點嶼 Live House 手繪帆布提袋', price: 520, img: 'assets/work_merch_showcase.jpg', tag: '實用推薦' },
    { id: 'postcard', name: '「夏日祭典」煙火燙金明信片組', price: 180, img: 'assets/work_summer_festival.jpg', tag: '夏季限定' }
  ];

  function renderMerchModal() {
    const grid = document.getElementById('merchCatalogGrid');
    const summaryEl = document.getElementById('merchWishSummary');
    if (!grid) return;
    const wish = loadJSON(STORAGE_KEYS.merchWish, []);

    grid.innerHTML = MERCH_CATALOG.map((item) => {
      const saved = wish.includes(item.id);
      return `
        <div class="bg-white rounded-2xl overflow-hidden border-2 ${saved ? 'border-[#D84339]' : 'border-[#FFF0C7]'} shadow-sm flex flex-col">
          <div class="h-32 overflow-hidden relative">
            <img src="${item.img}" alt="${escapeHtml(item.name)}" class="w-full h-full object-cover">
            <span class="absolute top-2 left-2 bg-[#FDB833] text-[#5D4037] text-[10px] font-black px-2 py-0.5 rounded-full shadow">${item.tag}</span>
          </div>
          <div class="p-3 flex-1 flex flex-col justify-between gap-2">
            <div>
              <h4 class="text-sm font-bold text-[#5D4037] leading-snug">${escapeHtml(item.name)}</h4>
              <p class="text-sm font-black text-[#D84339] mt-1">NT$ ${item.price}</p>
            </div>
            <button type="button" onclick="window.MiLiVTuber.toggleMerchWish('${item.id}')" class="cursor-hover-target w-full py-1.5 rounded-xl text-xs font-bold transition-all ${saved ? 'bg-[#D84339] text-white' : 'bg-[#FFF0C7] hover:bg-[#FDB833] text-[#5D4037]'}">
              ${saved ? '❤️ 已加入心願單' : '🤍 加入心願單'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const total = MERCH_CATALOG.filter((m) => wish.includes(m.id)).reduce((s, m) => s + m.price, 0);
    if (summaryEl) {
      summaryEl.textContent = wish.length > 0
        ? `心願單已收錄 ${wish.length} 項周邊（預估總計 NT$ ${total.toLocaleString('en-US')}）`
        : '點擊商品加入心願單，開放通販時第一時間通知你！';
    }
  }

  function toggleMerchWish(id) {
    const wish = loadJSON(STORAGE_KEYS.merchWish, []);
    const idx = wish.indexOf(id);
    let added = false;
    if (idx === -1) {
      wish.push(id);
      added = true;
    } else {
      wish.splice(idx, 1);
    }
    saveJSON(STORAGE_KEYS.merchWish, wish);
    renderMerchModal();
    playSimpleChime(added ? 784 : 523.25, added ? 1046.5 : 440, 0.14);
    showToast(added ? '已加入周邊心願單！' : '已從心願單移除', added ? '🛍️' : '🗑️');
  }

  /* ---------- Delegated Cursor Hover Support for Dynamic Elements ---------- */
  function initDelegatedCursorHover() {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    document.addEventListener('mouseover', (e) => {
      if (e.target && e.target.closest('a, button, input, textarea, select, .cursor-hover-target')) {
        document.body.classList.add('cursor-hover');
      }
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target && e.target.closest('a, button, input, textarea, select, .cursor-hover-target')) {
        const to = e.relatedTarget;
        if (!to || !to.closest || !to.closest('a, button, input, textarea, select, .cursor-hover-target')) {
          document.body.classList.remove('cursor-hover');
        }
      }
    });
  }

  /* ---------- Escape Key & Modal Backdrop Dismissal ---------- */
  function initModalDismissal() {
    document.querySelectorAll('.mili-custom-modal').forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeCustomModal(modal.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      document.querySelectorAll('.mili-custom-modal:not(.hidden)').forEach((m) => closeCustomModal(m.id));
    });
  }

  /* ---------- Boot ---------- */
  function init() {
    // Restore theme
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      applyTheme(savedTheme === 'night');
    } catch (_) {
      applyTheme(false);
    }

    // Restore penlight color & counts
    const savedColor = loadJSON(STORAGE_KEYS.cheerColor, null);
    if (savedColor && savedColor.hex) {
      currentPenlightColor = savedColor.hex;
      currentPenlightName = savedColor.name || '蜂蜜金';
    }
    const patEl = document.getElementById('miliPatCount');
    if (patEl) patEl.textContent = localStorage.getItem(STORAGE_KEYS.patCount) || '0';
    updateCheerUI();

    initScrollTracking();
    initLiveCountdown();
    renderSchedule();
    renderMarshmallows();
    syncBgmUI();
    initBassKeyboard();
    initDelegatedCursorHover();
    initModalDismissal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.MiLiVTuber = {
    showToast,
    copyTag,
    toggleSidebarDrawer,
    toggleLiveHouseTheme,
    patMiLiAvatar,
    setPenlightColor,
    sendOshiCheer,
    selectMiLiMood,
    setScheduleTimezone,
    toggleScheduleReminder,
    downloadScheduleICS,
    switchStudioTab,
    playVoicePad,
    playRandomVoicePad,
    pluckBassNote,
    playBassDemoRiff,
    selectBgmTrack,
    toggleBgmPlay,
    prevBgmTrack,
    nextBgmTrack,
    seekBgm,
    filterMarshmallows,
    submitMarshmallow,
    likeMarshmallow,
    openCustomModal,
    closeCustomModal,
    setFanCardTheme,
    randomizeFanSerial,
    renderFanCardCanvas,
    downloadFanCardPNG,
    drawOmikuji,
    toggleMerchWish
  };
})(window);
