// 极简 WebAudio 合成音效（无外部资源）
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.enabled) return null;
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

  tone(freq, dur = 0.1, type = 'sine', vol = 0.08, delay = 0, slideTo = null) {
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
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {
      /* ignore */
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
      case 'bank':
        this.tone(660, 0.08, 'sine', 0.05);
        this.tone(990, 0.1, 'sine', 0.05, 0.07);
        break;
      default:
        this.tone(600, 0.05, 'sine', 0.04);
    }
  }
}
