/**
 * Cyan Arc-Reactor HUD Centerpiece Renderer (Mode 2: Visual Data Telemetry)
 * Inspired by the Stark Industries / JARVIS OS concentric circular HUD.
 */
export class HudCoreRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.time = 0;
    this.audioLevel = 0;
    this.smoothAudio = 0;
    this.state = 'standby';
    this.active = false;
    this.rafId = null;
    this.scanPulse = 0;
    this.coreMetric = '100%';

    this.ringLabels = [
      'SYS', 'CPU', 'MEM', 'NET', 'GEO', 'WX',
      'OPT', 'COM', 'LOG', 'SEC', 'AI', 'AUX'
    ];
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect() || {
      width: 500,
      height: 500
    };
    this.width = Math.max(240, rect.width);
    this.height = Math.max(240, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setState(state) {
    this.state = state;
  }

  setAudioLevel(level) {
    this.audioLevel = Math.min(1, Math.max(0, level));
  }

  setCoreMetric(text) {
    this.coreMetric = text;
  }

  triggerScan() {
    this.scanPulse = 1.0;
  }

  setActive(active) {
    this.active = active;
    if (active && !this.rafId) {
      this.start();
    }
  }

  start() {
    if (this.rafId) return;
    let last = performance.now();
    const loop = (now) => {
      if (!this.active) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.render(dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const R = Math.min(w, h) * 0.45;

    let targetAudio = this.audioLevel;
    if (this.state === 'speaking' && targetAudio < 0.08) {
      targetAudio = 0.22 + 0.18 * Math.sin(this.time * 9) * Math.cos(this.time * 4);
    } else if (this.state === 'processing') {
      targetAudio = 0.25;
    }
    this.smoothAudio += (targetAudio - this.smoothAudio) * 0.18;
    this.scanPulse = Math.max(0, this.scanPulse - dt * 0.7);
    this.time += dt * (this.state === 'processing' ? 2.0 : 1.0);

    ctx.clearRect(0, 0, w, h);

    // Subtle radial cyan reactor glow
    const glow = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R * 1.12);
    glow.addColorStop(0, `rgba(145, 244, 255, ${0.34 + this.smoothAudio * 0.2})`);
    glow.addColorStop(0.32, `rgba(0, 178, 255, ${0.22 + this.smoothAudio * 0.12})`);
    glow.addColorStop(0.7, 'rgba(0, 82, 145, 0.08)');
    glow.addColorStop(1, 'rgba(0, 20, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // 1. Outermost thin calibration ring + degree ticks
    ctx.strokeStyle = 'rgba(56, 208, 255, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.98, 0, Math.PI * 2);
    ctx.stroke();

    const tickCount = 72;
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2 + this.time * 0.05;
      const major = i % 6 === 0;
      const rIn = R * (major ? 0.935 : 0.96);
      const rOut = R * 0.985;
      ctx.strokeStyle = major ? 'rgba(135, 240, 255, 0.8)' : 'rgba(56, 208, 255, 0.32)';
      ctx.lineWidth = major ? 1.5 : 0.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.stroke();
    }

    // 2. Segmented labeled telemetry collar (like Image 2's SYS/CPU/MEM collar)
    const labelCount = this.ringLabels.length;
    ctx.save();
    ctx.font = `600 ${Math.max(8, Math.round(R * 0.055))}px "Orbitron", "Consolas", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < labelCount; i++) {
      const a0 = (i / labelCount) * Math.PI * 2 - Math.PI / 2 + this.time * 0.08;
      const a1 = a0 + (Math.PI * 2) / labelCount - 0.08;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(92, 228, 255, 0.65)' : 'rgba(32, 165, 230, 0.35)';
      ctx.lineWidth = R * 0.07;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.84, a0, a1);
      ctx.stroke();

      const mid = (a0 + a1) * 0.5;
      const lx = cx + Math.cos(mid) * (R * 0.84);
      const ly = cy + Math.sin(mid) * (R * 0.84);
      ctx.fillStyle = 'rgba(205, 250, 255, 0.88)';
      ctx.fillText(this.ringLabels[i], lx, ly);
    }
    ctx.restore();

    // 3. Rotating segmented arc-reactor stator collar (dense glowing radial fins)
    const finCount = 48;
    const finSpin = -this.time * 0.24;
    for (let i = 0; i < finCount; i++) {
      const a = (i / finCount) * Math.PI * 2 + finSpin;
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 4 + i * 0.5);
      const isBright = i % 4 === 0;
      ctx.strokeStyle = isBright
        ? `rgba(210, 252, 255, ${0.85 * pulse + this.smoothAudio * 0.15})`
        : `rgba(54, 212, 255, ${0.52 * pulse})`;
      ctx.lineWidth = isBright ? 3.2 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (R * 0.56), cy + Math.sin(a) * (R * 0.56));
      ctx.lineTo(cx + Math.cos(a) * (R * 0.69 + this.smoothAudio * R * 0.03), cy + Math.sin(a) * (R * 0.69 + this.smoothAudio * R * 0.03));
      ctx.stroke();
    }

    // 4. Counter-rotating broken tech arcs
    ctx.strokeStyle = 'rgba(120, 240, 255, 0.78)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const start = this.time * 0.42 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.73, start, start + 0.95);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(0, 175, 255, 0.6)';
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 3; i++) {
      const start = -this.time * 0.55 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.51, start, start + 1.35);
      ctx.stroke();
    }

    // 5. Iconic Inverted Arc-Reactor Triangle (matching Image 2 centerpiece)
    const triR = R * (0.42 + this.smoothAudio * 0.035);
    const triPoints = [0, 1, 2].map((idx) => {
      const ang = Math.PI / 2 + (idx * Math.PI * 2) / 3;
      return {
        x: cx + Math.cos(ang) * triR,
        y: cy + Math.sin(ang) * triR
      };
    });

    // Outer glowing triangle
    ctx.save();
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 18 + this.smoothAudio * 18;
    ctx.strokeStyle = 'rgba(175, 250, 255, 0.94)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(triPoints[0].x, triPoints[0].y);
    ctx.lineTo(triPoints[1].x, triPoints[1].y);
    ctx.lineTo(triPoints[2].x, triPoints[2].y);
    ctx.closePath();
    ctx.stroke();

    // Inner triangle gradient fill
    const triGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, triR);
    triGrad.addColorStop(0, 'rgba(180, 252, 255, 0.45)');
    triGrad.addColorStop(0.55, 'rgba(0, 170, 255, 0.22)');
    triGrad.addColorStop(1, 'rgba(0, 80, 160, 0.06)');
    ctx.fillStyle = triGrad;
    ctx.fill();
    ctx.restore();

    // Inner core circle & metric text
    ctx.fillStyle = 'rgba(3, 18, 34, 0.86)';
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(140, 245, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#d8fbff';
    ctx.font = `700 ${Math.max(11, Math.round(R * 0.082))}px "Orbitron", "Consolas", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.coreMetric, cx, cy);

    // 6. Diagnostic radar scan sweep when triggered
    if (this.scanPulse > 0.01) {
      const sweepR = R * (1.0 - this.scanPulse * 0.85);
      ctx.strokeStyle = `rgba(175, 252, 255, ${this.scanPulse * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, sweepR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
