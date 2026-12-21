// ---------------------------------------------------------------------------
// 溪桥乐坊 · 音色引擎（零依赖 WebAudio）
// 6 种可实际发声的乐器音色函数：guzheng(古筝) / dizi(竹笛) / pipa(琵琶) /
// erhu(二胡) / gourd(葫芦丝) / woodblock(木鱼) + 节拍器 + 简易和弦垫。
// playNote(ctx, dest, voice, midi, time, dur, velocity)
// ---------------------------------------------------------------------------

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// —— 公用：包络 ——
function env(ctx, dest, time, peak, attack, decay, sustain, release, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(peak, time + attack);
  g.gain.exponentialRampToValueAtTime(Math.max(peak * sustain, 0.0001), time + attack + decay);
  g.gain.setValueAtTime(Math.max(peak * sustain, 0.0001), Math.max(time + attack + decay, time + dur));
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);
  g.connect(dest);
  return g;
}

// —— 公用：低通滤波 ——
function lowpass(ctx, freq, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

// 古筝：三角波+正弦泛音 + 短促拨弦包络 + 轻微下滑音
function guzheng(ctx, dest, midi, time, dur, vel) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);
  const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.setValueAtTime(f, time);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(f * 2, time);
  const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.setValueAtTime(f * 3.01, time);
  const g1 = env(ctx, out, time, 0.28 * vel, 0.004, 0.35, 0.28, 0.55, Math.min(dur, 0.9));
  const g2 = env(ctx, out, time, 0.085 * vel, 0.003, 0.18, 0.15, 0.35, Math.min(dur, 0.5));
  const g3 = env(ctx, out, time, 0.04 * vel, 0.002, 0.08, 0.08, 0.2, Math.min(dur, 0.3));
  const lp = lowpass(ctx, Math.min(5200, 900 + f * 3.2), 1.2);
  o1.connect(g1).connect(lp);
  o2.connect(g2).connect(lp);
  o3.connect(g3).connect(lp);
  lp.connect(out);
  // 轻微下滑音（传统按音，只对高音区加一点）
  if (midi >= 67) {
    o1.frequency.setValueAtTime(f * 1.012, time + 0.01);
    o1.frequency.exponentialRampToValueAtTime(f, time + 0.09);
  }
  const stopAt = time + Math.min(dur, 0.9) + 0.6;
  [o1, o2, o3].forEach((o) => { o.start(time); o.stop(stopAt); });
}

// 竹笛：正弦主音 + 三角泛音 + 轻微颤音 + 气声噪声
function dizi(ctx, dest, midi, time, dur, vel) {
  const out = ctx.createGain(); out.connect(dest);
  const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.setValueAtTime(f, time);
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2, time);
  const g1 = env(ctx, out, time, 0.5 * vel, 0.06, 0.2, 0.72, 0.28, dur);
  const g2 = env(ctx, out, time, 0.11 * vel, 0.07, 0.15, 0.6, 0.25, dur);
  // 颤音：延迟 0.18s 起振
  const lfo = ctx.createOscillator(); lfo.frequency.value = 5.4;
  const lfoGain = ctx.createGain(); lfoGain.gain.setValueAtTime(0, time);
  lfoGain.gain.linearRampToValueAtTime(5.5, time + Math.min(0.35, dur * 0.5));
  lfo.connect(lfoGain);
  lfoGain.connect(o1.frequency);
  lfoGain.connect(o2.frequency);
  o1.connect(g1).connect(out);
  o2.connect(g2).connect(out);
  // 气声：很窄的带通噪声
  try {
    const len = Math.max(0.05, dur + 0.1);
    const buf = ctx.createBuffer(1, Math.max(64, Math.floor(ctx.sampleRate * len)), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * 0.6;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(4000, f * 2.4); bp.Q.value = 4;
    const ng = env(ctx, out, time, 0.03 * vel, 0.05, 0.1, 0.5, 0.2, dur);
    src.connect(bp).connect(ng);
    src.start(time); src.stop(time + len);
  } catch { /* ignore */ }
  const stopAt = time + dur + 0.35;
  o1.start(time); o2.start(time); lfo.start(time);
  o1.stop(stopAt); o2.stop(stopAt); lfo.stop(stopAt);
}

// 琵琶：短促明亮的拨弦（锯齿波滤波 + 快速衰减）
function pipa(ctx, dest, midi, time, dur, vel) {
  const out = ctx.createGain(); out.connect(dest);
  const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(f, time);
  const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.setValueAtTime(f * 0.5, time);
  const lp = lowpass(ctx, Math.min(4200, 1000 + f * 2.6), 2.4);
  const g1 = env(ctx, lp, time, 0.26 * vel, 0.003, 0.1, 0.16, 0.24, Math.min(dur, 0.28));
  const g2 = env(ctx, lp, time, 0.07 * vel, 0.003, 0.08, 0.1, 0.12, Math.min(dur, 0.2));
  o1.connect(g1); o2.connect(g2);
  lp.connect(out);
  const stopAt = time + Math.min(dur, 0.28) + 0.3;
  o1.start(time); o2.start(time); o1.stop(stopAt); o2.stop(stopAt);
}

// 二胡：锯齿波 + 窄带共振 + 深颤音 + 滑入
function erhu(ctx, dest, midi, time, dur, vel) {
  const out = ctx.createGain(); out.connect(dest);
  const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(f, time);
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f, time);
  // 滑入
  o1.frequency.setValueAtTime(f * 0.985, time);
  o1.frequency.exponentialRampToValueAtTime(f, time + 0.07);
  o2.frequency.setValueAtTime(f * 0.985, time);
  o2.frequency.exponentialRampToValueAtTime(f, time + 0.07);
  // 颤音
  const lfo = ctx.createOscillator(); lfo.frequency.value = 5.9;
  const lg = ctx.createGain(); lg.gain.setValueAtTime(0, time);
  lg.gain.linearRampToValueAtTime(7.5, time + Math.min(0.4, dur * 0.5));
  lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
  // 共振峰（鼻音感）
  const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = Math.min(1900, f * 2.1); bp.Q.value = 2.2; bp.gain.value = 7;
  const lp = lowpass(ctx, Math.min(3800, 900 + f * 2.8), 0.9);
  const g1 = env(ctx, lp, time, 0.2 * vel, 0.09, 0.18, 0.74, 0.26, dur);
  const g2 = env(ctx, lp, time, 0.13 * vel, 0.09, 0.18, 0.74, 0.26, dur);
  o1.connect(g1); o2.connect(g2);
  lp.connect(bp).connect(out);
  const stopAt = time + dur + 0.35;
  o1.start(time); o2.start(time); lfo.start(time);
  o1.stop(stopAt); o2.stop(stopAt); lfo.stop(stopAt);
}

// 葫芦丝：柔和正弦 + 少量谐波 + 轻颤音
function gourd(ctx, dest, midi, time, dur, vel) {
  const out = ctx.createGain(); out.connect(dest);
  const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.setValueAtTime(f, time);
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2, time);
  const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.setValueAtTime(f * 3, time);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 4.4;
  const lg = ctx.createGain(); lg.gain.setValueAtTime(0, time);
  lg.gain.linearRampToValueAtTime(3.2, time + Math.min(0.3, dur * 0.5));
  lfo.connect(lg); lg.connect(o1.frequency);
  const g1 = env(ctx, out, time, 0.55 * vel, 0.07, 0.14, 0.8, 0.3, dur);
  const g2 = env(ctx, out, time, 0.06 * vel, 0.08, 0.12, 0.7, 0.25, dur);
  const g3 = env(ctx, out, time, 0.025 * vel, 0.08, 0.1, 0.6, 0.2, dur);
  o1.connect(g1).connect(out);
  o2.connect(g2).connect(out);
  o3.connect(g3).connect(out);
  const stopAt = time + dur + 0.4;
  o1.start(time); o2.start(time); o3.start(time); lfo.start(time);
  o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt); lfo.stop(stopAt);
}

// 木鱼：短促打击（正弦下滑 + 噪声点）
function woodblock(ctx, dest, midi, time, dur, vel) {
  const out = ctx.createGain(); out.connect(dest);
  const f = Math.max(180, mtof(midi) * 0.5);
  const o1 = ctx.createOscillator(); o1.type = 'sine';
  o1.frequency.setValueAtTime(f * 2.2, time);
  o1.frequency.exponentialRampToValueAtTime(f, time + 0.025);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, time);
  g1.gain.linearRampToValueAtTime(0.7 * vel, time + 0.002);
  g1.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
  o1.connect(g1).connect(out);
  o1.start(time); o1.stop(time + 0.12);
  // 敲击瞬间的噪声
  try {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.025), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 1.5;
    const ng = ctx.createGain(); ng.gain.value = 0.32 * vel;
    src.connect(bp).connect(ng).connect(out);
    src.start(time);
  } catch { /* ignore */ }
}

export const VOICES = { guzheng, dizi, pipa, erhu, gourd, woodblock };

export const VOICE_META = [
  { id: 'guzheng', label: '古筝', desc: '三角波拨弦 + 泛音，清脆带余韵', icon: '🪕' },
  { id: 'dizi', label: '竹笛', desc: '正弦 + 气声噪声 + 延迟颤音', icon: '🎋' },
  { id: 'pipa', label: '琵琶', desc: '锯齿波低通 + 短促扫弦感', icon: '🎸' },
  { id: 'erhu', label: '二胡', desc: '锯齿 + 共振峰 + 滑入深颤音', icon: '🎻' },
  { id: 'gourd', label: '葫芦丝', desc: '柔和正弦 + 轻颤音，温柔绵长', icon: '🍃' },
  { id: 'woodblock', label: '木鱼', desc: '短促打击音，做节奏打点', icon: '🔔' },
];

// 调式音阶（半音偏移）：宫(五声) / 羽(五声小调) / 大调 / 小调
export const SCALES = {
  gong: { label: 'C 宫五声', offsets: [0, 2, 4, 7, 9] },
  yu: { label: 'A 羽五声', offsets: [9, 0, 2, 4, 7], root: 'A' },
  major: { label: 'C 大调', offsets: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'A 小调', offsets: [9, 11, 0, 2, 4, 5, 7] },
};

// 把「音阶按键索引」映射到 MIDI：index 0 = 根音，向上铺 3 个八度
export function scaleMidi(scaleId, degree, octave = 0) {
  const sc = SCALES[scaleId] || SCALES.gong;
  const base = 60; // C4
  const n = sc.offsets.length;
  const oct = Math.floor(degree / n) + octave;
  const step = ((degree % n) + n) % n;
  return base + sc.offsets[step] + oct * 12;
}

export function makeCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 0.9;
  // 轻混响：短延迟 + 反馈
  const delay = ctx.createDelay(0.6);
  delay.delayTime.value = 0.19;
  const fb = ctx.createGain(); fb.gain.value = 0.22;
  const wet = ctx.createGain(); wet.gain.value = 0.16;
  master.connect(ctx.destination);
  master.connect(delay);
  delay.connect(fb); fb.connect(delay);
  delay.connect(wet); wet.connect(ctx.destination);
  return { ctx, master };
}

/** 播放一个音：voice = 乐器 id；midi = 音高；time = ctx 绝对时间 */
export function playNote(ctx, dest, voice, midi, time, dur = 0.5, vel = 1) {
  const fn = VOICES[voice] || VOICES.guzheng;
  fn(ctx, dest, midi, time, dur, vel);
}
