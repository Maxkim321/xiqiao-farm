// 溪桥乐坊 · 页面逻辑：电子琴 + 音色切换 + 真实 BGM 列表
import { VOICES, VOICE_META, SCALES, scaleMidi, playNote, makeCtx } from './osc.js';

const KEYMAP = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k'];
const KEYLABEL = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K'];
const SCALE_STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21]; // 大调音阶在 13 个键上的半音偏移

const state = {
  voice: 'guzheng',
  scale: 'gong',
  octave: 0,
  ctx: null,
  master: null,
  vol: 0.8,
  held: new Map(),
};

const $ = (id) => document.getElementById(id);

// ------------------------------ 音频初始化 ----------------------------------
function ensureAudio() {
  if (!state.ctx) {
    const made = makeCtx();
    if (!made) return null;
    state.ctx = made.ctx;
    state.master = made.master;
    state.master.gain.value = state.vol;
  }
  if (state.ctx.state === 'suspended') state.ctx.resume();
  return state.ctx;
}

// 13 个键：白键 8 + 黑键 5（用 CSS 布局简单排：黑键插在白键之间会复杂，这里用统一 13 键行）
function buildPiano() {
  const piano = $('piano');
  piano.innerHTML = '';
  KEYLABEL.forEach((kb, i) => {
    const btn = document.createElement('button');
    btn.className = 'key' + (i === 0 ? '' : '');
    btn.dataset.idx = String(i);
    btn.innerHTML = `<span class="kb">${kb}</span><span>${i + 1}</span>`;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      noteOn(i);
    });
    btn.addEventListener('pointerup', () => noteOff(i));
    btn.addEventListener('pointerleave', () => noteOff(i));
    piano.appendChild(btn);
  });
}

function noteOn(idx) {
  const ctx = ensureAudio();
  if (!ctx) return;
  if (state.held.has(idx)) return;
  const midi = scaleMidi(state.scale, idx, state.octave);
  const t = ctx.currentTime + 0.005;
  const dur = state.voice === 'woodblock' ? 0.12 : 0.9;
  playNote(ctx, state.master, state.voice, midi, t, dur, 0.95);
  state.held.set(idx, true);
  const el = document.querySelector(`.key[data-idx="${idx}"]`);
  if (el) el.classList.add('active');
}

function noteOff(idx) {
  state.held.delete(idx);
  const el = document.querySelector(`.key[data-idx="${idx}"]`);
  if (el) el.classList.remove('active');
}

function buildVoices() {
  const row = $('voiceRow');
  row.innerHTML = '';
  VOICE_META.forEach((v) => {
    const btn = document.createElement('button');
    btn.className = 'voice-btn' + (v.id === state.voice ? ' on' : '');
    btn.dataset.voice = v.id;
    btn.innerHTML = `<span class="ico">${v.icon}</span>${v.label}`;
    btn.title = v.desc;
    btn.addEventListener('click', () => {
      state.voice = v.id;
      document.querySelectorAll('.voice-btn').forEach((b) => b.classList.toggle('on', b.dataset.voice === v.id));
      ensureAudio();
      // 切音色时试听一个根音
      const ctx = ensureAudio();
      if (ctx) playNote(ctx, state.master, state.voice, scaleMidi(state.scale, 0, state.octave), ctx.currentTime + 0.01, 0.6, 0.9);
      updateScaleHint();
    });
    row.appendChild(btn);
  });
}

function buildScales() {
  const sel = $('scaleSel');
  sel.innerHTML = '';
  Object.entries(SCALES).forEach(([id, sc]) => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = sc.label;
    sel.appendChild(opt);
  });
  sel.value = state.scale;
  sel.addEventListener('change', () => {
    state.scale = sel.value;
    updateScaleHint();
  });
}

// 演示旋律：五声音阶小段（音阶索引, 时值拍）
const DEMO_MELODY = [
  [0, 1], [2, 1], [4, 1], [5, 1], [4, 1], [2, 1], [0, 1], [1, 1],
  [2, 1], [4, 1], [5, 1], [7, 1], [5, 1], [4, 1], [2, 2],
  [4, 1], [5, 1], [7, 1], [8, 1], [7, 1], [5, 1], [4, 1], [2, 1],
  [0, 2], [2, 1], [0, 2],
];

function playDemo() {
  const ctx = ensureAudio();
  if (!ctx) return;
  const beat = 0.34;
  let t = ctx.currentTime + 0.06;
  const dur = state.voice === 'woodblock' ? 0.14 : 0.5;
  DEMO_MELODY.forEach(([deg, beats]) => {
    const midi = scaleMidi(state.scale, deg, state.octave);
    playNote(ctx, state.master, state.voice, midi, t, Math.max(0.18, beat * beats * 0.8), 0.9);
    t += beat * beats;
  });
  // 末尾一个和弦垫：古筝/葫芦丝当铺底
  const chord = [0, 2, 4];
  chord.forEach((deg, i) => {
    playNote(ctx, state.master, state.voice, scaleMidi(state.scale, deg, state.octave - 1), t + i * 0.02, 1.6, 0.5);
  });
}

function updateScaleHint() {
  const sc = SCALES[state.scale];
  const voice = VOICE_META.find((v) => v.id === state.voice);
  $('scaleHint').textContent = `当前：${voice ? voice.label : ''} · ${sc.label} · ${voice ? voice.desc : ''}`;
}

// ------------------------------ 真实 BGM 列表 -------------------------------
const BGM_ITEMS = [
  { id: 'title', name: '标题曲', sub: '春风小桥 · 温柔古筝/竹笛/弦乐', file: '../public/audio/bgm-title.mp3' },
  { id: 'village', name: '溪桥村（村庄）', sub: '清晨农庄 · 竹笛 + 古筝 + 手鼓', file: '../public/audio/bgm-village.mp3' },
  { id: 'casino', name: '棋牌室', sub: '欢快国风小调 · 竹笛/二胡/琵琶/扬琴，热闹喜庆', file: '../public/audio/bgm-casino.mp3' },
  { id: 'drive', name: '公路送货', sub: '乡间公路 · 轻快民谣摇滚', file: '../public/audio/bgm-drive.mp3' },
];

function setupBgm() {
  const list = $('bgmList');
  const player = $('player');
  let current = null;
  BGM_ITEMS.forEach((item) => {
    const btn = document.createElement('button');
    btn.className = 'bgm-item';
    btn.dataset.id = item.id;
    btn.innerHTML = `<span class="dot"></span><span><span class="t">${item.name}</span><span class="s">${item.sub}</span></span><span class="tag">检测中…</span>`;
    btn.addEventListener('click', () => {
      current = item.id;
      document.querySelectorAll('.bgm-item').forEach((b) => b.classList.toggle('on', b.dataset.id === item.id));
      player.src = item.file;
      player.play().catch(() => {});
    });
    list.appendChild(btn);
  });
  // 逐个 HEAD 检查文件是否存在
  Promise.all(BGM_ITEMS.map((item) => fetch(item.file, { method: 'HEAD' }).then((r) => {
    const el = list.querySelector(`[data-id="${item.id}"] .tag`);
    if (el) el.textContent = r.ok ? '已生成' : '缺失（回退合成）';
    if (!r.ok) list.querySelector(`[data-id="${item.id}"]`)?.classList.add('missing');
  }).catch(() => {
    const el = list.querySelector(`[data-id="${item.id}"] .tag`);
    if (el) el.textContent = '缺失（回退合成）';
  }))).then(() => {
    const n = BGM_ITEMS.filter((i) => list.querySelector(`[data-id="${i.id}"] .tag`)?.textContent === '已生成').length;
    $('bgmSource').textContent = n ? `${n} / ${BGM_ITEMS.length} 首真实 BGM 就绪` : '真实 BGM 尚未生成，游戏内走程序化回退';
  });
}

// ------------------------------ 键盘 ----------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const tag = (e.target && e.target.tagName) || '';
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
  const idx = KEYMAP.indexOf(e.key.toLowerCase());
  if (idx >= 0) {
    e.preventDefault();
    noteOn(idx);
  }
});
window.addEventListener('keyup', (e) => {
  const idx = KEYMAP.indexOf(e.key.toLowerCase());
  if (idx >= 0) noteOff(idx);
});

// ------------------------------ 初始化 --------------------------------------
buildVoices();
buildScales();
buildPiano();
updateScaleHint();
setupBgm();

$('octSel').addEventListener('change', (e) => { state.octave = Number(e.target.value) || 0; });
$('volRange').addEventListener('input', (e) => {
  state.vol = Number(e.target.value) / 100;
  if (state.master) state.master.gain.value = state.vol;
});
$('demoBtn').addEventListener('click', playDemo);
