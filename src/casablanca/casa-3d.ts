/* BNI CASA 3D — moteur Three.js pour la ville de Casablanca.
   Vraie scène 3D : mer avec vagues, île, bâtiments procéduraux (textures générées,
   zéro asset externe), soleil/lune qui bougent, ظلال حقيقية, أضواء المدينة فالليل. */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type CasaCell3D = { t: "water" | "sand" | "grass"; b: string | null; v: number };
export type CasaGrid3D = CasaCell3D[][];

const CELL = 2;
const GRID_W = 26;
const GRID_H = 18;
const HALF_W = (GRID_W * CELL) / 2;
const HALF_H = (GRID_H * CELL) / 2;

export function cellToWorld(i: number, j: number): { x: number; z: number } {
  return { x: i * CELL - HALF_W + CELL / 2, z: j * CELL - HALF_H + CELL / 2 };
}
export function worldToCell(x: number, z: number): { i: number; j: number } {
  return { i: Math.floor((x + HALF_W) / CELL), j: Math.floor((z + HALF_H) / CELL) };
}

/* ============ textures procédurales (canvas) ============ */

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return { c, ctx: c.getContext("2d")! };
}
const texCache = new Map<string, THREE.CanvasTexture>();
function colorTex<T extends THREE.Texture>(t: T): T { t.colorSpace = THREE.SRGBColorSpace; return t; }

function noiseOn(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, dark: boolean) {
  for (let i = 0; i < n; i += 1) {
    const v = Math.floor(Math.random() * 60);
    ctx.fillStyle = dark ? `rgba(0,0,0,${alpha})` : `rgba(${200 + v},${200 + v},${200 + v},${alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}

export function grassTexture(): THREE.CanvasTexture {
  const hit = texCache.get("grass");
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#356f46";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i += 1) {
    ctx.fillStyle = ["#2c5f3d", "#3d7a4f", "#274f33", "#478055"][i % 4];
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 18, 5 + Math.random() * 12, Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  noiseOn(ctx, 256, 256, 500, 0.16, true);
  noiseOn(ctx, 256, 256, 300, 0.1, false);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set("grass", t);
  return t;
}

export function sandTexture(): THREE.CanvasTexture {
  const hit = texCache.get("sand");
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, "#eee0ae");
  g.addColorStop(0.5, "#e2d09b");
  g.addColorStop(1, "#c9b57e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  noiseOn(ctx, 256, 256, 700, 0.12, true);
  noiseOn(ctx, 256, 256, 400, 0.14, false);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set("sand", t);
  return t;
}

export function asphaltTexture(): THREE.CanvasTexture {
  const hit = texCache.get("asphalt");
  if (hit) return hit;
  const { c, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = "#3a4150";
  ctx.fillRect(0, 0, 128, 128);
  noiseOn(ctx, 128, 128, 420, 0.22, true);
  noiseOn(ctx, 128, 128, 180, 0.12, false);
  /* رصيف الحافة فالجهتين */
  ctx.fillStyle = "rgba(203,213,225,0.85)";
  ctx.fillRect(0, 0, 128, 5);
  ctx.fillRect(0, 123, 128, 5);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set("asphalt", t);
  return t;
}

export function dashTexture(): THREE.CanvasTexture {
  const hit = texCache.get("dash");
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 16);
  ctx.clearRect(0, 0, 256, 16);
  ctx.fillStyle = "#eef2f7";
  for (let x = 0; x < 256; x += 42) ctx.fillRect(x, 5.5, 24, 5);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set("dash", t);
  return t;
}

/* façade de مộng : murs + شبابيك؛ وكتدير emissiveMap للنوافذ المضيئة فالليل */
export function facadeTexture(base: string, opts: { rows?: number; cols?: number; dark?: boolean } = {}): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const key = `facade:${base}:${opts.rows ?? 0}:${opts.cols ?? 0}:${opts.dark ? 1 : 0}`;
  const rows = opts.rows ?? 3;
  const cols = opts.cols ?? 3;
  const { c, ctx } = makeCanvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, base);
  const darkened = shadeHex(base, -28);
  g.addColorStop(1, darkened);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  noiseOn(ctx, 256, 256, 260, 0.1, true);
  /* بلاطات الطوابق */
  for (let r = 1; r < rows; r += 1) {
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(0, (r * 256) / rows + 30, 256, 2);
  }
  const e = makeCanvas(256, 256);
  e.ctx.fillStyle = "#000000";
  e.ctx.fillRect(0, 0, 256, 256);
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  const rand = mulberryLocal(base.length * 131 + rows * 17 + cols * 7);
  for (let r = 0; r < rows; r += 1) {
    for (let col = 0; col < cols; col += 1) {
      const wx = col * cellW + cellW * 0.24;
      const wy = r * cellH + cellH * 0.3;
      const ww = cellW * 0.52;
      const wh = cellH * 0.44;
      /* الإطار */
      ctx.fillStyle = "#ece5d3";
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      /* الزجاج */
      const gg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      gg.addColorStop(0, "#8fb4cd");
      gg.addColorStop(0.5, "#4a6d8a");
      gg.addColorStop(1, "#22394f");
      ctx.fillStyle = gg;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh);
      ctx.lineTo(wx + ww * 0.45, wy);
      ctx.lineTo(wx + ww * 0.72, wy);
      ctx.lineTo(wx + ww * 0.27, wy + wh);
      ctx.closePath();
      ctx.fill();
      /* هل هي مضيئة؟ */
      if (rand() > 0.42) {
        e.ctx.fillStyle = "#ffd985";
        e.ctx.fillRect(wx, wy, ww, wh);
        e.ctx.fillStyle = "#fff3c4";
        e.ctx.fillRect(wx + ww * 0.2, wy + wh * 0.15, ww * 0.6, wh * 0.7);
      }
    }
  }
  const map = colorTex(new THREE.CanvasTexture(c));
  map.anisotropy = 4;
  const emissive = colorTex(new THREE.CanvasTexture(e.c));
  emissive.anisotropy = 2;
  texCache.set(key, map);
  return { map, emissive };
}

export function glassTowerTexture(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const key = "tower";
  const hitM = texCache.get(key);
  if (hitM) return { map: hitM, emissive: texCache.get("tower-e")! };
  const { c, ctx } = makeCanvas(256, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#cfe8fb");
  g.addColorStop(0.25, "#7fb8dd");
  g.addColorStop(0.6, "#33618c");
  g.addColorStop(1, "#16283e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  const e = makeCanvas(256, 512);
  e.ctx.fillStyle = "#000";
  e.ctx.fillRect(0, 0, 256, 512);
  const rand = mulberryLocal(97531);
  for (let y = 12; y < 512; y += 14) {
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(0, y, 256, 2);
    for (let x = 8; x < 256; x += 18) {
      if (rand() > 0.62) {
        e.ctx.fillStyle = rand() > 0.3 ? "#cfe9ff" : "#ffd985";
        e.ctx.fillRect(x, y + 4, 10, 7);
      }
    }
  }
  const map = colorTex(new THREE.CanvasTexture(c));
  const emissive = colorTex(new THREE.CanvasTexture(e.c));
  texCache.set(key, map);
  texCache.set("tower-e", emissive);
  return { map, emissive };
}

export function roofTexture(): THREE.CanvasTexture {
  const hit = texCache.get("roof");
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#b0503a";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    for (let x = ((y / 24) % 2) * 16 - 16; x < 256; x += 32) {
      ctx.fillStyle = `rgba(${140 + Math.random() * 60}, ${60 + Math.random() * 30}, ${40 + Math.random() * 20}, 0.9)`;
      ctx.beginPath();
      ctx.arc(x + 16, y + 22, 15, Math.PI, 0);
      ctx.fill();
    }
  }
  noiseOn(ctx, 256, 256, 300, 0.14, true);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set("roof", t);
  return t;
}

export function signTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const key = `sign:${text}:${bg}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 80);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = fg;
  ctx.font = "bold 44px 'Noto Sans Arabic', 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 44);
  const t = colorTex(new THREE.CanvasTexture(c));
  texCache.set(key, t);
  return t;
}

export function glowDotTexture(color: string): THREE.CanvasTexture {
  const key = `glow:${color}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, color);
  g.addColorStop(0.4, color + "88");
  g.addColorStop(1, color + "00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = colorTex(new THREE.CanvasTexture(c));
  texCache.set(key, t);
  return t;
}

export function radialPoolTexture(): THREE.CanvasTexture {
  const key = "pool";
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, "rgba(255, 214, 130, 0.85)");
  g.addColorStop(0.55, "rgba(255, 200, 110, 0.28)");
  g.addColorStop(1, "rgba(255, 200, 110, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = colorTex(new THREE.CanvasTexture(c));
  texCache.set(key, t);
  return t;
}

function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 0xff) + amt, b = (n & 0xff) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function mulberryLocal(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


function seaGradientTexture(): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(16, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#1a4a68");
  g.addColorStop(0.4, "#1e5c82");
  g.addColorStop(0.75, "#25698f");
  g.addColorStop(1, "#2f7aa0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 512);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cliffTexture(): THREE.CanvasTexture {
  const key = "cliff";
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#8a7a5c";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 18) {
    ctx.fillStyle = y % 36 === 0 ? "#7a6b4f" : "#948566";
    ctx.globalAlpha = 0.65;
    ctx.fillRect(0, y, 256, 9 + Math.random() * 5);
  }
  ctx.globalAlpha = 1;
  noiseOn(ctx, 256, 256, 380, 0.22, true);
  noiseOn(ctx, 256, 256, 120, 0.12, false);
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set("cliff", t);
  return t;
}

function cloudTexture(): THREE.CanvasTexture {
  const key = "cloud";
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);
  const blob = (x: number, y: number, r: number, a: number) => {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  blob(70, 78, 34, 0.9); blob(108, 62, 40, 0.95); blob(150, 72, 36, 0.9); blob(190, 82, 28, 0.8); blob(128, 86, 52, 0.75);
  const t = colorTex(new THREE.CanvasTexture(c));
  texCache.set("cloud", t);
  return t;
}

function foamTexture(): THREE.CanvasTexture {
  const key = "foam";
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(128, 32);
  ctx.clearRect(0, 0, 128, 32);
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.55, "rgba(255,255,255,0.85)");
  g.addColorStop(0.82, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 32);
  for (let x = 0; x < 128; x += 1) {
    const wob = Math.sin(x * 0.32) * 3 + Math.sin(x * 0.11) * 2;
    ctx.clearRect(x, wob > 0 ? 0 : -wob, 1, 32);
  }
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = THREE.RepeatWrapping;
  texCache.set("foam", t);
  return t;
}

/* ============ المشهد ============ */

export type CasaSceneOptions = {
  onCellPick: (i: number, j: number) => void;
};

export class CasaScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private mount: HTMLDivElement;
  private opts: CasaSceneOptions;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private sky!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private clouds: THREE.Sprite[] = [];
  private foamPools: THREE.Mesh[] = [];
  private sunSprite: THREE.Sprite;
  private moonSprite: THREE.Sprite;
  private stars: THREE.Points;
  private water: THREE.Mesh;
  private waterGeo: THREE.PlaneGeometry;
  private city = new THREE.Group();
  private landmarks = new THREE.Group();
  private ghost: THREE.Mesh;
  private clock = new THREE.Clock();
  private raf = 0;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private gridSig = "";
  private lampPools: THREE.Mesh[] = [];
  private trams: { mesh: THREE.Group; axis: "x" | "z"; from: THREE.Vector3; to: THREE.Vector3; speed: number; phase: number }[] = [];
  private cars: { mesh: THREE.Group; axis: "x" | "z"; from: THREE.Vector3; to: THREE.Vector3; speed: number; phase: number }[] = [];
  private turbineRotors: THREE.Group[] = [];
  private beacon: THREE.Mesh | null = null;
  private phareBeam: THREE.Mesh | null = null;
  private toolId: string = "road";
  private disposed = false;
  private downPos: { x: number; y: number } | null = null;
  private resizeObs: ResizeObserver;

  constructor(mount: HTMLDivElement, opts: CasaSceneOptions) {
    this.mount = mount;
    this.opts = opts;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(mount.clientWidth, mount.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(new THREE.Color("#a8cade"), 70, 165);
    /* قبة السماء بمتدرج */
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color("#2c6cb0") },
        midColor: { value: new THREE.Color("#8fc0e4") },
        botColor: { value: new THREE.Color("#cfe3ec") },
      },
      vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 midColor; uniform vec3 botColor; varying vec3 vDir;
        void main() {
          float h = normalize(vDir).y;
          vec3 col = h >= 0.0
            ? mix(midColor, topColor, pow(clamp(h * 1.35, 0.0, 1.0), 0.62))
            : mix(midColor, botColor, pow(clamp(-h * 1.6, 0.0, 1.0), 0.55));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(330, 24, 14), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.camera = new THREE.PerspectiveCamera(38, mount.clientWidth / Math.max(1, mount.clientHeight), 0.5, 500);
    this.camera.position.set(10.5, 9.5, 36.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 2.6);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 11;
    this.controls.maxDistance = 78;
    this.controls.maxPolarAngle = 1.38;
    this.controls.minPolarAngle = 0.28;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.screenSpacePanning = false;

    /* الأضواء */
    this.hemi = new THREE.HemisphereLight(new THREE.Color("#cfe5f7"), new THREE.Color("#3d5a3f"), 0.9);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(new THREE.Color("#ffe8c8"), 0.18);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(new THREE.Color("#fff4e0"), 1.3);
    this.sun.position.set(30, 55, -40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 10; sc.far = 160;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.5;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    /* السماء : شمس وقمر و نجوم */
    this.sunSprite = this.makeGlowSprite("#fff3b0", "#fbbf24", 26);
    this.scene.add(this.sunSprite);
    this.moonSprite = this.makeGlowSprite("#f8fafc", "#cbd5e1", 11);
    this.scene.add(this.moonSprite);
    this.stars = this.makeStars();
    this.scene.add(this.stars);
    /* غيوم ناعمة تدور فالسما */
    const cloudTex = cloudTexture();
    const cloudRand = mulberryLocal(9091);
    for (let i = 0; i < 7; i += 1) {
      const mat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.8, depthWrite: false, fog: false });
      const spr = new THREE.Sprite(mat);
      const sc = 30 + cloudRand() * 26;
      spr.scale.set(sc, sc * 0.42, 1);
      spr.position.set((cloudRand() - 0.5) * 260, 5 + cloudRand() * 6.5, -120 - cloudRand() * 60);
      this.clouds.push(spr);
      this.scene.add(spr);
    }

    /* البحر : مستوى متموج flat-shaded */
    this.waterGeo = new THREE.PlaneGeometry(320, 320, 46, 46);
    this.waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhongMaterial({
      map: seaGradientTexture(),
      color: new THREE.Color("#ffffff"),
      specular: new THREE.Color("#bfe4ff"),
      shininess: 85,
      flatShading: true,
    });
    this.water = new THREE.Mesh(this.waterGeo, waterMat);
    this.water.position.y = -0.7;
    this.scene.add(this.water);

    /* الجزيرة : أعمدة instanced (رمل/عشب) */
    this.scene.add(this.buildIsland());

    this.city.position.y = 0;
    this.scene.add(this.city);
    this.buildLandmarks();
    this.scene.add(this.landmarks);

    /* شبح الخانة (hover) */
    const ghostGeo = new THREE.BoxGeometry(CELL * 0.94, 0.3, CELL * 0.94);
    const ghostMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd166"), transparent: true, opacity: 0.55, depthWrite: false });
    this.ghost = new THREE.Mesh(ghostGeo, ghostMat);
    this.ghost.position.y = 0.18;
    this.ghost.visible = false;
    this.scene.add(this.ghost);

    /* الأحداث */
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointerleave", this.onPointerLeave);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(mount);

    this.clock.start();
    this.animate();
  }

  private makeGlowSprite(inner: string, outer: string, scale: number): THREE.Sprite {
    const { c, ctx } = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const mat = new THREE.SpriteMaterial({ map: colorTex(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false, depthTest: false, fog: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    return sprite;
  }

  private makeStars(): THREE.Points {
    const N = 420;
    const pos = new Float32Array(N * 3);
    const rand = mulberryLocal(20261204);
    for (let i = 0; i < N; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42;
      const r = 260;
      pos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      pos[i * 3 + 1] = Math.sin(phi) * r + 4;
      pos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: new THREE.Color("#f8fafc"), size: 1.9, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    return new THREE.Points(geo, mat);
  }

  private coastAt(x: number, y: number): "water" | "sand" | "grass" {
    const d = x * 0.66 + y * 1.0;
    if (d < 11.2) return "water";
    if (d < 13.1) return "sand";
    return "grass";
  }

  private buildIsland(): THREE.Group {
    const g = new THREE.Group();
    const dummy = new THREE.Object3D();
    const cells: { i: number; j: number; t: "sand" | "grass" }[] = [];
    for (let j = 0; j < GRID_H; j += 1) {
      for (let i = 0; i < GRID_W; i += 1) {
        const t = this.coastAt(i, j);
        if (t !== "water") cells.push({ i, j, t });
      }
    }
    /* العمود */
    const colGeo = new THREE.BoxGeometry(CELL, 2.3, CELL);
    colGeo.translate(0, -1.15, 0);
    const cliff = new THREE.MeshStandardMaterial({ map: cliffTexture(), color: 0xffffff, roughness: 1 });
    const bottom = new THREE.MeshStandardMaterial({ color: 0x3a332a, roughness: 1 });
    const grassTop = new THREE.MeshStandardMaterial({ map: grassTexture(), color: 0xffffff, roughness: 1 });
    const sandTop = new THREE.MeshStandardMaterial({ map: sandTexture(), color: 0xffffff, roughness: 1 });
    const grassGrass = [cliff, cliff, grassTop, bottom, cliff, cliff];
    const sandMats = [cliff, cliff, sandTop, bottom, cliff, cliff];
    const grassCells = cells.filter((c) => c.t === "grass");
    const sandCells = cells.filter((c) => c.t === "sand");
    const buildInst = (list: typeof cells, mats: THREE.Material[], topLift: number) => {
      const inst = new THREE.InstancedMesh(colGeo, mats, list.length);
      inst.receiveShadow = true;
      const rand = mulberryLocal(list.length * 13 + 71);
      list.forEach(({ i, j }, idx) => {
        const { x, z } = cellToWorld(i, j);
        dummy.position.set(x, topLift - (1 - rand()) * 0.02, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      g.add(inst);
    };
    buildInst(grassCells, grassGrass, 0);
    buildInst(sandCells, sandMats, -0.06);
    /* رغوة البحر على حد الشاطئ */
    const foamTex = foamTexture();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
    for (const { i, j, t } of cells) {
      if (t !== "sand") continue;
      const { x, z } = cellToWorld(i, j);
      for (const [dx, dz] of dirs) {
        if (this.coastAt(i + dx, j + dz) !== "water") continue;
        const foam = new THREE.Mesh(
          new THREE.PlaneGeometry(dz === 0 ? 0.62 : CELL * 0.98, dz === 0 ? CELL * 0.98 : 0.62),
          new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.6, depthWrite: false, fog: false }),
        );
        foam.rotation.x = -Math.PI / 2;
        foam.rotation.z = dz === 0 ? 0 : Math.PI / 2;
        foam.position.set(x + (dx * CELL) / 2 - dx * 0.06, -0.52, z + (dz * CELL) / 2 - dz * 0.06);
        foam.userData.phase = (i * 7 + j * 13) * 0.9;
        this.foamPools.push(foam);
        g.add(foam);
      }
    }
    return g;
  }

  /* ============ بناء المدينة من grid ============ */

  private gridRef: CasaGrid3D | null = null;
  private emissiveMats: THREE.MeshStandardMaterial[] = [];

  private sigOf(grid: CasaGrid3D): string {
    let s = "";
    for (const row of grid) for (const c of row) s += (c.b ?? ".");
    return s;
  }

  syncGrid(grid: CasaGrid3D | null): void {
    if (!grid) return;
    const sig = this.sigOf(grid);
    if (sig === this.gridSig) return;
    this.gridSig = sig;
    this.gridRef = grid;
    /* فرّغ المدينة */
    this.city.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) m.dispose();
    });
    this.city.clear();
    this.lampPools = [];
    this.trams = [];
    this.cars = [];
    this.turbineRotors = [];
    this.beacon = null;
    this.emissiveMats = [];

    const addMesh = (mesh: THREE.Mesh | THREE.Group) => {
      mesh.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
      });
      this.city.add(mesh);
    };

    const box = (w: number, h: number, d: number, mats: THREE.Material | THREE.Material[], x: number, y: number, z: number) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mats);
      mesh.position.set(x, y + h / 2, z);
      return mesh;
    };

    const facadeMat = (base: string, rows: number, cols: number) => {
      const { map, emissive } = facadeTexture(base, { rows, cols });
      const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.06, roughness: 0.82, metalness: 0.02 });
      this.emissiveMats.push(mat);
      return mat;
    };
    const sideMats = (base: string, rows: number, cols: number, roofBase?: string) => {
      const side = facadeMat(base, rows, cols);
      const top = new THREE.MeshStandardMaterial({ color: roofBase ?? "#8a4a38", roughness: 0.9 });
      const mats = [side, side, top, side, side, side];
      return mats;
    };

    for (let j = 0; j < GRID_H; j += 1) {
      for (let i = 0; i < GRID_W; i += 1) {
        const cell = grid[j][i];
        if (!cell.b) continue;
        const { x, z } = cellToWorld(i, j);
        const v = cell.v;

        if (cell.b === "road") {
          const road = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.96 }));
          road.rotation.x = -Math.PI / 2;
          road.position.set(x, 0.02, z);
          road.receiveShadow = true;
          this.city.add(road);
          const horizontal = (grid[j]?.[i - 1]?.b === "road" || grid[j]?.[i - 1]?.b === "tram" || grid[j]?.[i + 1]?.b === "road" || grid[j]?.[i + 1]?.b === "tram");
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(CELL * 0.94, 0.24), new THREE.MeshBasicMaterial({ map: dashTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
          dash.rotation.set(-Math.PI / 2, 0, horizontal ? 0 : Math.PI / 2);
          dash.position.set(x, 0.045, z);
          this.city.add(dash);
          /* عمود ضوء كل 3 بلايص */
          if ((i * 7 + j * 13) % 3 === 0) {
            const lamp = new THREE.Group();
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.35, 6), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 }));
            pole.position.set(0, 0.67, 0);
            lamp.add(pole);
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xffd66e, emissiveIntensity: 1.6 }));
            head.position.set(0, 1.38, 0);
            lamp.add(head);
            lamp.position.set(x + (horizontal ? 0 : 0.72), 0, z + (horizontal ? 0.72 : 0));
            addMesh(lamp);
            const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: radialPoolTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
            pool.rotation.x = -Math.PI / 2;
            pool.position.set(x, 0.06, z);
            this.city.add(pool);
            this.lampPools.push(pool);
          }
          continue;
        }

        if (cell.b === "tram") {
          const railbed = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), new THREE.MeshStandardMaterial({ color: 0x2e2450, roughness: 0.92 }));
          railbed.rotation.x = -Math.PI / 2;
          railbed.position.set(x, 0.02, z);
          railbed.receiveShadow = true;
          this.city.add(railbed);
          const railMat = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, metalness: 0.85, roughness: 0.3, emissive: 0x7c3aed, emissiveIntensity: 0.28 });
          for (const dz of [-0.36, 0.36]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.98, 0.05, 0.09), railMat);
            rail.position.set(x, 0.045, z + dz);
            this.city.add(rail);
          }
          if ((i + j) % 2 === 0) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.55 }));
            pole.position.set(x + 0.72, 0.85, z + 0.72);
            this.city.add(pole);
          }
          continue;
        }

        if (cell.b === "park") {
          const park = new THREE.Group();
          const lawn = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.12, 18), new THREE.MeshStandardMaterial({ map: grassTexture(), color: 0xffffff, roughness: 1 }));
          lawn.position.set(0, 0.06, 0);
          park.add(lawn);
          /* ممر ترابي */
          const path = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.09, 6, 24), new THREE.MeshStandardMaterial({ color: 0xa3874f, roughness: 1 }));
          path.rotation.x = Math.PI / 2;
          path.position.set(0, 0.13, 0);
          park.add(path);
          /* نخلات */
          const treeSpots: [number, number][] = [[-0.55, -0.28], [0.5, -0.15], [-0.12, 0.5]];
          for (const [ox, oz] of treeSpots) {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.72, 6), new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 }));
            trunk.position.set(ox, 0.48, oz);
            park.add(trunk);
            const crown = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.52, 7), new THREE.MeshStandardMaterial({ color: 0x1f7a3d, roughness: 0.85, flatShading: true }));
            crown.position.set(ox, 1.05, oz);
            park.add(crown);
          }
          if ((i * 3 + j * 5) % 2 === 0) {
            const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.4 }));
            basin.position.set(0, 0.2, 0);
            park.add(basin);
            const water = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.6, roughness: 0.2 }));
            water.position.set(0, 0.29, 0);
            park.add(water);
          }
          park.position.set(x, 0, z);
          addMesh(park);
          continue;
        }

        if (cell.b === "house") {
          const h = 1.45 + v * 0.34;
          const group = new THREE.Group();
          const mats = sideMats(v % 2 === 0 ? "#b5533f" : "#c46a4a", 2, 2, "#8a4a38");
          const body = box(1.42, h, 1.42, mats, 0, 0, 0);
          group.add(body);
          /* سقف قرميدي هرمي */
          const roofMat = new THREE.MeshStandardMaterial({ map: roofTexture(), color: 0xffffff, roughness: 0.88, flatShading: true });
          const roof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.55 + v * 0.1, 4), roofMat);
          roof.rotation.y = Math.PI / 4;
          roof.position.set(0, h + (0.55 + v * 0.1) / 2, 0);
          group.add(roof);
          /* خزان الماء الأبيض */
          if ((i * 31 + j * 17 + v) % 10 < 5) {
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.35 }));
            tank.position.set(0.32, h + 0.16, -0.28);
            group.add(tank);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 }));
            cap.position.set(0.32, h + 0.33, -0.28);
            group.add(cap);
          }
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "shop") {
          const group = new THREE.Group();
          const mats = sideMats("#d94848", 2, 3, "#7f1d1d");
          group.add(box(1.5, 1.05, 1.5, mats, 0, 0, 0));
          /* لافتة */
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.4), new THREE.MeshBasicMaterial({ map: signTexture("دكّان", "#7f1d1d", "#fde68a") }));
          sign.position.set(0, 0.82, 0.76);
          group.add(sign);
          /* مظلة مخططة */
          const awn = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.4), new THREE.MeshStandardMaterial({ map: awningTexture(), roughness: 0.8 }));
          awn.rotation.x = 0.28;
          awn.position.set(0, 0.62, 0.95);
          group.add(awn);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "cafe") {
          const group = new THREE.Group();
          const mats = sideMats("#c8a03a", 2, 2, "#713f12");
          group.add(box(1.35, 0.95, 1.35, mats, 0, 0, 0));
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.34), new THREE.MeshBasicMaterial({ map: signTexture("قهوة ☕", "#422006", "#fde68a") }));
          sign.position.set(0, 0.74, 0.69);
          group.add(sign);
          /* مظلتا القهوة */
          for (const [ox, oz] of [[-0.62, 1.02], [0.6, 1.05]] as const) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), new THREE.MeshStandardMaterial({ color: 0x3f2d17 }));
            pole.position.set(ox, 0.31, oz);
            group.add(pole);
            const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75, flatShading: true, side: THREE.DoubleSide }));
            canopy.position.set(ox, 0.72, oz);
            group.add(canopy);
            const table = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.4 }));
            table.position.set(ox, 0.26, oz);
            group.add(table);
          }
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "mosque") {
          const group = new THREE.Group();
          const mats = sideMats("#e8e6da", 2, 3, "#b8b6a8");
          group.add(box(1.5, 1.25, 1.5, mats, 0, 0, 0));
          /* skirting بالأخضر */
          const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.18, 1.54), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 }));
          skirt.position.set(0, 0.09, 0);
          group.add(skirt);
          /* القبة */
          const domeMat = new THREE.MeshStandardMaterial({ color: 0x0e9f6e, roughness: 0.32, metalness: 0.15, emissive: 0x065f46, emissiveIntensity: 0.25 });
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
          dome.scale.set(1, 0.82, 1);
          dome.position.set(-0.18, 1.25, -0.12);
          group.add(dome);
          const finial = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25, emissive: 0xb45309, emissiveIntensity: 0.4 }));
          finial.position.set(-0.18, 1.78, -0.12);
          group.add(finial);
          /* المنارة */
          const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.15, 10), new THREE.MeshStandardMaterial({ color: 0xe8e6da, roughness: 0.7 }));
          minaret.position.set(0.55, 1.075, 0.5);
          group.add(minaret);
          const balcony = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6 }));
          balcony.position.set(0.55, 1.5, 0.5);
          group.add(balcony);
          const mDome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
          mDome.position.set(0.55, 2.15, 0.5);
          group.add(mDome);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "school") {
          const group = new THREE.Group();
          const mats = sideMats("#4a7dc9", 2, 3, "#1e3a6e");
          group.add(box(1.5, 1.05, 1.5, mats, 0, 0, 0));
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.32), new THREE.MeshBasicMaterial({ map: signTexture("مدرسة", "#eff6ff", "#1e3a8a") }));
          sign.position.set(0, 0.68, 0.76);
          group.add(sign);
          /* علم */
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.6, roughness: 0.3 }));
          pole.position.set(-0.5, 1.85, -0.4);
          group.add(pole);
          const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, roughness: 0.8 }));
          flag.position.set(-0.28, 2.52, -0.4);
          group.add(flag);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "hospital") {
          const group = new THREE.Group();
          const mats = sideMats("#e8d5d8", 3, 3, "#9f1239");
          group.add(box(1.55, 1.6, 1.55, mats, 0, 0, 0));
          /* لوح أحمر على السطح */
          const crossTex = crossPlateTexture();
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: crossTex, transparent: true }));
          plate.rotation.x = -Math.PI / 2;
          plate.position.set(0, 1.615, 0);
          group.add(plate);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.36), new THREE.MeshBasicMaterial({ map: signTexture("سبيطار", "#9f1239", "#fff1f2") }));
          sign.position.set(0, 1.28, 0.79);
          group.add(sign);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "factory") {
          const group = new THREE.Group();
          const mats = sideMats("#8a6d4a", 2, 4, "#57432c");
          group.add(box(1.7, 0.95, 1.35, mats, 0, 0, 0));
          /* 3 مداخن مخططة */
          for (const [ox, hh] of [[-0.55, 0.95], [0, 1.35], [0.55, 0.95]] as const) {
            const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, hh, 10), new THREE.MeshStandardMaterial({ map: stripeTexture("#e5e7eb", "#dc2626"), roughness: 0.7 }));
            chim.position.set(ox, 0.95 + hh / 2 - 0.05, -0.25);
            group.add(chim);
          }
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.36), new THREE.MeshBasicMaterial({ map: signTexture("مصنع", "#422006", "#fde68a") }));
          sign.position.set(0, 0.6, 0.69);
          group.add(sign);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "hotel") {
          const h = 2.9 + v * 0.5;
          const group = new THREE.Group();
          const { map, emissive } = glassTowerTexture();
          const glass = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#fff3c4"), emissiveIntensity: 0.38, roughness: 0.3, metalness: 0.35 });
          this.emissiveMats.push(glass);
          const cream = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.6 });
          const mats = [glass, glass, cream, cream, glass, glass];
          group.add(box(1.3, h, 1.3, mats, 0, 0, 0));
          const crown = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 1.42), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.4, metalness: 0.35 }));
          crown.position.set(0, h + 0.08, 0);
          group.add(crown);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.32), new THREE.MeshBasicMaterial({ map: signTexture("فندق الكورنيش", "#422006", "#ffd166") }));
          sign.position.set(0, h - 0.34, 0.661);
          group.add(sign);
          const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.32), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.5, metalness: 0.3 }));
          canopy.position.set(0, 0.4, 0.8);
          group.add(canopy);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "office") {
          const h = 2.3 + v * 0.45;
          const group = new THREE.Group();
          const { map, emissive } = glassTowerTexture();
          const glass = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#cfe8ff"), emissiveIntensity: 0.22, roughness: 0.22, metalness: 0.5 });
          this.emissiveMats.push(glass);
          const steel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 });
          const mats = [glass, glass, steel, steel, glass, glass];
          group.add(box(1.15, h, 1.15, mats, 0, 0, 0));
          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 1.28), steel);
          slab.position.set(0, h + 0.05, 0);
          group.add(slab);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.28), new THREE.MeshBasicMaterial({ map: signTexture("مكاتب", "#0c4a6e", "#e0f2fe") }));
          sign.position.set(0, h - 0.28, 0.585);
          group.add(sign);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "power_plant") {
          const group = new THREE.Group();
          const mats = sideMats("#3f4653", 1, 3, "#1f2937");
          group.add(box(1.6, 0.85, 1.3, mats, 0, 0, 0));
          /* برجا تبريد */
          for (const ox of [-0.45, 0.45]) {
            const towerC = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.5, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.75, side: THREE.DoubleSide }));
            towerC.position.set(ox, 0.85 + 0.72, -0.15);
            group.add(towerC);
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.05, 6, 12), new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.7 }));
            rim.rotation.x = Math.PI / 2;
            rim.position.set(ox, 0.85 + 1.47, -0.15);
            group.add(rim);
          }
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: signTexture("كهرباء ⚡", "#1c1917", "#fde047") }));
          sign.position.set(0, 0.48, 0.662);
          group.add(sign);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "wind_turbine") {
          const group = new THREE.Group();
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4, metalness: 0.35 }));
          mast.position.set(0, 1.25, 0);
          group.add(mast);
          const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.17, 0.4), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.3 }));
          nacelle.position.set(0, 2.5, 0.02);
          group.add(nacelle);
          const rotor = new THREE.Group();
          for (let k = 0; k < 3; k += 1) {
            const pivot = new THREE.Group();
            pivot.rotation.z = (k * Math.PI * 2) / 3;
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.08, 0.025), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 }));
            blade.position.y = 0.56;
            pivot.add(blade);
            rotor.add(pivot);
          }
          const hub = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.5 }));
          hub.position.z = 0.03;
          rotor.add(hub);
          rotor.position.set(0, 2.5, 0.26);
          group.add(rotor);
          this.turbineRotors.push(rotor);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "water_tower") {
          const group = new THREE.Group();
          for (const [ox, oz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]] as const) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 1.5, 6), new THREE.MeshStandardMaterial({ color: 0x8b8f98, roughness: 0.6, metalness: 0.3 }));
            leg.position.set(ox, 0.75, oz);
            group.add(leg);
          }
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.44, 0.72, 12), new THREE.MeshStandardMaterial({ color: 0xa8c4de, roughness: 0.4, metalness: 0.45 }));
          tank.position.set(0, 1.86, 0);
          group.add(tank);
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.5 }));
          cone.position.set(0, 2.37, 0);
          group.add(cone);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.22), new THREE.MeshBasicMaterial({ map: signTexture("ماء", "#0c4a6e", "#e0f2fe") }));
          sign.position.set(0, 1.86, 0.465);
          group.add(sign);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }

        if (cell.b === "tower") {
          const h = 4.3 + v * 0.8;
          const group = new THREE.Group();
          const { map, emissive } = glassTowerTexture();
          const glass = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.15, roughness: 0.18, metalness: 0.55 });
          this.emissiveMats.push(glass);
          const conc = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
          const mats = [glass, glass, conc, conc, glass, glass];
          group.add(box(1.35, h, 1.35, mats, 0, 0, 0));
          /* slab فوق + منارة حمراء */
          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.5), conc);
          slab.position.set(0, h + 0.06, 0);
          group.add(slab);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 2 }));
          beacon.position.set(0, h + 0.2, 0);
          group.add(beacon);
          if (!this.beacon) this.beacon = beacon;
          /* هوائي */
          const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.1, 6), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 }));
          antenna.position.set(0, h + 0.65, 0);
          group.add(antenna);
          group.position.set(x, 0, z);
          addMesh(group);
          continue;
        }
      }
    }
    this.spawnTrams(grid);
    this.spawnCars(grid);
    this.setTimeOfDay(this.lastMinutes);
  }

  private spawnCars(grid: CasaGrid3D): void {
    /* عربيات فـ أطول الطرقات (صغار taxis حمر كازا +grand taxi+ سيارات عادية) */
    const runs: { axis: "x" | "z"; from: THREE.Vector3; to: THREE.Vector3; len: number }[] = [];
    const H = grid.length, W = grid[0]?.length ?? 0;
    const LANE = 0.42;
    for (let j = 0; j < H; j += 1) {
      let start = -1;
      for (let i = 0; i <= W; i += 1) {
        const isRoad = i < W && grid[j][i].b === "road";
        if (isRoad && start < 0) start = i;
        if (!isRoad && start >= 0) {
          const len = i - start;
          if (len >= 6) {
            const a = cellToWorld(start, j), b = cellToWorld(i - 1, j);
            runs.push({ axis: "x", from: new THREE.Vector3(a.x, 0, a.z + LANE), to: new THREE.Vector3(b.x, 0, b.z + LANE), len });
            runs.push({ axis: "x", from: new THREE.Vector3(b.x, 0, b.z - LANE), to: new THREE.Vector3(a.x, 0, a.z - LANE), len });
          }
          start = -1;
        }
      }
    }
    for (let i = 0; i < W; i += 1) {
      let start = -1;
      for (let j = 0; j <= H; j += 1) {
        const isRoad = j < H && grid[j][i].b === "road";
        if (isRoad && start < 0) start = j;
        if (!isRoad && start >= 0) {
          const len = j - start;
          if (len >= 6) {
            const a = cellToWorld(i, start), b = cellToWorld(i, j - 1);
            runs.push({ axis: "z", from: new THREE.Vector3(a.x + LANE, 0, a.z), to: new THREE.Vector3(b.x + LANE, 0, b.z), len });
            runs.push({ axis: "z", from: new THREE.Vector3(b.x - LANE, 0, b.z), to: new THREE.Vector3(a.x - LANE, 0, a.z), len });
          }
          start = -1;
        }
      }
    }
    runs.sort((a, b) => b.len - a.len);
    const palette = [0xc62f3b, 0xc62f3b, 0xc62f3b, 0xf5c518, 0xe5e7eb, 0x1f2937, 0x1d4ed8, 0xc62f3b];
    const rng = mulberryLocal(4243);
    for (const run of runs.slice(0, 8)) {
      const car = new THREE.Group();
      const color = palette[Math.floor(rng() * palette.length)];
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.15, 0.32), new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.35 }));
      body.position.y = 0.14;
      car.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.13, 0.28), new THREE.MeshStandardMaterial({ color: 0x10151d, roughness: 0.15, metalness: 0.4 }));
      cabin.position.set(-0.04, 0.27, 0);
      car.add(cabin);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.34), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
      stripe.position.y = 0.09;
      car.add(stripe);
      car.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
      this.city.add(car);
      this.cars.push({ mesh: car, axis: run.axis, from: run.from, to: run.to, speed: 0.045 + rng() * 0.025, phase: rng() * 2 });
    }
  }

  /* ============ المعالم : جامع الحسن التاني + phare d'El Hank + الميناء ============ */

  private buildLandmarks(): void {
    const g = this.landmarks;
    /* جامع الحسن التاني على الكورنيش */
    const h2 = cellToWorld(4.1, 14.1);
    const hassan = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
    const nave = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 2.6), wallMat);
    nave.position.set(0, 0.575, 0);
    hassan.add(nave);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.78, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0e9f6e, roughness: 0.35 }));
    dome.scale.set(1, 0.8, 1);
    dome.position.set(-1.4, 1.15, 0);
    hassan.add(dome);
    /* المئذنة المخططة حمراء/بيضاء */
    const stripes = stripeTexture("#f8fafc", "#dc2626");
    const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 3.6, 12), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }));
    minaret.position.set(1.9, 1.8, 0);
    hassan.add(minaret);
    const mTop = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0e9f6e, roughness: 0.35 }));
    mTop.position.set(1.9, 3.62, 0);
    hassan.add(mTop);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25 }));
    spire.position.set(1.9, 4.15, 0);
    hassan.add(spire);
    hassan.position.set(h2.x, 0, h2.z);
    hassan.rotation.y = 0.32;
    hassan.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    g.add(hassan);

    /* phare d'El Hank فالبحر */
    const ph = cellToWorld(2.7, 16.9);
    const phare = new THREE.Group();
    const phBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 3.4, 12), new THREE.MeshStandardMaterial({ map: stripeTexture("#f8fafc", "#dc2626"), roughness: 0.55 }));
    phBody.position.set(0, 1.7, 0);
    phare.add(phBody);
    const phCap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
    phCap.position.set(0, 3.55, 0);
    phare.add(phCap);
    const phDome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.75, roughness: 0.3, emissive: 0xb45309, emissiveIntensity: 0.5 }));
    phDome.position.set(0, 3.7, 0);
    phare.add(phDome);
    /* شعاع الضو */
    const beamGeo = new THREE.ConeGeometry(1.35, 9, 16, 1, true);
    beamGeo.translate(0, 4.5, 0);
    beamGeo.rotateZ(Math.PI / 2 - 0.09);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.phareBeam = new THREE.Mesh(beamGeo, beamMat);
    this.phareBeam.position.set(0, 3.55, 0);
    phare.add(this.phareBeam);
    phare.position.set(ph.x, -0.4, ph.z);
    phare.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; } });
    g.add(phare);

    /* كراين الميناء + حاويات */
    const cr = cellToWorld(1.5, 12.6);
    const crane = new THREE.Group();
    const orange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.3 });
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.6, 0.42), orange);
    mast.position.set(0, 1.3, 0);
    crane.add(mast);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.24), orange);
    boom.position.set(0.85, 2.45, 0);
    boom.rotation.z = 0.18;
    crane.add(boom);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), orange);
    jib.position.set(1.95, 1.95, 0);
    crane.add(jib);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.6 }));
    hook.position.set(1.95, 1.36, 0);
    crane.add(hook);
    const boxA = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.34), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }));
    boxA.position.set(-0.75, 0.17, 0.4);
    crane.add(boxA);
    const boxB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.34), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 }));
    boxB.position.set(-0.75, 0.51, 0.4);
    crane.add(boxB);
    crane.position.set(cr.x, 0, cr.z);
    crane.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    g.add(crane);
  }

  private spawnTrams(grid: CasaGrid3D): void {
    /* أطول سلاس ترامواي ولاّ زوج، قطار يتحرك فيهم */
    const runs: { axis: "x" | "z"; from: THREE.Vector3; to: THREE.Vector3; cells: number }[] = [];
    const H = grid.length, W = grid[0]?.length ?? 0;
    for (let j = 0; j < H; j += 1) {
      let start = -1;
      for (let i = 0; i <= W; i += 1) {
        const isTram = i < W && grid[j][i].b === "tram";
        if (isTram && start < 0) start = i;
        if (!isTram && start >= 0) {
          const len = i - start;
          if (len >= 2) {
            const a = cellToWorld(start, j), b = cellToWorld(i - 1, j);
            runs.push({ axis: "x", from: new THREE.Vector3(a.x, 0, a.z), to: new THREE.Vector3(b.x, 0, b.z), cells: len });
          }
          start = -1;
        }
      }
    }
    for (let i = 0; i < W; i += 1) {
      let start = -1;
      for (let j = 0; j <= H; j += 1) {
        const isTram = j < H && grid[j][i].b === "tram";
        if (isTram && start < 0) start = j;
        if (!isTram && start >= 0) {
          const len = j - start;
          if (len >= 2) {
            const a = cellToWorld(i, start), b = cellToWorld(i, j - 1);
            runs.push({ axis: "z", from: new THREE.Vector3(a.x, 0, a.z), to: new THREE.Vector3(b.x, 0, b.z), cells: len });
          }
          start = -1;
        }
      }
    }
    runs.sort((a, b) => b.cells - a.cells);
    for (const run of runs.slice(0, 2)) {
      const tram = new THREE.Group();
      /* كازا ترامواي أحمر مع كريمي */
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 1.7), new THREE.MeshStandardMaterial({ color: 0xc62f3b, roughness: 0.35, metalness: 0.25 }));
      body.position.y = 0.42;
      tram.add(body);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 1.72), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.4 }));
      stripe.position.y = 0.32;
      tram.add(stripe);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 1.5), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 }));
      roof.position.y = 0.71;
      tram.add(roof);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.08), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, emissive: 0xfde68a, emissiveIntensity: 0.35 }));
      nose.position.set(0, 0.44, 0.92);
      tram.add(nose);
      tram.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
      this.city.add(tram);
      this.trams.push({ mesh: tram, axis: run.axis, from: run.from, to: run.to, speed: 0.055 + Math.random() * 0.02, phase: Math.random() * 2 });
    }
  }

  /* ============ النهار والليل ============ */

  private lastMinutes = 8 * 60;

  setTimeOfDay(minutes: number): void {
    this.lastMinutes = minutes;
    let dayFactor: number;
    if (minutes < 390) dayFactor = 0;
    else if (minutes < 465) dayFactor = (minutes - 390) / 75;
    else if (minutes < 1095) dayFactor = 1;
    else if (minutes < 1170) dayFactor = 1 - (minutes - 1095) / 75;
    else dayFactor = 0;
    const night = 1 - dayFactor;

    const p = Math.min(1, Math.max(0, (minutes - 360) / 720));
    const elev = Math.sin(p * Math.PI);
    const azim = THREE.MathUtils.lerp(-1.85, 1.85, p);
    const R = 100;
    const el = Math.max(elev, 0.04);
    this.sun.position.set(Math.sin(azim) * Math.cos(el * 1.05) * R, Math.sin(el * 1.05) * R, Math.cos(azim) * Math.cos(el * 1.05) * R);
    this.sun.intensity = 0.34 + Math.max(elev, 0) * 1.55;
    this.sun.color.lerpColors(new THREE.Color("#ffb35c"), new THREE.Color("#fff4e0"), Math.min(1, elev / 0.55));
    if (dayFactor === 0) { this.sun.color.set("#a9c2ff"); this.sun.intensity = 0.36; }
    this.sun.target.position.set(0, 0, 0);

    this.hemi.intensity = 0.38 + dayFactor * 0.68;
    this.hemi.color.lerpColors(new THREE.Color("#2c3a5e"), new THREE.Color("#cfe5f7"), dayFactor);
    this.hemi.groundColor.lerpColors(new THREE.Color("#111827"), new THREE.Color("#3d5a3f"), dayFactor);
    this.ambient.intensity = 0.17 + dayFactor * 0.22;

    /* لون السماء والضباب + دثار الغروب */
    const topC = new THREE.Color("#060b21").lerp(new THREE.Color("#2c6cb0"), dayFactor);
    const midC = new THREE.Color("#141d3d").lerp(new THREE.Color("#8fc0e4"), dayFactor);
    const botC = new THREE.Color("#232c52").lerp(new THREE.Color("#cfe3ec"), dayFactor);
    const warm = Math.max(0, 1 - Math.abs(elev) / 0.42) * (minutes > 300 && minutes < 1260 ? 0.75 : 0);
    if (warm > 0) {
      topC.lerp(new THREE.Color("#3a2b52"), warm * 0.55);
      midC.lerp(new THREE.Color("#e07f3f"), warm * 0.72);
      botC.lerp(new THREE.Color("#54383a"), warm * 0.6);
    }
    (this.skyMat.uniforms.topColor.value as THREE.Color).copy(topC);
    (this.skyMat.uniforms.midColor.value as THREE.Color).copy(midC);
    (this.skyMat.uniforms.botColor.value as THREE.Color).copy(botC);
    for (const cl of this.clouds) (cl.material as THREE.SpriteMaterial).opacity = 0.22 + dayFactor * 0.62;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(midC);
      this.scene.fog.near = 66 + dayFactor * 14;
      this.scene.fog.far = 150 + dayFactor * 30;
    }
    this.renderer.toneMappingExposure = 1.0 + dayFactor * 0.25;

    /* الشمس والقمر والنجوم */
    this.sunSprite.position.copy(this.sun.position).multiplyScalar(2.05);
    (this.sunSprite.material as THREE.SpriteMaterial).opacity = 0.35 + elev * 0.65;
    this.moonSprite.position.set(-this.sun.position.x * 1.8, Math.max(18, 60 - this.sun.position.y), this.sun.position.z * 1.7);
    (this.moonSprite.material as THREE.SpriteMaterial).opacity = night;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.min(1, Math.max(0, (night - 0.18) * 1.35));

    /* البحر */
    const waterMat = this.water.material as THREE.MeshPhongMaterial;
    waterMat.color.lerpColors(new THREE.Color("#2a3a55"), new THREE.Color("#ffffff"), dayFactor);

    /* أضواء المدينة */
    for (const m of this.emissiveMats) m.emissiveIntensity = 0.06 + night * 1.5;
    for (const pool of this.lampPools) (pool.material as THREE.MeshBasicMaterial).opacity = night * 0.62;
    if (this.phareBeam) (this.phareBeam.material as THREE.MeshBasicMaterial).opacity = night * 0.4 + 0.02;
  }

  /* ============ حلقة الرسم ============ */

  private animate = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();

    /* موج البحر */
    const pos = this.waterGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.085 + t * 0.9) * 0.16 + Math.cos(z * 0.075 + t * 0.75) * 0.15 + Math.sin((x + z) * 0.05 + t * 0.5) * 0.1);
    }
    pos.needsUpdate = true;
    this.waterGeo.computeVertexNormals();

    /* الترامواي يمشي */
    for (const tram of this.trams) {
      const span = tram.from.distanceTo(tram.to);
      void span;
      const u = (t * tram.speed + tram.phase * 0.13) % 2;
      const ping = u < 1 ? u : 2 - u;
      const dir = u < 1 ? 1 : -1;
      tram.mesh.position.lerpVectors(tram.from, tram.to, ping);
      tram.mesh.position.y = 0.05;
      const yaw = tram.axis === "x" ? (dir === 1 ? Math.PI / 2 : -Math.PI / 2) : dir === 1 ? 0 : Math.PI;
      tram.mesh.rotation.y = yaw;
    }

    /* العربية تمشي فمسارها (المعنى من/لـ encoded فـ from/to) */
    for (const car of this.cars) {
      const u = (t * car.speed + car.phase) % 1;
      car.mesh.position.lerpVectors(car.from, car.to, u);
      car.mesh.position.y = 0.12;
      if (car.axis === "x") car.mesh.rotation.y = car.to.x >= car.from.x ? 0 : Math.PI;
      else car.mesh.rotation.y = car.to.z >= car.from.z ? -Math.PI / 2 : Math.PI / 2;
    }
    /* توربينات الريح كتدور */
    for (const r of this.turbineRotors) r.rotation.z = t * 1.7;

    /* الغيوم تسافر بشوية */
    for (const cl of this.clouds) {
      cl.position.x += 0.016;
      if (cl.position.x > 190) cl.position.x = -190;
    }
    /* رغوة البحر تتنفس */
    for (const fm of this.foamPools) {
      (fm.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.34 * (0.5 + 0.5 * Math.sin(t * 1.6 + (fm.userData.phase as number)));
    }

    /* شعاع phare d'El Hank يدور */
    if (this.phareBeam) this.phareBeam.rotation.y = t * 0.75;
    /* منارة البرج تبلم */
    if (this.beacon) {
      const m = this.beacon.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 1.1 + Math.sin(t * 3.6) * 1.15;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  /* ============ التفاعل : شبح + بناء بالنقر ============ */

  private pickGround(clientX: number, clientY: number): { i: number; j: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const ray = this.raycaster.ray;
    const tHit = ray.intersectPlane(this.groundPlane, hit);
    if (!tHit) return null;
    const { i, j } = worldToCell(hit.x, hit.z);
    if (i < 0 || j < 0 || i >= GRID_W || j >= GRID_H) return null;
    return { i, j };
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.downPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    const cell = this.pickGround(e.clientX, e.clientY);
    if (!cell) { this.ghost.visible = false; return; }
    const grid = this.gridRef;
    if (grid && grid[cell.j][cell.i].t === "water") { this.ghost.visible = false; return; }
    const { x, z } = cellToWorld(cell.i, cell.j);
    this.ghost.position.set(x, 0.18, z);
    (this.ghost.material as THREE.MeshBasicMaterial).color.set(this.toolId === "demolish" ? "#f87171" : "#ffd166");
    this.ghost.visible = true;
  };

  private onPointerUp = (e: PointerEvent): void => {
    const down = this.downPos;
    this.downPos = null;
    if (!down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) return;
    const cell = this.pickGround(e.clientX, e.clientY);
    if (!cell) return;
    const grid = this.gridRef;
    if (grid && grid[cell.j][cell.i].t === "water") return;
    this.opts.onCellPick(cell.i, cell.j);
  };

  private onPointerLeave = (): void => {
    this.ghost.visible = false;
  };

  setTool(tool: string): void {
    this.toolId = tool;
    (this.ghost.material as THREE.MeshBasicMaterial).color.set(tool === "demolish" ? "#f87171" : "#ffd166");
  }

  private resize(): void {
    const w = this.mount.clientWidth, h = Math.max(1, this.mount.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("pointerleave", this.onPointerLeave);
    this.controls.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) m.dispose();
    });
    this.renderer.dispose();
    if (el.parentElement === this.mount) this.mount.removeChild(el);
  }
}

/* ============ helpers textures (module-level) ============ */

function awningTexture(): THREE.CanvasTexture {
  const key = "awning";
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(128, 32);
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? "#fff1f2" : "#e11d48";
    ctx.fillRect(x, 0, 16, 32);
  }
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}

function crossPlateTexture(): THREE.CanvasTexture {
  const key = "cross";
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(18, 27, 28, 10);
  ctx.fillRect(27, 18, 10, 28);
  const t = colorTex(new THREE.CanvasTexture(c));
  texCache.set(key, t);
  return t;
}

function stripeTexture(a: string, b: string): THREE.CanvasTexture {
  const key = `stripe:${a}:${b}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const { c, ctx } = makeCanvas(64, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = (y / 16) % 2 === 0 ? a : b;
    ctx.fillRect(0, y, 64, 16);
  }
  const t = colorTex(new THREE.CanvasTexture(c));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
