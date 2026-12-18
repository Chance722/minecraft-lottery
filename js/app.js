/*
 * 方块扭蛋机 · 主程序
 * 纯原生 JS：像素方块扭蛋、Web Audio 合成音效、奖项配置与本地持久化。
 */
(function () {
  'use strict';

  const Blocks = window.BlockGachaBlocks;
  const BLOCKS = Blocks.BLOCKS;
  const ORDER = Blocks.ORDER;

  const STORAGE_KEY = 'block-gacha:v1';
  const MAX_HISTORY = 500;
  const HISTORY_PREVIEW = 4;
  const MACHINE_W = 520;
  const MACHINE_H = 760;
  const CAPSULE_SIZE = 54;
  const SPIN_MS = 2000;
  const CAPSULE_MS = 1550;
  const MIN_PRIZES = 4;
  const MAX_PRIZES = 16;
  const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WEATHER_SEQUENCE = [
    { key: 'sunny', label: '晴天', hold: 8500 },
    { key: 'cloudy', label: '阴天', hold: 8000 },
    { key: 'rain', label: '下雨', hold: 9500 },
    { key: 'snow', label: '下雪', hold: 9000 }
  ];

  const DEFAULT_PRIZES = [
    {
      block: 'grass',
      name: '摸鱼 15 分钟',
      desc: '光明正大地歇一会儿，让电量重新回满。',
      weight: 18
    },
    {
      block: 'diamond',
      name: 'SSR 周边礼盒',
      desc: '限定徽章、钥匙扣和贴纸，一次全部带走！',
      weight: 5
    },
    {
      block: 'gold',
      name: '奶茶自由券',
      desc: '任选一杯，超大杯也由方块来买单。',
      weight: 10
    },
    {
      block: 'tnt',
      name: '神秘惊喜彩蛋',
      desc: '一份藏在方块里的小惊喜，请找发奖人兑换。',
      weight: 10
    },
    {
      block: 'redstone',
      name: '带薪早退 1 小时',
      desc: '今天提前一小时下班，快乐立刻传送回家。',
      weight: 14
    },
    {
      block: 'pumpkin',
      name: '电影之夜',
      desc: '爆米花配高分电影，今晚的快乐不加班。',
      weight: 16
    },
    {
      block: 'obsidian',
      name: '双倍快乐券',
      desc: '把今天的好运复制一份，好事全部成双！',
      weight: 7
    },
    {
      block: 'emerald',
      name: '幸运再来一次',
      desc: '好运正在加载中，马上再扭一次吧！',
      weight: 20
    }
  ];

  /* ========================================================================
   * Small utilities
   * ====================================================================== */

  const $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function pad(value, length) {
    return String(value).padStart(length, '0');
  }

  function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function cleanText(value, maxLength) {
    const text = String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return Array.from(text).slice(0, maxLength).join('');
  }

  function secureRandom() {
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        const buffer = new Uint32Array(1);
        window.crypto.getRandomValues(buffer);
        return buffer[0] / 4294967296;
      }
    } catch (error) {
      // Fall back to Math.random on old WebViews.
    }
    return Math.random();
  }

  function canVibrate() {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  function vibratePulse(pattern) {
    if (!canVibrate()) return;
    try {
      navigator.vibrate(pattern);
    } catch (error) {
      // Vibration is optional and may be blocked by the browser.
    }
  }

  function stopHaptics() {
    if (hapticTimer) {
      window.clearTimeout(hapticTimer);
      hapticTimer = 0;
    }
    vibratePulse(0);
  }

  function startSpinHaptics(duration) {
    stopHaptics();
    if (!canVibrate()) return;
    const pulse = 22;
    const gap = 55;
    const total = Math.max(pulse, duration);
    let elapsed = 0;
    const tick = function () {
      vibratePulse(pulse);
      elapsed += pulse + gap;
      if (elapsed >= total) {
        hapticTimer = 0;
        return;
      }
      hapticTimer = window.setTimeout(tick, pulse + gap);
    };
    tick();
  }

  function lockRevealScroll() {
    if (revealScrollLocked) return;
    revealScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    revealScrollLocked = true;
    document.documentElement.classList.add('has-reveal');
    document.body.classList.add('has-reveal');
    document.body.style.position = 'fixed';
    document.body.style.top = '-' + revealScrollY + 'px';
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
  }

  function unlockRevealScroll() {
    if (!revealScrollLocked) {
      document.documentElement.classList.remove('has-reveal');
      document.body.classList.remove('has-reveal');
      return;
    }
    const scrollY = revealScrollY;
    revealScrollLocked = false;
    document.documentElement.classList.remove('has-reveal');
    document.body.classList.remove('has-reveal');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    window.scrollTo(0, scrollY);
  }

  function totalWeight(list) {
    return list.reduce(function (sum, item) {
      return sum + Math.max(1, Number(item.weight) || 1);
    }, 0);
  }

  function chanceOf(prize, list) {
    const weight = Math.max(1, Number(prize && prize.weight) || 1);
    const total = Array.isArray(list) && list.length ? totalWeight(list) : 0;
    if (total > 100) return (weight / total) * 100;
    return weight;
  }

  function formatPercent(chance) {
    return chance.toFixed(1) + '%';
  }

  function rarityFor(chance) {
    if (chance <= 7.01) return { key: 'legend', label: '传说' };
    if (chance <= 12.01) return { key: 'epic', label: '史诗' };
    if (chance <= 17.01) return { key: 'rare', label: '稀有' };
    return { key: 'common', label: '普通' };
  }

  function buildDefaultPrizes() {
    return clone(DEFAULT_PRIZES);
  }

  function prizeFallbackAt(index) {
    if (DEFAULT_PRIZES[index]) return DEFAULT_PRIZES[index];
    return {
      block: ORDER[index % ORDER.length],
      name: '新奖项',
      desc: '',
      weight: 5
    };
  }

  function normalizePrizes(input, allowFallback) {
    if (!Array.isArray(input) || input.length < MIN_PRIZES || input.length > MAX_PRIZES) {
      return buildDefaultPrizes();
    }
    return input.map(function (item, index) {
      const fallback = prizeFallbackAt(index);
      const block = item && BLOCKS[item.block] ? item.block : fallback.block;
      const rawName = cleanText(item && item.name, 20);
      const name = rawName || (allowFallback ? fallback.name : '');
      const desc = cleanText(item && item.desc, 48);
      const weight = clampInt(item && item.weight, 1, 99, fallback.weight);
      return { block: block, name: name, desc: desc, weight: weight };
    });
  }

  /* ========================================================================
   * Persistent app state
   * ====================================================================== */

  const app = {
    prizes: buildDefaultPrizes(),
    muted: false,
    draws: 0,
    history: []
  };

  function loadState() {
    let raw = null;
    try {
      raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (error) {
      raw = null;
    }
    if (!raw || typeof raw !== 'object') return;

    app.prizes = normalizePrizes(raw.prizes, true);
    app.muted = Boolean(raw.muted);
    app.draws = Number.isFinite(Number(raw.draws)) && Number(raw.draws) >= 0 ? Math.floor(Number(raw.draws)) : 0;
    app.history = [];
    if (Array.isArray(raw.history)) {
      app.history = raw.history
        .slice(0, MAX_HISTORY)
        .map(function (item, index) {
          if (!item || typeof item !== 'object') return null;
          const block = BLOCKS[item.block] ? item.block : 'grass';
          const name = cleanText(item.name, 20) || BLOCKS[block].name;
          const chance = Number.isFinite(Number(item.chance))
            ? Math.min(100, Math.max(0, Number(item.chance)))
            : 0;
          const knownLabels = ['传说', '史诗', '稀有', '普通', '空奖'];
          const rarity = knownLabels.indexOf(item.rarity) >= 0 ? item.rarity : rarityFor(chance).label;
          const parsedNo = Number(item.drawNo);
          const drawNo =
            Number.isFinite(parsedNo) && parsedNo > 0
              ? Math.floor(parsedNo)
              : Math.max(1, app.draws ? app.draws - index : raw.history.length - index);
          return {
            block: block,
            name: name,
            chance: chance,
            rarity: rarity,
            drawNo: drawNo,
            ts: Number.isFinite(Number(item.ts)) ? Number(item.ts) : Date.now()
          };
        })
        .filter(Boolean);
    }
    if (app.draws < app.history.length) app.draws = app.history.length;
  }

  function saveState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          prizes: app.prizes,
          muted: app.muted,
          draws: app.draws,
          history: app.history
        })
      );
    } catch (error) {
      // Private mode / storage disabled: the game still works for this session.
    }
  }

  /* ========================================================================
   * Sound engine — everything is synthesised with Web Audio API
   * ====================================================================== */

  class SoundEngine {
    constructor(muted) {
      this.ctx = null;
      this.master = null;
      this.group = null;
      this.noiseBuffer = null;
      this.muted = Boolean(muted);
      this.musicBus = null;
      this.musicTimer = 0;
      this.musicStep = 0;
      this.musicNextTime = 0;
    }

    ensure() {
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        if (this.ctx) {
          if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
          return this.ctx;
        }
        const ctx = new AudioCtor();
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : 0.66;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -15;
        compressor.knee.value = 18;
        compressor.ratio.value = 5;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.22;
        master.connect(compressor);
        compressor.connect(ctx.destination);

        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

        this.ctx = ctx;
        this.master = master;
        this.noiseBuffer = buffer;
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return ctx;
      } catch (error) {
        this.ctx = null;
        return null;
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        try {
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setTargetAtTime(this.muted ? 0 : 0.66, now, 0.025);
        } catch (error) {
          this.master.gain.value = this.muted ? 0 : 0.66;
        }
      }
      if (!this.muted) this.startMusic();
    }

    startMusic() {
      if (this.musicTimer || this.muted) return;
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      if (!this.musicBus) {
        const bus = ctx.createGain();
        bus.gain.value = 0.72;
        bus.connect(this.master);

        // Soft echo gives the gentle, open-air atmosphere of a block world.
        const delay = ctx.createDelay(1.2);
        delay.delayTime.value = 0.37;
        const feedback = ctx.createGain();
        feedback.gain.value = 0.3;
        const wet = ctx.createGain();
        wet.gain.value = 0.3;
        bus.connect(delay);
        delay.connect(feedback);
        feedback.connect(delay);
        delay.connect(wet);
        wet.connect(this.master);
        this.musicBus = bus;
      }

      this.musicStep = 0;
      this.musicNextTime = ctx.currentTime + 0.35;
      const self = this;
      const tick = function () {
        if (!self.ctx || !self.musicBus) return;
        while (self.musicNextTime < self.ctx.currentTime + 1.2) {
          const when = Math.max(0, self.musicNextTime - self.ctx.currentTime);
          if (!self.muted) self.scheduleMusicStep(when, self.musicStep);
          self.musicNextTime += 0.44;
          self.musicStep += 1;
        }
      };
      tick();
      this.musicTimer = window.setInterval(tick, 350);
    }

    scheduleMusicStep(when, step) {
      if (!this.musicBus) return;
      const melody = [
        659.25, null, 783.99, null, 587.33, null, 523.25, null,
        440, null, 523.25, null, 659.25, null, 587.33, null,
        659.25, null, 587.33, null, 523.25, null, 440, null,
        392, null, 440, null, 523.25, 587.33, 659.25, null
      ];
      const chords = [
        [130.81, 196, 329.63],
        [110, 164.81, 261.63],
        [87.31, 130.81, 220],
        [98, 146.83, 246.94]
      ];
      const chord = chords[Math.floor(step / 16) % chords.length];
      const offset = step % 16;

      if (offset === 0) {
        chord.forEach(function (freq, index) {
          this.tone({
            freq: freq,
            type: 'sine',
            dur: 5.4,
            gain: 0.018,
            attack: 0.85,
            when: when + index * 0.045,
            dest: this.musicBus
          });
        }, this);
        this.tone({
          freq: chord[0] / 2,
          type: 'sine',
          dur: 3.2,
          gain: 0.034,
          attack: 0.24,
          when: when,
          dest: this.musicBus
        });
      }

      const note = melody[step % melody.length];
      if (note) {
        const swing = offset % 4 === 3 ? 0.035 : 0;
        this.tone({
          freq: note,
          type: 'triangle',
          dur: 1.25,
          gain: 0.042,
          attack: 0.018,
          when: when + swing,
          dest: this.musicBus
        });
        this.tone({
          freq: note * 2,
          type: 'sine',
          dur: 0.85,
          gain: 0.011,
          attack: 0.014,
          when: when + swing,
          dest: this.musicBus
        });
      }
    }

    newGroup() {
      const ctx = this.ensure();
      if (!ctx) return null;
      this.stopGroup();
      const gain = ctx.createGain();
      gain.gain.value = 1;
      gain.connect(this.master);
      this.group = gain;
      return gain;
    }

    stopGroup() {
      if (!this.group) return;
      const old = this.group;
      this.group = null;
      try {
        const now = this.ctx ? this.ctx.currentTime : 0;
        old.gain.cancelScheduledValues(now);
        old.gain.setTargetAtTime(0, now, 0.018);
        window.setTimeout(function () {
          try {
            old.disconnect();
          } catch (error) {
            // Already disconnected.
          }
        }, 360);
      } catch (error) {
        // Ignore audio teardown failures.
      }
    }

    tone(options) {
      if (!this.ensure()) return;
      const opts = options || {};
      const ctx = this.ctx;
      const dest = opts.dest || this.group || this.master;
      if (!dest) return;
      const dur = Math.max(0.02, opts.dur || 0.08);
      const when = Math.max(0, opts.when || 0);
      const attack = Math.min(Math.max(0.002, opts.attack || 0.004), dur * 0.5);
      const gainValue = Math.max(0.0001, opts.gain || 0.05);
      const start = ctx.currentTime + when;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = opts.type || 'square';
      osc.frequency.setValueAtTime(Math.max(20, opts.freq || 440), start);
      if (opts.to) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), start + dur);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainValue, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    }

    noise(options) {
      if (!this.ensure() || !this.noiseBuffer) return;
      const opts = options || {};
      const ctx = this.ctx;
      const dest = opts.dest || this.group || this.master;
      if (!dest) return;
      const dur = Math.max(0.02, opts.dur || 0.08);
      const when = Math.max(0, opts.when || 0);
      const attack = Math.min(Math.max(0.002, opts.attack || 0.004), dur * 0.6);
      const gainValue = Math.max(0.0001, opts.gain || 0.05);
      const start = ctx.currentTime + when;

      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = dur > this.noiseBuffer.duration - 0.05;
      const filter = ctx.createBiquadFilter();
      filter.type = opts.type || 'bandpass';
      filter.Q.value = opts.q == null ? 1 : opts.q;
      filter.frequency.setValueAtTime(Math.max(30, opts.freq || 1200), start);
      if (opts.freqTo) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqTo), start + dur);
      }
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainValue, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      source.start(start);
      source.stop(start + dur + 0.04);
    }

    click() {
      this.tone({ freq: 560, to: 760, type: 'square', dur: 0.035, gain: 0.035, dest: this.master });
      this.noise({ freq: 2600, q: 0.8, dur: 0.025, gain: 0.025, dest: this.master });
    }

    tab() {
      this.tone({ freq: 700, to: 860, type: 'triangle', dur: 0.035, gain: 0.035, dest: this.master });
    }

    toggleOn() {
      this.tone({ freq: 523.25, type: 'triangle', dur: 0.08, gain: 0.045, dest: this.master });
      this.tone({ freq: 783.99, type: 'triangle', dur: 0.12, gain: 0.04, when: 0.07, dest: this.master });
    }

    openPanel() {
      [392, 523.25, 659.25].forEach(function (freq, index) {
        this.tone({
          freq: freq,
          type: 'triangle',
          dur: 0.09,
          gain: 0.045,
          when: index * 0.045,
          dest: this.master
        });
      }, this);
      this.noise({ freq: 1900, q: 0.8, dur: 0.12, gain: 0.028, dest: this.master });
    }

    closePanel() {
      this.tone({ freq: 493.88, type: 'triangle', dur: 0.07, gain: 0.035, dest: this.master });
      this.tone({ freq: 329.63, type: 'triangle', dur: 0.1, gain: 0.032, when: 0.05, dest: this.master });
    }

    saveSound() {
      const group = this.newGroup();
      if (!group) return;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (freq, index) {
        this.tone({
          freq: freq,
          type: 'triangle',
          dur: 0.11,
          gain: 0.052,
          when: index * 0.055,
          dest: group
        });
      }, this);
      this.noise({ type: 'highpass', freq: 4200, q: 0.7, dur: 0.22, gain: 0.03, when: 0.06, dest: group });
    }

    error() {
      this.tone({ freq: 196, to: 164, type: 'square', dur: 0.09, gain: 0.045, dest: this.master });
      this.tone({ freq: 146.83, to: 123, type: 'square', dur: 0.11, gain: 0.04, when: 0.1, dest: this.master });
    }

    startSpin(duration) {
      const ctx = this.ensure();
      if (!ctx) return;
      const group = this.newGroup();
      if (!group) return;
      const d = Math.max(0.5, duration / 1000);
      const start = ctx.currentTime;

      // Mechanical motor hum.
      const motor = ctx.createOscillator();
      const motorFilter = ctx.createBiquadFilter();
      const motorGain = ctx.createGain();
      motor.type = 'sawtooth';
      motor.frequency.setValueAtTime(58, start);
      motor.frequency.linearRampToValueAtTime(94, start + 0.32);
      motor.frequency.setValueAtTime(94, start + Math.max(0.36, d - 0.34));
      motor.frequency.exponentialRampToValueAtTime(50, start + d);
      motorFilter.type = 'lowpass';
      motorFilter.Q.value = 2.2;
      motorFilter.frequency.setValueAtTime(260, start);
      motorFilter.frequency.linearRampToValueAtTime(440, start + 0.3);
      motorGain.gain.setValueAtTime(0.0001, start);
      motorGain.gain.linearRampToValueAtTime(0.082, start + 0.08);
      motorGain.gain.setValueAtTime(0.082, start + Math.max(0.1, d - 0.24));
      motorGain.gain.exponentialRampToValueAtTime(0.0001, start + d);
      motor.connect(motorFilter);
      motorFilter.connect(motorGain);
      motorGain.connect(group);
      motor.start(start);
      motor.stop(start + d + 0.06);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(11, start);
      lfo.frequency.linearRampToValueAtTime(18, start + d);
      lfoGain.gain.setValueAtTime(0.022, start);
      lfo.connect(lfoGain);
      lfoGain.connect(motorGain.gain);
      lfo.start(start);
      lfo.stop(start + d + 0.06);

      // Low rumble beneath the motor.
      this.noise({
        type: 'lowpass',
        freq: 190,
        q: 0.6,
        dur: d,
        gain: 0.034,
        attack: 0.12,
        when: 0,
        dest: group
      });

      // Ratchet clicks follow the knob's ease-out rotation (18 steps × 3 turns).
      const ratchetSteps = 17;
      for (let step = 1; step <= ratchetSteps; step++) {
        const progress = step / 18;
        const when = d * (1 - Math.pow(1 - progress, 1 / 2.1));
        const pitch = step % 2 === 0 ? 158 : 142;
        this.tone({
          freq: pitch,
          to: 96,
          type: 'square',
          dur: 0.027,
          gain: 0.04,
          when: when,
          dest: group
        });
        this.noise({
          type: 'bandpass',
          freq: 2050 - step * 18,
          q: 2.2,
          dur: 0.026,
          gain: 0.027,
          when: when,
          dest: group
        });
      }

      // Cubes tumbling and bumping against the glass.
      const rattleCount = 13;
      for (let index = 0; index < rattleCount; index++) {
        const when = 0.11 + index * ((d - 0.36) / rattleCount) + ((index * 7) % 5) * 0.011;
        const base = 122 + ((index * 5) % 7) * 13;
        this.tone({
          freq: base,
          to: 64,
          type: 'triangle',
          dur: 0.055,
          gain: 0.058,
          when: when,
          dest: group
        });
        this.noise({
          type: 'lowpass',
          freq: 620,
          q: 0.9,
          dur: 0.042,
          gain: 0.04,
          when: when,
          dest: group
        });
        if (index % 3 === 0) {
          this.noise({
            type: 'bandpass',
            freq: 2800,
            q: 1.4,
            dur: 0.03,
            gain: 0.026,
            when: when + 0.028,
            dest: group
          });
        }
      }

      // Lock-in thunk and a bright two-note chime.
      this.tone({ freq: 132, to: 58, type: 'triangle', dur: 0.16, gain: 0.17, when: d - 0.045, dest: group });
      this.tone({ freq: 659.25, type: 'square', dur: 0.08, gain: 0.04, when: d - 0.036, dest: group });
      this.tone({ freq: 880, type: 'triangle', dur: 0.14, gain: 0.056, when: d + 0.006, dest: group });
    }

    playEject(impactTimes) {
      const group = this.newGroup();
      if (!group) return;
      const impacts = Array.isArray(impactTimes) && impactTimes.length ? impactTimes.slice() : [0.51, 0.88, 1.21, 1.55];

      // Whoosh out of the chute.
      this.noise({ type: 'bandpass', freq: 320, freqTo: 1800, q: 1.2, dur: 0.25, gain: 0.12, attack: 0.025, when: 0, dest: group });
      this.noise({ type: 'bandpass', freq: 1600, freqTo: 540, q: 1.1, dur: 0.25, gain: 0.082, when: 0.19, dest: group });
      this.tone({ freq: 108, to: 52, type: 'triangle', dur: 0.22, gain: 0.16, when: 0.02, dest: group });

      impacts.forEach(function (time, index) {
        const when = Math.max(0, time);
        this.tone({
          freq: 142 - index * 12,
          to: 62,
          type: 'triangle',
          dur: 0.1 + index * 0.012,
          gain: 0.15 - index * 0.025,
          when: when,
          dest: group
        });
        this.noise({
          type: 'bandpass',
          freq: 850 - index * 95,
          q: 1.3,
          dur: 0.055,
          gain: 0.076 - index * 0.011,
          when: when,
          dest: group
        });
        if (index === 0) {
          this.tone({ freq: 208, to: 92, type: 'square', dur: 0.045, gain: 0.035, when: when, dest: group });
        }
      }, this);

      // Short rolling rumble while the cube bounces across the tray.
      const rollStart = impacts[0] || 0.5;
      const rollEnd = impacts[impacts.length - 1] || 1.55;
      this.noise({
        type: 'lowpass',
        freq: 280,
        q: 0.7,
        dur: Math.max(0.2, rollEnd - rollStart - 0.02),
        gain: 0.04,
        attack: 0.06,
        when: rollStart + 0.04,
        dest: group
      });

      // Settled on the tray: two tiny sparkle notes.
      this.tone({ freq: 783.99, type: 'triangle', dur: 0.1, gain: 0.035, when: rollEnd + 0.025, dest: group });
      this.tone({ freq: 1046.5, type: 'triangle', dur: 0.14, gain: 0.03, when: rollEnd + 0.075, dest: group });
    }

    playRevealFly() {
      const group = this.newGroup();
      if (!group) return;
      this.noise({ type: 'bandpass', freq: 420, freqTo: 2300, q: 1.1, dur: 0.38, gain: 0.105, attack: 0.04, when: 0, dest: group });
      [329.63, 440, 554.37].forEach(function (freq, index) {
        this.tone({
          freq: freq,
          to: freq * 1.06,
          type: 'triangle',
          dur: 0.11,
          gain: 0.04,
          when: 0.03 + index * 0.075,
          dest: group
        });
      }, this);
      // The block wiggles before the lid pops: three tiny winding ticks.
      [0.47, 0.555, 0.64, 0.725].forEach(function (time, index) {
        this.tone({
          freq: 240 + index * 28,
          to: 150,
          type: 'square',
          dur: 0.034,
          gain: 0.034,
          when: time,
          dest: group
        });
        this.noise({ type: 'bandpass', freq: 1900 + index * 130, q: 1.4, dur: 0.025, gain: 0.028, when: time, dest: group });
      }, this);
    }

    playOpen() {
      const group = this.newGroup();
      if (!group) return;

      // Lid pop + light burst.
      this.noise({ type: 'bandpass', freq: 520, freqTo: 3600, q: 0.85, dur: 0.35, gain: 0.14, attack: 0.025, when: 0.02, dest: group });
      this.tone({ freq: 168, to: 54, type: 'sine', dur: 0.3, gain: 0.2, when: 0.025, dest: group });
      this.noise({ type: 'highpass', freq: 4300, q: 0.6, dur: 0.3, gain: 0.044, when: 0.085, dest: group });

      // Single top lid swinging open: one latch snap and a short cardboard creak.
      this.tone({ freq: 276, to: 184, type: 'square', dur: 0.038, gain: 0.034, when: 0.11, dest: group });
      this.noise({ type: 'bandpass', freq: 1720, q: 1.5, dur: 0.03, gain: 0.026, when: 0.11, dest: group });
      this.noise({ type: 'bandpass', freq: 760, freqTo: 1420, q: 1.1, dur: 0.16, gain: 0.022, when: 0.15, dest: group });

      // Confetti popper crackle.
      [0.08, 0.125, 0.17, 0.215, 0.27].forEach(function (time, index) {
        this.noise({
          type: 'bandpass',
          freq: 1900 + ((index * 3) % 4) * 480,
          q: 1.7,
          dur: 0.035,
          gain: 0.046 - index * 0.004,
          when: time,
          dest: group
        });
      }, this);

      // Bright ascending jingle.
      const melody = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1566.98];
      melody.forEach(function (freq, index) {
        this.tone({
          freq: freq,
          type: index % 2 === 0 ? 'square' : 'triangle',
          dur: 0.14,
          gain: index < 2 ? 0.052 : 0.043,
          when: 0.09 + index * 0.064,
          dest: group
        });
      }, this);

      // Paper unfolding rustle.
      this.noise({ type: 'bandpass', freq: 1250, freqTo: 2900, q: 0.9, dur: 0.29, gain: 0.043, attack: 0.05, when: 0.31, dest: group });
      this.noise({ type: 'bandpass', freq: 2200, freqTo: 1500, q: 1.1, dur: 0.22, gain: 0.026, attack: 0.04, when: 0.5, dest: group });

      // Final sparkling chord.
      [1046.5, 1318.51, 1566.98].forEach(function (freq, index) {
        this.tone({
          freq: freq,
          type: 'triangle',
          dur: 0.56,
          gain: 0.033,
          attack: 0.02,
          when: 0.61 + index * 0.016,
          dest: group
        });
      }, this);
      this.tone({ freq: 2093, type: 'sine', dur: 0.2, gain: 0.022, when: 0.66, dest: group });
      this.tone({ freq: 2637, type: 'sine', dur: 0.18, gain: 0.016, when: 0.75, dest: group });
    }

    playEmpty() {
      const group = this.newGroup();
      if (!group) return;
      // A hollow box thump followed by a gentle falling phrase.
      this.tone({ freq: 156, to: 72, type: 'sine', dur: 0.24, gain: 0.15, when: 0.02, dest: group });
      this.noise({ type: 'lowpass', freq: 420, q: 0.8, dur: 0.18, gain: 0.055, when: 0.02, dest: group });
      this.tone({ freq: 392, to: 329.63, type: 'triangle', dur: 0.22, gain: 0.036, when: 0.16, dest: group });
      this.tone({ freq: 329.63, to: 261.63, type: 'triangle', dur: 0.32, gain: 0.028, when: 0.32, dest: group });
    }

    playKeep() {
      const group = this.newGroup();
      if (!group) return;
      // Stamp press.
      this.tone({ freq: 138, to: 56, type: 'triangle', dur: 0.14, gain: 0.16, when: 0, dest: group });
      this.noise({ type: 'bandpass', freq: 760, q: 1.1, dur: 0.07, gain: 0.07, when: 0, dest: group });
      // Happy little sign-off.
      [659.25, 880, 1046.5, 1318.51].forEach(function (freq, index) {
        this.tone({
          freq: freq,
          type: index % 2 === 0 ? 'triangle' : 'square',
          dur: 0.13,
          gain: 0.04,
          when: 0.1 + index * 0.065,
          dest: group
        });
      }, this);
    }

    playReset() {
      const group = this.newGroup();
      if (!group) return;
      this.tone({ freq: 587.33, to: 440, type: 'triangle', dur: 0.12, gain: 0.05, when: 0, dest: group });
      this.tone({ freq: 440, to: 329.63, type: 'triangle', dur: 0.13, gain: 0.046, when: 0.085, dest: group });
      this.tone({ freq: 329.63, to: 293.66, type: 'triangle', dur: 0.18, gain: 0.04, when: 0.18, dest: group });
      this.noise({ type: 'bandpass', freq: 1100, q: 0.9, dur: 0.16, gain: 0.033, when: 0.03, dest: group });
      this.tone({ freq: 880, type: 'triangle', dur: 0.12, gain: 0.028, when: 0.27, dest: group });
    }
  }

  /* ========================================================================
   * Canvas particle FX (screen-space, sits above the reveal stage)
   * ====================================================================== */

  class ParticleFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.particles = [];
      this.raf = 0;
      this.last = 0;
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this._tick = this._tick.bind(this);
      this.resize();
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    randomBetween(range) {
      if (Array.isArray(range)) return range[0] + Math.random() * (range[1] - range[0]);
      return range;
    }

    spawn(config) {
      const cfg = config || {};
      const count = Math.max(0, Math.floor(cfg.count || 1));
      for (let i = 0; i < count; i++) {
        const angle = (cfg.angle == null ? -Math.PI / 2 : cfg.angle) + (Math.random() - 0.5) * (cfg.spread == null ? Math.PI : cfg.spread);
        const speed = this.randomBetween(cfg.speed || [3, 9]);
        const life = Math.max(6, Math.round(this.randomBetween(cfg.life || [55, 100])));
        this.particles.push({
          x: (cfg.x || 0) + (Math.random() - 0.5) * (cfg.xJitter || 0),
          y: (cfg.y || 0) + (Math.random() - 0.5) * (cfg.yJitter || 0),
          vx: Math.cos(angle) * speed + (cfg.vxBias || 0),
          vy: Math.sin(angle) * speed + (cfg.vyBias || 0),
          gravity: cfg.gravity == null ? 0.22 : cfg.gravity,
          drag: cfg.drag == null ? 0.988 : cfg.drag,
          size: this.randomBetween(cfg.size || [5, 10]),
          color: cfg.colors[Math.floor(Math.random() * cfg.colors.length)],
          shape: cfg.shape || 'confetti',
          life: life,
          maxLife: life,
          rot: this.randomBetween(cfg.rotation || [0, Math.PI * 2]),
          vr: this.randomBetween(cfg.vr || [-0.22, 0.22]),
          alpha: this.randomBetween(cfg.alpha || [0.8, 1]),
          phase: Math.random() * Math.PI * 2
        });
      }
      if (!this.raf && this.particles.length) {
        this.last = performance.now();
        this.raf = window.requestAnimationFrame(this._tick);
      }
    }

    _tick(now) {
      const ctx = this.ctx;
      if (!ctx) {
        this.raf = 0;
        return;
      }
      const dt = Math.min(2.2, Math.max(0.2, (now - this.last) / 16.667));
      this.last = now;
      ctx.clearRect(0, 0, this.width, this.height);

      const alive = [];
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0 || p.y > this.height + 100 || p.x < -140 || p.x > this.width + 140) continue;
        const dragStep = Math.pow(p.drag, dt);
        p.vx *= dragStep;
        p.vy = p.vy * dragStep + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        alive.push(p);

        const ratio = p.life / p.maxLife;
        const alpha = p.alpha * Math.min(1, ratio * 2.8);
        if (alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'dust') {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        } else if (p.shape === 'star') {
          const arm = p.size * 0.42;
          ctx.fillRect(-p.size * 0.72, -arm * 0.5, p.size * 1.44, arm);
          ctx.fillRect(-arm * 0.5, -p.size * 0.72, arm, p.size * 1.44);
        } else if (p.shape === 'streamer') {
          ctx.fillRect(-p.size * 0.32, -p.size * 1.35, p.size * 0.64, p.size * 2.7);
        } else {
          const flutter = 0.34 + 0.66 * Math.abs(Math.sin((p.maxLife - p.life) * 0.34 + p.phase));
          ctx.scale(1, flutter);
          ctx.fillRect(-p.size / 2, -p.size * 0.36, p.size, p.size * 0.72);
        }
        ctx.restore();
      }

      ctx.globalAlpha = 1;
      this.particles = alive;
      if (alive.length) {
        this.raf = window.requestAnimationFrame(this._tick);
      } else {
        this.raf = 0;
        ctx.clearRect(0, 0, this.width, this.height);
      }
    }

    sparkleRing(x, y, colors, count) {
      this.spawn({
        x: x,
        y: y,
        count: count || 28,
        colors: colors || ['#fff3a9', '#ffd44b', '#ffb54d', '#9ff3c6', '#fff8de'],
        shape: 'star',
        speed: [2.2, 8.5],
        angle: 0,
        spread: Math.PI * 2,
        gravity: 0.08,
        drag: 0.955,
        life: [28, 58],
        size: [5, 10]
      });
    }

    dustPuff(x, y, power) {
      const strength = power == null ? 1 : power;
      this.spawn({
        x: x,
        y: y - 2,
        xJitter: 26,
        count: Math.round(8 * strength),
        colors: ['#fff0c9', '#f7d98c', '#d4a45b', '#90a5bf', '#ffffff'],
        shape: 'dust',
        speed: [1.3, 4.2 * strength],
        angle: -Math.PI / 2,
        spread: Math.PI * 0.95,
        gravity: 0.07,
        drag: 0.925,
        life: [20, 38],
        size: [4, 9],
        alpha: [0.6, 0.95]
      });
      this.spawn({
        x: x,
        y: y - 3,
        count: Math.round(3 * strength),
        colors: ['#ffd44b', '#fff3a9', '#79cb4c'],
        shape: 'confetti',
        speed: [2, 5.5 * strength],
        angle: -Math.PI / 2,
        spread: Math.PI * 0.8,
        gravity: 0.17,
        drag: 0.97,
        life: [26, 44],
        size: [4, 7]
      });
    }

    confettiBurst(x, y, options) {
      if (REDUCED_MOTION) return;
      const cfg = options || {};
      const count = cfg.count || 116;
      const colors = ['#ffd44b', '#fff0a0', '#f56a4e', '#ff9a3d', '#8bda5d', '#55dfd9', '#a27bea', '#fff5dc'];
      this.spawn({
        x: x,
        y: y,
        xJitter: 26,
        count: Math.round(count * 0.58),
        colors: colors,
        shape: 'confetti',
        speed: [6.2, 15.5],
        angle: -Math.PI / 2,
        spread: Math.PI * 1.06,
        gravity: 0.24,
        drag: 0.986,
        life: [86, 148],
        size: [6, 12],
        rotation: [0, Math.PI * 2],
        vr: [-0.26, 0.26]
      });
      this.spawn({
        x: x,
        y: y,
        xJitter: 18,
        count: Math.round(count * 0.13),
        colors: ['#fff3a9', '#ffd44b', '#9ff3c6', '#90e2ff', '#d0b3ff'],
        shape: 'star',
        speed: [3.4, 9.5],
        angle: -Math.PI / 2,
        spread: Math.PI * 1.55,
        gravity: 0.13,
        drag: 0.964,
        life: [48, 86],
        size: [7, 13],
        vr: [-0.1, 0.1]
      });
      this.spawn({
        x: x,
        y: y,
        xJitter: 30,
        count: Math.round(count * 0.14),
        colors: ['#ff9a3d', '#55dfd9', '#f56a4e', '#a27bea', '#ffd44b', '#8bda5d'],
        shape: 'streamer',
        speed: [4.8, 12.8],
        angle: -Math.PI / 2,
        spread: Math.PI * 0.78,
        gravity: 0.26,
        drag: 0.986,
        life: [82, 136],
        size: [5, 8],
        vr: [-0.15, 0.15]
      });
      this.spawn({
        x: x,
        y: y + 6,
        xJitter: 46,
        count: Math.round(count * 0.15),
        colors: colors,
        shape: 'confetti',
        speed: [2.6, 8.6],
        angle: -Math.PI / 2,
        spread: Math.PI * 1.85,
        gravity: 0.3,
        drag: 0.984,
        life: [76, 124],
        size: [4, 8]
      });
    }

    clear() {
      this.particles = [];
      if (this.raf) {
        window.cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
      if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  /* ========================================================================
   * DOM references + runtime state
   * ====================================================================== */

  const els = {};
  let sound = null;
  let fx = null;
  let machineScale = 1;
  let lastFitKey = '';
  let toastTimer = 0;
  let previewAnim = null;
  let settingsSubmitting = false;
  let historyConfirmTimer = 0;
  let weatherTimer = 0;
  let weatherIndex = 0;
  let hapticTimer = 0;
  let revealScrollY = 0;
  let revealScrollLocked = false;

  const state = {
    phase: 'idle', // idle | spinning | ejecting | revealing
    runId: 0,
    allAnims: [],
    capsuleAnims: [],
    previewAnim: null,
    current: null,
    activeSettingsSlot: 0,
    settingsOpen: false,
    settingsDraft: null,
    settingsReturnFocus: null,
    historyOpen: false,
    historyReturnFocus: null,
    autoScrolled: false
  };

  function cacheDom() {
    els.page = $('.page');
    els.brandCube = $('#brandCube');
    els.soundBtn = $('#soundBtn');
    els.soundState = $('#soundState');
    els.settingsBtn = $('#settingsBtn');
    els.stage = $('#stage');
    els.machineViewport = $('#machineViewport');
    els.machineScaler = $('#machineScaler');
    els.machine = $('#machine');
    els.prizeField = $('#prizeField');
    els.lcd = $('.lcd');
    els.lcdMain = $('#lcdMain');
    els.lcdSub = $('#lcdSub');
    els.knobBtn = $('#knobBtn');
    els.knobWheel = $('#knobWheel');
    els.knobCtaText = $('#knobCtaText');
    els.tray = $('.tray');
    els.trayFloor = $('#trayFloor');
    els.chuteHole = $('.chute__hole');
    els.capsuleLayer = $('#capsuleLayer');
    els.capsuleShadow = $('#capsuleShadow');
    els.capsulePos = $('#capsulePos');
    els.capsuleTumble = $('#capsuleTumble');

    els.drawBtn = $('#drawBtn');
    els.drawBtnText = $('#drawBtnText');
    els.resetBtn = $('#resetBtn');
    els.prizeCountBadge = $('#prizeCountBadge');
    els.eyebrowChance = $('#eyebrowChance');
    els.chanceTag = $('#chanceTag');
    els.cabinetPrizesText = $('#cabinetPrizesText');
    els.historyCount = $('#historyCount');
    els.historyList = $('#historyList');
    els.stageHint = $('#stageHint');
    els.hintText = $('#hintText');
    els.world = $('.world');
    els.weatherRain = $('#weatherRain');
    els.weatherSnow = $('#weatherSnow');
    els.historyViewBtn = $('#historyViewBtn');
    els.historyClearBtn = $('#historyClearBtn');

    els.historyModal = $('#historyModal');
    els.historyModalPanel = $('.history-modal__panel');
    els.historyBackdrop = $('#historyBackdrop');
    els.closeHistoryBtn = $('#closeHistoryBtn');
    els.historyCloseFooterBtn = $('#historyCloseFooterBtn');
    els.historyModalClearBtn = $('#historyModalClearBtn');
    els.historyModalList = $('#historyModalList');
    els.historyModalCount = $('#historyModalCount');
    els.historyModalDraws = $('#historyModalDraws');
    els.historyConfirm = $('#historyConfirm');
    els.historyConfirmText = $('#historyConfirmText');
    els.historyConfirmCancel = $('#historyConfirmCancel');
    els.historyConfirmOk = $('#historyConfirmOk');

    els.reveal = $('#reveal');
    els.revealActions = $('#revealActions');
    els.openBlock = $('#openBlock');
    els.obScene = $('#obScene');
    els.paperPos = $('#paperPos');
    els.paper = $('#paper');
    els.emptyResult = $('#emptyResult');
    els.ticketNo = $('#ticketNo');
    els.ticketRarity = $('#ticketRarity');
    els.ticketBlockName = $('#ticketBlockName');
    els.ticketName = $('#ticketName');
    els.ticketDesc = $('#ticketDesc');
    els.ticketCube = $('#ticketCube');
    els.ticketCode = $('#ticketCode');
    els.againBtn = $('#againBtn');
    els.keepBtn = $('#keepBtn');

    els.settings = $('#settings');
    els.settingsPanel = $('.settings__panel');
    els.settingsBackdrop = $('#settingsBackdrop');
    els.closeSettingsBtn = $('#closeSettingsBtn');
    els.cancelSettingsBtn = $('#cancelSettingsBtn');
    els.saveSettingsBtn = $('#saveSettingsBtn');
    els.defaultsBtn = $('#defaultsBtn');
    els.slotTabs = $('#slotTabs');
    els.addSlotBtn = $('#addSlotBtn');
    els.settingsTotalHint = $('#settingsTotalHint');
    els.settingsCubePreview = $('#settingsCubePreview');
    els.editCard = $('.edit-card');
    els.previewSlotNum = $('#previewSlotNum');
    els.previewBlockName = $('#previewBlockName');
    els.previewBlockEn = $('#previewBlockEn');
    els.previewChance = $('#previewChance');
    els.previewRarity = $('#previewRarity');
    els.previewChanceInline = $('#previewChanceInline');
    els.weightHint = $('#weightHint');
    els.blockPicker = $('#blockPicker');
    els.prizeNameInput = $('#prizeNameInput');
    els.prizeDescInput = $('#prizeDescInput');
    els.prizeWeightInput = $('#prizeWeightInput');
    els.nameCount = $('#nameCount');
    els.descCount = $('#descCount');
    els.nameError = $('#nameError');
    els.weightMinus = $('#weightMinus');
    els.weightPlus = $('#weightPlus');

    els.toast = $('#toast');
    els.toastText = $('#toastText');
    els.srLive = $('#srLive');
    els.fxCanvas = $('#fxCanvas');
  }

  function announce(message) {
    if (!els.srLive) return;
    els.srLive.textContent = '';
    window.setTimeout(function () {
      els.srLive.textContent = message;
    }, 30);
  }

  function showToast(message, options) {
    const opts = options || {};
    if (!els.toast) return;
    els.toastText.textContent = message;
    els.toast.classList.toggle('is-error', Boolean(opts.error));
    els.toast.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(
      function () {
        els.toast.classList.remove('is-show');
      },
      opts.duration || 2400
    );
  }

  function trackAnimation(animation) {
    if (!animation) return animation;
    state.allAnims.push(animation);
    return animation;
  }

  function cancelAnimations(list) {
    list.forEach(function (animation) {
      try {
        animation.cancel();
      } catch (error) {
        // Already cancelled.
      }
    });
    list.length = 0;
  }

  function cancelAllAnimations() {
    cancelAnimations(state.allAnims);
    cancelAnimations(state.capsuleAnims);
    if (previewAnim) {
      try {
        previewAnim.cancel();
      } catch (error) {
        // Already cancelled.
      }
      previewAnim = null;
      state.previewAnim = null;
    }
  }

  /* ========================================================================
   * Cube presentation + responsive fitting
   * ====================================================================== */

  function buildStaticCubes() {
    if (els.brandCube) {
      els.brandCube.appendChild(Blocks.createCube('grass'));
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-float]'), function (holder) {
      holder.appendChild(Blocks.createCube(holder.dataset.float));
    });
    if (els.ticketCube) {
      els.ticketCube.replaceChildren(Blocks.createCube('grass'));
    }
    if (els.settingsCubePreview) {
      els.settingsCubePreview.replaceChildren(Blocks.createCube('grass'));
    }
  }

  function fitMachine() {
    if (!els.stage || !els.machineViewport || !els.machineScaler) return;
    const stageWidth = els.stage.clientWidth;
    if (!stageWidth) return;
    const widthKey = stageWidth + '|' + window.innerWidth + '|' + window.innerHeight;
    if (widthKey === lastFitKey) return;
    lastFitKey = widthKey;

    const isMobileLayout = window.innerWidth <= 960;
    let scale = Math.min(stageWidth / MACHINE_W, 1.04);
    if (!isMobileLayout) {
      const heightLimit = Math.max(470, window.innerHeight - 120);
      scale = Math.min(scale, heightLimit / MACHINE_H);
    } else if (window.innerWidth > 600 && window.innerHeight > 720) {
      // Tablets in portrait: keep the primary button above the fold too.
      const heightLimit = Math.max(520, window.innerHeight - 300);
      scale = Math.min(scale, heightLimit / MACHINE_H);
    }
    scale = Math.max(0.48, Math.floor(scale * 1000) / 1000);
    machineScale = scale;
    els.machineScaler.style.transform = 'scale(' + scale + ')';
    els.machineViewport.style.width = Math.round(MACHINE_W * scale) + 'px';
    els.machineViewport.style.height = Math.round(MACHINE_H * scale) + 'px';
  }

  function setupFitting() {
    lastFitKey = '';
    fitMachine();
    window.addEventListener('resize', function () {
      window.requestAnimationFrame(function () {
        lastFitKey = '';
        fitMachine();
      });
    });
    window.addEventListener('orientationchange', function () {
      window.setTimeout(function () {
        lastFitKey = '';
        fitMachine();
      }, 180);
    });
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(function () {
        fitMachine();
      });
      observer.observe(els.stage);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        lastFitKey = '';
        fitMachine();
      });
    }
  }

  function getMachineRect() {
    return els.machineScaler.getBoundingClientRect();
  }

  function localToViewport(localX, localY) {
    const rect = getMachineRect();
    const scale = rect.width / MACHINE_W || machineScale;
    return {
      x: rect.left + localX * scale,
      y: rect.top + localY * scale,
      scale: scale
    };
  }

  /* ========================================================================
   * Prize field, history, ticket + basic UI
   * ====================================================================== */

  function renderPrizeField() {
    els.prizeField.replaceChildren();
    els.prizeField.classList.remove('is-spinning', 'is-locked');
    const count = app.prizes.length;
    let cols = 4;
    let rows = 2;
    let cubeSize = 75;
    if (count <= 4) {
      cols = 2;
      rows = 2;
      cubeSize = 72;
    } else if (count <= 6) {
      cols = 3;
      rows = 2;
      cubeSize = 66;
    } else if (count <= 8) {
      cols = 4;
      rows = 2;
      cubeSize = 75;
    } else if (count <= 12) {
      cols = 4;
      rows = 3;
      cubeSize = 54;
    } else {
      cols = 4;
      rows = 4;
      cubeSize = 42;
    }
    const cellW = Math.round(422 / cols);
    const cellH = Math.round(256 / rows);
    const totalCells = cols * rows;
    function gcd(a, b) {
      if (!b) return a;
      return gcd(b, a % b);
    }
    const strideCandidates = [5, 3, 2, 1];
    let mixStride = 1;
    for (let i = 0; i < strideCandidates.length; i++) {
      if (strideCandidates[i] < totalCells && gcd(strideCandidates[i], totalCells) === 1) {
        mixStride = strideCandidates[i];
        break;
      }
    }
    els.prizeField.style.setProperty('--prize-cols', String(cols));
    els.prizeField.style.setProperty('--prize-rows', String(rows));
    els.prizeField.style.setProperty('--cube-size', cubeSize + 'px');

    app.prizes.forEach(function (prize, index) {
      const block = BLOCKS[prize.block] || BLOCKS.grass;
      const startCell = index % totalCells;
      const col = startCell % cols;
      const row = Math.floor(startCell / cols);
      const tile = document.createElement('div');
      tile.className = 'prize-tile';
      tile.dataset.index = String(index);
      tile.dataset.block = block.id;
      tile.setAttribute('aria-hidden', 'true');
      tile.style.setProperty('--accent', block.accent);
      tile.style.setProperty('--delay', (-(0.4 + index * 0.37)).toFixed(2) + 's');
      tile.style.setProperty('--bob-dur', (3.5 + (index % 4) * 0.43).toFixed(2) + 's');
      tile.style.setProperty('--mix-dur', (1.18 + (index % 4) * 0.14).toFixed(2) + 's');
      tile.style.setProperty('--mix-delay', (-0.13 * index).toFixed(2) + 's');
      tile.style.setProperty('--mix-order', String(index + 1));
      tile.style.setProperty('--tumble-dur', (0.82 + (index % 3) * 0.14).toFixed(2) + 's');
      tile.style.setProperty('--tumble-delay', (-0.09 * index).toFixed(2) + 's');
      tile.style.setProperty('--tumble-dir', index % 2 === 0 ? 'normal' : 'reverse');
      for (let step = 0; step < 4; step++) {
        const cellIndex = (startCell + (step + 1) * mixStride + Math.floor(index / cols)) % totalCells;
        const cellCol = cellIndex % cols;
        const cellRow = Math.floor(cellIndex / cols);
        const dx = (cellCol - col) * cellW;
        const dy = (cellRow - row) * cellH;
        const rot = (step % 2 === 0 ? -1 : 1) * (7 + ((index + step) % 4) * 3);
        tile.style.setProperty('--mx' + (step + 1), dx + 'px');
        tile.style.setProperty('--my' + (step + 1), dy + 'px');
        tile.style.setProperty('--mr' + (step + 1), rot + 'deg');
      }

      const bob = document.createElement('span');
      bob.className = 'prize-bob';
      const spin = document.createElement('span');
      spin.className = 'prize-spin';
      spin.appendChild(Blocks.createCube(block.id, cubeSize + 'px'));
      bob.appendChild(spin);
      tile.appendChild(bob);
      els.prizeField.appendChild(tile);
    });

    if (els.prizeCountBadge) els.prizeCountBadge.textContent = String(count);
    if (els.cabinetPrizesText) els.cabinetPrizesText.textContent = 'REDSTONE ARCADE · ' + count + ' PRIZES';
    const total = totalWeight(app.prizes);
    const chanceLabel = total < 100 ? '有奖概率 ' + total + '%' : '100% 有奖';
    if (els.chanceTag) els.chanceTag.textContent = chanceLabel;
    if (els.eyebrowChance) els.eyebrowChance.textContent = chanceLabel;
  }

  function clearTileStates() {
    Array.prototype.forEach.call(els.prizeField.children, function (tile) {
      tile.classList.remove('is-chosen', 'is-dimmed');
    });
  }

  function renderHistory() {
    els.historyCount.textContent = '累计 ' + app.draws + ' 抽';
    if (els.historyViewBtn) els.historyViewBtn.disabled = !app.history.length;
    if (els.historyClearBtn) els.historyClearBtn.disabled = !app.history.length;
    els.historyList.replaceChildren();
    if (!app.history.length) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.textContent = '还没有战利品，转动旋钮试试手气';
      els.historyList.appendChild(empty);
      return;
    }
    app.history.slice(0, HISTORY_PREVIEW).forEach(function (item, index) {
      const block = BLOCKS[item.block] || BLOCKS.grass;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'history-chip';
      chip.style.setProperty('--chip-color', block.accent);
      chip.style.animationDelay = index * 0.055 + 's';
      chip.title = item.name + ' · ' + block.name + ' · ' + item.rarity;
      chip.setAttribute('aria-label', '查看抽奖记录：' + item.name + '，' + block.name + '，' + item.rarity);

      const swatch = document.createElement('span');
      swatch.className = 'history-chip__swatch';
      swatch.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.className = 'history-chip__text';
      const name = document.createElement('b');
      name.textContent = item.name;
      const meta = document.createElement('span');
      meta.textContent = block.name + ' · ' + item.rarity;
      text.appendChild(name);
      text.appendChild(meta);
      chip.appendChild(swatch);
      chip.appendChild(text);
      chip.addEventListener('click', function () {
        openHistory();
      });
      els.historyList.appendChild(chip);
    });
  }

  function rarityKeyForLabel(label) {
    if (label === '空奖') return 'empty';
    if (label === '传说') return 'legend';
    if (label === '史诗') return 'epic';
    if (label === '稀有') return 'rare';
    return 'common';
  }

  function formatRecordTime(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '--';
    const now = new Date();
    const month = pad(date.getMonth() + 1, 2);
    const day = pad(date.getDate(), 2);
    const hour = pad(date.getHours(), 2);
    const minute = pad(date.getMinutes(), 2);
    if (date.getFullYear() === now.getFullYear()) {
      return month + '-' + day + ' ' + hour + ':' + minute;
    }
    return date.getFullYear() + '-' + month + '-' + day + ' ' + hour + ':' + minute;
  }

  function renderHistoryModal() {
    if (!els.historyModalList) return;
    els.historyModalCount.textContent = '共 ' + app.history.length + ' 条记录';
    els.historyModalDraws.textContent = '累计 ' + app.draws + ' 抽';
    els.historyModalClearBtn.disabled = !app.history.length;
    els.historyModalList.replaceChildren();

    if (!app.history.length) {
      const empty = document.createElement('div');
      empty.className = 'history-modal__empty';
      const icon = document.createElement('span');
      icon.className = 'history-modal__empty-icon';
      icon.setAttribute('aria-hidden', 'true');
      const title = document.createElement('b');
      title.textContent = '还没有抽奖记录';
      const hint = document.createElement('span');
      hint.textContent = '累计抽数会继续保留，去转动旋钮收集第一份战利品吧。';
      empty.appendChild(icon);
      empty.appendChild(title);
      empty.appendChild(hint);
      els.historyModalList.appendChild(empty);
      return;
    }

    const list = document.createElement('ol');
    list.className = 'history-records';
    app.history.forEach(function (item, index) {
      const block = BLOCKS[item.block] || BLOCKS.grass;
      const drawNo = item.drawNo || Math.max(1, app.draws - index);
      const row = document.createElement('li');
      row.className = 'history-record';
      row.style.setProperty('--record-accent', block.accent);

      const cubeWrap = document.createElement('span');
      cubeWrap.className = 'history-record__cube';
      cubeWrap.setAttribute('aria-hidden', 'true');
      cubeWrap.appendChild(Blocks.createCube(block.id, '32px'));

      const main = document.createElement('div');
      main.className = 'history-record__main';
      const titleRow = document.createElement('div');
      titleRow.className = 'history-record__title';
      const name = document.createElement('b');
      name.textContent = item.name;
      const no = document.createElement('small');
      no.textContent = 'NO.' + pad(drawNo, 4);
      titleRow.appendChild(name);
      titleRow.appendChild(no);

      const meta = document.createElement('div');
      meta.className = 'history-record__meta';
      const blockName = document.createElement('span');
      blockName.className = 'history-record__block';
      blockName.textContent = block.name;
      const rarity = document.createElement('span');
      rarity.className = 'history-record__rarity history-record__rarity--' + rarityKeyForLabel(item.rarity);
      rarity.textContent = item.rarity;
      const chance = document.createElement('span');
      chance.className = 'history-record__chance';
      chance.textContent = Number(item.chance) > 0 ? '概率 ' + formatPercent(Number(item.chance)) : '概率 --';
      meta.appendChild(blockName);
      meta.appendChild(rarity);
      meta.appendChild(chance);
      main.appendChild(titleRow);
      main.appendChild(meta);

      const time = document.createElement('time');
      time.className = 'history-record__time';
      const date = new Date(item.ts);
      if (!Number.isNaN(date.getTime())) time.dateTime = date.toISOString();
      time.textContent = formatRecordTime(item.ts);

      row.appendChild(cubeWrap);
      row.appendChild(main);
      row.appendChild(time);
      list.appendChild(row);
    });
    els.historyModalList.appendChild(list);
  }

  function hideHistoryConfirm() {
    window.clearTimeout(historyConfirmTimer);
    historyConfirmTimer = 0;
    if (els.historyConfirm) els.historyConfirm.classList.remove('is-show');
  }

  function showHistoryConfirm() {
    if (!app.history.length || !els.historyConfirm) return;
    els.historyConfirmText.textContent = '确定清空全部 ' + app.history.length + ' 条记录吗？累计抽数会保留。';
    els.historyConfirm.classList.add('is-show');
    const cancel = els.historyConfirmCancel;
    if (cancel) {
      window.setTimeout(function () {
        if (state.historyOpen) cancel.focus({ preventScroll: true });
      }, 30);
    }
  }

  function clearHistoryRecords() {
    if (!app.history.length) {
      hideHistoryConfirm();
      return;
    }
    const cleared = app.history.length;
    app.history = [];
    saveState();
    renderHistory();
    renderHistoryModal();
    hideHistoryConfirm();
    sound.tab();
    showToast('已清空 ' + cleared + ' 条抽奖记录，累计抽数已保留', { duration: 2400 });
    announce('抽奖记录已清空，累计抽数已保留。');
    if (els.closeHistoryBtn) els.closeHistoryBtn.focus({ preventScroll: true });
  }

  function openHistory(options) {
    if (state.historyOpen) return;
    if (isBusy()) {
      showToast('方块正在翻滚，等这次抽完再查看记录吧', { duration: 2000 });
      sound.error();
      return;
    }
    if (state.settingsOpen) return;
    const opts = options || {};
    sound.ensure();
    sound.openPanel();
    state.historyReturnFocus = document.activeElement;
    state.historyOpen = true;
    hideHistoryConfirm();
    renderHistoryModal();
    els.historyModal.classList.add('is-open');
    els.historyModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-history-open', 'is-locked');
    els.page.inert = true;
    els.page.setAttribute('aria-hidden', 'true');
    if (opts.confirmClear && app.history.length) showHistoryConfirm();
    window.setTimeout(function () {
      if (!state.historyOpen) return;
      if (els.historyConfirm.classList.contains('is-show') && els.historyConfirmCancel) {
        els.historyConfirmCancel.focus({ preventScroll: true });
        return;
      }
      if (els.closeHistoryBtn) els.closeHistoryBtn.focus({ preventScroll: true });
    }, 80);
  }

  function closeHistory() {
    if (!state.historyOpen) return;
    state.historyOpen = false;
    hideHistoryConfirm();
    els.historyModal.classList.remove('is-open');
    els.historyModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-history-open');
    document.body.classList.toggle('is-locked', state.settingsOpen);
    els.page.inert = false;
    els.page.removeAttribute('aria-hidden');
    sound.closePanel();
    const target =
      state.historyReturnFocus && document.contains(state.historyReturnFocus) ? state.historyReturnFocus : els.historyViewBtn;
    state.historyReturnFocus = null;
    window.setTimeout(function () {
      if (state.historyOpen) return;
      try {
        target.focus({ preventScroll: true });
      } catch (error) {
        if (els.historyViewBtn) els.historyViewBtn.focus({ preventScroll: true });
      }
    }, 30);
  }

  function handleHistoryClearRequest() {
    if (isBusy()) {
      showToast('方块正在翻滚，等这次抽完再清空记录吧', { duration: 2000 });
      sound.error();
      return;
    }
    if (!app.history.length) return;
    sound.ensure();
    sound.tab();
    if (!state.historyOpen) openHistory({ confirmClear: true });
    else showHistoryConfirm();
  }

  function updateTicketContent(prize, drawNumber, rarity) {
    const block = BLOCKS[prize.block] || BLOCKS.grass;
    const nameLength = Array.from(prize.name).length;
    els.ticketNo.textContent = 'NO.' + pad(drawNumber, 4);
    els.ticketRarity.textContent = rarity.label;
    els.ticketRarity.className = 'rarity rarity--' + rarity.key;
    els.ticketBlockName.textContent = block.name;
    els.ticketName.textContent = prize.name;
    els.ticketName.classList.toggle('is-long', nameLength > 9 && nameLength <= 14);
    els.ticketName.classList.toggle('is-xlong', nameLength > 14);
    els.ticketDesc.textContent = prize.desc || '好运已送达，请查收这份来自方块世界的奖励。';
    els.ticketCube.replaceChildren(Blocks.createCube(block.id));
    els.ticketCode.textContent = 'BG-' + new Date().getFullYear() + '-' + pad(drawNumber, 4);
    els.obScene.dataset.block = block.id;
    els.paper.style.setProperty('--accent', block.accent);
  }

  function updateSoundUI() {
    els.soundBtn.classList.toggle('is-muted', app.muted);
    els.soundBtn.setAttribute('aria-pressed', app.muted ? 'false' : 'true');
    els.soundBtn.setAttribute('aria-label', app.muted ? '开启音效与背景音乐' : '关闭音效与背景音乐');
    els.soundBtn.title = app.muted ? '开启音效与背景音乐' : '关闭音效与背景音乐';
    els.soundState.textContent = app.muted ? '关' : '开';
  }

  function statusConfig(phase) {
    if (phase === 'spinning') {
      return {
        main: 'ROLLING',
        sub: '方块翻滚中',
        hint: '方块正在玻璃舱里翻滚，好运马上揭晓…',
        drawLabel: '转动中…',
        knob: '转动中'
      };
    }
    if (phase === 'ejecting') {
      return {
        main: 'DROP!',
        sub: '幸运方块滚出',
        hint: '幸运方块滚出来了，看看是哪一块？',
        drawLabel: '出货中…',
        knob: '出货中'
      };
    }
    if (phase === 'revealing') {
      return {
        main: 'LUCKY',
        sub: '大奖揭晓',
        hint: '好运已送达，请收下你的幸运纸条',
        drawLabel: '开奖中…',
        knob: '开奖中'
      };
    }
    return {
      main: 'READY',
      sub: '已抽 ' + app.draws + ' 次',
      hint: '点击旋钮或按空格，转动你的好运',
      drawLabel: '投币开扭',
      knob: '点我开扭'
    };
  }

  function setStatus(phase) {
    const config = statusConfig(phase);
    const busy = phase !== 'idle';
    els.lcdMain.textContent = config.main;
    els.lcdSub.textContent = config.sub;
    els.lcd.classList.toggle('is-hot', busy);
    els.drawBtn.disabled = busy;
    els.drawBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
    els.knobBtn.disabled = busy;
    els.drawBtnText.textContent = config.drawLabel;
    els.knobCtaText.textContent = config.knob;
    els.hintText.textContent = config.hint;
    els.stageHint.classList.toggle('is-active', busy);
    document.body.dataset.phase = phase;
  }

  function isBusy() {
    return state.phase !== 'idle';
  }

  function ensureStageVisibleForDraw() {
    if (!(window.innerWidth <= 600 && window.innerHeight <= 720)) return;
    const rect = els.stage.getBoundingClientRect();
    const stageBottom = rect.bottom + window.scrollY;
    const target = Math.max(0, stageBottom - window.innerHeight + 10);
    if (target - window.scrollY > 24) {
      state.autoScrolled = true;
      window.scrollTo({ top: target, behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
    }
  }

  /* ========================================================================
   * Draw flow
   * ====================================================================== */

  function weightedPickIndex(list) {
    if (!Array.isArray(list) || !list.length) return -1;
    const total = totalWeight(list);
    const roll = secureRandom() * 100;
    // 合计超过 100% 时按总权重比例归一化；低于 100% 时剩余概率落入空奖。
    let cursor = total > 100 ? (roll / 100) * total : roll;
    for (let i = 0; i < list.length; i++) {
      const weight = Math.max(1, Number(list[i].weight) || 1);
      if (cursor < weight) return i;
      cursor -= weight;
    }
    if (total > 100) return list.length - 1;
    // 概率合计低于 100% 时，剩下的概率落入“空奖”。
    return -1;
  }

  function clearMachineClasses() {
    els.machine.classList.remove('is-spinning', 'is-ejecting', 'is-bump', 'is-done');
    els.prizeField.classList.remove('is-spinning', 'is-locked');
    els.knobBtn.classList.remove('is-turning');
  }

  function resetCapsuleVisual() {
    cancelAnimations(state.capsuleAnims);
    els.capsulePos.style.opacity = '';
    els.capsulePos.style.transform = '';
    els.capsuleShadow.style.opacity = '';
    els.capsuleShadow.style.transform = '';
    if (els.capsuleTumble) {
      els.capsuleTumble.style.transform = '';
    }
  }

  function resetRevealVisual() {
    els.reveal.classList.remove('is-visible', 'is-open', 'is-actions', 'is-empty');
    els.reveal.setAttribute('aria-hidden', 'true');
    els.openBlock.classList.remove('is-shaking', 'is-open');
    if (els.emptyResult) els.emptyResult.setAttribute('aria-hidden', 'true');
    if (els.paper && els.paper.getAnimations) {
      els.paper.getAnimations().forEach(function (animation) {
        if (animation.effect && animation.effect.target === els.paper) {
          try {
            animation.cancel();
          } catch (error) {
            // Ignore.
          }
        }
      });
    }
    unlockRevealScroll();
    if (els.page) {
      els.page.inert = false;
      els.page.removeAttribute('aria-hidden');
    }
  }

  function resetGame(options) {
    const opts = options || {};
    state.runId += 1;
    state.phase = 'idle';
    state.current = null;
    stopHaptics();
    cancelAllAnimations();
    resetCapsuleVisual();
    resetRevealVisual();
    clearMachineClasses();
    clearTileStates();
    els.knobWheel.style.transform = 'rotate(0deg)';
    if (opts.stopSound) sound.stopGroup();
    setStatus('idle');
    if (fx) fx.clear();
    if (opts.resetScroll !== false && state.autoScrolled) {
      state.autoScrolled = false;
      window.scrollTo({ top: 0, behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
    }

    if (opts.focus !== false && !state.settingsOpen) {
      const active = document.activeElement;
      if (active && els.reveal.contains(active)) {
        els.drawBtn.focus({ preventScroll: true });
      }
    }
    if (opts.toastText) showToast(opts.toastText);
    if (opts.announce) announce(opts.announce);
  }

  function prepareCapsule(blockId) {
    resetCapsuleVisual();
    let cube = $('.mc-cube', els.capsuleTumble);
    if (!cube) {
      cube = Blocks.createCube(blockId, '54px');
      els.capsuleTumble.replaceChildren(cube);
    } else {
      Blocks.setCubeBlock(cube, blockId);
    }
  }

  function computeCapsulePlan() {
    const rect = getMachineRect();
    const scale = rect.width / MACHINE_W || machineScale;
    const floorRect = els.trayFloor.getBoundingClientRect();
    const trayRect = els.tray.getBoundingClientRect();
    const holeRect = els.chuteHole.getBoundingClientRect();
    const floorY = (floorRect.top - rect.top) / scale;
    const restX = (floorRect.left + floorRect.width / 2 - rect.left) / scale;
    const trayTop = (trayRect.top - rect.top) / scale;
    const originX = (holeRect.left + holeRect.width / 2 - rect.left) / scale;
    const originY = Math.min(trayTop - 8, (holeRect.top + holeRect.height * 0.42 - rect.top) / scale);
    const capsuleHalfHeight = 40.5;
    const restY = floorY - capsuleHalfHeight;

    const path = [
      { p: 0, dx: 0, dy: originY - restY, s: 0.28, rx: 0, ry: 0, rz: 0, ease: 'cubic-bezier(.2,.65,.35,1)' },
      { p: 0.1, dx: 0, dy: originY + 2 - restY, s: 0.57, rx: 18, ry: -12, rz: 10, ease: 'cubic-bezier(.35,0,.7,.65)' },
      { p: 0.23, dx: 0, dy: -12, s: 0.86, rx: 68, ry: 36, rz: 40, ease: 'cubic-bezier(.4,0,.8,.75)' },
      { p: 0.33, dx: 6, dy: 0, s: 1, rx: 150, ry: 92, rz: 72, ease: 'cubic-bezier(.16,.72,.3,1)' },
      { p: 0.44, dx: 34, dy: -32, s: 1, rx: 222, ry: 145, rz: 100, ease: 'cubic-bezier(.25,.58,.42,1)' },
      { p: 0.57, dx: -10, dy: 0, s: 1, rx: 292, ry: 215, rz: 128, ease: 'cubic-bezier(.3,.78,.48,1)' },
      { p: 0.67, dx: -8, dy: -17, s: 1, rx: 326, ry: 252, rz: 145, ease: 'cubic-bezier(.2,.6,.4,1)' },
      { p: 0.78, dx: 2, dy: 0, s: 1, rx: 360, ry: 286, rz: 162, ease: 'cubic-bezier(.3,.8,.42,1)' },
      { p: 0.89, dx: 0, dy: -5, s: 0.99, rx: 360, ry: 320, rz: 174, ease: 'ease-in' },
      { p: 1, dx: 0, dy: 0, s: 1, rx: 360, ry: 360, rz: 180, ease: 'ease-out' }
    ];

    const events = [
      { p: 0.33, dx: 6, power: 1 },
      { p: 0.57, dx: -10, power: 0.78 },
      { p: 0.78, dx: 2, power: 0.56 },
      { p: 1, dx: 0, power: 0.34 }
    ].map(function (event) {
      return {
        at: Math.round(CAPSULE_MS * event.p),
        localX: restX + event.dx,
        power: event.power
      };
    });

    return {
      machineScale: scale,
      restX: restX,
      restY: restY,
      floorY: floorY,
      originX: originX,
      originY: originY,
      path: path,
      events: events,
      impactTimes: events.map(function (event) {
        return event.at / 1000;
      })
    };
  }

  function capsuleTransform(plan, frame) {
    const x = plan.restX + frame.dx - CAPSULE_SIZE / 2;
    const y = plan.restY + frame.dy - CAPSULE_SIZE / 2;
    return 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) scale(' + frame.s + ')';
  }

  function triggerCapsuleImpact(event) {
    vibratePulse(Math.round(10 + event.power * 16));
    els.machine.classList.remove('is-bump');
    // Restart the CSS bump animation.
    void els.machine.offsetWidth;
    els.machine.classList.add('is-bump');
    window.setTimeout(function () {
      els.machine.classList.remove('is-bump');
    }, 330);
    if (state.current && state.current.plan) {
      const plan = state.current.plan;
      const stable = localToViewport(event.localX, plan.floorY);
      fx.dustPuff(stable.x, stable.y, event.power);
    }
  }

  async function runCapsuleAnimation(runId, plan) {
    const frames = plan.path.map(function (frame) {
      return {
        offset: frame.p,
        opacity: frame.p === 0 ? 0 : 1,
        transform: capsuleTransform(plan, frame),
        easing: frame.ease
      };
    });
    const posAnim = trackAnimation(
      els.capsulePos.animate(frames, { duration: CAPSULE_MS, fill: 'both', easing: 'linear' })
    );
    state.capsuleAnims.push(posAnim);

    const tumbleFrames = plan.path.map(function (frame) {
      return {
        offset: frame.p,
        transform: 'rotateX(' + frame.rx + 'deg) rotateY(' + frame.ry + 'deg) rotateZ(' + frame.rz + 'deg)',
        easing: frame.ease
      };
    });
    const tumbleAnim = trackAnimation(
      els.capsuleTumble.animate(tumbleFrames, { duration: CAPSULE_MS, fill: 'both', easing: 'linear' })
    );
    state.capsuleAnims.push(tumbleAnim);

    const shadowFrames = plan.path.map(function (frame) {
      const elevation = Math.max(0, -(frame.dy || 0));
      let lift = frame.p === 0 ? 1 : Math.max(0, 1 - elevation / 92);
      if (frame.p <= 0.1) lift = Math.max(0.15, frame.s);
      const shrink = 0.42 + 0.6 * lift;
      const x = plan.restX + frame.dx - 29;
      const y = plan.floorY - 8;
      let opacity = 0.14 + 0.82 * lift;
      if (frame.p === 0) opacity = 0;
      else if (frame.p === 0.1) opacity = 0.35;
      return {
        offset: frame.p,
        opacity: opacity,
        transform: 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) scale(' + shrink.toFixed(3) + ', ' + (0.72 + 0.28 * lift).toFixed(3) + ')',
        easing: frame.ease
      };
    });
    const shadowAnim = trackAnimation(
      els.capsuleShadow.animate(shadowFrames, { duration: CAPSULE_MS, fill: 'both', easing: 'linear' })
    );
    state.capsuleAnims.push(shadowAnim);

    let previous = 0;
    for (let i = 0; i < plan.events.length; i++) {
      const event = plan.events[i];
      await wait(Math.max(0, event.at - previous));
      if (runId !== state.runId) return false;
      previous = event.at;
      triggerCapsuleImpact(event);
    }
    await wait(Math.max(0, CAPSULE_MS - previous + 30));
    return runId === state.runId;
  }

  function commitDraw(outcome) {
    const drawNumber = outcome.drawNumber;
    app.draws = drawNumber;
    const record = outcome.empty
      ? {
          block: outcome.blockId || 'stone',
          name: '空奖',
          chance: 0,
          rarity: '空奖',
          drawNo: drawNumber,
          ts: Date.now()
        }
      : {
          block: outcome.prize.block,
          name: outcome.prize.name,
          chance: chanceOf(outcome.prize, app.prizes),
          rarity: outcome.rarity.label,
          drawNo: drawNumber,
          ts: Date.now()
        };
    app.history = [
      record
    ]
      .concat(app.history)
      .slice(0, MAX_HISTORY);
    saveState();
    renderHistory();
  }

  async function startDraw() {
    if (state.phase === 'spinning' || state.phase === 'ejecting') return;
    if (state.settingsOpen) return;

    if (state.phase === 'revealing') {
      resetGame({ stopSound: true, focus: false });
    }

    sound.ensure();
    sound.click();
    ensureStageVisibleForDraw();

    const runId = ++state.runId;
    state.phase = 'spinning';

    const index = weightedPickIndex(app.prizes);
    const isEmpty = index < 0;
    const fallbackPrize = isEmpty ? null : prizeFallbackAt(index);
    const sourcePrize = isEmpty ? null : app.prizes[index] || fallbackPrize;
    const blockId = isEmpty
      ? 'stone'
      : BLOCKS[sourcePrize.block]
        ? sourcePrize.block
        : fallbackPrize.block;
    const prize = isEmpty
      ? null
      : {
          block: blockId,
          name: sourcePrize.name || fallbackPrize.name,
          desc: sourcePrize.desc || fallbackPrize.desc || '',
          weight: sourcePrize.weight
        };
    const rarity = isEmpty ? null : rarityFor(chanceOf(prize, app.prizes));
    const drawNumber = app.draws + 1;
    state.current = {
      prize: prize,
      index: index,
      drawNumber: drawNumber,
      rarity: rarity,
      plan: null,
      empty: isEmpty,
      blockId: blockId
    };

    els.reveal.classList.remove('is-visible', 'is-open', 'is-actions', 'is-empty');
    clearMachineClasses();
    clearTileStates();
    resetCapsuleVisual();
    els.knobWheel.style.transform = 'rotate(0deg)';
    els.machine.classList.remove('is-done');
    prepareCapsule(blockId);

    setStatus('spinning');
    sound.startSpin(SPIN_MS);
    startSpinHaptics(REDUCED_MOTION ? 480 : SPIN_MS);
    els.machine.classList.add('is-spinning');
    els.prizeField.classList.add('is-spinning');
    els.knobBtn.classList.add('is-turning');

    const knobRect = els.knobWheel.getBoundingClientRect();
    fx.sparkleRing(knobRect.left + knobRect.width / 2, knobRect.top + knobRect.height / 2, ['#ffe67a', '#fff3b5', '#ffb33c'], 12);

    const knobAnim = trackAnimation(
      els.knobWheel.animate(
        [{ transform: 'rotate(0deg)' }, { transform: 'rotate(1080deg)' }],
        { duration: SPIN_MS, easing: 'cubic-bezier(0.16, 0.72, 0.22, 1)', fill: 'both' }
      )
    );
    if (knobAnim) {
      knobAnim.addEventListener('finish', function () {
        els.knobWheel.style.transform = 'rotate(1080deg)';
      });
    }

    await wait(REDUCED_MOTION ? 480 : SPIN_MS);
    if (runId !== state.runId) return;
    stopHaptics();

    // Lock the chosen block and dim the others.
    els.prizeField.classList.remove('is-spinning');
    els.machine.classList.remove('is-spinning');
    els.knobBtn.classList.remove('is-turning');
    els.knobWheel.style.transform = 'rotate(1080deg)';
    els.prizeField.classList.add('is-locked');
    Array.prototype.forEach.call(els.prizeField.children, function (tile, tileIndex) {
      if (!isEmpty && tileIndex === index) tile.classList.add('is-chosen');
      else tile.classList.add('is-dimmed');
    });

    const chosenTile = isEmpty ? null : els.prizeField.children[index];
    if (chosenTile) {
      const tileRect = chosenTile.getBoundingClientRect();
      fx.sparkleRing(
        tileRect.left + tileRect.width / 2,
        tileRect.top + tileRect.height / 2,
        [BLOCKS[blockId].accent, '#fff3b5', '#ffd44b'],
        22
      );
    }

    await wait(REDUCED_MOTION ? 60 : 260);
    if (runId !== state.runId) return;

    // Roll the block capsule out.
    state.phase = 'ejecting';
    setStatus('ejecting');
    els.machine.classList.add('is-ejecting');
    const plan = computeCapsulePlan();
    state.current.plan = plan;

    sound.playEject(plan.impactTimes);
    if (REDUCED_MOTION) {
      const finalFrame = plan.path[plan.path.length - 1];
      els.capsulePos.style.opacity = '1';
      els.capsulePos.style.transform = capsuleTransform(plan, finalFrame);
      els.capsuleTumble.style.transform = 'rotateX(360deg) rotateY(360deg) rotateZ(180deg)';
      els.capsuleShadow.style.opacity = '0.96';
      els.capsuleShadow.style.transform = 'translate(' + (plan.restX - 29) + 'px, ' + (plan.floorY - 8) + 'px)';
      await wait(260);
      if (runId !== state.runId) return;
    } else {
      const completed = await runCapsuleAnimation(runId, plan);
      if (!completed || runId !== state.runId) return;
    }

    // The block is out. Show the reveal stage and open it.
    state.phase = 'revealing';
    setStatus('revealing');
    const outcome = state.current;
    commitDraw(outcome);
    await showReveal(runId, outcome, plan);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  async function showReveal(runId, outcome, plan) {
    const isEmpty = Boolean(outcome.empty);
    const prize = outcome.prize;
    const drawNumber = outcome.drawNumber;
    const rarity = outcome.rarity;
    const block = BLOCKS[isEmpty ? outcome.blockId : prize.block] || BLOCKS.stone;
    if (isEmpty) {
      els.obScene.dataset.block = block.id;
      els.paper.style.setProperty('--accent', block.accent);
      if (els.emptyResult) els.emptyResult.setAttribute('aria-hidden', 'false');
    } else {
      if (els.emptyResult) els.emptyResult.setAttribute('aria-hidden', 'true');
      updateTicketContent(prize, drawNumber, rarity);
    }
    if (els.keepBtn) els.keepBtn.textContent = isEmpty ? '收下空箱 · 重置' : '收下纸条 · 重置';
    els.reveal.classList.remove('is-open', 'is-actions');
    els.reveal.classList.toggle('is-empty', isEmpty);
    els.openBlock.classList.remove('is-open', 'is-shaking');

    els.reveal.classList.add('is-visible');
    els.reveal.setAttribute('aria-hidden', 'false');
    els.reveal.classList.remove('is-actions');
    lockRevealScroll();
    els.page.inert = true;
    els.page.setAttribute('aria-hidden', 'true');
    fx.clear();

    // Wait one layout frame so paper height and action positions are measurable.
    await new Promise(function (resolve) {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(resolve);
      });
    });
    if (runId !== state.runId) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const actionsTop = els.revealActions.getBoundingClientRect().top - 18;
    const topBound = Math.max(12, vh * 0.022);
    const bottomBound = Math.max(topBound + 260, actionsTop - 12);
    const resultHeight = (isEmpty ? els.emptyResult.offsetHeight : els.paperPos.offsetHeight) || (isEmpty ? 230 : 360);

    let baseSf = 0.96;
    if (vh < 760) baseSf = 0.86;
    if (vh < 650) baseSf = 0.76;
    const baseBlockHeight = 112 * 1.377 * baseSf;
    const range = Math.max(240, bottomBound - topBound);
    const roomForBlock = Math.max(50, range - resultHeight - (isEmpty ? 72 : 4));
    const blockContribution = Math.min(baseBlockHeight * 0.8, roomForBlock);
    const finalBlockHeight = blockContribution / 0.8;
    const finalSf = Math.max(0.34, Math.min(1, finalBlockHeight / (112 * 1.377)));
    const combinedHeight = isEmpty ? resultHeight + finalBlockHeight + 70 : resultHeight + finalBlockHeight * 0.8;
    const freeSpace = Math.max(0, range - combinedHeight);
    const paperTop = topBound + freeSpace * 0.55;
    const paperFinalY = paperTop + resultHeight / 2;
    const blockFinalY = isEmpty
      ? paperTop + resultHeight + 70 + finalBlockHeight / 2 - 12.6 * finalSf
      : paperTop + resultHeight - finalBlockHeight * 0.2 + finalBlockHeight / 2;

    const restViewport = localToViewport(plan.restX, plan.restY);
    const s0 = Math.min(0.78, Math.max(0.24, (CAPSULE_SIZE * plan.machineScale) / 112));
    const dx0 = restViewport.x - vw / 2;
    const dy0 = restViewport.y - vh / 2 + 12.6 * s0;
    const dyFinal = blockFinalY + 12.6 * finalSf - vh / 2;

    els.openBlock.classList.remove('is-open', 'is-shaking');

    sound.playRevealFly();

    const flyAnim = trackAnimation(
      els.openBlock.animate(
        [
          {
            offset: 0,
            opacity: 1,
            transform: 'translate(' + dx0.toFixed(2) + 'px, ' + dy0.toFixed(2) + 'px) scale(' + s0.toFixed(3) + ') rotate(0deg)',
            easing: 'cubic-bezier(.22,.72,.32,1)'
          },
          {
            offset: 0.18,
            opacity: 1,
            transform: 'translate(' + (dx0 * 0.82).toFixed(2) + 'px, ' + (dy0 * 0.8 - 12).toFixed(2) + 'px) scale(' + lerp(s0, finalSf, 0.25).toFixed(3) + ') rotate(4deg)',
            easing: 'cubic-bezier(.22,.78,.3,1)'
          },
          {
            offset: 0.76,
            opacity: 1,
            transform: 'translate(' + (dx0 * 0.13).toFixed(2) + 'px, ' + (lerp(dy0, dyFinal, 0.9) - 18).toFixed(2) + 'px) scale(' + (finalSf * 1.045).toFixed(3) + ') rotate(-2deg)',
            easing: 'ease-in-out'
          },
          {
            offset: 1,
            opacity: 1,
            transform: 'translate(0px, ' + dyFinal.toFixed(2) + 'px) scale(' + finalSf.toFixed(3) + ') rotate(0deg)'
          }
        ],
        { duration: REDUCED_MOTION ? 160 : 470, fill: 'both' }
      )
    );
    // flyAnim is retained so reset can cancel it.
    void flyAnim;
    // The animated block now covers the capsule's resting pose; hide the capsule layer.
    cancelAnimations(state.capsuleAnims);
    resetCapsuleVisual();

    await wait(REDUCED_MOTION ? 170 : 470);
    if (runId !== state.runId) return;

    // Wiggle the sealed block with four quick ticks before the lid pops.
    els.openBlock.classList.remove('is-shaking');
    void els.openBlock.offsetWidth;
    els.openBlock.classList.add('is-shaking');
    await wait(REDUCED_MOTION ? 80 : 330);
    if (runId !== state.runId) return;
    els.openBlock.classList.remove('is-shaking');
    void els.openBlock.offsetWidth;

    // Swing open only the top lid, then let the celebration build.
    els.openBlock.classList.add('is-open');
    els.reveal.classList.add('is-open');
    const burstX = vw / 2;
    const burstY = blockFinalY - 8;
    if (isEmpty) {
      sound.playEmpty();
      fx.sparkleRing(burstX, burstY, ['#cbd5e1', '#94a3b8', '#e2e8f0'], 10);
    } else {
      sound.playOpen();
      fx.confettiBurst(burstX, burstY, { count: 56 });
      fx.sparkleRing(burstX, burstY, [block.accent, '#fff3b5', '#ffd44b', '#fff8de'], 22);
      if (!REDUCED_MOTION) {
        window.setTimeout(function () {
          if (runId === state.runId) {
            fx.sparkleRing(burstX, burstY, [block.accent, '#fff3b5', '#ffd44b'], 18);
          }
        }, 190);
        window.setTimeout(function () {
          if (runId === state.runId) {
            fx.confettiBurst(burstX, burstY, { count: 76 });
            fx.sparkleRing(burstX, burstY, [block.accent, '#fff3b5', '#ffd44b', '#fff8de'], 24);
          }
        }, 380);
      }
    }

    // Let the top lid finish swinging open before the note rises out.
    await wait(REDUCED_MOTION ? 90 : 720);
    if (runId !== state.runId) return;

    // The lucky note rises out of the opened block and unfolds.
    const paperDy0 = blockFinalY - vh / 2;
    const paperDy1 = paperFinalY - vh / 2;
    if (isEmpty) {
      if (els.emptyResult && els.emptyResult.animate) {
        const emptyFrames = [
          {
            offset: 0,
            opacity: 0,
            transform: 'translate(-50%, -50%) translate(0px, ' + paperDy0.toFixed(2) + 'px) scale(.24) rotate(-5deg)',
            easing: 'cubic-bezier(.2,.7,.35,1)'
          },
          {
            offset: 0.2,
            opacity: 1,
            transform: 'translate(-50%, -50%) translate(0px, ' + (paperDy0 - 8).toFixed(2) + 'px) scale(.42) rotate(2deg)',
            easing: 'cubic-bezier(.22,.72,.3,1)'
          },
          {
            offset: 0.72,
            opacity: 1,
            transform: 'translate(-50%, -50%) translate(0px, ' + (paperDy1 - 24).toFixed(2) + 'px) scale(1.04) rotate(-1.2deg)',
            easing: 'cubic-bezier(.3,.7,.35,1)'
          },
          {
            offset: 1,
            opacity: 1,
            transform: 'translate(-50%, -50%) translate(0px, ' + (paperDy1 - 48).toFixed(2) + 'px) scale(1) rotate(0deg)'
          }
        ];
        trackAnimation(
          els.emptyResult.animate(emptyFrames, {
            duration: REDUCED_MOTION ? 240 : 620,
            fill: 'both',
            easing: 'linear'
          })
        );
      }
    } else {
      const paperFrames = [
        {
          offset: 0,
          opacity: 0,
          transform: 'translate(-50%, -50%) translate(0px, ' + paperDy0.toFixed(2) + 'px) scale(.14) rotate(-11deg)',
          easing: 'cubic-bezier(.2,.7,.35,1)'
        },
        {
          offset: 0.12,
          opacity: 1,
          transform: 'translate(-50%, -50%) translate(0px, ' + (paperDy0 - 6).toFixed(2) + 'px) scale(.17) rotate(-5deg)',
          easing: 'cubic-bezier(.22,.72,.3,1)'
        },
        {
          offset: 0.56,
          opacity: 1,
          transform: 'translate(-50%, -50%) translate(0px, ' + (paperDy1 + 12).toFixed(2) + 'px) scale(.88) rotate(3deg)',
          easing: 'cubic-bezier(.2,.8,.3,1)'
        },
        {
          offset: 0.77,
          opacity: 1,
          transform: 'translate(-50%, -50%) translate(0px, ' + (paperDy1 - 4).toFixed(2) + 'px) scale(1.035) rotate(-1.2deg)',
          easing: 'cubic-bezier(.3,.7,.35,1)'
        },
        {
          offset: 1,
          opacity: 1,
          transform: 'translate(-50%, -50%) translate(0px, ' + paperDy1.toFixed(2) + 'px) scale(1) rotate(0deg)'
        }
      ];
      const paperAnim = trackAnimation(
        els.paperPos.animate(paperFrames, { duration: REDUCED_MOTION ? 240 : 780, fill: 'both', easing: 'linear' })
      );
      void paperAnim;

      const unfoldFrames = [
        {
          offset: 0,
          clipPath: 'inset(44% 42% 44% 42%)',
          transform: 'perspective(700px) rotateX(56deg) scaleY(.84)',
          easing: 'cubic-bezier(.2,.7,.35,1)'
        },
        {
          offset: 0.32,
          clipPath: 'inset(43% 41% 43% 41%)',
          transform: 'perspective(700px) rotateX(46deg) scaleY(.86)',
          easing: 'cubic-bezier(.2,.72,.3,1)'
        },
        {
          offset: 0.72,
          clipPath: 'inset(8% 9% 8% 9%)',
          transform: 'perspective(700px) rotateX(8deg) scaleY(1)',
          easing: 'ease-out'
        },
        {
          offset: 1,
          clipPath: 'inset(0% 0% 0% 0%)',
          transform: 'perspective(700px) rotateX(0deg) scaleY(1)'
        }
      ];
      if (els.paper.animate) {
        trackAnimation(
          els.paper.animate(unfoldFrames, {
            duration: REDUCED_MOTION ? 200 : 640,
            delay: REDUCED_MOTION ? 0 : 85,
            fill: 'both',
            easing: 'linear'
          })
        );
      }
    }

    await wait(isEmpty ? (REDUCED_MOTION ? 160 : 560) : (REDUCED_MOTION ? 160 : 640));
    if (runId !== state.runId) return;
    els.reveal.classList.add('is-actions');
    state.phase = 'revealing';
    setStatus('revealing');
    if (els.revealActions.getBoundingClientRect) {
      window.setTimeout(function () {
        if (runId === state.runId && state.phase === 'revealing') {
          els.againBtn.focus({ preventScroll: true });
        }
      }, 160);
    }
    announce(
      isEmpty
        ? '这次没有抽中奖项，方块的肚子里空空如也。'
        : '恭喜抽中：' + prize.name + '，来自' + block.name + '，稀有度' + rarity.label + '。'
    );
  }

  /* ========================================================================
   * Settings drawer
   * ====================================================================== */

  function currentDraftPrize() {
    return state.settingsDraft[state.activeSettingsSlot];
  }

  function activeSlotTab() {
    return $('.slot-tab[data-slot="' + state.activeSettingsSlot + '"]', els.slotTabs);
  }

  function updateTabLabel(index) {
    const tab = $('.slot-tab[data-slot="' + index + '"]', els.slotTabs);
    if (!tab || !state.settingsDraft) return;
    const prize = state.settingsDraft[index];
    const block = BLOCKS[prize.block];
    const chance = chanceOf(prize, state.settingsDraft);
    const nameEl = $('.slot-tab__name', tab);
    if (nameEl) nameEl.textContent = prize.name.trim() || '未命名奖项';
    tab.setAttribute(
      'aria-label',
      '第 ' + (index + 1) + ' 项：' + (prize.name.trim() || '未命名奖项') + '，' + block.name + '，中奖概率 ' + formatPercent(chance)
    );
  }

  function refreshAllTabLabels() {
    if (!state.settingsDraft) return;
    for (let i = 0; i < state.settingsDraft.length; i++) updateTabLabel(i);
  }

  function renderSlotTabs() {
    els.slotTabs.replaceChildren();
    const canRemove = state.settingsDraft.length > MIN_PRIZES;
    state.settingsDraft.forEach(function (prize, index) {
      const item = document.createElement('div');
      item.className = 'slot-item';
      item.setAttribute('role', 'presentation');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-tab' + (index === state.activeSettingsSlot ? ' is-active' : '');
      btn.dataset.slot = String(index);
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', index === state.activeSettingsSlot ? 'true' : 'false');
      btn.setAttribute('tabindex', index === state.activeSettingsSlot ? '0' : '-1');

      const num = document.createElement('span');
      num.className = 'slot-tab__num';
      num.textContent = pad(index + 1, 2);
      const cubeWrap = document.createElement('span');
      cubeWrap.className = 'slot-tab__cube';
      cubeWrap.appendChild(Blocks.createCube(prize.block));
      const name = document.createElement('span');
      name.className = 'slot-tab__name';
      name.textContent = prize.name.trim() || '未命名奖项';

      btn.appendChild(num);
      btn.appendChild(cubeWrap);
      btn.appendChild(name);
      btn.addEventListener('click', function () {
        selectSlot(index, true);
      });
      btn.addEventListener('keydown', handleSlotTabKeys);
      item.appendChild(btn);
      if (canRemove) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'slot-remove';
        remove.dataset.removeSlot = String(index);
        remove.setAttribute('aria-label', '删除第 ' + (index + 1) + ' 个奖项槽位');
        remove.title = '删除槽位';
        const cross = document.createElement('span');
        cross.setAttribute('aria-hidden', 'true');
        cross.textContent = '×';
        remove.appendChild(cross);
        remove.addEventListener('click', function (event) {
          event.stopPropagation();
          removePrizeSlot(index);
        });
        item.appendChild(remove);
      }
      els.slotTabs.appendChild(item);
      updateTabLabel(index);
    });
    if (els.addSlotBtn) {
      const full = state.settingsDraft.length >= MAX_PRIZES;
      els.addSlotBtn.disabled = full;
      els.addSlotBtn.setAttribute('aria-label', full ? '已达到 16 个奖项上限' : '添加奖项槽位');
      els.addSlotBtn.title = full ? '已达到 16 个奖项上限' : '添加奖项槽位（最多 16 个）';
    }
  }

  function addPrizeSlot() {
    if (!state.settingsDraft || state.settingsDraft.length >= MAX_PRIZES) return;
    const draft = state.settingsDraft;
    const used = {};
    draft.forEach(function (prize) {
      used[prize.block] = true;
    });
    const blockId =
      ORDER.find(function (id) {
        return !used[id];
      }) || ORDER[draft.length % ORDER.length];
    const remaining = 100 - totalWeight(draft);
    const newWeight = remaining >= 1 && remaining < 5 ? remaining : 5;
    draft.push({ block: blockId, name: '新奖项', desc: '', weight: newWeight });

    state.activeSettingsSlot = draft.length - 1;
    sound.tab();
    hideNameError();
    renderSlotTabs();
    renderBlockPicker();
    fillEditorFields();
    refreshPreviewCube(true);
    updateProbabilityUI();
    const tab = activeSlotTab();
    if (tab) {
      tab.focus({ preventScroll: true });
      tab.scrollIntoView({ block: 'nearest' });
    }
  }

  function removePrizeSlot(index) {
    if (!state.settingsDraft || state.settingsDraft.length <= MIN_PRIZES) return;
    state.settingsDraft.splice(index, 1);
    if (state.activeSettingsSlot >= state.settingsDraft.length) {
      state.activeSettingsSlot = state.settingsDraft.length - 1;
    } else if (state.activeSettingsSlot > index) {
      state.activeSettingsSlot -= 1;
    }
    sound.tab();
    hideNameError();
    renderSlotTabs();
    renderBlockPicker();
    fillEditorFields();
    refreshPreviewCube(false);
    updateProbabilityUI();
    const tab = activeSlotTab();
    if (tab) {
      tab.focus({ preventScroll: true });
      tab.scrollIntoView({ block: 'nearest' });
    }
  }

  function handleSlotTabKeys(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      return;
    }
    event.preventDefault();
    const offset = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const count = state.settingsDraft ? state.settingsDraft.length : 0;
    if (!count) return;
    const next = (state.activeSettingsSlot + offset + count) % count;
    selectSlot(next, true);
  }

  function selectSlot(index, focusTab) {
    if (!state.settingsDraft) return;
    const next = Math.max(0, Math.min(state.settingsDraft.length - 1, index));
    if (next === state.activeSettingsSlot && els.slotTabs.children.length) {
      if (focusTab) {
        const tab = activeSlotTab();
        if (tab) tab.focus({ preventScroll: true });
      }
      return;
    }
    state.activeSettingsSlot = next;
    hideNameError();
    renderSlotTabs();
    renderBlockPicker();
    fillEditorFields();
    refreshPreviewCube(false);
    updateProbabilityUI();
    if (focusTab) {
      const tab = activeSlotTab();
      if (tab) tab.focus({ preventScroll: true });
    }
  }

  function renderBlockPicker(focusBlockId) {
    els.blockPicker.replaceChildren();
    const activePrize = currentDraftPrize();
    ORDER.forEach(function (blockId) {
      const block = BLOCKS[blockId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pick-block' + (activePrize.block === blockId ? ' is-active' : '');
      btn.dataset.block = blockId;
      btn.setAttribute('aria-pressed', activePrize.block === blockId ? 'true' : 'false');
      btn.setAttribute('aria-label', block.name + '，' + (activePrize.block === blockId ? '当前方块' : '切换为这个方块'));

      const cubeWrap = document.createElement('span');
      cubeWrap.className = 'pick-block__cube';
      cubeWrap.appendChild(Blocks.createCube(blockId));
      const name = document.createElement('span');
      name.className = 'pick-block__name';
      name.textContent = block.name;
      const check = document.createElement('span');
      check.className = 'pick-block__check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';

      btn.appendChild(cubeWrap);
      btn.appendChild(name);
      btn.appendChild(check);
      btn.addEventListener('click', function () {
        chooseBlockForActiveSlot(blockId);
      });
      els.blockPicker.appendChild(btn);
    });
    if (focusBlockId) {
      const focused = $('.pick-block[data-block="' + focusBlockId + '"]', els.blockPicker);
      if (focused) focused.focus({ preventScroll: true });
    }
  }

  function chooseBlockForActiveSlot(blockId) {
    const draft = state.settingsDraft;
    const activeIndex = state.activeSettingsSlot;
    const active = draft[activeIndex];
    if (!active || active.block === blockId || !BLOCKS[blockId]) return;
    active.block = blockId;
    sound.tab();
    renderSlotTabs();
    renderBlockPicker(blockId);
    refreshPreviewCube(true);
    updateProbabilityUI();
    const newTab = activeSlotTab();
    if (newTab) {
      // Keep focus on the picker after re-rendering, but make sure roving tabindex is correct.
      newTab.setAttribute('tabindex', '0');
    }
  }

  function updateCounts() {
    els.nameCount.textContent = String(Array.from(els.prizeNameInput.value).length);
    els.descCount.textContent = String(Array.from(els.prizeDescInput.value).length);
  }

  function fillEditorFields() {
    const prize = currentDraftPrize();
    els.prizeNameInput.value = prize.name;
    els.prizeDescInput.value = prize.desc;
    els.prizeWeightInput.value = String(prize.weight);
    updateCounts();
    hideNameError();
    els.prizeNameInput.classList.remove('is-invalid');
  }

  function refreshPreviewCube(animate) {
    const prize = currentDraftPrize();
    const block = BLOCKS[prize.block] || BLOCKS.grass;
    els.editCard.style.setProperty('--accent', block.accent);
    els.previewSlotNum.textContent = pad(state.activeSettingsSlot + 1, 2);
    els.previewBlockName.textContent = block.name;
    els.previewBlockEn.textContent = block.en;
    els.settingsCubePreview.replaceChildren(Blocks.createCube(block.id));
    if (animate && !REDUCED_MOTION) {
      const cube = $('.mc-cube', els.settingsCubePreview);
      if (cube && cube.animate) {
        if (previewAnim) {
          try {
            previewAnim.cancel();
          } catch (error) {
            // Ignore.
          }
        }
        previewAnim = cube.animate(
          [
            {
              transform: 'rotateX(-25deg) rotateY(-38deg) scale(.68) translateY(-9px)'
            },
            {
              offset: 0.62,
              transform: 'rotateX(-25deg) rotateY(-38deg) scale(1.09) translateY(4px)'
            },
            {
              transform: 'rotateX(-25deg) rotateY(-38deg) scale(1) translateY(0)'
            }
          ],
          { duration: 360, easing: 'cubic-bezier(.2,.85,.3,1.15)' }
        );
        state.previewAnim = previewAnim;
      }
    }
  }

  function updateProbabilityUI() {
    const draft = state.settingsDraft;
    if (!draft) return;
    const prize = currentDraftPrize();
    const total = totalWeight(draft);
    const chance = chanceOf(prize, draft);
    const rarity = rarityFor(chance);
    els.previewChance.textContent = formatPercent(chance);
    els.previewChanceInline.textContent = formatPercent(chance);
    els.previewRarity.textContent = rarity.label;
    els.previewRarity.className = 'rarity rarity--' + rarity.key;
    if (total > 100) {
      els.settingsTotalHint.textContent = '总权重 ' + total + ' · 按比例折算为 100%';
      els.weightHint.textContent = '合计超过 100%，抽取时自动按比例折算，每次都会中奖';
    } else if (total < 100) {
      els.settingsTotalHint.textContent = '总概率 ' + total + '% · ' + draft.length + ' 个奖项';
      els.weightHint.textContent = '剩余 ' + (100 - total) + '% 为空奖，会触发空箱样式';
    } else {
      els.settingsTotalHint.textContent = '总概率 100% · ' + draft.length + ' 个奖项';
      els.weightHint.textContent = '概率合计 100%，每次都会抽中奖项';
    }
    els.settingsTotalHint.classList.remove('is-over');
    els.weightHint.classList.toggle('is-warning', total > 0 && total < 100);
    els.weightHint.classList.toggle('is-normalized', total > 100);
    els.weightHint.classList.remove('is-over');
    els.saveSettingsBtn.disabled = false;
    refreshAllTabLabels();
  }

  function hideNameError() {
    els.nameError.classList.remove('is-show');
    els.nameError.textContent = '';
    els.prizeNameInput.classList.remove('is-invalid');
    els.prizeNameInput.removeAttribute('aria-invalid');
  }

  function showNameError(message) {
    els.nameError.textContent = message;
    els.nameError.classList.add('is-show');
    els.prizeNameInput.classList.add('is-invalid');
    els.prizeNameInput.setAttribute('aria-invalid', 'true');
  }

  function openSettings() {
    if (state.settingsOpen) return;
    if (state.historyOpen) return;
    if (isBusy()) {
      showToast('方块正在翻滚，等这次抽完再改设置吧', { duration: 2000 });
      sound.error();
      return;
    }
    sound.ensure();
    sound.openPanel();
    state.settingsDraft = app.prizes.map(function (prize) {
      return { block: prize.block, name: prize.name, desc: prize.desc, weight: prize.weight };
    });
    state.activeSettingsSlot = Math.max(0, Math.min(state.settingsDraft.length - 1, state.activeSettingsSlot));
    state.settingsReturnFocus = document.activeElement;
    state.settingsOpen = true;
    hideNameError();
    renderSlotTabs();
    renderBlockPicker();
    fillEditorFields();
    refreshPreviewCube(false);
    updateProbabilityUI();
    els.settings.classList.add('is-open');
    els.settings.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-settings-open', 'is-locked');
    els.page.inert = true;
    els.page.setAttribute('aria-hidden', 'true');
    $('.settings__body', els.settings).scrollTop = 0;
    window.setTimeout(function () {
      if (!state.settingsOpen) return;
      const tab = activeSlotTab();
      if (tab) tab.focus({ preventScroll: true });
    }, 80);
  }

  function closeSettings(options) {
    const opts = options || {};
    if (!state.settingsOpen) return;
    state.settingsOpen = false;
    state.settingsDraft = null;
    els.settings.classList.remove('is-open');
    els.settings.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-settings-open', 'is-locked');
    els.page.inert = false;
    els.page.removeAttribute('aria-hidden');
    if (!opts.silentClose) sound.closePanel();
    const target = state.settingsReturnFocus && document.contains(state.settingsReturnFocus) ? state.settingsReturnFocus : els.settingsBtn;
    state.settingsReturnFocus = null;
    window.setTimeout(function () {
      if (state.settingsOpen) return;
      try {
        target.focus({ preventScroll: true });
      } catch (error) {
        els.settingsBtn.focus({ preventScroll: true });
      }
    }, 30);
  }

  function validateDraftAndGetErrorIndex() {
    if (!state.settingsDraft) return -1;
    return state.settingsDraft.findIndex(function (prize) {
      return !cleanText(prize.name, 20);
    });
  }

  function saveSettings() {
    if (!state.settingsOpen || !state.settingsDraft || settingsSubmitting) return;
    if (state.settingsDraft.length < MIN_PRIZES || state.settingsDraft.length > MAX_PRIZES) {
      showToast('奖项数量需要在 ' + MIN_PRIZES + '～' + MAX_PRIZES + ' 个之间', { error: true, duration: 2200 });
      sound.error();
      return;
    }
    const errorIndex = validateDraftAndGetErrorIndex();
    if (errorIndex >= 0) {
      selectSlot(errorIndex, false);
      const label = '请先填写第 ' + pad(errorIndex + 1, 2) + ' 号奖项的名称';
      showNameError('奖项名称不能为空');
      els.prizeNameInput.focus({ preventScroll: true });
      showToast(label, { error: true, duration: 2000 });
      sound.error();
      return;
    }
    settingsSubmitting = true;
    const normalized = state.settingsDraft.map(function (prize, index) {
      const fallback = prizeFallbackAt(index);
      return {
        block: prize.block,
        name: cleanText(prize.name, 20),
        desc: cleanText(prize.desc, 48),
        weight: clampInt(prize.weight, 1, 99, fallback.weight)
      };
    });
    app.prizes = normalizePrizes(normalized, false);
    saveState();
    closeSettings({ silentClose: true });
    renderPrizeField();
    clearTileStates();
    setStatus('idle');
    sound.saveSound();
    const savedMessage = '奖品设置已保存，' + app.prizes.length + ' 个奖项立刻生效';
    showToast(savedMessage);
    announce(savedMessage + '。');
    window.setTimeout(function () {
      settingsSubmitting = false;
    }, 250);
  }

  function restoreDefaultDraft() {
    if (!state.settingsOpen) return;
    state.settingsDraft = buildDefaultPrizes();
    state.activeSettingsSlot = 0;
    hideNameError();
    renderSlotTabs();
    renderBlockPicker();
    fillEditorFields();
    refreshPreviewCube(true);
    updateProbabilityUI();
    sound.tab();
    showToast('已恢复默认奖项，点击「保存设置」后生效', { duration: 2300 });
    const tab = activeSlotTab();
    if (tab) tab.focus({ preventScroll: true });
  }

  function onNameInput() {
    const prize = currentDraftPrize();
    if (!prize) return;
    prize.name = els.prizeNameInput.value;
    updateCounts();
    if (els.prizeNameInput.value.trim()) {
      hideNameError();
    }
    updateTabLabel(state.activeSettingsSlot);
  }

  function onDescInput() {
    const prize = currentDraftPrize();
    if (!prize) return;
    prize.desc = els.prizeDescInput.value;
    updateCounts();
  }

  function applyWeight(value, rewriteInput) {
    const prize = currentDraftPrize();
    if (!prize) return;
    const next = clampInt(value, 1, 99, prize.weight);
    prize.weight = next;
    if (rewriteInput !== false) els.prizeWeightInput.value = String(next);
    updateProbabilityUI();
  }

  function onWeightInput() {
    const prize = currentDraftPrize();
    if (!prize) return;
    const raw = els.prizeWeightInput.value.replace(/[^\d]/g, '').slice(0, 2);
    if (raw === '') {
      prize.weight = 1;
      els.prizeWeightInput.value = '';
      updateProbabilityUI();
      return;
    }
    const number = clampInt(parseInt(raw, 10), 1, 99, 1);
    els.prizeWeightInput.value = String(number);
    prize.weight = number;
    updateProbabilityUI();
  }

  function onWeightBlur() {
    const prize = currentDraftPrize();
    if (!prize) return;
    els.prizeWeightInput.value = String(prize.weight);
  }

  /* ========================================================================
   * Misc interactions
   * ====================================================================== */

  function toggleSound() {
    const wasMuted = app.muted;
    app.muted = !app.muted;
    if (!wasMuted) {
      sound.ensure();
      sound.click();
    }
    sound.setMuted(app.muted);
    if (wasMuted) {
      sound.ensure();
      sound.toggleOn();
    }
    saveState();
    updateSoundUI();
    showToast(app.muted ? '音效与背景音乐已关闭，点击右上角可以重新开启' : '声音已开启，背景音乐和音效都回来了', {
      duration: 1800
    });
  }

  /* ========================================================================
   * Animated Minecraft weather cycle
   * ====================================================================== */

  function buildWeatherEffects() {
    if (els.weatherRain && !els.weatherRain.children.length) {
      for (let i = 0; i < 48; i++) {
        const drop = document.createElement('i');
        drop.className = 'rain-drop';
        drop.style.setProperty('--x', ((i * 47 + 13) % 103) + '%');
        drop.style.setProperty('--delay', (-((i * 17) % 37) / 10).toFixed(2) + 's');
        drop.style.setProperty('--dur', (0.48 + ((i * 7) % 6) * 0.07).toFixed(2) + 's');
        drop.style.setProperty('--len', 14 + ((i * 5) % 4) * 5 + 'px');
        els.weatherRain.appendChild(drop);
      }
    }
    if (els.weatherSnow && !els.weatherSnow.children.length) {
      for (let i = 0; i < 38; i++) {
        const flake = document.createElement('i');
        flake.className = 'snow-flake';
        flake.style.setProperty('--x', ((i * 53 + 7) % 101) + '%');
        flake.style.setProperty('--delay', (-((i * 23) % 140) / 10).toFixed(2) + 's');
        flake.style.setProperty('--dur', (7 + ((i * 11) % 7) * 0.9).toFixed(2) + 's');
        flake.style.setProperty('--size', 3 + ((i * 3) % 5) + 'px');
        flake.style.setProperty('--drift', (((i * 29) % 141) - 70) + 'px');
        els.weatherSnow.appendChild(flake);
      }
    }
  }

  function applyWeather(index) {
    if (!els.world) return;
    const weather = WEATHER_SEQUENCE[index % WEATHER_SEQUENCE.length];
    els.world.dataset.weather = weather.key;
    els.world.dataset.weatherLabel = weather.label;
  }

  function advanceWeather() {
    if (document.hidden) {
      weatherTimer = window.setTimeout(advanceWeather, 1200);
      return;
    }
    weatherIndex = (weatherIndex + 1) % WEATHER_SEQUENCE.length;
    applyWeather(weatherIndex);
    weatherTimer = window.setTimeout(advanceWeather, WEATHER_SEQUENCE[weatherIndex].hold);
  }

  function initWeather() {
    if (!els.world) return;
    buildWeatherEffects();
    weatherIndex = 0;
    applyWeather(weatherIndex);
    window.clearTimeout(weatherTimer);
    weatherTimer = window.setTimeout(advanceWeather, WEATHER_SEQUENCE[weatherIndex].hold);
  }

  function handleDrawRequest() {
    if (state.settingsOpen) return;
    if (isBusy()) return;
    startDraw();
  }

  function handleResetClick() {
    if (isBusy()) {
      sound.playReset();
      resetGame({
        stopSound: false,
        toastText: '已中断本次抽奖，扭蛋机回到初始状态',
        announce: '已重置，扭蛋机回到初始状态。',
        focus: true
      });
      return;
    }
    sound.ensure();
    sound.playReset();
    resetGame({
      stopSound: false,
      toastText: '已重置，扭蛋机回到初始状态',
      announce: '已重置，扭蛋机回到初始状态。',
      focus: true
    });
  }

  function handleAgainClick() {
    if (state.phase !== 'revealing') return;
    sound.ensure();
    resetGame({ stopSound: true, focus: false, resetScroll: false });
    startDraw();
  }

  function handleKeepClick() {
    if (state.phase !== 'revealing') return;
    const wasEmpty = Boolean(state.current && state.current.empty);
    sound.playKeep();
    resetGame({
      stopSound: false,
      toastText: wasEmpty ? '空箱已合上，扭蛋机恢复初始界面' : '纸条已收好，扭蛋机恢复初始界面',
      announce: wasEmpty ? '空箱已合上，扭蛋机恢复初始界面。' : '纸条已收好，扭蛋机恢复初始界面。',
      focus: true
    });
  }

  function trapFocus(event, container) {
    if (event.key !== 'Tab' || !container) return;
    const focusable = Array.prototype.filter.call(
      container.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ),
      function (node) {
        return node.offsetWidth > 0 || node.offsetHeight > 0 || node === document.activeElement;
      }
    );
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  function setupZoomGuard() {
    const isTouchDevice =
      'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    const blockMultiTouch = function (event) {
      if (event.touches && event.touches.length > 1) {
        event.preventDefault();
      }
    };
    document.addEventListener('touchstart', blockMultiTouch, { passive: false });
    document.addEventListener('touchmove', blockMultiTouch, { passive: false });
    if (!isTouchDevice) return;
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (type) {
      document.addEventListener(
        type,
        function (event) {
          event.preventDefault();
        },
        { passive: false }
      );
    });
  }

  function bindEvents() {
    setupZoomGuard();
    els.drawBtn.addEventListener('click', handleDrawRequest);
    els.knobBtn.addEventListener('click', handleDrawRequest);
    els.resetBtn.addEventListener('click', handleResetClick);
    els.againBtn.addEventListener('click', handleAgainClick);
    els.keepBtn.addEventListener('click', handleKeepClick);
    els.soundBtn.addEventListener('click', toggleSound);
    els.historyViewBtn.addEventListener('click', function () {
      openHistory();
    });
    els.historyClearBtn.addEventListener('click', handleHistoryClearRequest);
    els.closeHistoryBtn.addEventListener('click', closeHistory);
    els.historyCloseFooterBtn.addEventListener('click', closeHistory);
    els.historyBackdrop.addEventListener('click', closeHistory);
    els.historyModalClearBtn.addEventListener('click', function () {
      showHistoryConfirm();
    });
    els.historyConfirmCancel.addEventListener('click', function () {
      hideHistoryConfirm();
      if (els.closeHistoryBtn) els.closeHistoryBtn.focus({ preventScroll: true });
    });
    els.historyConfirmOk.addEventListener('click', clearHistoryRecords);

    els.settingsBtn.addEventListener('click', openSettings);
    els.closeSettingsBtn.addEventListener('click', function () {
      closeSettings({});
    });
    els.cancelSettingsBtn.addEventListener('click', function () {
      closeSettings({});
    });
    els.settingsBackdrop.addEventListener('click', function () {
      closeSettings({});
    });
    els.saveSettingsBtn.addEventListener('click', saveSettings);
    els.defaultsBtn.addEventListener('click', restoreDefaultDraft);
    els.addSlotBtn.addEventListener('click', addPrizeSlot);

    els.prizeNameInput.addEventListener('input', onNameInput);
    els.prizeDescInput.addEventListener('input', onDescInput);
    els.prizeWeightInput.addEventListener('input', onWeightInput);
    els.prizeWeightInput.addEventListener('blur', onWeightBlur);
    els.weightMinus.addEventListener('click', function () {
      applyWeight(currentDraftPrize().weight - 1, true);
      sound.tab();
    });
    els.weightPlus.addEventListener('click', function () {
      applyWeight(currentDraftPrize().weight + 1, true);
      sound.tab();
    });

    document.addEventListener('keydown', function (event) {
      if (state.historyOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          if (els.historyConfirm.classList.contains('is-show')) {
            hideHistoryConfirm();
            if (els.closeHistoryBtn) els.closeHistoryBtn.focus({ preventScroll: true });
          } else {
            closeHistory();
          }
          return;
        }
        trapFocus(event, els.historyModalPanel);
        return;
      }

      if (state.settingsOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeSettings({});
          return;
        }
        trapFocus(event, els.settingsPanel);
        return;
      }

      if (state.phase === 'revealing') {
        if (event.key === 'Tab') {
          trapFocus(event, els.revealActions);
        }
        if (event.key === 'Escape') {
          // Do not accidentally discard a revealed prize with Escape.
          return;
        }
      }

      const target = event.target;
      const isInteractive =
        target && target.closest && target.closest('button, a, input, textarea, select, [contenteditable="true"]');
      if (isInteractive) return;

      if ((event.code === 'Space' || event.key === ' ') && !event.repeat) {
        event.preventDefault();
        if (state.phase === 'idle') handleDrawRequest();
      } else if (event.key === 'Enter' && !event.repeat && state.phase === 'idle') {
        event.preventDefault();
        handleDrawRequest();
      }
    });

    window.addEventListener('pageshow', function (event) {
      if (event.persisted) {
        // Back-forward cache restored the DOM; return to a clean idle screen.
        window.setTimeout(function () {
          if (state.phase !== 'idle') {
            resetGame({ stopSound: true, focus: false });
          }
        }, 0);
      }
    });

    const unlockAudio = function () {
      sound.ensure();
      sound.startMusic();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
  }

  /* ========================================================================
   * Boot
   * ====================================================================== */

  function init() {
    cacheDom();
    loadState();
    Blocks.mountStyles();
    sound = new SoundEngine(app.muted);
    fx = new ParticleFX(els.fxCanvas);

    buildStaticCubes();
    renderPrizeField();
    renderHistory();
    initWeather();
    updateSoundUI();
    clearMachineClasses();
    setStatus('idle');
    bindEvents();
    setupFitting();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
