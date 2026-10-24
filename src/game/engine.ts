import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

import { GameAudio } from "./audio";
import { getMap, type MapDef, type MapId, type Prop } from "./maps";
import * as paint from "./textures";
import { buildWeapon, WEAPONS, type LoadoutId, type WeaponSpec } from "./weapons";

/* Zin Ops — the engine.
   One file turns a <div> into a first-person shooter: geometry, textures, AI, physics,
   weapons, audio, lighting. Nothing is downloaded and nothing is licensed from anyone —
   if it looks like a game, it is because the code builds it every time you press Deploy. */

export type Difficulty = "recruit" | "veteran" | "elite";

export type Popup = { id: number; x: number; y: number; text: string; head: boolean };

export type HudState = {
  hp: number;
  mag: number;
  reserve: number;
  wave: number;
  score: number;
  kills: number;
  headshots: number;
  alive: number;
  reloading: boolean;
  ads: boolean;
  scope: boolean;
  spread: number;
  hitmarker: number;
  damage: number;
  banner: string;
  feed: { id: number; text: string; head: boolean }[];
  player: { x: number; z: number; a: number };
  enemies: { x: number; z: number }[];
  fps: number;
  weapon: { name: string; ammo: string; mode: string };
  compass: number;
  popups: Popup[];
  streak: number;
  waveLeft: number;
  elapsed: number;
};

export type MapInfo = { size: number; walls: { x1: number; z1: number; x2: number; z2: number }[] };

export type GameResult = {
  score: number;
  wave: number;
  kills: number;
  headshots: number;
  accuracy: number;
  seconds: number;
};

export type GameHandle = {
  pause: () => void;
  resume: () => void;
  dispose: () => void;
  setFiring: (firing: boolean) => void;
  setAds: (ads: boolean) => void;
  lockPointer: () => void;
};

type Options = {
  map: MapId;
  loadout: LoadoutId;
  difficulty: Difficulty;
  onHud: (hud: HudState) => void;
  onDeath: (result: GameResult) => void;
  onPointerLost: () => void;
  onMap: (info: MapInfo) => void;
};

const EYE = 1.68;
const CROUCH_EYE = 1.05;
const RADIUS = 0.42;
const GRAVITY = 24;
const JUMP = 7.4;
const WALK = 5.4;
const SPRINT = 8.1;
const CROUCH_SPEED = 2.6;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const DIFFICULTY: Record<Difficulty, { hp: number; damage: number; accuracy: number; speed: number }> = {
  recruit: { hp: 0.8, damage: 0.62, accuracy: -0.09, speed: 0.94 },
  veteran: { hp: 1, damage: 1, accuracy: 0, speed: 1 },
  elite: { hp: 1.35, damage: 1.42, accuracy: 0.1, speed: 1.08 },
};

type EnemyKind = "grunt" | "rusher" | "heavy";

const ENEMY_KINDS: Record<EnemyKind, { hp: number; speed: number; scale: number; damage: number; fireGap: number; body: string; armour: string; visor: string }> = {
  grunt: { hp: 1, speed: 3.2, scale: 1, damage: 1, fireGap: 1.3, body: "#2b323c", armour: "#545f6d", visor: "#ff6a2b" },
  rusher: { hp: 0.72, speed: 4.9, scale: 0.94, damage: 0.72, fireGap: 0.72, body: "#3b2b2c", armour: "#6f3c3c", visor: "#ff2d55" },
  heavy: { hp: 2.5, speed: 2.15, scale: 1.18, damage: 1.7, fireGap: 1.95, body: "#232a34", armour: "#3d4c5f", visor: "#c8a2ff" },
};

type Box = { x1: number; z1: number; x2: number; z2: number; top: number };

type Enemy = {
  group: THREE.Group;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  kind: EnemyKind;
  state: "spawn" | "chase" | "attack" | "dying";
  timer: number;
  fireTimer: number;
  strafe: number;
  phase: number;
  dead: boolean;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
  lastSeen: number;
};

type Effect = {
  mesh: THREE.Object3D;
  life: number;
  max: number;
  velocity?: THREE.Vector3;
  kind: "spark" | "tracer" | "ring" | "debris";
};

export function startGame(container: HTMLElement, options: Options): GameHandle {
  const audio = new GameAudio();
  const map: MapDef = getMap(options.map);
  const spec: WeaponSpec = WEAPONS[options.loadout];
  const difficulty = DIFFICULTY[options.difficulty];
  let random = (() => {
    let state = 0x9e3779b9;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();

  const isSmallScreen = window.innerWidth < 860;
  /* ?bloom=1 keeps post-processing on even when the machine is slow — used for capture/testing */
  const forceBloom = new URLSearchParams(window.location.search).has("bloom");
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(map.fog.color, map.fog.near, map.fog.far);

  const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 400);
  camera.rotation.order = "YXZ";

  const renderer = new THREE.WebGLRenderer({ antialias: !isSmallScreen, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isSmallScreen ? 1.4 : 1.7));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = map.exposure;
  renderer.domElement.className = "ops-canvas";
  container.appendChild(renderer.domElement);

  /* ── sky ──────────────────────────────────────────────────────────────── */
  const skyTexture = paint.sky(map.sky.top, map.sky.bottom, map.sky.glow, map.sky.stars);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  scene.add(skyDome);

  /* ── light ────────────────────────────────────────────────────────────── */
  const hemi = new THREE.HemisphereLight(map.hemi.sky, map.hemi.ground, map.hemi.intensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(map.sun.color, map.sun.intensity);
  sun.position.set(...map.sun.position);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(map.accent, 0.5);
  rim.position.set(-map.sun.position[0], 12, -map.sun.position[2]);
  scene.add(rim);

  const glowTexture = paint.glowSprite("#ffffff", 0.05);
  for (const lamp of map.lamps) {
    const light = new THREE.PointLight(lamp.color, lamp.intensity, lamp.range, 1.8);
    light.position.set(lamp.x, lamp.y, lamp.z);
    scene.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: lamp.color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.copy(light.position);
    glow.scale.setScalar(1.9);
    scene.add(glow);
    if (lamp.y > 4) {
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.5, 0.26, 12, 1, true),
        new THREE.MeshStandardMaterial({ color: map.palette.wallAlt, roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide }),
      );
      shade.position.set(lamp.x, lamp.y + 0.24, lamp.z);
      scene.add(shade);
      const cable = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 3, 6),
        new THREE.MeshStandardMaterial({ color: "#1a1d21", roughness: 1 }),
      );
      cable.position.set(lamp.x, lamp.y + 1.7, lamp.z);
      scene.add(cable);
    }
  }

  /* ── materials & world ────────────────────────────────────────────────── */
  const colliders: Box[] = [];
  const solidMeshes: THREE.Mesh[] = [];
  const spawnPoints: THREE.Vector3[] = [];

  const surfaces = {
    wall: paint.concrete(map.palette.wall, [3, 2]),
    wallAlt: paint.concrete(map.palette.wallAlt, [3, 2]),
    crate: paint.timber(map.palette.crate),
    steel: paint.steel(map.palette.steel),
    steelAlt: paint.steel(map.palette.steelAlt),
    barrier: paint.concrete(map.palette.barrier, [2, 1]),
    sand: paint.ground(map.palette.crate, "rgba(0,0,0,0.25)"),
    ground: paint.ground(map.ground.base, map.ground.dark),
    hazard: paint.hazard(map.palette.lamp),
    panel: paint.panel(map.palette.wallAlt),
  };

  const mats = {
    wall: new THREE.MeshStandardMaterial({ map: surfaces.wall.map, bumpMap: surfaces.wall.bump, bumpScale: 0.06, roughness: 0.94, metalness: 0.04 }),
    wallAlt: new THREE.MeshStandardMaterial({ map: surfaces.wallAlt.map, bumpMap: surfaces.wallAlt.bump, bumpScale: 0.06, roughness: 0.96 }),
    crate: new THREE.MeshStandardMaterial({ map: surfaces.crate.map, bumpMap: surfaces.crate.bump, bumpScale: 0.04, roughness: 0.86 }),
    steel: new THREE.MeshStandardMaterial({ map: surfaces.steel.map, bumpMap: surfaces.steel.bump, bumpScale: 0.08, roughness: 0.55, metalness: 0.55 }),
    steelAlt: new THREE.MeshStandardMaterial({ map: surfaces.steelAlt.map, bumpMap: surfaces.steelAlt.bump, bumpScale: 0.08, roughness: 0.62, metalness: 0.4 }),
    barrier: new THREE.MeshStandardMaterial({ map: surfaces.barrier.map, bumpMap: surfaces.barrier.bump, bumpScale: 0.05, roughness: 0.92 }),
    sand: new THREE.MeshStandardMaterial({ map: surfaces.sand.map, bumpMap: surfaces.sand.bump, bumpScale: 0.05, roughness: 1 }),
    panel: new THREE.MeshStandardMaterial({ map: surfaces.panel.map, bumpMap: surfaces.panel.bump, bumpScale: 0.05, roughness: 0.7, metalness: 0.35 }),
    hazard: new THREE.MeshStandardMaterial({ map: surfaces.hazard.map, roughness: 0.7, metalness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: "#14171b", roughness: 0.9 }),
  };

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(map.size * 3, map.size * 3),
    new THREE.MeshStandardMaterial({ map: surfaces.ground.map, bumpMap: surfaces.ground.bump, bumpScale: 0.08, roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /* soft contact shadow under every prop — cheaper than real shadows, reads just as well */
  const shadowTexture = paint.glowSprite("rgba(0,0,0,0.85)", 0.02);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.55, depthWrite: false, color: "#000000" });
  function contactShadow(x: number, z: number, width: number, depth: number) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.35, depth * 1.35), shadowMaterial);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.015, z);
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  function addSolid(x: number, z: number, width: number, depth: number, height: number, material: THREE.Material, y = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y + height / 2, z);
    scene.add(mesh);
    solidMeshes.push(mesh);
    colliders.push({ x1: x - width / 2, z1: z - depth / 2, x2: x + width / 2, z2: z + depth / 2, top: y + height });
    if (height > 1.6) contactShadow(x, z, width, depth);
    return mesh;
  }

  function materialFor(prop: Prop): THREE.Material {
    switch (prop.kind) {
      case "crate":
        return mats.crate;
      case "container":
        return prop.x + prop.z > 0 ? mats.steel : mats.steelAlt;
      case "wall":
        return mats.wall;
      case "lowwall":
        return mats.wallAlt;
      case "barrier":
        return mats.barrier;
      case "sandbag":
        return mats.sand;
      case "rack":
        return mats.panel;
      case "tower":
        return mats.panel;
      case "pallet":
        return mats.crate;
      default:
        return mats.wall;
    }
  }

  function buildProp(prop: Prop) {
    const rotated = (prop.rot ?? 0) % 180 === 90;
    const width = rotated ? prop.d : prop.w;
    const depth = rotated ? prop.w : prop.d;

    if (prop.kind === "barrel") {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(prop.w / 2, prop.w / 2, prop.h, 14), mats.steelAlt);
      barrel.position.set(prop.x, prop.h / 2, prop.z);
      scene.add(barrel);
      solidMeshes.push(barrel);
      colliders.push({ x1: prop.x - prop.w / 2, z1: prop.z - prop.d / 2, x2: prop.x + prop.w / 2, z2: prop.z + prop.d / 2, top: prop.h });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(prop.w / 2 + 0.01, prop.w / 2 + 0.01, 0.16, 14), mats.hazard);
      band.position.set(prop.x, prop.h * 0.62, prop.z);
      scene.add(band);
      contactShadow(prop.x, prop.z, prop.w, prop.d);
      return;
    }

    if (prop.kind === "tower") {
      addSolid(prop.x, prop.z, width, depth, prop.h, materialFor(prop));
      /* gun platform on top, purely visual */
      const platform = new THREE.Mesh(new THREE.BoxGeometry(width + 1.1, 0.24, depth + 1.1), mats.steel);
      platform.position.set(prop.x, prop.h, prop.z);
      scene.add(platform);
      for (let index = 0; index < 4; index++) {
        const legX = prop.x + (index % 2 === 0 ? -1 : 1) * (width / 2 + 0.3);
        const legZ = prop.z + (index < 2 ? -1 : 1) * (depth / 2 + 0.3);
        const railing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.12), mats.steel);
        railing.position.set(legX, prop.h + 0.6, legZ);
        scene.add(railing);
      }
      return;
    }

    if (prop.kind === "rack") {
      addSolid(prop.x, prop.z, width, depth, prop.h, mats.panel);
      /* shelf lines so the racks read as steel racking, not a wall */
      const shelves = Math.max(2, Math.floor(prop.h / 1.15));
      for (let index = 1; index < shelves; index++) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.08, depth + 0.12), mats.steel);
        shelf.position.set(prop.x, (prop.h / shelves) * index, prop.z);
        scene.add(shelf);
      }
      return;
    }

    const mesh = addSolid(prop.x, prop.z, width, depth, prop.h, materialFor(prop));
    if (prop.kind === "sandbag" || prop.kind === "barrier") {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(width * 0.98, 0.18, depth * 1.04), mats.hazard);
      stripe.position.set(prop.x, Math.max(0.2, prop.h - 0.28), prop.z);
      scene.add(stripe);
    }
    return mesh;
  }

  /* perimeter */
  const wallHeight = 8;
  addSolid(0, -map.size, map.size * 2, 1.6, wallHeight, mats.wall);
  addSolid(0, map.size, map.size * 2, 1.6, wallHeight, mats.wall);
  addSolid(-map.size, 0, 1.6, map.size * 2, wallHeight, mats.wall);
  addSolid(map.size, 0, 1.6, map.size * 2, wallHeight, mats.wall);

  for (const prop of map.props) {
    if (Math.hypot(prop.x, prop.z) < 3.6) continue;
    if (Math.hypot(prop.x, prop.z - 7) < 6) continue;
    buildProp(prop);
  }

  /* overhead beams give the rooms depth and stop the sky from feeling flat */
  if (map.id !== "dunes") {
    for (let index = -1; index <= 1; index++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(map.size * 1.9, 0.3, 0.4), mats.steel);
      beam.position.set(0, 7.6, index * (map.size * 0.55));
      scene.add(beam);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, map.size * 1.9), mats.steel);
      cross.position.set(index * (map.size * 0.55), 7.9, 0);
      scene.add(cross);
    }
  }

  for (const [sx, sz] of map.spawns) {
    spawnPoints.push(new THREE.Vector3(sx, 0, sz));
  }

  /* landmark: a glowing marker at the middle so you can always find your bearings */
  const beaconMat = new THREE.MeshStandardMaterial({ color: map.accent, emissive: map.accent, emissiveIntensity: 0.6, roughness: 0.4 });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3.2, 12), beaconMat);
  beacon.position.set(0, 1.6 + 6.4, 0);
  if (map.id === "dunes") beacon.position.set(6.4, 8.2, 4.6);
  scene.add(beacon);
  const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: map.accent, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  beaconGlow.position.copy(beacon.position);
  beaconGlow.scale.setScalar(3.4);
  scene.add(beaconGlow);

  options.onMap({ size: map.size, walls: colliders.map(({ x1, z1, x2, z2 }) => ({ x1, z1, x2, z2 })) });

  /* ── weapon ───────────────────────────────────────────────────────────── */
  const weaponModel = buildWeapon(spec);
  weaponModel.group.scale.setScalar(0.68);
  const weapon = weaponModel.group;
  const muzzleFlash = weapon.userData.flash as THREE.Mesh;
  const muzzleLight = weapon.userData.light as THREE.PointLight;
  camera.add(weapon);
  /* a soft light rigged to the camera so the viewmodel never disappears in a dark corner */
  const viewLight = new THREE.PointLight("#ffe8c8", 0.45, 1.5, 2);
  viewLight.position.set(0.22, 0.06, -0.34);
  camera.add(viewLight);
  scene.add(camera);

  /* ── player ───────────────────────────────────────────────────────────── */
  const player = {
    position: new THREE.Vector3(0, EYE, map.size * 0.3),
    velocity: new THREE.Vector3(),
    yaw: Math.PI,
    pitch: 0,
    hp: 100,
    mag: spec.mag,
    reserve: spec.reserve,
    reloading: 0,
    fireCooldown: 0,
    recoil: 0,
    recoilYaw: 0,
    shake: 0,
    lastDamage: -10,
    crouching: false,
    sprinting: false,
    ads: false,
    adsAmount: 0,
    grounded: true,
    bob: 0,
    shots: 0,
    hits: 0,
    streak: 0,
    kick: 0,
  };

  /* ── state ────────────────────────────────────────────────────────────── */
  let running = true;
  let paused = false;
  let firing = false;
  let wave = 0;
  let score = 0;
  let kills = 0;
  let headshots = 0;
  let hitmarker = 0;
  let damageFlash = 0;
  let banner = "";
  let bannerTimer = 0;
  let waveState: "idle" | "fighting" | "clear" = "idle";
  let spawnComposition: EnemyKind[] = [];
  let spawnCursor = 0;
  let spawnQueue = 0;
  let spawnTimer = 0;
  let waveTimer = 0;
  let feed: { id: number; text: string; head: boolean }[] = [];
  let feedId = 0;
  let popups: (Popup & { life: number })[] = [];
  let popupId = 0;
  const startedAt = performance.now();
  let hudTimer = 0;
  let fpsSmoothed = 60;
  let bloomOn = !isSmallScreen;
  let tier = 0;
  const perf = { update: 0, render: 0, frame: 16, tier: 0 };

  const enemies: Enemy[] = [];
  const effects: Effect[] = [];
  const tempVector = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();

  /* ── enemies ──────────────────────────────────────────────────────────── */
  const enemyMats = {} as Record<EnemyKind, { body: THREE.MeshStandardMaterial; armour: THREE.MeshStandardMaterial; visor: THREE.MeshStandardMaterial }>;
  for (const kind of Object.keys(ENEMY_KINDS) as EnemyKind[]) {
    enemyMats[kind] = {
      body: new THREE.MeshStandardMaterial({ color: ENEMY_KINDS[kind].body, roughness: 0.82, metalness: 0.15 }),
      armour: new THREE.MeshStandardMaterial({ color: ENEMY_KINDS[kind].armour, roughness: 0.55, metalness: 0.4 }),
      visor: new THREE.MeshStandardMaterial({ color: ENEMY_KINDS[kind].visor, emissive: ENEMY_KINDS[kind].visor, emissiveIntensity: 1.6, roughness: 0.3 }),
    };
  }

  function makeEnemy(kind: EnemyKind) {
    const setup = ENEMY_KINDS[kind];
    const materials = enemyMats[kind];
    const group = new THREE.Group();
    group.scale.setScalar(setup.scale);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.34), materials.body);
    torso.position.y = 1.2;
    torso.userData.zone = "body";
    group.add(torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.4), materials.armour);
    vest.position.y = 1.26;
    vest.userData.zone = "body";
    group.add(vest);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.3), materials.armour);
    belt.position.y = 0.86;
    belt.userData.zone = "body";
    group.add(belt);

    /* backpack + pouches: silhouette from behind matters when they run away from you */
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.2), materials.armour);
    pack.position.set(0, 1.22, 0.24);
    group.add(pack);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.15), materials.body);
    neck.position.y = 1.6;
    group.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.29), materials.body);
    head.position.y = 1.76;
    head.userData.zone = "head";
    group.add(head);

    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.17, 0.34), materials.armour);
    helmet.position.y = 1.88;
    helmet.userData.zone = "head";
    group.add(helmet);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.03), materials.visor);
    visor.position.set(0, 1.77, 0.16);
    visor.userData.zone = "head";
    group.add(visor);

    const legs: THREE.Object3D[] = [];
    const arms: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.17, 0.82, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.22), materials.body);
      leg.position.y = -0.31;
      leg.userData.zone = "body";
      hip.add(leg);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.2, 0.24), materials.armour);
      knee.position.set(0, -0.52, 0.01);
      knee.userData.zone = "body";
      hip.add(knee);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), materials.body);
      boot.position.set(0, -0.72, 0.03);
      boot.userData.zone = "body";
      hip.add(boot);
      group.add(hip);
      legs.push(hip);

      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.38, 1.44, 0);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.17), materials.armour);
      upper.position.y = -0.2;
      upper.userData.zone = "body";
      shoulder.add(upper);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.13), materials.body);
      hand.position.y = -0.44;
      hand.userData.zone = "body";
      shoulder.add(hand);
      group.add(shoulder);
      arms.push(shoulder);
    }

    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.56), enemyMats.grunt.armour);
    rifle.position.set(0.22, 1.22, 0.28);
    rifle.rotation.x = 0.12;
    group.add(rifle);
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0.22, 1.24, 0.58);
    group.add(muzzle);

    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), shadowMaterial);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    group.add(blob);

    group.userData.muzzle = muzzle;
    return { group, legs, arms };
  }

  function spawnEnemy(kind: EnemyKind) {
    const point = spawnPoints[Math.floor(random() * spawnPoints.length)];
    const position = point.clone().add(new THREE.Vector3((random() - 0.5) * 5, 0, (random() - 0.5) * 5));
    /* never spawn them behind the player's back at arm's length */
    if (position.distanceTo(player.position) < 12) {
      position.copy(point).multiplyScalar(1).add(new THREE.Vector3(0, 0, 0));
      if (position.distanceTo(player.position) < 12) position.multiplyScalar(-1);
    }
    const { group, legs, arms } = makeEnemy(kind);
    group.position.copy(position);
    group.scale.setScalar(0.02);
    scene.add(group);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.78, 24),
      new THREE.MeshBasicMaterial({ color: ENEMY_KINDS[kind].visor, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(position.x, 0.06, position.z);
    scene.add(ring);
    effects.push({ mesh: ring, life: 0.8, max: 0.8, kind: "ring" });

    const maxHp = (100 + wave * 14) * ENEMY_KINDS[kind].hp * difficulty.hp;
    const enemy: Enemy = {
      group,
      position,
      hp: maxHp,
      maxHp,
      kind,
      state: "spawn",
      timer: 0.5,
      fireTimer: 1 + random(),
      strafe: random() > 0.5 ? 1 : -1,
      phase: random() * Math.PI * 2,
      dead: false,
      legs,
      arms,
      lastSeen: 0,
    };
    group.userData.enemy = enemy;
    group.traverse((child) => {
      child.userData.enemy = enemy;
    });
    enemies.push(enemy);
  }

  /* ── combat helpers ───────────────────────────────────────────────────── */
  function hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    tempVector.copy(to).sub(from);
    const distance = tempVector.length();
    raycaster.set(from, tempVector.normalize());
    raycaster.far = distance - 0.35;
    return raycaster.intersectObjects(solidMeshes, false).length === 0;
  }

  function addTracer(from: THREE.Vector3, to: THREE.Vector3, color: string, life = 0.06) {
    const geometry = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    scene.add(line);
    effects.push({ mesh: line, life, max: life, kind: "tracer" });
  }

  function addSpark(position: THREE.Vector3, color = "#ffcf7a", count = 1) {
    for (let index = 0; index < count; index++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.05 + random() * 0.03, 5, 5), new THREE.MeshBasicMaterial({ color, transparent: true }));
      mesh.position.copy(position);
      scene.add(mesh);
      effects.push({
        mesh,
        life: 0.24,
        max: 0.24,
        kind: "spark",
        velocity: new THREE.Vector3((random() - 0.5) * 3, random() * 3, (random() - 0.5) * 3),
      });
    }
  }

  function addPopup(point: THREE.Vector3, text: string, head: boolean) {
    const projected = point.clone().project(camera);
    popups = [
      ...popups.slice(-8),
      {
        id: ++popupId,
        x: clamp(projected.x * 0.5 + 0.5, 0.05, 0.95),
        y: clamp(-projected.y * 0.5 + 0.5, 0.05, 0.9),
        text,
        head,
        life: 0.85,
      },
    ];
  }

  function emitHud() {
    const hud: HudState = {
      hp: Math.max(0, Math.round(player.hp)),
      mag: player.mag,
      reserve: player.reserve,
      wave,
      score,
      kills,
      headshots,
      alive: enemies.filter((enemy) => !enemy.dead).length + spawnQueue,
      reloading: player.reloading > 0,
      ads: player.adsAmount > 0.6,
      scope: spec.scope && player.adsAmount > 0.85,
      spread: clamp(player.ads ? spec.spreadAds / spec.spreadHip : 1, 0.2, 1),
      hitmarker,
      damage: damageFlash,
      banner: bannerTimer > 0 ? banner : "",
      feed: feed.slice(-5),
      player: { x: player.position.x, z: player.position.z, a: player.yaw },
      enemies: enemies.filter((enemy) => !enemy.dead).map((enemy) => ({ x: enemy.position.x, z: enemy.position.z })),
      fps: Math.round(fpsSmoothed),
      weapon: { name: spec.name, ammo: spec.ammoLabel, mode: spec.auto ? "AUTO" : "SEMI" },
      compass: ((Math.PI - player.yaw) * 180) / Math.PI % 360,
      popups: popups.map(({ id, x, y, text, head }) => ({ id, x, y, text, head })),
      streak: player.streak,
      waveLeft: spawnQueue + enemies.filter((enemy) => !enemy.dead).length,
      elapsed: Math.round((performance.now() - startedAt) / 1000),
    };
    options.onHud(hud);
  }

  function pushFeed(text: string, head: boolean) {
    feed = [...feed.slice(-4), { id: ++feedId, text, head }];
  }

  function reload() {
    if (player.reloading > 0 || player.mag >= spec.mag || player.reserve <= 0) return;
    player.reloading = spec.reload;
    audio.reload();
  }

  function fire() {
    if (player.reloading > 0 || player.fireCooldown > 0 || player.sprinting) return;
    if (player.mag <= 0) {
      audio.empty();
      player.fireCooldown = 0.3;
      reload();
      return;
    }
    player.mag -= 1;
    player.fireCooldown = spec.interval;
    player.shots += 1;
    audio.shot(spec.id);
    const recoilScale = player.ads ? 0.62 : 1;
    player.recoil += spec.recoil * recoilScale;
    player.recoilYaw += (random() - 0.5) * spec.recoil * 0.7 * recoilScale;
    player.kick = Math.min(1.4, player.kick + spec.kick * 0.14);

    (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 1;
    muzzleLight.intensity = spec.id === "shotgun" ? 14 : 9;

    camera.updateMatrixWorld();
    const origin = new THREE.Vector3();
    camera.getWorldPosition(origin);
    const baseDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const spreadBase = player.ads ? spec.spreadAds : spec.spreadHip;
    const spread = spreadBase * (player.grounded ? 1 : 2.1) * (player.crouching ? 0.8 : 1) + player.velocity.length() * 0.002;

    let landed = false;
    for (let pellet = 0; pellet < spec.pellets; pellet++) {
      const direction = baseDirection.clone();
      direction.x += (random() - 0.5) * spread;
      direction.y += (random() - 0.5) * spread;
      direction.z += (random() - 0.5) * spread;
      direction.normalize();

      raycaster.set(origin, direction);
      raycaster.far = 160;
      const targets: THREE.Object3D[] = [];
      for (const enemy of enemies) if (!enemy.dead) targets.push(enemy.group);
      const hits = raycaster.intersectObjects([...targets, ...solidMeshes], true);
      const end = origin.clone().add(direction.clone().multiplyScalar(160));

      if (hits.length) {
        const hit = hits[0];
        end.copy(hit.point);
        let node: THREE.Object3D | null = hit.object;
        while (node && !node.userData.enemy) node = node.parent;
        const enemy = node?.userData.enemy as Enemy | undefined;
        if (enemy && !enemy.dead) {
          const head = hit.object.userData.zone === "head";
          const distance = origin.distanceTo(hit.point);
          const falloff = distance <= spec.falloff ? 1 : clamp(1 - (distance - spec.falloff) / (spec.falloffEnd - spec.falloff), 0.42, 1);
          const damage = Math.round(spec.damage * falloff * (head ? spec.headshot : 1));
          landed = true;
          enemy.hp -= damage;
          hitmarker = 1;
          addPopup(hit.point, String(damage), head);
          addSpark(hit.point, head ? "#ff5b5b" : "#ffcf7a", head ? 3 : 1);
          if (head) audio.headshot();
          else audio.hit();
          /* they flinch when hit */
          enemy.group.position.x += direction.x * 0.03;
          enemy.group.position.z += direction.z * 0.03;
          if (enemy.hp <= 0) killEnemy(enemy, head);
        } else {
          addSpark(hit.point, "#b6c6d8", 2);
        }
      }
      if (pellet < 3) addTracer(weaponModel.muzzle.getWorldPosition(new THREE.Vector3()), end, "#ffe2a1");
    }
    /* accuracy counts shots, not pellets: one trigger pull that lands anything is a hit */
    if (landed) player.hits += 1;
  }

  function killEnemy(enemy: Enemy, head: boolean) {
    enemy.dead = true;
    enemy.state = "dying";
    enemy.timer = 0;
    kills += 1;
    player.streak += 1;
    if (head) headshots += 1;
    const base = 100 + wave * 10;
    const gain = base + (head ? 50 : 0);
    score += gain;
    pushFeed(`${head ? "HEADSHOT" : "ELIMINATED"} · ${spec.name} · +${gain}`, head);
    audio.kill();
    addSpark(enemy.position.clone().add(new THREE.Vector3(0, 1.3, 0)), "#b3261e", 5);
  }

  function damagePlayer(amount: number) {
    if (player.hp <= 0) return;
    player.hp -= amount * difficulty.damage;
    player.lastDamage = performance.now() / 1000;
    player.streak = 0;
    damageFlash = Math.min(1, damageFlash + 0.75);
    player.shake = Math.min(0.5, player.shake + 0.16);
    audio.hurt();
    if (player.hp <= 0) {
      player.hp = 0;
      running = false;
      audio.death();
      options.onDeath({
        score,
        wave,
        kills,
        headshots,
        accuracy: player.shots ? Math.round((player.hits / player.shots) * 100) : 0,
        seconds: Math.round((performance.now() - startedAt) / 1000),
      });
    }
  }

  /* ── waves ────────────────────────────────────────────────────────────── */
  function compositionFor(currentWave: number): EnemyKind[] {
    const list: EnemyKind[] = [];
    const total = 4 + currentWave * 2;
    for (let index = 0; index < total; index++) {
      const roll = random();
      if (currentWave >= 3 && roll > 0.82) list.push("heavy");
      else if (currentWave >= 2 && roll > 0.55) list.push("rusher");
      else list.push("grunt");
    }
    return list;
  }

  function beginWave() {
    wave += 1;
    spawnComposition = compositionFor(wave);
    spawnCursor = 0;
    spawnQueue = spawnComposition.length;
    spawnTimer = 0;
    waveState = "fighting";
    banner = `WAVE ${wave} · ${spawnQueue} HOSTILES`;
    bannerTimer = 2.8;
    audio.wave();
    player.reserve = Math.min(spec.reserve + 60, player.reserve + Math.ceil(spec.mag * 2.5));
    player.mag = spec.mag;
    player.reloading = 0;
  }

  function updateWaves(delta: number) {
    if (waveState === "idle") {
      waveTimer -= delta;
      if (waveTimer <= 0) beginWave();
      return;
    }
    if (waveState === "fighting") {
      if (spawnQueue > 0) {
        spawnTimer -= delta;
        const alive = enemies.filter((enemy) => !enemy.dead).length;
        const cap = Math.min(8, 4 + Math.floor(wave / 2));
        if (spawnTimer <= 0 && alive < cap) {
          spawnEnemy(spawnComposition[Math.min(spawnComposition.length - 1, spawnCursor)] ?? "grunt");
          spawnCursor += 1;
          spawnQueue -= 1;
          spawnTimer = Math.max(0.35, 0.95 - wave * 0.03);
        }
      } else if (enemies.every((enemy) => enemy.dead)) {
        waveState = "clear";
        waveTimer = 4.5;
        score += 250 * wave;
        banner = `WAVE ${wave} CLEAR · +${250 * wave}`;
        bannerTimer = 3.4;
        audio.waveClear();
        pushFeed(`WAVE ${wave} CLEAR`, true);
        player.hp = Math.min(100, player.hp + 25);
        player.reserve += Math.ceil(spec.mag * 2);
      }
    } else if (waveState === "clear") {
      waveTimer -= delta;
      if (waveTimer <= 0) beginWave();
    }
  }

  /* ── input ────────────────────────────────────────────────────────────── */
  const keys = new Set<string>();
  let touchMove = { x: 0, y: 0 };
  let touchLookId: number | null = null;
  let touchMoveId: number | null = null;
  let lastTouch = { x: 0, y: 0 };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "Tab") event.preventDefault();
    keys.add(event.code);
    if (event.code === "KeyR") reload();
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);
  const onMouseDown = (event: MouseEvent) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    if (event.button === 0) firing = true;
    if (event.button === 2) player.ads = true;
  };
  const onMouseUp = (event: MouseEvent) => {
    if (event.button === 0) firing = false;
    if (event.button === 2) player.ads = false;
  };
  let ignoreMoves = 0;
  const onMouseMove = (event: MouseEvent) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    /* the first events after a lock can carry the click distance — skip them, cap the rest */
    if (ignoreMoves > 0) {
      ignoreMoves -= 1;
      return;
    }
    if (Math.abs(event.movementX) > 320 || Math.abs(event.movementY) > 320) return;
    const dx = clamp(event.movementX, -180, 180);
    const dy = clamp(event.movementY, -180, 180);
    const sensitivity = 0.0021 * (player.ads ? 0.6 : 1);
    player.yaw -= dx * sensitivity;
    player.pitch = clamp(player.pitch - dy * sensitivity, -1.35, 1.35);
  };
  const onContextMenu = (event: Event) => event.preventDefault();
  const onPointerLockChange = () => {
    if (document.pointerLockElement === renderer.domElement) ignoreMoves = 2;
    else if (!paused && running) options.onPointerLost();
  };
  const onResize = () => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (composer) composer.setSize(width, height);
  };

  const onTouchStart = (event: TouchEvent) => {
    for (const touch of Array.from(event.changedTouches)) {
      if (touch.clientX < window.innerWidth * 0.45 && touchMoveId === null) {
        touchMoveId = touch.identifier;
        lastTouch = { x: touch.clientX, y: touch.clientY };
      } else if (touchLookId === null) {
        touchLookId = touch.identifier;
        lastTouch = { x: touch.clientX, y: touch.clientY };
      }
    }
  };
  const onTouchMove = (event: TouchEvent) => {
    event.preventDefault();
    for (const touch of Array.from(event.changedTouches)) {
      const dx = touch.clientX - lastTouch.x;
      const dy = touch.clientY - lastTouch.y;
      if (touch.identifier === touchMoveId) {
        touchMove = { x: clamp(touchMove.x + dx * 0.05, -1, 1), y: clamp(touchMove.y + dy * 0.05, -1, 1) };
        lastTouch = { x: touch.clientX, y: touch.clientY };
      } else if (touch.identifier === touchLookId) {
        player.yaw -= dx * 0.005;
        player.pitch = clamp(player.pitch - dy * 0.005, -1.35, 1.35);
        lastTouch = { x: touch.clientX, y: touch.clientY };
      }
    }
  };
  const onTouchEnd = (event: TouchEvent) => {
    for (const touch of Array.from(event.changedTouches)) {
      if (touch.identifier === touchMoveId) {
        touchMoveId = null;
        touchMove = { x: 0, y: 0 };
      }
      if (touch.identifier === touchLookId) touchLookId = null;
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", onResize);
  renderer.domElement.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("mousemove", onMouseMove);
  renderer.domElement.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("pointerlockchange", onPointerLockChange);
  renderer.domElement.addEventListener("touchstart", onTouchStart, { passive: true });
  renderer.domElement.addEventListener("touchmove", onTouchMove, { passive: false });
  renderer.domElement.addEventListener("touchend", onTouchEnd, { passive: true });

  /* ── movement ─────────────────────────────────────────────────────────── */
  function resolveCollisions(position: THREE.Vector3, radius: number, feet: number) {
    for (const box of colliders) {
      if (feet > box.top - 0.08) continue;
      const nearestX = clamp(position.x, box.x1, box.x2);
      const nearestZ = clamp(position.z, box.z1, box.z2);
      const dx = position.x - nearestX;
      const dz = position.z - nearestZ;
      const distanceSquared = dx * dx + dz * dz;
      if (distanceSquared > radius * radius) continue;
      if (distanceSquared > 1e-6) {
        const distance = Math.sqrt(distanceSquared);
        position.x += (dx / distance) * (radius - distance);
        position.z += (dz / distance) * (radius - distance);
      } else {
        const left = position.x - box.x1;
        const right = box.x2 - position.x;
        const back = position.z - box.z1;
        const front = box.z2 - position.z;
        const smallest = Math.min(left, right, back, front);
        if (smallest === left) position.x = box.x1 - radius;
        else if (smallest === right) position.x = box.x2 + radius;
        else if (smallest === back) position.z = box.z1 - radius;
        else position.z = box.z2 + radius;
      }
    }
    const limit = map.size - 1.4;
    position.x = clamp(position.x, -limit, limit);
    position.z = clamp(position.z, -limit, limit);
  }

  function updatePlayer(delta: number) {
    const forward = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - touchMove.y;
    const strafe = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + touchMove.x;
    player.crouching = keys.has("ControlLeft") || keys.has("KeyC");
    player.sprinting =
      (keys.has("ShiftLeft") || keys.has("ShiftRight")) &&
      !player.crouching &&
      !player.ads &&
      !firing &&
      (forward > 0.2 || Math.hypot(strafe, forward) > 0.2);
    const speed = player.crouching ? CROUCH_SPEED : player.sprinting ? SPRINT : WALK;

    const forwardVector = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const rightVector = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const wish = new THREE.Vector3().addScaledVector(forwardVector, forward).addScaledVector(rightVector, strafe);
    if (wish.lengthSq() > 1) wish.normalize();

    const smoothing = player.grounded ? 14 : 3.5;
    player.velocity.x += (wish.x * speed - player.velocity.x) * Math.min(1, smoothing * delta);
    player.velocity.z += (wish.z * speed - player.velocity.z) * Math.min(1, smoothing * delta);

    if ((keys.has("Space") || keys.has("KeyJ")) && player.grounded) {
      player.velocity.y = JUMP;
      player.grounded = false;
    }
    player.velocity.y -= GRAVITY * delta;

    player.position.x += player.velocity.x * delta;
    player.position.z += player.velocity.z * delta;
    player.position.y += player.velocity.y * delta;

    const eye = player.crouching ? CROUCH_EYE : EYE;
    resolveCollisions(player.position, RADIUS, player.position.y - eye);
    if (player.position.y <= eye) {
      if (!player.grounded && player.velocity.y < -6) {
        audio.land();
        player.shake = Math.min(0.4, player.shake + 0.12);
      }
      player.position.y = eye;
      player.velocity.y = 0;
      player.grounded = true;
    }

    const planarSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    if (player.grounded && planarSpeed > 0.6) {
      const previous = player.bob;
      player.bob += delta * planarSpeed * (player.sprinting ? 2.2 : 1.55);
      if (Math.floor(previous / Math.PI) !== Math.floor(player.bob / Math.PI)) audio.step(player.sprinting);
    }

    /* view */
    player.recoil *= Math.pow(0.0001, delta);
    player.recoilYaw *= Math.pow(0.0001, delta);
    player.shake *= Math.pow(0.00002, delta);
    player.kick = Math.max(0, player.kick - delta * 5.5);
    player.adsAmount += ((player.ads && player.reloading <= 0 ? 1 : 0) - player.adsAmount) * Math.min(1, delta * 11);

    const bobAmount = player.grounded ? Math.sin(player.bob) * 0.02 * Math.min(1, planarSpeed / WALK) : 0;
    const sway = player.grounded ? Math.cos(player.bob * 0.5) * 0.012 : 0;
    camera.position.set(
      player.position.x + sway * 0.4,
      player.position.y + bobAmount + player.shake * (random() - 0.5) * 0.35,
      player.position.z,
    );
    camera.rotation.set(
      player.pitch + player.recoil + player.shake * (random() - 0.5) * 0.4,
      player.yaw + player.recoilYaw + player.shake * (random() - 0.5) * 0.4,
      player.sprinting ? -0.035 : 0,
    );
    const targetFov = 80 - (80 - spec.adsFov) * player.adsAmount;
    camera.fov += (targetFov - camera.fov) * Math.min(1, delta * 12);
    camera.updateProjectionMatrix();

    /* weapon pose */
    const hip = spec.hip;
    const ads = spec.ads;
    const pose = new THREE.Vector3(
      hip[0] + (ads[0] - hip[0]) * player.adsAmount + Math.cos(player.bob * 0.5) * 0.006 * (1 - player.adsAmount),
      hip[1] + (ads[1] - hip[1]) * player.adsAmount + Math.sin(player.bob) * 0.007 * (1 - player.adsAmount) - (player.reloading > 0 ? 0.12 : 0),
      hip[2] + (ads[2] - hip[2]) * player.adsAmount + player.kick * 0.05,
    );
    if (player.sprinting) pose.set(hip[0] + 0.12, hip[1] - 0.05, hip[2] + 0.1);
    weapon.position.lerp(pose, Math.min(1, delta * 18));
    weapon.rotation.x = -player.kick * 0.14 + (player.reloading > 0 ? 0.35 : 0);
    weapon.rotation.z = (player.reloading > 0 ? 0.3 : 0.02) + (player.sprinting ? 0.28 : 0);
    weapon.rotation.y = player.sprinting ? 0.24 : 0.035;
    weapon.visible = !(spec.scope && player.adsAmount > 0.82);
    (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (muzzleFlash.material as THREE.MeshBasicMaterial).opacity - delta * 16);
    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - delta * 90);

    /* weapon state */
    player.fireCooldown = Math.max(0, player.fireCooldown - delta);
    if (player.reloading > 0) {
      player.reloading -= delta;
      if (player.reloading <= 0) {
        const needed = spec.mag - player.mag;
        const taken = Math.min(needed, player.reserve);
        player.mag += taken;
        player.reserve -= taken;
        player.reloading = 0;
      }
    }
    if (firing && spec.auto) fire();
    else if (firing && player.fireCooldown <= 0) fire();

    if (performance.now() / 1000 - player.lastDamage > 5 && player.hp > 0 && player.hp < 100) {
      player.hp = Math.min(100, player.hp + 14 * delta);
    }
    damageFlash = Math.max(0, damageFlash - delta * 1.5);
    hitmarker = Math.max(0, hitmarker - delta * 3.4);
    bannerTimer = Math.max(0, bannerTimer - delta);
    for (let index = popups.length - 1; index >= 0; index--) {
      popups[index].life -= delta;
      if (popups[index].life <= 0) popups.splice(index, 1);
    }
  }

  function updateEnemies(delta: number) {
    const now = performance.now() / 1000;
    for (const enemy of enemies) {
      if (enemy.state === "dying") {
        enemy.timer += delta;
        enemy.group.rotation.x = Math.min(Math.PI / 2.2, enemy.group.rotation.x + delta * 4.5);
        enemy.group.position.y = Math.max(-1.4, enemy.group.position.y - delta * 1.1);
        if (enemy.timer > 1.6) {
          scene.remove(enemy.group);
          enemy.group.traverse((child) => {
            if (child instanceof THREE.Mesh) child.geometry.dispose();
          });
        }
        continue;
      }

      if (enemy.state === "spawn") {
        enemy.timer -= delta;
        const progress = 1 - Math.max(0, enemy.timer) / 0.5;
        enemy.group.scale.setScalar((0.2 + progress * 0.8) * ENEMY_KINDS[enemy.kind].scale);
        if (enemy.timer <= 0) enemy.state = "chase";
        continue;
      }

      const toPlayer = tempVector.copy(player.position).setY(0).sub(enemy.position);
      const distance = toPlayer.length();
      toPlayer.normalize();
      const eyePosition = enemy.position.clone().setY(1.55 * ENEMY_KINDS[enemy.kind].scale);
      const visible = hasLineOfSight(eyePosition, player.position) && distance < 46;
      if (visible) enemy.lastSeen = now;

      /* face the player: the model looks down +Z, so atan2(x,z) aims it correctly */
      const facing = Math.atan2(toPlayer.x, toPlayer.z);
      let difference = facing - enemy.group.rotation.y;
      while (difference > Math.PI) difference -= Math.PI * 2;
      while (difference < -Math.PI) difference += Math.PI * 2;
      enemy.group.rotation.y += difference * Math.min(1, delta * 7);
      enemy.phase += delta;

      const setup = ENEMY_KINDS[enemy.kind];
      let moving = false;

      if (visible && distance < 30) {
        enemy.state = "attack";
        const ideal = enemy.kind === "rusher" ? 4.5 : enemy.kind === "heavy" ? 12 : 9;
        const push = distance > ideal + 2 ? 1 : distance < ideal - 2 ? -1 : 0;
        const strafeDirection = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(enemy.strafe);
        const move = new THREE.Vector3()
          .addScaledVector(toPlayer, push * 2.6)
          .addScaledVector(strafeDirection, Math.sin(enemy.phase * 1.5) * 1.7);
        enemy.position.addScaledVector(move, delta);
        moving = move.lengthSq() > 0.2;
        resolveCollisions(enemy.position, 0.46, 0);
        enemy.group.position.x = enemy.position.x;
        enemy.group.position.z = enemy.position.z;

        enemy.fireTimer -= delta;
        if (enemy.fireTimer <= 0) {
          enemy.fireTimer = Math.max(0.45, setup.fireGap - wave * 0.045) + random() * 0.5;
          audio.enemyShot();
          const muzzle = (enemy.group.userData.muzzle as THREE.Object3D).getWorldPosition(new THREE.Vector3());
          const accuracy = clamp(0.6 - wave * 0.018 + difficulty.accuracy, 0.26, 0.76);
          const aimPoint = player.position
            .clone()
            .add(new THREE.Vector3((random() - 0.5) * 1.5, -0.2 + (random() - 0.5) * 1.2, (random() - 0.5) * 1.5));
          addTracer(muzzle, aimPoint, "#ff7a45", 0.08);
          addSpark(muzzle, "#ffb27a", 1);
          if (random() < accuracy) damagePlayer((4.5 + wave * 0.65 + random() * 3.5) * setup.damage);
        }
      } else {
        enemy.state = "chase";
        const wander = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(Math.sin(enemy.phase * 0.9) * 0.45);
        const move = new THREE.Vector3().addScaledVector(toPlayer, setup.speed * difficulty.speed).add(wander);
        const before = enemy.position.clone();
        enemy.position.addScaledVector(move, delta);
        resolveCollisions(enemy.position, 0.46, 0);
        if (before.distanceToSquared(enemy.position) < 1e-5) {
          const tangent = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(enemy.strafe);
          enemy.position.addScaledVector(tangent, delta * 2.6);
          resolveCollisions(enemy.position, 0.46, 0);
        }
        moving = true;
        enemy.group.position.x = enemy.position.x;
        enemy.group.position.z = enemy.position.z;
      }

      for (const other of enemies) {
        if (other === enemy || other.dead) continue;
        const away = enemy.position.clone().sub(other.position);
        away.y = 0;
        const gap = away.length();
        if (gap > 0.001 && gap < 0.95) {
          enemy.position.addScaledVector(away.normalize(), (0.95 - gap) * 0.5);
          enemy.group.position.x = enemy.position.x;
          enemy.group.position.z = enemy.position.z;
        }
      }

      /* walk cycle */
      const stride = Math.sin(enemy.phase * (moving ? 7.5 : 1.6));
      const swing = moving ? 0.62 : 0.06;
      enemy.legs[0].rotation.x = stride * swing;
      enemy.legs[1].rotation.x = -stride * swing;
      enemy.arms[0].rotation.x = -stride * swing * 0.45 - 0.55;
      enemy.arms[1].rotation.x = stride * swing * 0.25 - 0.7;
      enemy.group.position.y = Math.abs(stride) * 0.035;
      enemy.group.rotation.z = stride * 0.02;
    }

    /* visor pulse shared per kind */
    for (const kind of Object.keys(ENEMY_KINDS) as EnemyKind[]) {
      enemyMats[kind].visor.emissiveIntensity = 1.3 + Math.sin(now * 4.5) * 0.5;
    }

    for (let index = enemies.length - 1; index >= 0; index--) {
      if (enemies[index].state === "dying" && enemies[index].timer > 1.6) enemies.splice(index, 1);
    }
  }

  function updateEffects(delta: number) {
    for (let index = effects.length - 1; index >= 0; index--) {
      const effect = effects[index];
      effect.life -= delta;
      const fraction = Math.max(0, effect.life / effect.max);
      const material = (effect.mesh as THREE.Mesh).material as THREE.Material & { opacity?: number };
      if (material && typeof material.opacity === "number") material.opacity = fraction;
      if (effect.kind === "spark" && effect.velocity) {
        effect.velocity.y -= 9 * delta;
        effect.mesh.position.addScaledVector(effect.velocity, delta);
      }
      if (effect.kind === "ring") effect.mesh.scale.setScalar(1 + (1 - fraction) * 3);
      if (effect.life <= 0) {
        scene.remove(effect.mesh);
        if (effect.mesh instanceof THREE.Mesh || effect.mesh instanceof THREE.Line) {
          effect.mesh.geometry.dispose();
          const mat = effect.mesh.material;
          if (Array.isArray(mat)) mat.forEach((one) => one.dispose());
          else mat.dispose();
        }
        effects.splice(index, 1);
      }
    }
  }

  /* ── post-processing ──────────────────────────────────────────────────── */
  let composer: EffectComposer | null = null;
  function buildComposer() {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const built = new EffectComposer(renderer);
    built.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.5, 0.65, 0.85);
    built.addPass(bloom);
    built.addPass(new OutputPass());
    built.setSize(width, height);
    composer = built;
  }
  if (bloomOn) {
    try {
      buildComposer();
    } catch {
      composer = null;
      bloomOn = false;
    }
  }


  function render() {
    if (bloomOn && composer) composer.render();
    else renderer.render(scene, camera);
  }

  /* Adaptive quality. Weak GPU or software rendering? Shed load one step at a time:
     bloom, then resolution, then the far lamps. Never goes back up mid-match. */
  function setTier(next: number) {
    if (next <= tier) return;
    tier = next;
    perf.tier = tier;
    if (tier >= 1) {
      bloomOn = false;
      composer = null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.2));
    }
    if (tier >= 2) renderer.setPixelRatio(1);
    if (tier >= 3) renderer.setPixelRatio(0.75);
    if (tier >= 4) renderer.setPixelRatio(0.55);
  }

  if (new URLSearchParams(window.location.search).get("q") === "low") setTier(4);
  beginWave();
  onResize();

  let frame = 0;
  let last = performance.now();

  function loop() {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    const now = performance.now();
    const raw = Math.max(0.2, now - last);
    last = now;
    const delta = Math.min(0.05, raw / 1000);
    perf.frame = perf.frame * 0.85 + raw * 0.15;
    if (paused) {
      render();
      return;
    }
    fpsSmoothed = 1000 / Math.max(1, perf.frame);
    if (!forceBloom && now - startedAt > 2200) {
      if (perf.frame > 58) setTier(3);
      else if (perf.frame > 40) setTier(2);
      else if (perf.frame > 24) setTier(1);
    }

    const t0 = performance.now();
    updatePlayer(delta);
    updateEnemies(delta);
    updateWaves(delta);
    updateEffects(delta);
    beacon.rotation.y += delta * 0.8;
    const t1 = performance.now();
    render();
    const t2 = performance.now();
    perf.update = perf.update * 0.9 + (t1 - t0) * 0.1;
    perf.render = perf.render * 0.9 + (t2 - t1) * 0.1;

    hudTimer += delta;
    if (hudTimer > 0.08) {
      hudTimer = 0;
      emitHud();
    }
  }

  frame = requestAnimationFrame(loop);
  emitHud();

  /* debug hook: lets the test rig look at the running scene */
  /* debug helpers used by the automated playtest rig (and handy for demos):
     stand a few metres from a live enemy with clear line of sight, aimed at the chest or head */
  const debugOps = {
    scene,
    camera,
    renderer,
    player,
    colliders,
    enemies,
    solidMeshes,
    map,
    wave: () => wave,
    perf,
    focusEnemy(index = 0, aimHead = false) {
      const alive = enemies.filter((enemy) => !enemy.dead && enemy.state !== "spawn");
      const enemy = alive[Math.min(index, alive.length - 1)];
      if (!enemy) return false;
      const eye = enemy.position.clone().setY(aimHead ? 1.78 : 1.25);
      for (const [dx, dz] of [[0, 6], [5, 5], [-5, 5], [6, 0], [-6, 0], [0, -6], [5, -5], [-5, -5]] as [number, number][]) {
        const spot = new THREE.Vector3(enemy.position.x + dx, EYE, enemy.position.z + dz);
        if (Math.abs(spot.x) > map.size - 2 || Math.abs(spot.z) > map.size - 2) continue;
        if (!hasLineOfSight(spot, eye)) continue;
        player.position.copy(spot);
        player.velocity.set(0, 0, 0);
        const forward = eye.clone().sub(spot);
        player.yaw = Math.atan2(-forward.x, -forward.z);
        player.pitch = Math.atan2(forward.y, Math.hypot(forward.x, forward.z));
        player.ads = false;
        return true;
      }
      /* nothing clear: stand back and look at them anyway */
      player.position.set(enemy.position.x, EYE, enemy.position.z + 7);
      const forward = eye.clone().sub(player.position);
      player.yaw = Math.atan2(-forward.x, -forward.z);
      player.pitch = Math.atan2(forward.y, Math.hypot(forward.x, forward.z));
      return false;
    },
    debugKill() {
      damagePlayer(999);
      return true;
    },
    spawnForTest(kind: "grunt" | "rusher" | "heavy" = "grunt") {
      spawnEnemy(kind);
      return enemies.length;
    },
  };
  (window as unknown as { __ops?: unknown }).__ops = debugOps;

  return {
    pause() {
      paused = true;
      firing = false;
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    },
    resume() {
      paused = false;
      last = performance.now();
      audio.resume();
    },
    setFiring(value: boolean) {
      firing = value;
    },
    setAds(value: boolean) {
      player.ads = value;
    },
    lockPointer() {
      audio.resume();
      const element = renderer.domElement as HTMLCanvasElement & {
        requestPointerLock: (options?: { unadjustedMovement?: boolean }) => Promise<void> | void;
      };
      try {
        const result = element.requestPointerLock({ unadjustedMovement: true });
        if (result && typeof (result as Promise<void>).catch === "function") (result as Promise<void>).catch(() => element.requestPointerLock());
      } catch {
        element.requestPointerLock();
      }
    },
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      renderer.domElement.removeEventListener("mousedown", onMouseDown);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      renderer.domElement.removeEventListener("touchstart", onTouchStart);
      renderer.domElement.removeEventListener("touchmove", onTouchMove);
      renderer.domElement.removeEventListener("touchend", onTouchEnd);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      composer?.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach((one) => one.dispose());
          else material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      audio.dispose();
    },
  };
}
