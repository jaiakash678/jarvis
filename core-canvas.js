/**
 * Golden Neural Core Renderer (Mode 1: Voice / Conversation Interface)
 * Inspired by the Age of Ultron golden holographic JARVIS neural sphere.
 */
export class GoldenCoreRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.state = 'standby'; // standby | listening | processing | speaking
    this.audioLevel = 0;
    this.smoothAudio = 0;
    this.time = 0;
    this.active = true;
    this.rafId = null;

    this.nodes = [];
    this.filaments = [];
    this.spokes = [];
    this.rings = [];
    this.sparks = [];

    this._initGeometry();
    this.resize();
  }

  _initGeometry() {
    // 3D spherical neural nodes across 3 nested holographic shells
    const shellCounts = [42, 68, 54];
    const shellRadii = [0.42, 0.72, 0.98];
    this.nodes = [];

    shellCounts.forEach((count, shellIdx) => {
      const baseR = shellRadii[shellIdx];
      for (let i = 0; i < count; i++) {
        // Fibonacci sphere distribution with organic jitter
        const y = 1 - (i / (count - 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = i * 2.399963229728653 + shellIdx * 1.1;
        const r = baseR * (0.9 + Math.random() * 0.22);
        this.nodes.push({
          x: Math.cos(theta) * radiusAtY * r,
          y: y * r,
          z: Math.sin(theta) * radiusAtY * r,
          shell: shellIdx,
          size: 1.1 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          bright: Math.random() > 0.72
        });
      }
    });

    // Build neural connections between nearby nodes
    this.filaments = [];
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        const a = this.nodes[i];
        const b = this.nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.34 && (a.shell === b.shell || Math.random() > 0.65)) {
          this.filaments.push({ a: i, b: j, dist, pulseOffset: Math.random() * 10 });
        }
      }
    }

    // Dramatic radial holographic beams matching Image 1's crossed light rays
    const spokeAngles = [
      { yaw: 0.2, pitch: 1.18, len: 1.38, width: 1.8 },
      { yaw: -0.35, pitch: 1.25, len: 1.42, width: 1.4 },
      { yaw: 1.15, pitch: 0.42, len: 1.32, width: 1.3 },
      { yaw: -1.1, pitch: -0.38, len: 1.36, width: 1.5 },
      { yaw: 2.35, pitch: 0.95, len: 1.25, width: 1.1 },
      { yaw: -2.2, pitch: -0.85, len: 1.28, width: 1.1 },
      { yaw: 0.65, pitch: -1.12, len: 1.34, width: 1.5 },
      { yaw: -0.75, pitch: 0.15, len: 1.22, width: 0.9 },
      { yaw: 1.85, pitch: -0.22, len: 1.3, width: 1.0 },
      { yaw: -1.75, pitch: 0.75, len: 1.26, width: 1.0 }
    ];
    this.spokes = spokeAngles;

    // Tilted concentric holographic orbital rings
    this.rings = [
      { radius: 0.96, tiltX: 1.22, tiltZ: 0.12, speed: 0.22, segments: 24, dash: true, weight: 2.2 },
      { radius: 0.88, tiltX: 1.18, tiltZ: -0.18, speed: -0.16, segments: 36, dash: false, weight: 1.2 },
      { radius: 0.74, tiltX: 0.38, tiltZ: 0.85, speed: 0.31, segments: 18, dash: true, weight: 1.7 },
      { radius: 0.64, tiltX: -0.62, tiltZ: 0.45, speed: -0.27, segments: 28, dash: true, weight: 1.3 },
      { radius: 0.48, tiltX: 0.95, tiltZ: -0.52, speed: 0.42, segments: 16, dash: false, weight: 1.6 },
      { radius: 0.27, tiltX: 0.15, tiltZ: 0.15, speed: -0.55, segments: 12, dash: true, weight: 2.0 }
    ];

    // Floating ambient data motes
    this.sparks = Array.from({ length: 95 }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 0.25 + Math.random() * 1.15,
      yOffset: (Math.random() - 0.5) * 1.3,
      speed: (0.1 + Math.random() * 0.4) * (Math.random() > 0.5 ? 1 : -1),
      size: 0.7 + Math.random() * 1.8,
      alpha: 0.25 + Math.random() * 0.7
    }));
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect() || {
      width: window.innerWidth,
      height: window.innerHeight
    };
    this.width = Math.max(320, rect.width);
    this.height = Math.max(320, rect.height);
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

  _project(x, y, z, scale, cx, cy) {
    const fov = 2.8;
    const depth = fov / (fov + z);
    return {
      x: cx + x * scale * depth,
      y: cy + y * scale * depth,
      depth,
      z
    };
  }

  _rotate3D(x, y, z, rx, ry, rz = 0) {
    // Rotate Y
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);
    let nx = x * cosY - z * sinY;
    let nz = x * sinY + z * cosY;
    let ny = y;

    // Rotate X
    const cosX = Math.cos(rx);
    const sinX = Math.sin(rx);
    const ny2 = ny * cosX - nz * sinX;
    const nz2 = ny * sinX + nz * cosX;

    // Rotate Z
    if (rz !== 0) {
      const cosZ = Math.cos(rz);
      const sinZ = Math.sin(rz);
      const nx3 = nx * cosZ - ny2 * sinZ;
      const ny3 = nx * sinZ + ny2 * cosZ;
      return { x: nx3, y: ny3, z: nz2 };
    }
    return { x: nx, y: ny2, z: nz2 };
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.47;

    // Smooth audio envelope + synthetic state pulse
    let targetAudio = this.audioLevel;
    if (this.state === 'speaking' && targetAudio < 0.08) {
      targetAudio = 0.25 + 0.22 * Math.sin(this.time * 9.5) * Math.cos(this.time * 4.3) + 0.12 * Math.sin(this.time * 16);
    } else if (this.state === 'listening' && targetAudio < 0.05) {
      targetAudio = 0.14 + 0.08 * Math.sin(this.time * 4.2);
    } else if (this.state === 'processing') {
      targetAudio = 0.22 + 0.14 * Math.sin(this.time * 11);
    }
    this.smoothAudio += (targetAudio - this.smoothAudio) * 0.18;

    const speedMult =
      this.state === 'processing' ? 2.1 :
      this.state === 'speaking' ? 1.45 + this.smoothAudio * 0.9 :
      this.state === 'listening' ? 1.25 : 0.72;

    this.time += dt * speedMult;

    const baseScale = Math.min(w, h) * 0.34 * (1 + this.smoothAudio * 0.12);

    // Clear with deep warm obsidian backdrop
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050301';
    ctx.fillRect(0, 0, w, h);

    // Ambient golden radial nebula glow
    const bgGlow = ctx.createRadialGradient(cx, cy, baseScale * 0.04, cx, cy, baseScale * 1.65);
    bgGlow.addColorStop(0, `rgba(255, 195, 70, ${0.28 + this.smoothAudio * 0.18})`);
    bgGlow.addColorStop(0.28, `rgba(235, 125, 10, ${0.18 + this.smoothAudio * 0.1})`);
    bgGlow.addColorStop(0.62, 'rgba(110, 48, 0, 0.07)');
    bgGlow.addColorStop(1, 'rgba(5, 3, 1, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';

    const rotY = this.time * 0.36;
    const rotX = Math.sin(this.time * 0.23) * 0.26;

    // 1. Volumetric radial energy spokes (signature golden rays)
    for (let i = 0; i < this.spokes.length; i++) {
      const s = this.spokes[i];
      const vx = Math.cos(s.yaw) * Math.cos(s.pitch) * s.len;
      const vy = Math.sin(s.pitch) * s.len;
      const vz = Math.sin(s.yaw) * Math.cos(s.pitch) * s.len;
      const r = this._rotate3D(vx, vy, vz, rotX, rotY * 0.7);
      const pEnd = this._project(r.x, r.y, r.z, baseScale, cx, cy);
      const pStart = this._project(r.x * 0.08, r.y * 0.08, r.z * 0.08, baseScale, cx, cy);

      const rayGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      const intensity = 0.28 + this.smoothAudio * 0.25 + 0.08 * Math.sin(this.time * 3 + i);
      rayGrad.addColorStop(0, `rgba(255, 240, 175, ${intensity})`);
      rayGrad.addColorStop(0.45, `rgba(255, 168, 25, ${intensity * 0.55})`);
      rayGrad.addColorStop(1, 'rgba(255, 120, 0, 0)');

      ctx.strokeStyle = rayGrad;
      ctx.lineWidth = s.width * (1 + this.smoothAudio * 0.6);
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
    }

    // 2. Project 3D neural nodes
    const projected = this.nodes.map((node, idx) => {
      const breath = 1 + Math.sin(this.time * 2.1 + node.phase) * 0.035 + this.smoothAudio * (node.shell === 2 ? 0.14 : 0.08);
      const r = this._rotate3D(
        node.x * breath,
        node.y * breath,
        node.z * breath,
        rotX + node.shell * 0.08,
        rotY * (node.shell % 2 === 0 ? 1 : -0.75)
      );
      const p = this._project(r.x, r.y, r.z, baseScale, cx, cy);
      return { ...p, node, idx };
    });

    // 3. Draw golden neural filaments
    ctx.lineWidth = 0.8;
    for (let i = 0; i < this.filaments.length; i++) {
      const f = this.filaments[i];
      const pa = projected[f.a];
      const pb = projected[f.b];
      const avgDepth = (pa.depth + pb.depth) * 0.5;
      const pulse = this.state === 'processing'
        ? 0.5 + 0.5 * Math.sin(this.time * 8 + f.pulseOffset)
        : 0.4 + 0.25 * Math.sin(this.time * 2.2 + f.pulseOffset);
      const alpha = Math.min(0.75, (0.14 + pulse * 0.24 + this.smoothAudio * 0.22) * avgDepth);

      ctx.strokeStyle = `rgba(255, 178, 42, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    // 4. Draw 3D tilted holographic orbital rings with ticks & segments
    for (let rIdx = 0; rIdx < this.rings.length; rIdx++) {
      const ring = this.rings[rIdx];
      const spin = this.time * ring.speed;
      const steps = 72;
      const pulseR = ring.radius * (1 + (rIdx % 2 === 0 ? 1 : -0.5) * this.smoothAudio * 0.09);

      for (let s = 0; s < steps; s++) {
        if (ring.dash && s % 4 === 3) continue;
        const a1 = (s / steps) * Math.PI * 2 + spin;
        const a2 = ((s + 0.85) / steps) * Math.PI * 2 + spin;

        const p1 = this._rotate3D(
          Math.cos(a1) * pulseR,
          Math.sin(a1) * pulseR,
          0,
          ring.tiltX + rotX * 0.5,
          rotY * 0.5,
          ring.tiltZ
        );
        const p2 = this._rotate3D(
          Math.cos(a2) * pulseR,
          Math.sin(a2) * pulseR,
          0,
          ring.tiltX + rotX * 0.5,
          rotY * 0.5,
          ring.tiltZ
        );

        const q1 = this._project(p1.x, p1.y, p1.z, baseScale, cx, cy);
        const q2 = this._project(p2.x, p2.y, p2.z, baseScale, cx, cy);

        const highlight = (s + Math.floor(this.time * 12)) % ring.segments === 0;
        const alpha = highlight
          ? Math.min(0.95, 0.65 + this.smoothAudio * 0.3)
          : Math.min(0.65, (0.22 + this.smoothAudio * 0.22) * q1.depth);

        ctx.strokeStyle = highlight
          ? `rgba(255, 244, 195, ${alpha})`
          : `rgba(255, 170, 28, ${alpha})`;
        ctx.lineWidth = (highlight ? ring.weight * 1.7 : ring.weight) * q1.depth;
        ctx.beginPath();
        ctx.moveTo(q1.x, q1.y);
        ctx.lineTo(q2.x, q2.y);
        ctx.stroke();

        // Holographic tick spikes on outer rings
        if (rIdx < 2 && s % 6 === 0) {
          const pOut = this._rotate3D(
            Math.cos(a1) * (pulseR + 0.055),
            Math.sin(a1) * (pulseR + 0.055),
            0,
            ring.tiltX + rotX * 0.5,
            rotY * 0.5,
            ring.tiltZ
          );
          const qOut = this._project(pOut.x, pOut.y, pOut.z, baseScale, cx, cy);
          ctx.strokeStyle = `rgba(255, 215, 110, ${alpha * 0.8})`;
          ctx.lineWidth = 1.2 * q1.depth;
          ctx.beginPath();
          ctx.moveTo(q1.x, q1.y);
          ctx.lineTo(qOut.x, qOut.y);
          ctx.stroke();
        }
      }
    }

    // 5. Draw neural synapse nodes (sorted back-to-front subtly)
    for (let i = 0; i < projected.length; i++) {
      const p = projected[i];
      const glowRadius = p.node.size * p.depth * (p.node.bright ? 3.2 : 2.1) * (1 + this.smoothAudio * 0.35);
      const alpha = Math.min(0.95, (0.38 + this.smoothAudio * 0.35) * p.depth);

      const nodeGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowRadius * 2.2);
      nodeGrad.addColorStop(0, p.node.bright ? `rgba(255, 248, 210, ${alpha})` : `rgba(255, 196, 68, ${alpha})`);
      nodeGrad.addColorStop(0.4, `rgba(255, 145, 12, ${alpha * 0.45})`);
      nodeGrad.addColorStop(1, 'rgba(255, 110, 0, 0)');

      ctx.fillStyle = nodeGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowRadius * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Floating outer golden sparks / data debris
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      const ang = sp.angle + this.time * sp.speed;
      const sx = Math.cos(ang) * sp.radius;
      const sz = Math.sin(ang) * sp.radius;
      const r = this._rotate3D(sx, sp.yOffset, sz, rotX * 0.4, 0);
      const p = this._project(r.x, r.y, r.z, baseScale, cx, cy);
      ctx.fillStyle = `rgba(255, 200, 80, ${sp.alpha * p.depth * (0.6 + this.smoothAudio * 0.5)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, sp.size * p.depth, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Central Iconic Golden Aperture / Neural Eye (from Image 1)
    const coreR = baseScale * (0.14 + this.smoothAudio * 0.045);
    const coreBloom = ctx.createRadialGradient(cx, cy, coreR * 0.2, cx, cy, coreR * 3.1);
    coreBloom.addColorStop(0, 'rgba(255, 245, 195, 0.92)');
    coreBloom.addColorStop(0.28, 'rgba(255, 180, 35, 0.65)');
    coreBloom.addColorStop(0.65, 'rgba(255, 120, 0, 0.16)');
    coreBloom.addColorStop(1, 'rgba(255, 90, 0, 0)');
    ctx.fillStyle = coreBloom;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark eye core ring like Image 1's luminous golden pupil ring
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(20, 10, 2, 0.78)';
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255, 232, 150, 0.95)';
    ctx.lineWidth = 2.6 + this.smoothAudio * 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 0.76, 0, Math.PI * 2);
    ctx.stroke();

    // Segmented inner iris arcs
    ctx.strokeStyle = 'rgba(255, 180, 45, 0.85)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const a0 = this.time * 1.1 + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.18, a0, a0 + 0.62);
      ctx.stroke();
    }

    // Audio waveform halo ring around center when listening or speaking
    if (this.state === 'listening' || this.state === 'speaking' || this.smoothAudio > 0.06) {
      const wavePoints = 64;
      const waveR = baseScale * 0.34;
      ctx.strokeStyle = `rgba(255, 224, 130, ${0.35 + this.smoothAudio * 0.5})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i <= wavePoints; i++) {
        const a = (i / wavePoints) * Math.PI * 2;
        const ripple = Math.sin(a * 8 + this.time * 9) * Math.cos(a * 3 - this.time * 5);
        const r = waveR + ripple * baseScale * (0.015 + this.smoothAudio * 0.08);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
}
