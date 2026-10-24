import * as THREE from "three";

/* Zin Ops — visual layer.
   Everything here is painted at runtime on a 2D canvas: concrete, rust, timber, sand,
   rivets, hazard stripes, skies. No image files, no downloads, no licences to respect —
   open the game and the whole texture library is generated in your browser in a few ms. */

export type Surface = { map: THREE.Texture; bump: THREE.Texture };

const cache = new Map<string, Surface>();

type Painter = (ctx: CanvasRenderingContext2D, size: number, bump: CanvasRenderingContext2D) => void;

function hexToRgb(hex: string) {
  const value = hex.replace("#", "");
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

export function shade(hex: string, amount: number) {
  const { r, g, b } = hexToRgb(hex);
  const mix = (channel: number) => Math.round(Math.min(255, Math.max(0, channel + amount * 255)));
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

function noise(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number, spread: number) {
  for (let index = 0; index < count; index++) {
    const value = 128 + (Math.random() - 0.5) * spread;
    ctx.fillStyle = `rgba(${value},${value},${value},${alpha})`;
    const radius = 1 + Math.random() * 2;
    ctx.fillRect(Math.random() * size, Math.random() * size, radius, radius);
  }
}

function stains(ctx: CanvasRenderingContext2D, size: number, color: string, count: number) {
  for (let index = 0; index < count; index++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = size * (0.04 + Math.random() * 0.16);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function makeSurface(key: string, paint: Painter, repeat: [number, number] = [1, 1]): Surface {
  const cached = cache.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const bump = bumpCanvas.getContext("2d")!;
  bump.fillStyle = "#808080";
  bump.fillRect(0, 0, size, size);
  paint(ctx, size, bump);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
  bumpTexture.wrapS = bumpTexture.wrapT = THREE.RepeatWrapping;
  bumpTexture.repeat.set(repeat[0], repeat[1]);

  const surface = { map, bump: bumpTexture };
  cache.set(key, surface);
  return surface;
}

/* ── concrete ──────────────────────────────────────────────────────────── */
export function concrete(base: string, repeat: [number, number] = [4, 4]): Surface {
  return makeSurface(`concrete:${base}:${repeat.join()}`, (ctx, size, bump) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 5200, 0.16, 90);
    stains(ctx, size, "rgba(0,0,0,0.18)", 8);
    stains(ctx, size, "rgba(255,255,255,0.06)", 5);
    /* form-work seams */
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 2;
    for (const at of [size * 0.33, size * 0.66]) {
      ctx.beginPath();
      ctx.moveTo(0, at);
      ctx.lineTo(size, at);
      ctx.stroke();
      bump.strokeStyle = "#5a5a5a";
      bump.lineWidth = 3;
      bump.beginPath();
      bump.moveTo(0, at);
      bump.lineTo(size, at);
      bump.stroke();
    }
    /* pour holes */
    for (let index = 0; index < 6; index++) {
      const x = size * (0.1 + Math.random() * 0.8);
      const y = size * (0.1 + Math.random() * 0.8);
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      bump.fillStyle = "#303030";
      bump.beginPath();
      bump.arc(x, y, 3, 0, Math.PI * 2);
      bump.fill();
    }
    /* hairline cracks */
    ctx.strokeStyle = "rgba(20,20,20,0.35)";
    ctx.lineWidth = 1;
    for (let index = 0; index < 5; index++) {
      let x = Math.random() * size;
      let y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let step = 0; step < 6; step++) {
        x += (Math.random() - 0.5) * 46;
        y += (Math.random() - 0.5) * 46;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, repeat);
}

/* ── painted steel / shipping containers ───────────────────────────────── */
export function steel(base: string, ribbed = true): Surface {
  return makeSurface(`steel:${base}:${ribbed}`, (ctx, size, bump) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 3200, 0.13, 70);
    /* vertical corrugation */
    if (ribbed) {
      const step = size / 16;
      for (let index = 0; index < 16; index++) {
        const x = index * step;
        const gradient = ctx.createLinearGradient(x, 0, x + step, 0);
        gradient.addColorStop(0, "rgba(0,0,0,0.3)");
        gradient.addColorStop(0.45, "rgba(255,255,255,0.12)");
        gradient.addColorStop(1, "rgba(0,0,0,0.26)");
        ctx.fillStyle = gradient;
        ctx.fillRect(x, 0, step, size);
        const bumpGradient = bump.createLinearGradient(x, 0, x + step, 0);
        bumpGradient.addColorStop(0, "#6a6a6a");
        bumpGradient.addColorStop(0.45, "#a8a8a8");
        bumpGradient.addColorStop(1, "#6a6a6a");
        bump.fillStyle = bumpGradient;
        bump.fillRect(x, 0, step, size);
      }
    }
    /* horizontal frame rails */
    for (const y of [size * 0.04, size * 0.96]) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, y - 5, size, 10);
      bump.fillStyle = "#565656";
      bump.fillRect(0, y - 6, size, 12);
    }
    /* rust runs */
    stains(ctx, size, "rgba(120,52,20,0.4)", 6);
    ctx.strokeStyle = "rgba(130,58,24,0.5)";
    for (let index = 0; index < 12; index++) {
      const x = Math.random() * size;
      ctx.lineWidth = 1 + Math.random() * 3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (Math.random() - 0.5) * 12, size * (0.2 + Math.random() * 0.6));
      ctx.stroke();
    }
  }, [3, 2]);
}

/* ── timber crates ─────────────────────────────────────────────────────── */
export function timber(base: string): Surface {
  return makeSurface(`timber:${base}`, (ctx, size, bump) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    const planks = 5;
    const height = size / planks;
    for (let index = 0; index < planks; index++) {
      const y = index * height;
      ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
      ctx.fillRect(0, y, size, height);
      /* grain */
      for (let line = 0; line < 22; line++) {
        ctx.strokeStyle = `rgba(60,38,18,${0.05 + Math.random() * 0.12})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const gy = y + Math.random() * height;
        ctx.moveTo(0, gy);
        for (let x = 0; x <= size; x += 32) ctx.lineTo(x, gy + Math.sin(x * 0.07 + index) * 1.8);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, y, size, 2);
      bump.fillStyle = "#4e4e4e";
      bump.fillRect(0, y, size, 3);
    }
    /* steel banding */
    for (const at of [size * 0.08, size * 0.5, size * 0.92]) {
      ctx.fillStyle = "rgba(48,52,58,0.92)";
      ctx.fillRect(0, at, size, 9);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(0, at + 1, size, 2);
      bump.fillStyle = "#c0c0c0";
      bump.fillRect(0, at, size, 10);
    }
    stains(ctx, size, "rgba(0,0,0,0.2)", 5);
  }, [1, 1]);
}

/* ── sand / gravel ground ──────────────────────────────────────────────── */
export function ground(base: string, dark: string): Surface {
  return makeSurface(`ground:${base}:${dark}`, (ctx, size, bump) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let index = 0; index < 4200; index++) {
      const value = Math.random();
      ctx.fillStyle = value > 0.55 ? `rgba(255,255,255,${value * 0.06})` : `rgba(0,0,0,${value * 0.12})`;
      const radius = 1 + Math.random() * 2.2;
      ctx.fillRect(Math.random() * size, Math.random() * size, radius, radius);
    }
    stains(ctx, size, dark, 10);
    /* tyre tracks / scuffs */
    ctx.strokeStyle = "rgba(0,0,0,0.13)";
    ctx.lineWidth = 6;
    for (let index = 0; index < 3; index++) {
      const startY = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(0, startY);
      ctx.bezierCurveTo(size * 0.3, startY + 20, size * 0.6, startY - 24, size, startY + 8);
      ctx.stroke();
    }
    /* paving joints */
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
    /* grain that reads under raking light */
    for (let index = 0; index < 2600; index++) {
      const value = 110 + Math.random() * 60;
      bump.fillStyle = `rgb(${value},${value},${value})`;
      bump.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
  }, [10, 10]);
}

/* ── hazard stripes (accent detail) ────────────────────────────────────── */
export function hazard(accent: string): Surface {
  return makeSurface(`hazard:${accent}`, (ctx, size, bump) => {
    bump.fillStyle = "#9a9a9a";
    bump.fillRect(0, 0, size, size);
    ctx.fillStyle = "#1b1e22";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = accent;
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-Math.PI / 4);
    for (let x = -size; x < size; x += 44) ctx.fillRect(x, -size, 22, size * 2);
    ctx.restore();
    noise(ctx, size, 1200, 0.14, 60);
  }, [4, 1]);
}

/* ── canvas wall panel for the depot ───────────────────────────────────── */
export function panel(base: string): Surface {
  return makeSurface(`panel:${base}`, (ctx, size, bump) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 2400, 0.1, 60);
    const step = size / 4;
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x * step + 2, y * step + 2, step - 4, step - 4);
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        ctx.fillRect(x * step + 3, y * step + 3, step - 6, 2);
        bump.strokeStyle = "#585858";
        bump.lineWidth = 3;
        bump.strokeRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
    /* rivets */
    for (let index = 0; index < 60; index++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [3, 3]);
}

/* ── sky dome gradient, with stars for night maps ──────────────────────── */
export function sky(top: string, bottom: string, glow?: string, stars = false): THREE.Texture {
  const key = `sky:${top}:${bottom}:${glow ?? "-"}:${stars}`;
  const hit = cache.get(key);
  if (hit) return hit.map;

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.62, bottom);
  gradient.addColorStop(1, glow ?? bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  if (stars) {
    for (let index = 0; index < 900; index++) {
      const y = Math.pow(Math.random(), 1.4) * height * 0.6;
      const brightness = 0.2 + Math.random() * 0.8;
      ctx.fillStyle = `rgba(255,255,255,${brightness * (1 - y / (height * 0.75))})`;
      const dot = Math.random() > 0.9 ? 2 : 1;
      ctx.fillRect(Math.random() * width, y, dot, dot);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, { map: texture, bump: texture });
  return texture;
}

/* soft radial sprite, used for lamp glows and muzzle bloom */
export function glowSprite(color: string, inner = 0.1): THREE.Texture {
  const key = `glow:${color}:${inner}`;
  const hit = cache.get(key);
  if (hit) return hit.map;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, color);
  gradient.addColorStop(inner + 0.18, color);
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, { map: texture, bump: texture });
  return texture;
}
