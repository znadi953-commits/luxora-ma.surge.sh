"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { colourFor } from "@/mascot/palette";
import type { MascotState } from "@/mascot/states";

function superPow(val: number, exp: number): number {
  return Math.sign(val) * Math.pow(Math.abs(val), exp);
}

/** Construit un maillage 3D paramétrique de superellipsoïde : |x|^n + |y|^n + |z|^n = 1 (n = 2.7). */
function createSuperellipsoidGeometry(
  rx: number,
  ry: number,
  rz: number,
  n = 2.7,
  uSeg = 48,
  vSeg = 36
): THREE.BufferGeometry {
  const e = 2 / n;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSeg; iv++) {
    const v = -Math.PI / 2 + (iv / vSeg) * Math.PI;
    const cv = Math.cos(v);
    const sv = Math.sin(v);
    for (let iu = 0; iu <= uSeg; iu++) {
      const u = -Math.PI + (iu / uSeg) * Math.PI * 2;
      const cu = Math.cos(u);
      const su = Math.sin(u);

      const x = rx * superPow(cv, e) * superPow(cu, e);
      const y = ry * superPow(sv, e);
      const z = rz * superPow(cv, e) * superPow(su, e);
      positions.push(x, y, z);

      const nx = superPow(cv, 2 - e) * superPow(cu, 2 - e) / rx;
      const ny = superPow(sv, 2 - e) / ry;
      const nz = superPow(cv, 2 - e) * superPow(su, 2 - e) / rz;
      const len = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / len, ny / len, nz / len);
    }
  }

  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * (uSeg + 1) + iu;
      const b = a + uSeg + 1;
      indices.push(a, b, a + 1);
      indices.push(b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

export function Mascot3DStage({
  colour,
  state,
  sayText,
}: {
  colour: string;
  state: MascotState;
  sayText: string;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [micActive, setMicActive] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [statusNote, setStatusNote] = useState(
    "Bougez la souris (ou le doigt) pour orienter Zin en 3D · Activez le micro ou la voix pour la synchro audio temps réel."
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const levelRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const accentHex = colourFor(colour);
  const accentRef = useRef(accentHex);
  const stateRef = useRef<MascotState>(state);

  accentRef.current = accentHex;
  stateRef.current = state;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 540;
    const height = 390;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 5.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Éclairage studio 3 points
    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3.5, 4.5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(new THREE.Color(accentRef.current), 2.6, 14);
    rimLight.position.set(-3, 1.8, 3);
    scene.add(rimLight);

    // Groupe principal de Zin 3D
    const root = new THREE.Group();
    scene.add(root);

    // Corps Superellipse (|x|^2.7 + |y|^2.7 + |z|^2.7 = 1)
    const bodyGeo = createSuperellipsoidGeometry(1.18, 1.32, 1.05, 2.7);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentRef.current),
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    root.add(bodyMesh);

    // Ceinture / Anneau Orbital lumineux
    const ringGeo = new THREE.TorusGeometry(1.52, 0.055, 20, 96);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(accentRef.current),
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2.25;
    root.add(ringMesh);

    // Yeux expressifs sur la sphère faciale
    const eyeGroup = new THREE.Group();
    const eyeGeo = new THREE.SphereGeometry(0.13, 24, 24);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.1 });
    const pupilGeo = new THREE.SphereGeometry(0.045, 16, 16);
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.36, 0.34, 0.98);
    const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
    leftPupil.position.set(-0.33, 0.38, 1.09);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.36, 0.34, 0.98);
    const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
    rightPupil.position.set(0.39, 0.38, 1.09);

    eyeGroup.add(leftEye, leftPupil, rightEye, rightPupil);
    root.add(eyeGroup);

    // Bouche / Onde vocale réactive au son
    const mouthGeo = new THREE.CapsuleGeometry(0.12, 0.16, 8, 16);
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x090d16 });
    const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
    mouthMesh.rotation.z = Math.PI / 2;
    mouthMesh.position.set(0, 0.05, 1.03);
    root.add(mouthMesh);

    // Lettre « Z » en relief 3D sur le torse
    const zGroup = new THREE.Group();
    const zMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.085, 0.08), zMat);
    barTop.position.set(0, -0.22, 1.04);
    const barDiag = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.085, 0.08), zMat);
    barDiag.position.set(0, -0.38, 1.04);
    barDiag.rotation.z = 0.64;
    const barBot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.085, 0.08), zMat);
    barBot.position.set(0, -0.54, 1.04);
    zGroup.add(barTop, barDiag, barBot);
    root.add(zGroup);

    // Nuage de particules orbitales
    const pCount = 90;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const r = 1.9 + Math.random() * 1.4;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      pPos[i * 3] = r * Math.cos(phi) * Math.cos(theta);
      pPos[i * 3 + 1] = r * Math.sin(phi);
      pPos[i * 3 + 2] = r * Math.cos(phi) * Math.sin(theta);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.045,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Interaction souris & tactile
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    container.addEventListener("pointermove", onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 540;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", onResize);

    // Boucle temps réel 60 FPS (Audio AnalyserNode + Suivi Curseur + États)
    const freqBuf = new Uint8Array(64);
    let raf = 0;
    let uiTick = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      raf = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Lecture du niveau vocal temps réel si micro ou voix active
      let amp = 0;
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqBuf);
        let sum = 0;
        for (let i = 0; i < freqBuf.length; i++) sum += freqBuf[i];
        amp = Math.min(1, sum / (freqBuf.length * 140));
      }
      levelRef.current += (amp - levelRef.current) * 0.25;
      const lv = levelRef.current;

      if (++uiTick % 4 === 0) {
        setAudioLevel(Math.round(lv * 100));
      }

      // Mise à jour dynamique de la couleur du provider sélectionné
      const targetCol = new THREE.Color(accentRef.current);
      bodyMat.color.lerp(targetCol, 0.08);
      rimLight.color.lerp(targetCol, 0.08);
      ringMat.emissive.lerp(targetCol, 0.08);

      // Suivi 3D fluide de la souris + flottement organique selon l'état
      const st = stateRef.current;
      const speedMul = st === "think" || st === "work" ? 2.4 : 1.2;
      const targetRotY = pointerRef.current.x * 0.58 + Math.sin(t * 0.7) * 0.08;
      const targetRotX = -pointerRef.current.y * 0.42 + Math.cos(t * 0.9) * 0.05;

      root.rotation.y += (targetRotY - root.rotation.y) * 0.09;
      root.rotation.x += (targetRotX - root.rotation.x) * 0.09;
      root.position.y = Math.sin(t * speedMul) * 0.11 + lv * 0.14;

      // Respiration + synchro labiale/vocale 3D
      const scalePulse = 1 + lv * 0.13 + Math.sin(t * 2.2) * 0.015;
      bodyMesh.scale.set(scalePulse, 1 + lv * 0.16, scalePulse);
      mouthMesh.scale.set(1 + lv * 0.6, 0.45 + lv * 2.6, 1);
      zMat.emissiveIntensity = 0.35 + lv * 1.4;

      // Rotation de l'anneau orbital & des particules
      ringMesh.rotation.z = t * (0.6 + lv * 2.2);
      ringMesh.scale.setScalar(1 + lv * 0.18);
      ringMat.emissiveIntensity = 0.75 + lv * 1.6;
      particles.rotation.y = t * 0.18;
      particles.rotation.x = Math.sin(t * 0.3) * 0.15;

      // Regard subtil des yeux vers le curseur
      eyeGroup.position.x = pointerRef.current.x * 0.09;
      eyeGroup.position.y = pointerRef.current.y * 0.07;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(raf);
      container.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      bodyGeo.dispose();
      ringGeo.dispose();
      pGeo.dispose();
    };
  }, []);

  // Nettoyage micro à la fermeture
  useEffect(() => {
    return () => {
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      void audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  async function toggleMicrophone() {
    if (micActive) {
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
      analyserRef.current = null;
      setMicActive(false);
      setStatusNote("Micro coupé — bougez la souris pour orienter Zin en 3D.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current ?? new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);

      micStreamRef.current = stream;
      analyserRef.current = analyser;
      setMicActive(true);
      setStatusNote("🎙️ Micro Live actif — parlez ! Zin 3D réagit en direct à votre voix.");
    } catch {
      setStatusNote("⚠ Accès micro refusé par le navigateur — utilisez « 🔊 Faire parler Zin en 3D ».");
    }
  }

  async function speakDemoVoice() {
    if (speaking) return;
    setSpeaking(true);
    setStatusNote("🔊 Synthèse vocale de Zin en cours…");
    try {
      const url = `/api/voice/say?voice=zin&lang=fr&text=${encodeURIComponent(
        sayText || "Salam, je suis Zin en trois dimensions, connecté en temps réel à votre voix."
      )}`;
      const audio = new Audio(url);
      audio.crossOrigin = "anonymous";

      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current ?? new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;

      audio.onended = () => {
        setSpeaking(false);
        if (!micActive) analyserRef.current = null;
        setStatusNote("Bougez la souris ou parlez au micro pour interagir en 3D.");
      };
      audio.onerror = () => {
        setSpeaking(false);
        setStatusNote("Lecture vocale terminée.");
      };
      await audio.play();
      setStatusNote("🔊 Zin parle en 3D avec synchronisation labiale et anneau énergétique !");
    } catch {
      setSpeaking(false);
      setStatusNote("Impossible de lancer l'audio automatique.");
    }
  }

  return (
    <section
      style={{
        marginBottom: 28,
        borderRadius: 22,
        border: "1px solid rgba(255,255,255,.12)",
        background: "radial-gradient(circle at 50% 25%, rgba(16,185,129,.16), #070b14 72%)",
        padding: "18px 18px 16px",
        color: "#f8fafc",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#34d399" }}>
            WebGL · Three.js Temps Réel
          </span>
          <h2 style={{ margin: "2px 0 0", fontSize: 19 }}>
            Zin 3D Interactif — Suivi Souris 3D & Réactivité Vocale Live
          </h2>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            onClick={() => void toggleMicrophone()}
            style={{
              border: micActive ? "1px solid #ef4444" : "1px solid rgba(52,211,153,.5)",
              background: micActive ? "rgba(239,68,68,.2)" : "rgba(16,185,129,.16)",
              color: micActive ? "#fca5a5" : "#34d399",
              borderRadius: 999,
              padding: "7px 14px",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {micActive ? `⏹ Couper Micro (${audioLevel}%)` : "🎙️ Activer Micro Live"}
          </button>

          <button
            type="button"
            onClick={() => void speakDemoVoice()}
            disabled={speaking}
            style={{
              border: "1px solid rgba(255,255,255,.18)",
              background: "#1e293b",
              color: "#f8fafc",
              borderRadius: 999,
              padding: "7px 14px",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {speaking ? `🔊 Zin parle (${audioLevel}%)…` : "🔊 Faire parler Zin en 3D"}
          </button>
        </div>
      </div>

      <div
        ref={mountRef}
        style={{
          width: "100%",
          height: 390,
          borderRadius: 16,
          overflow: "hidden",
          cursor: "grab",
        }}
      />

      <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#94a3b8", flexWrap: "wrap", gap: 8 }}>
        <span>{statusNote}</span>
        <span style={{ fontFamily: "ui-monospace, monospace", color: "#cbd5e1" }}>
          Formule 3D : |x/rx|^2.7 + |y/ry|^2.7 + |z/rz|^2.7 = 1 · État : {state}
        </span>
      </div>
    </section>
  );
}
