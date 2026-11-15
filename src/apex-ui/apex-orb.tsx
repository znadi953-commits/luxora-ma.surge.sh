"use client";

import { useEffect, useRef } from "react";

/* Zin's face, the orb.
 *
 * It is one idea taken from a desktop assistant's own window and rebuilt here in code: a sphere of
 * light on black that is ALIVE while the assistant is — tight and still when it waits, pulled in
 * when it listens, spinning faster and lit at one edge when it thinks, opening and rippling when it
 * speaks. Nothing is downloaded: no GIF, no sprite, no three.js. Every ring, band, particle and
 * ripple is drawn with the canvas here, so it weighs nothing, scales to any screen, and can react to
 * the real audio level of the microphone or of the voice coming back.
 *
 * The light is additive — the same way real light adds — which is what makes overlapping bands glow
 * white at the crossing instead of going grey like two shapes stacked in a paint program.
 */

type State = "idle" | "listening" | "thinking" | "speaking";

type Particle = { angle: number; radius: number; speed: number; size: number; bright: number };
type Ripple = { born: number; strength: number };

const TAU = Math.PI * 2;

function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

/** The particles never leave the sphere: they orbit it, at their own radius and their own speed. */
function buildParticles(count: number): Particle[] {
  const random = seeded(20261028);
  return Array.from({ length: count }, () => ({
    angle: random() * TAU,
    radius: 0.52 + random() * 0.72,
    speed: (0.12 + random() * 0.5) * (random() > 0.2 ? 1 : -1),
    size: 0.6 + random() * 1.7,
    bright: 0.25 + random() * 0.75,
  }));
}

export function ApexOrb({
  state,
  getLevel,
  label,
}: {
  state: State;
  /** 0…1, read every frame: the microphone while listening, the voice while speaking, else 0 */
  getLevel?: () => number;
  label?: string;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<State>(state);
  stateRef.current = state;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext("2d");
    if (!context) return;

    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const particles = buildParticles(78);
    const ripples: Ripple[] = [];
    let frame = 0;
    let painted = 0;
    let width = 0;
    let height = 0;
    let lastPeak = 0;
    let smooth = 0;

    const fit = () => {
      const box = element.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(box.width));
      height = Math.max(1, Math.round(box.height));
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(element);

    const draw = (time: number) => {
      const mode = stateRef.current;
      const box = Math.min(width, height);
      const cx = width / 2;
      const cy = height / 2;
      const base = box * 0.29;
      const level = Math.max(0, Math.min(1, getLevel?.() ?? 0));

      /* the level is smoothed on the way in: a microphone jumps, light does not */
      smooth += (level - smooth) * (level > smooth ? 0.35 : 0.08);

      const breath = Math.sin(time / 1500) * 0.012 + Math.sin(time / 610) * 0.006;
      const lift = mode === "speaking" ? 0.1 + smooth * 0.16 : mode === "listening" ? 0.06 + smooth * 0.1 : breath;
      const radius = base * (1 + lift);

      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";

      /* ── 1. the glow the sphere sits in ── */
      const glow = context.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 2.35);
      const glowAlpha = 0.1 + smooth * 0.2 + (mode === "thinking" ? 0.06 : 0);
      glow.addColorStop(0, `rgba(120, 215, 255, ${0.28 + smooth * 0.2})`);
      glow.addColorStop(0.45, `rgba(35, 120, 255, ${glowAlpha + 0.06})`);
      glow.addColorStop(1, "rgba(4, 12, 40, 0)");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(cx, cy, radius * 2.35, 0, TAU);
      context.fill();

      /* ── 2. the shell: a torus seen almost edge-on, so it reads as a sphere and not a ring ── */
      context.save();
      context.translate(cx, cy);
      context.scale(1, 0.92 + Math.sin(time / 2400) * 0.03);
      for (let pass = 0; pass < 3; pass += 1) {
        const spread = [1, 0.965, 0.93][pass];
        const alpha = [0.85, 0.4, 0.22][pass];
        context.beginPath();
        context.arc(0, 0, radius * spread, 0, TAU);
        context.strokeStyle = `rgba(${185 + pass * 20}, ${250 - pass * 18}, 255, ${alpha * (0.8 + smooth * 0.2)})`;
        context.lineWidth = (2.3 - pass * 0.55) * (1 + smooth * 0.6);
        context.shadowColor = "rgba(120, 215, 255, 1)";
        context.shadowBlur = (26 - pass * 5) * (1 + smooth * 1.2);
        context.stroke();
      }
      context.restore();

      /* ── 2b. the rim: the light collects at the edge of the sphere, which is what makes a ball of
         light read as a ball and not as a soft blob ── */
      const rim = context.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius * 1.12);
      rim.addColorStop(0, "rgba(40, 140, 255, 0)");
      rim.addColorStop(0.62, `rgba(90, 210, 255, ${0.16 + smooth * 0.16})`);
      rim.addColorStop(0.88, `rgba(175, 245, 255, ${0.5 + smooth * 0.3})`);
      rim.addColorStop(1, "rgba(60, 150, 255, 0)");
      context.fillStyle = rim;
      context.beginPath();
      context.arc(cx, cy, radius * 1.12, 0, TAU);
      context.fill();

      /* a specular streak at the top-left, as if one lamp lit the sphere */
      context.save();
      context.translate(cx, cy);
      context.rotate(-0.72);
      const streak = context.createLinearGradient(-radius, 0, radius, 0);
      streak.addColorStop(0, "rgba(220, 250, 255, 0)");
      streak.addColorStop(0.5, `rgba(235, 253, 255, ${0.3 + smooth * 0.25})`);
      streak.addColorStop(1, "rgba(220, 250, 255, 0)");
      context.beginPath();
      context.ellipse(0, 0, radius * 0.88, radius * 0.7, 0, Math.PI * 1.12, Math.PI * 1.52);
      context.strokeStyle = streak;
      context.lineWidth = 3.4;
      context.shadowColor = "rgba(210, 250, 255, 0.9)";
      context.shadowBlur = 16;
      context.stroke();
      context.restore();

      /* ── 3. the bands: four arcs at different tilts, turning at different speeds ── */
      const thinking = mode === "thinking";
      const spin = thinking ? 2.6 : 1;
      const bands = [
        { tilt: -0.42, turn: time / 3400, from: 0.08, to: 1.9, width: 7, hue: 196 },
        { tilt: 0.55, turn: -time / 4600, from: 2.4, to: 4.6, width: 5, hue: 210 },
        { tilt: 1.32, turn: time / 6100, from: 0.4, to: 3.0, width: 4, hue: 186 },
        { tilt: -1.05, turn: -time / 3200, from: 3.4, to: 5.5, width: 3, hue: 220 },
      ];
      for (const band of bands) {
        context.save();
        context.translate(cx, cy);
        context.rotate(band.tilt);
        context.beginPath();
        const from = band.from + band.turn * spin;
        const to = band.to + band.turn * spin;
        context.ellipse(0, 0, radius * 0.99, radius * (0.54 + Math.sin(time / 2100 + band.tilt) * 0.12), 0, from, to);
        const paint = context.createLinearGradient(-radius, 0, radius, 0);
        paint.addColorStop(0, `hsla(${band.hue}, 100%, 62%, 0)`);
        paint.addColorStop(0.45, `hsla(${band.hue}, 100%, 78%, ${0.45 + smooth * 0.3})`);
        paint.addColorStop(1, `hsla(${band.hue - 20}, 100%, 78%, 0)`);
        context.strokeStyle = paint;
        context.lineWidth = band.width * (1.1 + smooth * 0.4);
        context.shadowColor = `hsla(${band.hue}, 100%, 70%, 0.95)`;
        context.shadowBlur = 20 + smooth * 26;
        context.stroke();
        context.restore();
      }

      /* ── 4. the inside: light gathering to a bright centre ── */
      const core = context.createRadialGradient(cx - radius * 0.12, cy - radius * 0.16, radius * 0.04, cx, cy, radius * 0.92);
      core.addColorStop(0, `rgba(235, 252, 255, ${0.3 + smooth * 0.4})`);
      core.addColorStop(0.14, `rgba(170, 235, 255, ${0.16 + smooth * 0.26})`);
      core.addColorStop(0.46, "rgba(35, 110, 235, 0.12)");
      core.addColorStop(0.8, "rgba(10, 40, 120, 0.1)");
      core.addColorStop(1, "rgba(2, 8, 26, 0)");
      context.fillStyle = core;
      context.beginPath();
      context.arc(cx, cy, radius * 0.94, 0, TAU);
      context.fill();

      /* a slow interior wave, as if the light were liquid and something moved under it */
      if (!calm) {
        context.save();
        context.beginPath();
        context.arc(cx, cy, radius * 0.9, 0, TAU);
        context.clip();
        for (let wave = 0; wave < 3; wave += 1) {
          const phase = time / (1500 + wave * 700) + wave * 2.1;
          context.beginPath();
          for (let step = 0; step <= 40; step += 1) {
            const x = cx - radius + (step / 40) * radius * 2;
            const y = cy + Math.sin(step / 6 + phase) * radius * (0.16 + wave * 0.1) + (wave - 1) * radius * 0.22;
            if (step === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
          context.strokeStyle = `rgba(140, 225, 255, ${0.1 + wave * 0.03})`;
          context.lineWidth = 1.4;
          context.stroke();
        }
        context.restore();
      }

      /* ── 5. a sweep of light while it thinks: the machine visibly working ── */
      if (thinking) {
        const angle = (time / 700) % TAU;
        const sweep = context.createLinearGradient(cx, cy, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
        sweep.addColorStop(0, "rgba(160, 240, 255, 0)");
        sweep.addColorStop(1, "rgba(220, 255, 255, 0.55)");
        context.strokeStyle = sweep;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(cx, cy, radius * 1.06, angle - 0.5, angle);
        context.stroke();
      }

      /* ── 6. the particles, pulled in when it listens ── */
      const pull = mode === "listening" ? 0.9 - smooth * 0.16 : 1;
      for (const particle of particles) {
        if (!calm) particle.angle += (particle.speed * (thinking ? 2.2 : 1)) / 240;
        const orbit = particle.radius * radius * pull;
        const x = cx + Math.cos(particle.angle) * orbit;
        const y = cy + Math.sin(particle.angle) * orbit * 0.86;
        const bright = particle.bright * (0.35 + smooth * 0.65) * (thinking ? 1.25 : 1);
        context.fillStyle = `rgba(205, 250, 255, ${Math.min(1, bright * 1.25)})`;
        context.beginPath();
        context.arc(x, y, particle.size, 0, TAU);
        context.fill();
      }

      /* ── 7. ripples: one leaves the sphere every time the voice rises ── */
      if (mode === "speaking" && !calm) {
        if (time - lastPeak > 260 && smooth > 0.22 && (level > smooth || Math.random() < 0.06)) {
          lastPeak = time;
          ripples.push({ born: time, strength: 0.35 + smooth * 0.65 });
        }
        for (let index = ripples.length - 1; index >= 0; index -= 1) {
          const ripple = ripples[index];
          const age = (time - ripple.born) / 1500;
          if (age >= 1) {
            ripples.splice(index, 1);
            continue;
          }
          context.strokeStyle = `rgba(150, 230, 255, ${(1 - age) * 0.35 * ripple.strength})`;
          context.lineWidth = 1.6 * (1 - age) + 0.3;
          context.beginPath();
          context.arc(cx, cy, radius * (1 + age * 0.85), 0, TAU);
          context.stroke();
        }
      } else if (ripples.length) {
        ripples.length = 0;
      }

      context.globalCompositeOperation = "source-over";
      painted += 1;
    };

    const loop = (time: number) => {
      draw(time);
      frame = window.requestAnimationFrame(loop);
    };

    if (calm) {
      draw(1200);
    } else {
      frame = window.requestAnimationFrame(loop);
    }

    const onVisibility = () => {
      if (calm) return;
      window.cancelAnimationFrame(frame);
      if (!document.hidden) frame = window.requestAnimationFrame(loop);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [getLevel]);

  return <canvas ref={canvas} className="apex-orb" data-state={state} role="img" aria-label={label ?? `Zin face — ${state}`} />;
}
