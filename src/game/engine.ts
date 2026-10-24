import * as THREE from "three";

import { GameAudio } from "./audio";

/* Zin Ops — a wave shooter that runs entirely in the browser on three.js.
   Arena, weapon, recoil, health regen, waves, AI: all built here, no assets to download,
   no server work, nothing to pay for. Pointer lock on desktop, thumbs on a phone. */

export type HudState = {
  hp: number;
  mag: number;
  reserve: number;
  wave: number;
  score: number;
  kills: number;
  alive: number;
  reloading: boolean;
  ads: boolean;
  spread: number;
  hitmarker: number;
  damage: number;
  banner: string;
  feed: { id: number; text: string; head: boolean }[];
  player: { x: number; z: number; a: number };
  enemies: { x: number; z: number }[];
  fps: number;
};

export type GameResult = { score: number; wave: number; kills: number; accuracy: number; seconds: number };

export type GameHandle = {
  pause: () => void;
  resume: () => void;
  dispose: () => void;
  setFiring: (firing: boolean) => void;
  setAds: (ads: boolean) => void;
  lockPointer: () => void;
};

type Options = {
  onHud: (hud: HudState) => void;
  onDeath: (result: GameResult) => void;
  onPointerLost: () => void;
};

const EYE = 1.68;
const CROUCH_EYE = 1.05;
const RADIUS = 0.42;
const ARENA = 32;
const GRAVITY = 24;
const JUMP = 7.4;
const WALK = 5.4;
const SPRINT = 8.1;
const CROUCH_SPEED = 2.6;
const MAG_SIZE = 30;
const RELOAD_TIME = 1.75;
const FIRE_INTERVAL = 0.092;
const DAMAGE = 26;
const HEAD_MULTIPLIER = 2.6;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Box = { x1: number; z1: number; x2: number; z2: number; top: number };

type Enemy = {
  group: THREE.Group;
  position: THREE.Vector3;
  hp: number;
  state: "spawn" | "chase" | "attack" | "dying";
  timer: number;
  fireTimer: number;
  strafe: number;
  phase: number;
  dead: boolean;
};

function gridTexture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#41474f";
  ctx.fillRect(0, 0, size, size);
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, "rgba(255,255,255,0.05)");
  gradient.addColorStop(1, "rgba(0,0,0,0.16)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  for (let index = 0; index < 1400; index++) {
    const shade = 52 + Math.random() * 46;
    ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 8},0.5)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  ctx.strokeStyle = "rgba(209,254,23,0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 24);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function startGame(container: HTMLElement, options: Options): GameHandle {
  const audio = new GameAudio();
  const random = mulberry32(0x5eed + Math.floor(Math.random() * 1000));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0b0e12");
  scene.fog = new THREE.Fog("#0d1218", 42, 98);

  const camera = new THREE.PerspectiveCamera(78, 1, 0.05, 220);
  camera.rotation.order = "YXZ";

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.domElement.className = "ops-canvas";
  container.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight("#b9cbe6", "#1a2028", 2.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#ffe9c7", 2.4);
  sun.position.set(18, 30, 10);
  scene.add(sun);
  const fill = new THREE.DirectionalLight("#7fa8ff", 0.85);
  fill.position.set(-22, 14, -16);
  scene.add(fill);
  /* four lamps over the arena so the far corners are not a black void */
  for (const [lx, lz] of [[-16, -16], [16, -16], [-16, 16], [16, 16]] as [number, number][]) {
    const post = new THREE.PointLight("#cfe0ff", 42, 34, 2);
    post.position.set(lx, 6.2, lz);
    scene.add(post);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.1), new THREE.MeshBasicMaterial({ color: "#eaf2ff" }));
    bulb.position.set(lx, 6.3, lz);
    scene.add(bulb);
  }
  const lamp = new THREE.PointLight("#d1fe17", 22, 26, 2);
  lamp.position.set(0, 4.2, 0);
  scene.add(lamp);

  const colliders: Box[] = [];
  const solidMeshes: THREE.Mesh[] = [];
  const spawnPoints: THREE.Vector3[] = [];

  const concrete = new THREE.MeshStandardMaterial({ color: "#5a636e", roughness: 0.95, metalness: 0.05 });
  const concreteDark = new THREE.MeshStandardMaterial({ color: "#3a4250", roughness: 1 });
  const crate = new THREE.MeshStandardMaterial({ color: "#967a4c", roughness: 0.85 });
  const containerMat = new THREE.MeshStandardMaterial({ color: "#a8512f", roughness: 0.7, metalness: 0.25 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2.4, ARENA * 2.4), new THREE.MeshStandardMaterial({ map: gridTexture(), roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  function addBox(x: number, z: number, width: number, depth: number, height: number, material: THREE.Material, y = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y + height / 2, z);
    scene.add(mesh);
    solidMeshes.push(mesh);
    colliders.push({ x1: x - width / 2, z1: z - depth / 2, x2: x + width / 2, z2: z + depth / 2, top: y + height });
    return mesh;
  }

  /* Perimeter */
  const wallHeight = 7;
  addBox(0, -ARENA, ARENA * 2, 1.4, wallHeight, concrete);
  addBox(0, ARENA, ARENA * 2, 1.4, wallHeight, concrete);
  addBox(-ARENA, 0, 1.4, ARENA * 2, wallHeight, concrete);
  addBox(ARENA, 0, 1.4, ARENA * 2, wallHeight, concrete);

  /* Interior: crates, containers, barriers, a few pillars */
  const layout: [number, number, number, number, number, THREE.Material][] = [];
  for (let index = 0; index < 16; index++) {
    const angle = (index / 16) * Math.PI * 2 + random() * 0.3;
    const radius = 8 + random() * 17;
    const size = 1.4 + random() * 2.1;
    layout.push([Math.cos(angle) * radius, Math.sin(angle) * radius, size, size, size * (0.7 + random() * 0.9), crate]);
  }
  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2 + 0.6;
    const radius = 14 + random() * 9;
    layout.push([Math.cos(angle) * radius, Math.sin(angle) * radius, 3.2, 6.4 + random() * 3, 3.6, containerMat]);
  }
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2 + random();
    const radius = 6 + random() * 20;
    layout.push([Math.cos(angle) * radius, Math.sin(angle) * radius, 4.4, 0.6, 1.1, concreteDark]);
  }
  for (const [x, z, width, depth, height, material] of layout) {
    /* never let the random layout box the player in at spawn */
    if (Math.hypot(x, z) < 4.5) continue;
    if (Math.hypot(x, z - 6) < 7.5) continue;
    addBox(x, z, width, depth, height, material);
  }
  /* Low cover around the centre so the player can break line of sight */
  addBox(-3.4, -3.4, 2.4, 1.1, 1.1, concreteDark);
  addBox(3.4, 3.4, 2.4, 1.1, 1.1, concreteDark);
  addBox(-3.4, 3.4, 1.1, 2.4, 1.1, concreteDark);
  addBox(3.4, -3.4, 1.1, 2.4, 1.1, concreteDark);

  /* Centre beacon: a landmark you can orient by */
  const beaconMat = new THREE.MeshStandardMaterial({ color: "#9fbf12", emissive: "#5d7300", emissiveIntensity: 0.45, roughness: 0.5 });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 3.6, 12), beaconMat);
  beacon.position.set(0, 1.8, 0);
  scene.add(beacon);
  colliders.push({ x1: -0.3, z1: -0.3, x2: 0.3, z2: 0.3, top: 3.6 });
  solidMeshes.push(beacon);

  for (let index = 0; index < 10; index++) {
    const angle = (index / 10) * Math.PI * 2;
    spawnPoints.push(new THREE.Vector3(Math.cos(angle) * (ARENA - 5), 0, Math.sin(angle) * (ARENA - 5)));
  }

  /* ── weapon ─────────────────────────────────────────────────────────────── */
  const weapon = new THREE.Group();
  const weaponModel = new THREE.Group();
  weaponModel.position.z = -0.2;
  weaponModel.scale.setScalar(0.76);
  weapon.add(weaponModel);
  const gunMat = new THREE.MeshStandardMaterial({ color: "#2a3038", roughness: 0.5, metalness: 0.7 });
  const gunMatLight = new THREE.MeshStandardMaterial({ color: "#454e59", roughness: 0.55, metalness: 0.55 });
  const part = (width: number, height: number, depth: number, x: number, y: number, z: number, material = gunMat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    weaponModel.add(mesh);
    return mesh;
  };
  part(0.06, 0.075, 0.34, 0, 0, -0.12); // receiver
  part(0.028, 0.028, 0.3, 0, 0.008, -0.4); // barrel
  part(0.036, 0.036, 0.08, 0, 0.009, -0.56, gunMatLight); // muzzle brake
  part(0.05, 0.14, 0.07, 0, -0.1, -0.17); // magazine
  part(0.042, 0.1, 0.05, 0, -0.095, 0.02); // grip
  part(0.05, 0.065, 0.14, 0, -0.008, 0.1, gunMatLight); // stock
  part(0.03, 0.035, 0.03, 0, 0.055, -0.2, gunMatLight); // sight
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: "#ff3b3b" }));
  dot.position.set(0, 0.062, -0.42);
  weaponModel.add(dot);
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 8, 8),
    new THREE.MeshBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0 }),
  );
  muzzleFlash.position.set(0, 0.009, -0.62);
  weaponModel.add(muzzleFlash);
  const muzzleLight = new THREE.PointLight("#ffbe55", 0, 7, 2);
  muzzleLight.position.copy(muzzleFlash.position);
  weaponModel.add(muzzleLight);
  weapon.position.set(0.19, -0.185, -0.36);
  camera.add(weapon);
  scene.add(camera);

  /* ── player ─────────────────────────────────────────────────────────────── */
  const player = {
    position: new THREE.Vector3(0, EYE, 6),
    velocity: new THREE.Vector3(),
    yaw: Math.PI,
    pitch: 0,
    hp: 100,
    mag: MAG_SIZE,
    reserve: 120,
    reloading: 0,
    fireCooldown: 0,
    recoil: 0,
    recoilYaw: 0,
    lastDamage: -10,
    crouching: false,
    sprinting: false,
    ads: false,
    adsAmount: 0,
    grounded: true,
    bob: 0,
    shots: 0,
    hits: 0,
  };

  /* ── state ──────────────────────────────────────────────────────────────── */
  let running = true;
  let paused = false;
  let firing = false;
  let wave = 0;
  let score = 0;
  let kills = 0;
  let hitmarker = 0;
  let damageFlash = 0;
  let banner = "";
  let bannerTimer = 0;
  let waveState: "idle" | "spawning" | "fighting" | "clear" = "idle";
  let spawnQueue = 0;
  let spawnTimer = 0;
  let waveTimer = 0;
  let feed: { id: number; text: string; head: boolean }[] = [];
  let feedId = 0;
  const startedAt = performance.now();
  let hudTimer = 0;
  let fpsSmoothed = 60;
  let qualityDropped = false;

  const enemies: Enemy[] = [];
  const effects: { mesh: THREE.Object3D; life: number; max: number; velocity?: THREE.Vector3; kind: "spark" | "tracer" | "ring" }[] = [];

  /* ── enemy model ────────────────────────────────────────────────────────── */
  const enemyBody = new THREE.MeshStandardMaterial({ color: "#2b323c", roughness: 0.75, metalness: 0.2 });
  const enemyArmour = new THREE.MeshStandardMaterial({ color: "#525d6b", roughness: 0.6, metalness: 0.35 });
  const enemyVisor = new THREE.MeshStandardMaterial({ color: "#ff6a2b", emissive: "#ff4d00", emissiveIntensity: 1.4, roughness: 0.4 });

  function makeEnemy(): { group: THREE.Group; head: THREE.Mesh } {
    const group = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.78, 0.36), enemyBody);
    torso.position.y = 1.16;
    torso.userData.zone = "body";
    group.add(torso);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.3, 0.4), enemyArmour);
    chest.position.y = 1.34;
    chest.userData.zone = "body";
    group.add(chest);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), enemyBody);
    head.position.y = 1.71;
    head.userData.zone = "head";
    group.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.03), enemyVisor);
    visor.position.set(0, 1.72, -0.16);
    group.add(visor);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.18), enemyArmour);
      arm.position.set(side * 0.4, 1.16, -0.02);
      arm.userData.zone = "body";
      group.add(arm);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.76, 0.22), enemyBody);
      leg.position.set(side * 0.17, 0.38, 0);
      leg.userData.zone = "body";
      group.add(leg);
    }
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.44), enemyArmour);
    rifle.position.set(0.3, 1.28, -0.24);
    group.add(rifle);
    return { group, head: head as THREE.Mesh };
  }

  function spawnEnemy() {
    const point = spawnPoints[Math.floor(random() * spawnPoints.length)];
    const jitter = new THREE.Vector3((random() - 0.5) * 6, 0, (random() - 0.5) * 6);
    const position = point.clone().add(jitter);
    const { group } = makeEnemy();
    group.position.copy(position);
    group.scale.setScalar(0.01);
    scene.add(group);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.72, 24),
      new THREE.MeshBasicMaterial({ color: "#ff4d00", transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(position.x, 0.06, position.z);
    scene.add(ring);
    effects.push({ mesh: ring, life: 0.7, max: 0.7, kind: "ring" });

    const enemy: Enemy = {
      group,
      position,
      hp: 100 + wave * 12,
      state: "spawn",
      timer: 0.45,
      fireTimer: 0.9 + random() * 0.9,
      strafe: random() > 0.5 ? 1 : -1,
      phase: random() * Math.PI * 2,
      dead: false,
    };
    group.userData.enemy = enemy;
    enemies.push(enemy);
  }

  /* ── combat helpers ─────────────────────────────────────────────────────── */
  const raycaster = new THREE.Raycaster();
  const tempVector = new THREE.Vector3();

  function hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    tempVector.copy(to).sub(from);
    const distance = tempVector.length();
    raycaster.set(from, tempVector.normalize());
    raycaster.far = distance - 0.35;
    const blocked = raycaster.intersectObjects(solidMeshes, false);
    return blocked.length === 0;
  }

  function addTracer(from: THREE.Vector3, to: THREE.Vector3, color: string) {
    const geometry = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    scene.add(line);
    effects.push({ mesh: line, life: 0.07, max: 0.07, kind: "tracer" });
  }

  function addSpark(position: THREE.Vector3, color = "#ffcf7a") {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color, transparent: true }));
    mesh.position.copy(position);
    scene.add(mesh);
    effects.push({ mesh, life: 0.22, max: 0.22, kind: "spark", velocity: new THREE.Vector3((random() - 0.5) * 2, random() * 2.4, (random() - 0.5) * 2) });
  }

  function emitHud() {
    const hud: HudState = {
      hp: Math.max(0, Math.round(player.hp)),
      mag: player.mag,
      reserve: player.reserve,
      wave,
      score,
      kills,
      alive: enemies.filter((enemy) => !enemy.dead).length + spawnQueue,
      reloading: player.reloading > 0,
      ads: player.ads,
      spread: player.ads ? 0.25 : 1,
      hitmarker,
      damage: damageFlash,
      banner: bannerTimer > 0 ? banner : "",
      feed: feed.slice(-4),
      player: { x: player.position.x, z: player.position.z, a: player.yaw },
      enemies: enemies.filter((enemy) => !enemy.dead).map((enemy) => ({ x: enemy.position.x, z: enemy.position.z })),
      fps: Math.round(fpsSmoothed),
    };
    options.onHud(hud);
  }

  function pushFeed(text: string, head: boolean) {
    feed = [...feed.slice(-3), { id: ++feedId, text, head }];
  }

  function reload() {
    if (player.reloading > 0 || player.mag >= MAG_SIZE || player.reserve <= 0) return;
    player.reloading = RELOAD_TIME;
    audio.reload();
  }

  function fire() {
    if (player.reloading > 0 || player.fireCooldown > 0) return;
    if (player.mag <= 0) {
      audio.empty();
      player.fireCooldown = 0.25;
      reload();
      return;
    }
    player.mag -= 1;
    player.fireCooldown = FIRE_INTERVAL;
    player.shots += 1;
    audio.shot();
    player.recoil += player.ads ? 0.006 : 0.011;
    player.recoilYaw += (random() - 0.5) * (player.ads ? 0.004 : 0.009);
    muzzleFlash.material.opacity = 1;
    muzzleLight.intensity = 6;

    camera.updateMatrixWorld();
    const origin = new THREE.Vector3();
    camera.getWorldPosition(origin);
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const spread = (player.ads ? 0.004 : player.sprinting ? 0.03 : 0.012) + (player.grounded ? 0 : 0.02);
    direction.x += (random() - 0.5) * spread;
    direction.y += (random() - 0.5) * spread;
    direction.z += (random() - 0.5) * spread;
    direction.normalize();

    raycaster.set(origin, direction);
    raycaster.far = 120;
    const targets: THREE.Object3D[] = [];
    for (const enemy of enemies) if (!enemy.dead) targets.push(enemy.group);
    const hits = raycaster.intersectObjects([...targets, ...solidMeshes], true);
    const end = origin.clone().add(direction.clone().multiplyScalar(120));

    if (hits.length) {
      const hit = hits[0];
      end.copy(hit.point);
      const owner = (() => {
        let node: THREE.Object3D | null = hit.object;
        while (node && !node.userData.enemy) node = node.parent;
        return node as THREE.Object3D | null;
      })();
      if (owner?.userData.enemy) {
        const enemy = owner.userData.enemy as Enemy;
        const head = hit.object.userData.zone === "head";
        if (!enemy.dead) {
          player.hits += 1;
          enemy.hp -= DAMAGE * (head ? HEAD_MULTIPLIER : 1);
          hitmarker = 1;
          addSpark(hit.point, head ? "#ff5b5b" : "#ffcf7a");
          if (head) audio.headshot();
          else audio.hit();
          if (enemy.hp <= 0) killEnemy(enemy, head);
        }
      } else {
        addSpark(hit.point, "#9fb4d0");
      }
    }

    addTracer(muzzleFlash.getWorldPosition(new THREE.Vector3()), end, "#ffe2a1");
  }

  function killEnemy(enemy: Enemy, head: boolean) {
    enemy.dead = true;
    enemy.state = "dying";
    enemy.timer = 0;
    kills += 1;
    score += 100 + wave * 10 + (head ? 50 : 0);
    pushFeed(head ? `HEADSHOT · +${100 + wave * 10 + 50}` : `TARGET DOWN · +${100 + wave * 10}`, head);
    audio.kill();
    for (let index = 0; index < 5; index++) addSpark(enemy.position.clone().add(new THREE.Vector3((random() - 0.5) * 0.6, 1 + random() * 0.7, (random() - 0.5) * 0.6)), "#c62828");
  }

  function damagePlayer(amount: number) {
    if (player.hp <= 0) return;
    player.hp -= amount;
    player.lastDamage = performance.now() / 1000;
    damageFlash = 1;
    audio.hurt();
    if (player.hp <= 0) {
      player.hp = 0;
      running = false;
      audio.death();
      options.onDeath({
        score,
        wave,
        kills,
        accuracy: player.shots ? Math.round((player.hits / player.shots) * 100) : 0,
        seconds: Math.round((performance.now() - startedAt) / 1000),
      });
    }
  }

  /* ── waves ──────────────────────────────────────────────────────────────── */
  function beginWave() {
    wave += 1;
    spawnQueue = 3 + wave * 2;
    spawnTimer = 0;
    waveState = "spawning";
    banner = `WAVE ${wave} · ${spawnQueue} HOSTILES`;
    bannerTimer = 2.6;
    audio.wave();
    player.reserve = Math.min(240, player.reserve + 60);
    player.mag = MAG_SIZE;
    player.reloading = 0;
  }

  function updateWaves(delta: number) {
    if (waveState === "idle") {
      waveTimer -= delta;
      if (waveTimer <= 0) beginWave();
      return;
    }
    if (waveState === "spawning" || waveState === "fighting") {
      if (spawnQueue > 0) {
        spawnTimer -= delta;
        const alive = enemies.filter((enemy) => !enemy.dead).length;
        if (spawnTimer <= 0 && alive < 6) {
          spawnEnemy();
          spawnQueue -= 1;
          spawnTimer = 0.85;
        }
      } else if (enemies.every((enemy) => enemy.dead)) {
        waveState = "clear";
        waveTimer = 4.2;
        score += 250 * wave;
        banner = `WAVE ${wave} CLEAR · +${250 * wave}`;
        bannerTimer = 3.2;
        audio.waveClear();
        pushFeed(`WAVE ${wave} CLEAR`, true);
        player.hp = Math.min(100, player.hp + 25);
      }
    } else if (waveState === "clear") {
      waveTimer -= delta;
      if (waveTimer <= 0) beginWave();
    }
  }

  /* ── input ──────────────────────────────────────────────────────────────── */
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
    /* The first events after the lock is taken can carry the distance from the click — a jump
       that would snap the view. Skip them, and cap any absurd delta. */
    if (ignoreMoves > 0) {
      ignoreMoves -= 1;
      return;
    }
    const dx = clamp(event.movementX, -180, 180);
    const dy = clamp(event.movementY, -180, 180);
    if (Math.abs(event.movementX) > 320 || Math.abs(event.movementY) > 320) return;
    const sensitivity = 0.0022 * (player.ads ? 0.62 : 1);
    player.yaw -= dx * sensitivity;
    player.pitch = clamp(player.pitch - dy * sensitivity, -1.35, 1.35);
  };
  const onContextMenu = (event: Event) => event.preventDefault();
  const onPointerLockChange = () => {
    if (document.pointerLockElement === renderer.domElement) ignoreMoves = 2;
    else if (!paused) options.onPointerLost();
  };
  const onResize = () => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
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

  /* ── movement ───────────────────────────────────────────────────────────── */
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
    position.x = clamp(position.x, -ARENA + 1.2, ARENA - 1.2);
    position.z = clamp(position.z, -ARENA + 1.2, ARENA - 1.2);
  }

  function updatePlayer(delta: number) {
    const forward = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - touchMove.y;
    const strafe = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + touchMove.x;
    player.crouching = keys.has("ControlLeft") || keys.has("KeyC");
    player.sprinting = keys.has("ShiftLeft") && !player.crouching && !player.ads && (forward > 0.2 || Math.hypot(strafe, forward) > 0.2);
    const speed = player.crouching ? CROUCH_SPEED : player.sprinting ? SPRINT : WALK;

    const forwardVector = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const rightVector = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const wish = new THREE.Vector3().addScaledVector(forwardVector, forward).addScaledVector(rightVector, strafe);
    if (wish.lengthSq() > 1) wish.normalize();

    const targetX = wish.x * speed;
    const targetZ = wish.z * speed;
    const smoothing = player.grounded ? 14 : 3.5;
    player.velocity.x += (targetX - player.velocity.x) * Math.min(1, smoothing * delta);
    player.velocity.z += (targetZ - player.velocity.z) * Math.min(1, smoothing * delta);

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
      player.position.y = eye;
      player.velocity.y = 0;
      player.grounded = true;
    }

    /* head bob and footsteps */
    const planarSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    if (player.grounded && planarSpeed > 0.6) {
      const previous = player.bob;
      player.bob += delta * planarSpeed * (player.sprinting ? 2.2 : 1.6);
      if (Math.floor(previous / Math.PI) !== Math.floor(player.bob / Math.PI)) audio.step();
    }

    /* recoil recovery, view */
    player.recoil *= Math.pow(0.0001, delta);
    player.recoilYaw *= Math.pow(0.0001, delta);
    player.adsAmount += ((player.ads ? 1 : 0) - player.adsAmount) * Math.min(1, delta * 12);
    const bobAmount = player.grounded ? Math.sin(player.bob) * 0.018 * Math.min(1, planarSpeed / WALK) : 0;
    camera.position.set(player.position.x, player.position.y + bobAmount, player.position.z);
    camera.rotation.set(player.pitch + player.recoil, player.yaw + player.recoilYaw, 0);
    camera.fov = 78 - player.adsAmount * 22;
    camera.updateProjectionMatrix();

    /* weapon pose */
    const sway = new THREE.Vector3(
      0.19 - player.adsAmount * 0.19 + Math.cos(player.bob * 0.5) * 0.005,
      -0.185 + player.adsAmount * 0.075 + Math.sin(player.bob) * 0.006 - (player.reloading > 0 ? 0.1 : 0),
      -0.36 + player.adsAmount * 0.06 + player.recoil * 4,
    );
    weapon.position.lerp(sway, Math.min(1, delta * 16));
    weapon.rotation.x = -player.recoil * 5 + (player.reloading > 0 ? 0.5 : 0);
    weapon.rotation.z = player.reloading > 0 ? 0.35 : 0.02;
    muzzleFlash.material.opacity = Math.max(0, muzzleFlash.material.opacity - delta * 14);
    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - delta * 60);

    /* weapons state */
    player.fireCooldown = Math.max(0, player.fireCooldown - delta);
    if (player.reloading > 0) {
      player.reloading -= delta;
      if (player.reloading <= 0) {
        const needed = MAG_SIZE - player.mag;
        const taken = Math.min(needed, player.reserve);
        player.mag += taken;
        player.reserve -= taken;
        player.reloading = 0;
      }
    }
    if (firing) fire();

    /* health regen */
    if (performance.now() / 1000 - player.lastDamage > 5 && player.hp > 0 && player.hp < 100) {
      player.hp = Math.min(100, player.hp + 14 * delta);
    }
    damageFlash = Math.max(0, damageFlash - delta * 1.6);
    hitmarker = Math.max(0, hitmarker - delta * 3.4);
    bannerTimer = Math.max(0, bannerTimer - delta);
  }

  function updateEnemies(delta: number) {
    const now = performance.now() / 1000;
    for (const enemy of enemies) {
      if (enemy.state === "dying") {
        enemy.timer += delta;
        enemy.group.rotation.x = Math.min(Math.PI / 2, enemy.group.rotation.x + delta * 6);
        enemy.group.position.y = Math.max(-1.2, enemy.group.position.y - delta * 1.4);
        if (enemy.timer > 1.4) {
          scene.remove(enemy.group);
          enemy.group.traverse((child) => {
            if (child instanceof THREE.Mesh) child.geometry.dispose();
          });
        }
        continue;
      }

      if (enemy.state === "spawn") {
        enemy.timer -= delta;
        const scale = 1 - Math.max(0, enemy.timer) / 0.45;
        enemy.group.scale.setScalar(0.2 + scale * 0.8);
        if (enemy.timer <= 0) enemy.state = "chase";
        continue;
      }

      const toPlayer = tempVector.copy(player.position).setY(0).sub(enemy.position);
      const distance = toPlayer.length();
      toPlayer.normalize();
      const visible = hasLineOfSight(enemy.position.clone().setY(1.5), player.position.clone());

      /* face the player, with a little idle sway so they do not look frozen */
      const facing = Math.atan2(toPlayer.x, toPlayer.z);
      enemy.group.rotation.y += (facing - enemy.group.rotation.y) * Math.min(1, delta * 6);
      enemy.phase += delta;

      if (visible && distance < 26) {
        enemy.state = "attack";
        const ideal = 9;
        const push = distance > ideal + 2 ? 1 : distance < ideal - 2 ? -1 : 0;
        const strafeDirection = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(enemy.strafe);
        const move = new THREE.Vector3().addScaledVector(toPlayer, push * 2.4).addScaledVector(strafeDirection, Math.sin(enemy.phase * 1.4) * 1.6);
        enemy.position.addScaledVector(move, delta);
        resolveCollisions(enemy.position, 0.46, 0);
        enemy.group.position.copy(enemy.position);

        enemy.fireTimer -= delta;
        if (enemy.fireTimer <= 0) {
          enemy.fireTimer = Math.max(0.5, 1.35 - wave * 0.05) + random() * 0.55;
          audio.enemyShot();
          const muzzle = enemy.position.clone().add(new THREE.Vector3(0.3, 1.3, 0));
          const accuracy = clamp(0.62 - wave * 0.02, 0.3, 0.7);
          const aimPoint = player.position.clone().add(new THREE.Vector3((random() - 0.5) * 1.4, -0.2 + (random() - 0.5) * 1.2, (random() - 0.5) * 1.4));
          addTracer(muzzle, aimPoint, "#ff7a45");
          addSpark(muzzle, "#ffb27a");
          if (random() < accuracy) damagePlayer(5 + wave * 0.7 + random() * 4);
        }
      } else {
        enemy.state = "chase";
        const wander = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(Math.sin(enemy.phase * 0.8) * 0.4);
        const move = new THREE.Vector3().addScaledVector(toPlayer, 3.1 + wave * 0.12).add(wander);
        const before = enemy.position.clone();
        enemy.position.addScaledVector(move, delta);
        resolveCollisions(enemy.position, 0.46, 0);
        /* stuck? slide along the wall instead of grinding into it */
        if (before.distanceToSquared(enemy.position) < 1e-5) {
          const tangent = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(enemy.strafe);
          enemy.position.addScaledVector(tangent, delta * 2.4);
          resolveCollisions(enemy.position, 0.46, 0);
        }
        enemy.group.position.copy(enemy.position);
      }

      /* keep them from stacking */
      for (const other of enemies) {
        if (other === enemy || other.dead) continue;
        const away = enemy.position.clone().sub(other.position);
        away.y = 0;
        const gap = away.length();
        if (gap > 0.001 && gap < 0.9) {
          enemy.position.addScaledVector(away.normalize(), (0.9 - gap) * 0.5);
          enemy.group.position.copy(enemy.position);
        }
      }

      const bob = Math.sin(enemy.phase * 6) * 0.04;
      enemy.group.position.y = bob;
      const visor = enemy.group.children[3] as THREE.Mesh;
      if (visor?.material) (visor.material as THREE.MeshStandardMaterial).emissiveIntensity = 1 + Math.sin(now * 6 + enemy.phase) * 0.4;
    }

    for (let index = enemies.length - 1; index >= 0; index--) {
      if (enemies[index].state === "dying" && enemies[index].timer > 1.4) enemies.splice(index, 1);
    }
  }

  function updateEffects(delta: number) {
    for (let index = effects.length - 1; index >= 0; index--) {
      const effect = effects[index];
      effect.life -= delta;
      const fraction = Math.max(0, effect.life / effect.max);
      const material = (effect.mesh as THREE.Mesh).material as THREE.Material & { opacity: number };
      if (material && "opacity" in material) material.opacity = fraction;
      if (effect.kind === "spark" && effect.velocity) {
        effect.velocity.y -= 9 * delta;
        effect.mesh.position.addScaledVector(effect.velocity, delta);
      }
      if (effect.kind === "ring") {
        effect.mesh.scale.setScalar(1 + (1 - fraction) * 3);
      }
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

  lamp.position.set(0, 4.2, 0);
  beginWave();
  onResize();

  let frame = 0;
  let last = performance.now();

  function loop() {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    const now = performance.now();
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (paused) {
      renderer.render(scene, camera);
      return;
    }
    fpsSmoothed = fpsSmoothed * 0.92 + (1 / Math.max(delta, 0.0001)) * 0.08;
    if (!qualityDropped && fpsSmoothed < 38 && performance.now() - startedAt > 2500) {
      qualityDropped = true;
      renderer.setPixelRatio(1);
      sun.intensity *= 0.9;
    }

    updatePlayer(delta);
    updateEnemies(delta);
    updateWaves(delta);
    updateEffects(delta);
    renderer.render(scene, camera);

    hudTimer += delta;
    if (hudTimer > 0.1) {
      hudTimer = 0;
      emitHud();
    }
  }

  frame = requestAnimationFrame(loop);
  emitHud();

  /* debug hook (harmless): lets the test rig look inside the running scene */
  (window as unknown as { __ops?: unknown }).__ops = { scene, camera, renderer, player, colliders, enemies, solidMeshes };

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
      const element = renderer.domElement as HTMLCanvasElement & { requestPointerLock: (options?: { unadjustedMovement?: boolean }) => Promise<void> | void };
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
