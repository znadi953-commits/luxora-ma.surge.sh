import * as THREE from "three";

/* Zin Ops — loadouts.
   Four weapons, modelled out of boxes and cylinders at runtime, each with real numbers:
   damage, cadence, spread, recoil, magazine, reload. Pick one in the menu, it changes
   how you have to play the map. */

export type LoadoutId = "rifle" | "smg" | "shotgun" | "sniper";

type Vec3 = [number, number, number];

export type WeaponSpec = {
  id: LoadoutId;
  name: string;
  role: string;
  blurb: string;
  ammoLabel: string;
  damage: number;
  interval: number;
  mag: number;
  reserve: number;
  reload: number;
  pellets: number;
  spreadHip: number;
  spreadAds: number;
  recoil: number;
  kick: number;
  adsFov: number;
  headshot: number;
  falloff: number; // metres where damage starts dropping
  falloffEnd: number;
  scope: boolean;
  hip: Vec3;
  ads: Vec3;
  scale: number;
  auto: boolean;
  accent: string;
};

export const WEAPONS: Record<LoadoutId, WeaponSpec> = {
  rifle: {
    id: "rifle",
    name: "VK-74",
    role: "Assault rifle",
    blurb: "The all-rounder. Full auto, flat recoil, hits hard enough to end a fight in four.",
    ammoLabel: "5.56",
    damage: 26,
    interval: 0.092,
    mag: 30,
    reserve: 150,
    reload: 1.75,
    pellets: 1,
    spreadHip: 0.03,
    spreadAds: 0.0045,
    recoil: 0.011,
    kick: 0.9,
    adsFov: 56,
    headshot: 2.4,
    falloff: 26,
    falloffEnd: 60,
    scope: false,
    hip: [0.23, -0.215, -0.5],
    ads: [0, -0.055, -0.34],
    scale: 1,
    auto: true,
    accent: "#d1fe17",
  },
  smg: {
    id: "smg",
    name: "MP-9",
    role: "Submachine gun",
    blurb: "Shreds anything under fifteen metres. Spray, move, never stand still.",
    ammoLabel: "9mm",
    damage: 17,
    interval: 0.058,
    mag: 35,
    reserve: 210,
    reload: 1.5,
    pellets: 1,
    spreadHip: 0.036,
    spreadAds: 0.006,
    recoil: 0.0075,
    kick: 0.55,
    adsFov: 62,
    headshot: 2,
    falloff: 14,
    falloffEnd: 34,
    scope: false,
    hip: [0.21, -0.2, -0.46],
    ads: [0, -0.05, -0.3],
    scale: 1,
    auto: true,
    accent: "#7bd3ff",
  },
  shotgun: {
    id: "shotgun",
    name: "BR-12",
    role: "Shotgun",
    blurb: "Eight pellets, one corridor. In Depot 7 it is a delete button; past ten metres it is a suggestion.",
    ammoLabel: "12g",
    damage: 14,
    interval: 0.78,
    mag: 6,
    reserve: 42,
    reload: 2.4,
    pellets: 8,
    spreadHip: 0.075,
    spreadAds: 0.055,
    recoil: 0.036,
    kick: 2.2,
    adsFov: 70,
    headshot: 1.6,
    falloff: 7,
    falloffEnd: 20,
    scope: false,
    hip: [0.225, -0.21, -0.48],
    ads: [0, -0.06, -0.32],
    scale: 1,
    auto: false,
    accent: "#ffb066",
  },
  sniper: {
    id: "sniper",
    name: "SR-50",
    role: "Bolt-action",
    blurb: "One shot, one kill, one huge mistake if you miss. Scopes in at 4× — hold your breath.",
    ammoLabel: ".50",
    damage: 95,
    interval: 1.15,
    mag: 5,
    reserve: 35,
    reload: 2.6,
    pellets: 1,
    spreadHip: 0.07,
    spreadAds: 0.0012,
    recoil: 0.05,
    kick: 3.4,
    adsFov: 22,
    headshot: 2.2,
    falloff: 60,
    falloffEnd: 140,
    scope: true,
    hip: [0.23, -0.225, -0.54],
    ads: [0, -0.065, -0.38],
    scale: 16,
    auto: false,
    accent: "#c8a2ff",
  },
};

export type WeaponModel = { group: THREE.Group; muzzle: THREE.Object3D; hand: THREE.Object3D };

export function buildWeapon(spec: WeaponSpec): WeaponModel {
  const group = new THREE.Group();
  /* the model is built at real-world scale (metres) so the proportions read correctly */
  const model = new THREE.Group();
  group.add(model);

  const body = new THREE.MeshStandardMaterial({ color: "#3b424b", roughness: 0.52, metalness: 0.62 });
  const metal = new THREE.MeshStandardMaterial({ color: "#6d7784", roughness: 0.38, metalness: 0.9 });
  const polymer = new THREE.MeshStandardMaterial({ color: "#22262b", roughness: 0.85, metalness: 0.12 });
  const tan = new THREE.MeshStandardMaterial({ color: "#4f4c39", roughness: 0.82, metalness: 0.14 });
  const accent = new THREE.MeshStandardMaterial({ color: spec.accent, emissive: spec.accent, emissiveIntensity: 0.7, roughness: 0.5 });
  const glove = new THREE.MeshStandardMaterial({ color: "#262b23", roughness: 0.95 });
  const sleeve = new THREE.MeshStandardMaterial({ color: "#2a302a", roughness: 1 });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: Vec3, rotation?: Vec3) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (rotation) mesh.rotation.set(...rotation);
    model.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, material: THREE.Material, position: Vec3, rotation?: Vec3) =>
    add(new THREE.BoxGeometry(w, h, d), material, position, rotation);
  const cyl = (radius: number, length: number, material: THREE.Material, position: Vec3, segments = 14) =>
    add(new THREE.CylinderGeometry(radius, radius, length, segments), material, position, [Math.PI / 2, 0, 0]);

  const long = spec.id === "sniper";
  const shotgun = spec.id === "shotgun";
  const smg = spec.id === "smg";

  /* receiver / upper / rail */
  const receiverLength = long ? 0.5 : smg ? 0.34 : 0.42;
  box(0.072, 0.092, receiverLength, body, [0, 0, -0.08]);
  box(0.052, 0.02, receiverLength * 0.8, metal, [0, 0.056, -0.1]);
  /* ejection port + charging handle */
  box(0.014, 0.03, 0.09, metal, [0.038, 0.02, -0.04]);

  if (shotgun) {
    cyl(0.019, 0.46, metal, [0, 0.016, -0.42]);
    cyl(0.016, 0.3, polymer, [0, -0.028, -0.36]);
    box(0.062, 0.07, 0.18, tan, [0, -0.012, -0.2]);
    box(0.05, 0.085, 0.075, polymer, [0, -0.1, 0.02], [0.18, 0, 0]);
    box(0.058, 0.075, 0.22, tan, [0, -0.014, 0.16]);
    box(0.012, 0.02, 0.012, accent, [0, 0.062, -0.6]);
  } else if (long) {
    cyl(0.016, 0.62, metal, [0, 0.012, -0.56]);
    box(0.032, 0.032, 0.08, metal, [0, 0.012, -0.9]);
    box(0.055, 0.07, 0.2, tan, [0, -0.014, -0.4]);
    box(0.05, 0.14, 0.085, polymer, [0, -0.115, -0.06], [0.16, 0, 0]);
    box(0.048, 0.09, 0.06, polymer, [0, -0.085, 0.05], [-0.2, 0, 0]);
    box(0.058, 0.075, 0.24, tan, [0, -0.012, 0.2]);
    /* big glass */
    cyl(0.036, 0.3, polymer, [0, 0.1, -0.16], 18);
    cyl(0.045, 0.05, metal, [0, 0.1, -0.02], 18);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 18), new THREE.MeshBasicMaterial({ color: "#9ad8ff" }));
    lens.position.set(0, 0.1, -0.312);
    model.add(lens);
    box(0.02, 0.05, 0.03, metal, [0, 0.062, -0.3]);
    box(0.02, 0.05, 0.03, metal, [0, 0.062, -0.02]);
    box(0.02, 0.02, 0.018, accent, [0.036, 0.045, -0.12]);
  } else {
    /* assault rifle / SMG */
    const barrelLength = smg ? 0.14 : 0.22;
    box(0.06, 0.062, smg ? 0.16 : 0.24, polymer, [0, 0.002, -(receiverLength / 2 + 0.08)]);
    cyl(0.014, barrelLength, metal, [0, 0.012, -(receiverLength / 2 + 0.1 + barrelLength / 2)]);
    box(0.03, 0.03, 0.06, metal, [0, 0.012, -(receiverLength / 2 + 0.14 + barrelLength)]);
    /* magazine, canted forward like a real AR */
    box(0.048, long ? 0.16 : smg ? 0.19 : 0.17, 0.075, polymer, [0, -0.12, -0.06], [0.22, 0, 0]);
    /* pistol grip */
    box(0.042, 0.1, 0.055, polymer, [0, -0.088, 0.055], [-0.32, 0, 0]);
    /* stock */
    box(0.05, 0.075, smg ? 0.12 : 0.22, tan, [0, -0.008, smg ? 0.15 : 0.2]);
    /* optic: a small red dot so hip fire has a reference */
    box(0.04, 0.05, 0.07, metal, [0, 0.088, -0.06]);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), new THREE.MeshBasicMaterial({ color: "#ff4d4d" }));
    dot.position.set(0, 0.09, -0.095);
    model.add(dot);
    box(0.018, 0.018, 0.016, accent, [0.036, 0.02, 0.02]);
  }

  /* hands: right on the grip, left under the handguard, wrists coming back toward the camera */
  const rightHand = box(0.072, 0.095, 0.1, glove, [0.004, -0.088, 0.06], [0.2, 0, 0]);
  const rightArm = box(0.07, 0.07, 0.2, sleeve, [0.045, -0.14, 0.19], [0.35, 0.2, 0]);
  const leftHand = box(0.078, 0.1, 0.12, glove, [-0.004, -0.05, shotgun ? -0.34 : -0.32]);
  const leftArm = box(0.068, 0.068, 0.24, sleeve, [-0.1, -0.11, -0.19], [0.22, 0.55, 0]);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.012, long ? -0.95 : shotgun ? -0.7 : -(receiverLength / 2 + 0.2 + (smg ? 0.14 : 0.22)));
  model.add(muzzle);

  const hand = new THREE.Object3D();
  hand.position.set(0, -0.06, -0.1);
  model.add(hand);

  group.position.set(...spec.hip);
  group.userData.hands = [rightHand, rightArm, leftHand, leftArm];

  /* muzzle flash + its light ride with the gun */
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshBasicMaterial({ color: "#ffd79a", transparent: true, opacity: 0 }),
  );
  flash.position.copy(muzzle.position);
  model.add(flash);
  const light = new THREE.PointLight("#ffb35c", 0, 9, 2);
  light.position.copy(muzzle.position);
  model.add(light);

  group.userData.flash = flash;
  group.userData.light = light;
  return { group, muzzle, hand };
}
