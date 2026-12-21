// ---------------------------------------------------------------------------
// WebAudio 合成音效 + 背景音乐
// BGM 优先播放真实音频（public/audio/bgm-*.mp3）；文件缺失/解码失败时
// 自动回退到 WebAudio 程序化合成（提前 0.22s lookahead 调度，三角波/正弦波拨弦 + 和弦垫）
// ---------------------------------------------------------------------------

// 真实 BGM 文件（可用 ACE-Step 1.5 生成，或替换为任意授权的循环曲目）
const BGM_FILES = {
  title: './public/audio/bgm-title.mp3',
  village: './public/audio/bgm-village.mp3',
  casino: './public/audio/bgm-casino.mp3',
  drive: './public/audio/bgm-drive.mp3',
};
const BGM_VOLUMES = [0.25, 0.45, 0.65];
const BGM_VOL_DEFAULT = 0.45;

const NOTE_BASE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
function midi(name) {
  const m = /^([A-G]#?)(-?\d)$/.exec(name);
  if (!m) return 60;
  return 12 * (Number(m[2]) + 1) + NOTE_BASE[m[1]];
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 音轨数据：每小节 8 个八分音符步进；chord = [根音, 三度, 五度]（MIDI）；melody 长度 8（0 为休止）
const TRACKS = {
  title: {
    bpm: 84, wave: 'sine', pad: 0.030, bassVol: 0.045, melVol: 0.060, bassWave: 'sine',
    chords: [
      ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'],
      ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'],
    ],
    bass: [['C2', 0], ['A2', 0], ['F2', 0], ['G2', 0], ['C2', 0], ['A2', 0], ['F2', 0], ['G2', 0]],
    melody: [
      ['E5', 0], [0, 0], ['G5', 2], ['E5', 4], ['D5', 6],
      ['A4', 0], [0, 0], ['C5', 2], ['A4', 4], ['G4', 6],
      ['F4', 0], [0, 0], ['A4', 2], ['C5', 4], ['A4', 6],
      ['G4', 0], [0, 0], ['B4', 2], ['D5', 4], ['B4', 6],
      ['E5', 0], [0, 0], ['G5', 2], ['C6', 4], ['B5', 6],
      ['A5', 0], [0, 0], ['G5', 2], ['E5', 4], ['D5', 6],
      ['A4', 0], ['C5', 1], ['F5', 2], [0, 0], ['E5', 4], ['D5', 5], ['C5', 6],
      ['D5', 0], [0, 0], ['B4', 2], ['G4', 4], [0, 0], [0, 0], [0, 0],
    ],
  },
  village: {
    bpm: 98, wave: 'triangle', pad: 0.026, bassVol: 0.055, melVol: 0.072, bassWave: 'triangle',
    chords: [
      ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'],
      ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'],
      ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['G3', 'B3', 'D4'],
    ],
    bass: [['C3', 0], ['A2', 0], ['F2', 0], ['G2', 0], ['C3', 0], ['A2', 0], ['F2', 0], ['G2', 0],
      ['F2', 0], ['C3', 0], ['D3', 0], ['G2', 0]],
    melody: [
      ['E5', 0], [0, 0], ['G5', 1], ['E5', 2], ['D5', 3], [0, 0], ['C5', 5], [0, 0],
      ['A4', 0], [0, 0], ['C5', 1], ['A4', 2], ['G4', 3], [0, 0], ['E4', 5], [0, 0],
      ['F4', 0], [0, 0], ['A4', 1], ['C5', 2], [0, 0], ['A4', 4], ['G4', 5], [0, 0],
      ['G4', 0], [0, 0], ['B4', 1], ['D5', 2], [0, 0], ['B4', 4], ['A4', 5], [0, 0],
      ['E5', 0], [0, 0], ['G5', 1], ['C6', 2], [0, 0], ['B5', 4], ['G5', 5], [0, 0],
      ['A5', 0], [0, 0], ['G5', 1], ['E5', 2], [0, 0], ['D5', 4], ['C5', 5], [0, 0],
      ['A4', 0], ['C5', 1], ['F5', 2], [0, 0], ['E5', 4], ['D5', 5], ['C5', 6], [0, 0],
      ['D5', 0], [0, 0], ['B4', 2], ['G4', 3], [0, 0], ['D5', 5], [0, 0], [0, 0],
      ['C5', 0], ['A4', 1], ['F4', 2], [0, 0], ['A4', 4], ['C5', 5], ['F5', 6], [0, 0],
      ['E5', 0], ['D5', 1], ['C5', 2], [0, 0], ['G4', 4], [0, 0], ['C5', 6], [0, 0],
      ['D5', 0], [0, 0], ['F5', 2], ['D5', 3], [0, 0], ['A4', 5], [0, 0], [0, 0],
      ['G4', 0], [0, 0], ['B4', 1], ['D5', 2], ['G5', 3], [0, 0], [0, 0], [0, 0],
    ],
  },
  casino: {
    bpm: 122, wave: 'triangle', pad: 0.020, bassVol: 0.060, melVol: 0.062, bassWave: 'triangle', swing: true,
    chords: [
      ['A3', 'C4', 'E4'], ['A3', 'C4', 'E4'], ['D4', 'F4', 'A4'], ['E4', 'G#4', 'B4'],
      ['A3', 'C4', 'E4'], ['A3', 'C4', 'E4'], ['F4', 'A4', 'C5'], ['E4', 'G#4', 'B4'],
    ],
    bass: [['A2', 0], ['A2', 0], ['D3', 0], ['E2', 0], ['A2', 0], ['A2', 0], ['F2', 0], ['E2', 0]],
    melody: [
      ['E5', 0], ['A5', 1], ['G5', 2], ['E5', 3], [0, 0], ['C5', 5], ['D5', 6], ['E5', 7],
      ['A4', 0], [0, 0], ['C5', 2], ['E5', 3], ['D5', 4], ['C5', 5], ['B4', 6], [0, 0],
      ['D5', 0], ['F5', 1], ['A5', 2], ['F5', 3], [0, 0], ['E5', 5], ['D5', 6], [0, 0],
      ['E5', 0], [0, 0], ['D5', 2], ['B4', 3], ['G#4', 4], [0, 0], ['B4', 6], ['E5', 7],
      ['C5', 0], ['E5', 1], ['A5', 2], ['G5', 3], [0, 0], ['E5', 5], ['C5', 6], [0, 0],
      ['A4', 0], ['C5', 1], ['E5', 2], ['A5', 3], [0, 0], ['G5', 5], ['E5', 6], [0, 0],
      ['F5', 0], [0, 0], ['A5', 2], ['F5', 3], ['E5', 4], ['D5', 5], ['C5', 6], [0, 0],
      ['B4', 0], ['D5', 1], ['E5', 2], ['G#5', 3], [0, 0], ['E5', 5], [0, 0], [0, 0],
    ],
  },
  drive: {
    bpm: 138, wave: 'triangle', pad: 0.018, bassVol: 0.062, melVol: 0.062, bassWave: 'triangle',
    chords: [
      ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'],
      ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'],
    ],
    bass: [['C3', 0], ['G2', 0], ['A2', 0], ['F2', 0], ['C3', 0], ['G2', 0], ['F2', 0], ['G2', 0]],
    melody: [
      ['G5', 0], [0, 0], ['E5', 2], ['G5', 3], ['C6', 4], [0, 0], ['B5', 6], ['G5', 7],
      ['D5', 0], [0, 0], ['G5', 2], ['B5', 3], ['A5', 4], ['G5', 5], ['D5', 6], [0, 0],
      ['E5', 0], [0, 0], ['A5', 2], ['C6', 3], ['B5', 4], ['A5', 5], ['E5', 6], [0, 0],
      ['F5', 0], ['A5', 1], ['C6', 2], ['A5', 3], ['G5', 4], ['F5', 5], ['E5', 6], ['D5', 7],
      ['C5', 0], [0, 0], ['E5', 2], ['G5', 3], ['C6', 4], [0, 0], ['D6', 6], ['C6', 7],
      ['B5', 0], [0, 0], ['G5', 2], ['B5', 3], ['A5', 4], ['G5', 5], ['D5', 6], [0, 0],
      ['A5', 0], ['C6', 1], ['A5', 2], ['F5', 3], ['G5', 4], ['A5', 5], ['C6', 6], [0, 0],
      ['B5', 0], [0, 0], ['G5', 2], ['D5', 3], ['G5', 4], [0, 0], [0, 0], [0, 0],
    ],
  },
};

export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmEnabled = true;
    this.bgmVolume = BGM_VOL_DEFAULT;
    this.track = null;          // 期望播放的曲目
    this._playing = null;       // 程序化回退：{ name, step, nextTime, gain, timer }
    this._audio = null;         // 真实音频：{ name, el, timer }
    this._missing = new Set();  // 加载失败的真实曲目（本会话内不再重试）
    this._pendingGesture = false;
    this._master = null;
    this._suspended = false;    // 切后台暂停中
  }

  ensure() {
    if (this._suspended) return this.ctx; // 后台暂停中不擅自恢复
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  tone(freq, dur = 0.1, type = 'sine', vol = 0.08, delay = 0, slideTo = null, dest = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(dest || ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {
      /* ignore */
    }
  }

  /** 带整体包络的音符（BGM 用）：在绝对时间 t 播放 */
  _note(freq, t, dur, type, vol, dest, attack = 0.015, release = 0.18) {
    const ctx = this.ctx;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + attack);
      gain.gain.setValueAtTime(vol, Math.max(t + attack, t + dur));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
      osc.connect(gain).connect(dest);
      osc.start(t);
      osc.stop(t + dur + release + 0.05);
    } catch {
      /* ignore */
    }
  }

  // ------------------------------ 后台暂停 / 恢复 ------------------------------
  /** 切后台：停 BGM 调度并挂起 AudioContext，歌声立刻停 */
  suspend() {
    if (this._suspended) return;
    this._suspended = true;
    this._stopBgm();
    try { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); } catch { /* ignore */ }
  }

  /** 回前台：恢复 AudioContext，并按期望曲目重启 BGM（设置里关了 BGM 则不播） */
  resume() {
    if (!this._suspended) return;
    this._suspended = false;
    try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch { /* ignore */ }
    if (this.bgmEnabled && this.track && !this._playing) {
      // ctx.resume 是异步的，稍等 running 后再启动调度
      setTimeout(() => {
        if (!this._suspended && this.bgmEnabled && this.track && !this._playing) this._startBgm(this.track);
      }, 60);
    }
  }

  // ------------------------------ BGM 控制 -----------------------------------
  /** 首次用户手势解锁音频（浏览器自动播放策略）：点击任意位置都会调用 */
  unlock() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'running' && this.track && this.bgmEnabled && !this._real && !this._playing && !this._loading) {
      this._startBgm(this.track);
    }
  }

  setBgmEnabled(on) {
    this.bgmEnabled = on !== false;
    if (!this.bgmEnabled) this._stopBgm();
    else if (this.track && !this._real && !this._playing && !this._loading) this._startBgm(this.track);
  }

  setBgmVolume(v) {
    const n = Number(v);
    this.bgmVolume = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : BGM_VOL_DEFAULT;
    try {
      if (this._real && this.ctx) {
        const g = this._real.gain.gain;
        g.cancelScheduledValues(this.ctx.currentTime);
        g.linearRampToValueAtTime(this.bgmVolume, this.ctx.currentTime + 0.15);
      }
      if (this._playing && this.ctx && this._playing.gain) {
        const g = this._playing.gain.gain;
        g.cancelScheduledValues(this.ctx.currentTime);
        g.linearRampToValueAtTime(this.bgmVolume, this.ctx.currentTime + 0.15);
      }
    } catch { /* ignore */ }
  }

  setTrack(name) {
    if (this._suspended) { this.track = name; return; }
    if (name === this.track) {
      // 首次点击后 AudioContext 才 running：这里补启动
      if (this.bgmEnabled && name && !this._real && !this._playing && !this._loading) this._startBgm(name);
      return;
    }
    this.track = name;
    this._stopBgm();
    if (this.bgmEnabled && name) this._startBgm(name);
  }

  _stopBgm() {
    // 停止程序化合成
    const p = this._playing;
    if (p) {
      this._playing = null;
      try {
        if (this.ctx && p.gain) {
          const now = this.ctx.currentTime;
          p.gain.gain.cancelScheduledValues(now);
          p.gain.gain.setValueAtTime(p.gain.gain.value || 0.0001, now);
          p.gain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
        }
        clearInterval(p.timer);
      } catch { /* ignore */ }
    }
    // 停止真实音频
    const r = this._real;
    if (r) {
      this._real = null;
      try {
        const now = this.ctx ? this.ctx.currentTime : 0;
        if (r.gain) {
          r.gain.gain.cancelScheduledValues(now);
          r.gain.gain.setValueAtTime(r.gain.gain.value || 0.0001, now);
          r.gain.gain.linearRampToValueAtTime(0.0001, now + 0.2);
        }
        if (r.src) r.src.stop(now + 0.25);
      } catch { /* ignore */ }
    }
    // 取消还在加载中的真实音频
    this._bgmToken = (this._bgmToken || 0) + 1;
    this._loading = null;
    if (this._loadTimer) { clearTimeout(this._loadTimer); this._loadTimer = null; }
  }

  _startBgm(name) {
    if (this._real || this._playing || this._loading) return;
    if (this._tryReal(name)) return;
    this._startSynth(name);
  }

  /** 尝试用 WebAudio 解码并循环播放真实 BGM；返回 true 表示已进入加载（或已开始） */
  _tryReal(name) {
    const url = BGM_FILES[name];
    if (!url || this._missing.has(name)) return false;
    if (typeof fetch !== 'function' || typeof window === 'undefined') return false;
    const ctx = this.ensure();
    if (!ctx) return false;
    const token = (this._bgmToken || 0) + 1;
    this._bgmToken = token;
    this._loading = { name, token };
    const finish = (fn) => {
      if (this._loadTimer) { clearTimeout(this._loadTimer); this._loadTimer = null; }
      if (this._bgmToken !== token) return;
      this._loading = null;
      fn();
    };
    const fail = () => finish(() => {
      this._missing.add(name);
      if (this.track === name && this.bgmEnabled) this._startSynth(name);
    });
    // 加载超时（慢网/文件缺失）→ 先回退合成，不卡静音
    this._loadTimer = setTimeout(fail, 3500);
    fetch(url).then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then((buf) => {
      const p = new Promise((resolve, reject) => {
        ctx.decodeAudioData(buf, resolve, reject);
      });
      return p;
    }).then((decoded) => {
      finish(() => {
        // 解码期间用户可能切了曲目或关了 BGM
        if (!this.bgmEnabled || this.track !== name) return;
        this._startBuffer(name, decoded);
      });
    }).catch(fail);
    return true;
  }

  _startBuffer(name, buffer) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(this.bgmVolume, ctx.currentTime + 0.6);
      gain.connect(ctx.destination);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(gain);
      src.start();
      this._real = { name, src, gain };
    } catch { /* ignore */ }
  }

  _startSynth(name) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const def = TRACKS[name];
    if (!def) return;
    if (this._playing) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.bgmVolume, ctx.currentTime + 0.4);
    gain.connect(ctx.destination);
    const p = { name, step: 0, nextTime: ctx.currentTime + 0.12, gain, timer: null };
    this._playing = p;
    p.timer = setInterval(() => this._schedule(), 55);
  }

  /** 把逐行书写的 melody 事件表归一化为「绝对步 → 音符名」（每个小节 8 步） */
  _melodyMap(def) {
    if (def._melodyMap) return def._melodyMap;
    const bars = def.chords.length;
    const total = bars * 8;
    const map = new Array(total).fill(null);
    let bar = 0;
    let prevSlot = -1;
    for (const ev of def.melody) {
      if (!ev || !ev[0]) continue;
      const slot = ev[1] || 0;
      if (slot <= prevSlot) bar += 1;
      prevSlot = slot;
      const abs = (bar * 8 + slot) % total;
      if (abs >= 0 && abs < total) map[abs] = ev[0];
    }
    def._melodyMap = map;
    return map;
  }

  _schedule() {
    const p = this._playing;
    const ctx = this.ctx;
    if (!p || !ctx || ctx.state !== 'running' || !this.bgmEnabled) return;
    const def = TRACKS[p.name];
    if (!def) return;
    const stepDur = 60 / def.bpm / 2; // 八分音符
    const bars = def.chords.length;
    const totalSteps = bars * 8;
    const melodyMap = this._melodyMap(def);
    let guard = 0;
    while (p.nextTime < ctx.currentTime + 0.22 && guard++ < 16) {
      const s = p.step % totalSteps;
      const bar = Math.floor(s / 8);
      const slot = s % 8;
      const t = p.nextTime;
      // 轻微摇摆：反拍（奇数八分）延后半拍的一小部分
      const ts = def.swing && slot % 2 === 1 ? t + stepDur * 0.14 : t;
      // 和弦垫：每小节第 0 步，3 个音铺满整小节
      if (slot === 0) {
        const chord = def.chords[bar];
        chord.forEach((nm, i) => {
          this._note(mtof(midi(nm)) * (i === 2 ? 1 : 1), t, stepDur * 6.4, 'sine', def.pad, p.gain, 0.08, 0.5);
        });
      }
      // 和弦垫拍点轻扫：第 4 步再补一下高八度五音
      if (slot === 4) {
        const chord = def.chords[bar];
        this._note(mtof(midi(chord[1]) + 12), t, stepDur * 2.2, 'sine', def.pad * 0.7, p.gain, 0.04, 0.35);
      }
      // 低音：第 0 / 4 步；驾驶曲每步都有低音推进
      const bassDef = def.bass[bar] || [def.chords[bar][0], 0];
      const bassNote = midi(bassDef[0]);
      if (p.name === 'drive') {
        if (slot % 2 === 0) this._note(mtof(bassNote), t, stepDur * 0.7, def.bassWave, def.bassVol, p.gain, 0.01, 0.06);
        else if (slot !== 7) this._note(mtof(bassNote + 12), t, stepDur * 0.45, def.bassWave, def.bassVol * 0.55, p.gain, 0.01, 0.05);
      } else if (p.name === 'casino') {
        // 蹦擦擦：0/4 根音，2/6 五度
        if (slot === 0) this._note(mtof(bassNote), t, stepDur * 1.2, def.bassWave, def.bassVol, p.gain, 0.01, 0.1);
        else if (slot === 2) this._note(mtof(bassNote + 7), t, stepDur * 0.7, def.bassWave, def.bassVol * 0.7, p.gain, 0.01, 0.06);
        else if (slot === 4) this._note(mtof(bassNote), t, stepDur * 1.2, def.bassWave, def.bassVol * 0.9, p.gain, 0.01, 0.1);
        else if (slot === 6) this._note(mtof(bassNote + 7), t, stepDur * 0.7, def.bassWave, def.bassVol * 0.7, p.gain, 0.01, 0.06);
      } else {
        if (slot === 0) this._note(mtof(bassNote), t, stepDur * 2.4, def.bassWave, def.bassVol, p.gain, 0.02, 0.2);
        else if (slot === 4) this._note(mtof(bassNote + 7), t, stepDur * 2.0, def.bassWave, def.bassVol * 0.7, p.gain, 0.02, 0.2);
      }
      // 旋律：查当前步（归一化后每个步最多一个音）
      const mel = melodyMap[s];
      if (mel) {
        const f = mtof(midi(mel));
        const staccato = p.name === 'casino' || p.name === 'drive';
        this._note(f, ts, staccato ? stepDur * 0.55 : stepDur * 0.85, def.wave, def.melVol, p.gain, 0.012, staccato ? 0.12 : 0.25);
        if (p.name === 'title' || p.name === 'village') {
          // 轻轻叠一层高八度泛音，像八音盒
          this._note(f * 2, ts + 0.005, stepDur * 0.5, 'sine', def.melVol * 0.28, p.gain, 0.01, 0.2);
        }
      }
      p.step += 1;
      p.nextTime += stepDur;
    }
  }

  play(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'click':
        this.tone(720, 0.05, 'triangle', 0.06, 0, 560);
        break;
      case 'open':
        this.tone(520, 0.06, 'sine', 0.05, 0, 720);
        break;
      case 'close':
        this.tone(560, 0.05, 'sine', 0.04, 0, 420);
        break;
      case 'error':
        this.tone(180, 0.12, 'square', 0.045, 0, 140);
        break;
      case 'plant':
        this.tone(260, 0.08, 'triangle', 0.07, 0, 420);
        this.tone(520, 0.06, 'sine', 0.04, 0.06);
        break;
      case 'water':
        this.tone(680, 0.09, 'sine', 0.055, 0, 980);
        this.tone(900, 0.07, 'sine', 0.04, 0.07, 1200);
        break;
      case 'harvest':
        this.tone(440, 0.07, 'triangle', 0.07, 0, 660);
        this.tone(880, 0.09, 'sine', 0.055, 0.06);
        break;
      case 'coin':
        this.tone(988, 0.07, 'sine', 0.06, 0, 1319);
        this.tone(1319, 0.09, 'sine', 0.05, 0.05);
        break;
      case 'chip':
        this.tone(1180, 0.035, 'square', 0.035, 0, 900);
        this.tone(760, 0.05, 'triangle', 0.05, 0.025);
        break;
      case 'card':
        this.tone(520, 0.045, 'sawtooth', 0.028, 0, 240);
        break;
      case 'flip':
        this.tone(300, 0.05, 'triangle', 0.05, 0, 660);
        this.tone(660, 0.05, 'sine', 0.04, 0.05, 880);
        break;
      case 'diceShake':
        this.tone(180, 0.06, 'square', 0.035, 0, 240);
        this.tone(230, 0.05, 'square', 0.03, 0.07, 180);
        this.tone(200, 0.05, 'square', 0.03, 0.14, 260);
        this.tone(260, 0.05, 'square', 0.03, 0.2, 200);
        break;
      case 'diceSettle':
        this.tone(360, 0.05, 'triangle', 0.06, 0, 220);
        this.tone(540, 0.06, 'triangle', 0.05, 0.05);
        break;
      case 'levelup':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.07, i * 0.09));
        break;
      case 'order':
        this.tone(659, 0.1, 'triangle', 0.07, 0);
        this.tone(880, 0.12, 'triangle', 0.07, 0.09);
        this.tone(1047, 0.16, 'sine', 0.06, 0.18);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, 'sine', 0.075, i * 0.075));
        break;
      case 'bigwin':
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.08, i * 0.085));
        break;
      case 'lose':
        this.tone(330, 0.16, 'triangle', 0.06, 0, 247);
        this.tone(247, 0.22, 'triangle', 0.05, 0.12, 165);
        break;
      case 'tick':
        this.tone(1100, 0.025, 'square', 0.03);
        break;
      case 'jump':
        this.tone(300, 0.07, 'sine', 0.05, 0, 520);
        break;
      case 'bite':
        this.tone(880, 0.07, 'square', 0.07, 0, 1320);
        this.tone(1320, 0.12, 'triangle', 0.08, 0.06);
        this.tone(660, 0.06, 'square', 0.05, 0.14);
        break;
      case 'cast':
        this.tone(300, 0.14, 'sine', 0.06, 0, 760);
        this.tone(900, 0.06, 'triangle', 0.04, 0.13);
        break;
      case 'bank':
        this.tone(660, 0.08, 'sine', 0.05);
        this.tone(990, 0.1, 'sine', 0.05, 0.07);
        break;
      case 'engine':
        this.tone(90, 0.18, 'sawtooth', 0.035, 0, 130);
        break;
      case 'crash':
        this.tone(150, 0.16, 'square', 0.06, 0, 70);
        this.tone(90, 0.2, 'sawtooth', 0.05, 0.03, 50);
        break;
      case 'offroad':
        this.tone(110, 0.07, 'square', 0.03, 0, 90);
        break;
      case 'pass':
        this.tone(660, 0.08, 'triangle', 0.06, 0, 880);
        this.tone(880, 0.1, 'triangle', 0.06, 0.07, 1320);
        break;
      case 'horn':
        this.tone(440, 0.14, 'square', 0.045);
        this.tone(554, 0.14, 'square', 0.035);
        break;
      case 'swing':
        this.tone(340, 0.08, 'triangle', 0.05, 0, 130);
        this.tone(180, 0.06, 'sine', 0.035, 0.02, 100);
        break;
      case 'hitEnemy':
        this.tone(230, 0.06, 'square', 0.06, 0, 110);
        this.tone(520, 0.07, 'triangle', 0.05, 0.02, 360);
        break;
      case 'playerHurt':
        this.tone(170, 0.15, 'sawtooth', 0.06, 0, 90);
        this.tone(90, 0.18, 'square', 0.05, 0.04, 60);
        break;
      default:
        this.tone(600, 0.05, 'sine', 0.04);
    }
  }
}
