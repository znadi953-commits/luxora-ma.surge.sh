"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/* Maquette — hybride : si `public/maquettes/casablanca.glb` موجود (بتصدير Blender
   ديال المالك) كانتكون هي البطل؛ غير كيديش غايبان placeholder procédural مُبوّم
   بصراحة « DÉMONSTRATION ». فالحالتين الواقعية جاهزة: Day/Night, كاميرا Street/
   Station/Top/Bloc, Auto tour 30s، zoom للبيطون بـ wheel. */

const GLB_PATH = "/maquettes/casablanca.glb";
type View = "street" | "station" | "top" | "block";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function facadeTexture(base: string, seed: number, cols = 4, rows = 9): THREE.CanvasTexture {
  const rand = mulberry32(seed);
  const c = document.createElement("canvas");
  c.width = 256; c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, c.width, c.height);
  // plâtre: blotches
  for (let i = 0; i < 320; i++) {
    const g = 0.75 + rand() * 0.5;
    ctx.fillStyle = `rgba(${(24 * g) | 0},${(20 * g) | 0},${(16 * g) | 0},${0.16 + rand() * 0.22})`;
    const r = 2 + rand() * 9;
    ctx.beginPath(); ctx.ellipse(rand() * c.width, rand() * c.height, r, r * (0.5 + rand()), rand() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  // chaînage horizontal bands
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  for (let y = 0; y < rows; y++) ctx.fillRect(0, (y * 512) / rows, 256, 3);
  // windows
  const cw = 256 / cols, rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rand() < 0.42;
      const wx = col * cw + cw * 0.22, wy = r * rh + rh * 0.24, ww = cw * 0.56, wh = rh * 0.5;
      ctx.fillStyle = "#0d0d12";
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      if (lit) {
        const grad = ctx.createLinearGradient(0, wy, 0, wy + wh);
        grad.addColorStop(0, "#ffd9a8"); grad.addColorStop(1, "#e08a3c");
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = "#161b26";
      }
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(wx, wy, ww, wh * 0.25);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function neonTexture(text: string, color: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0a0a0f";
  ctx.fillRect(0, 0, 512, 128);
  ctx.font = "700 54px Arial, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.shadowColor = color; ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 66);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 40px Arial, sans-serif";
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const VIEWS: Record<View, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  street: { pos: new THREE.Vector3(16, 2.6, 24), target: new THREE.Vector3(0, 6, 0) },
  station: { pos: new THREE.Vector3(10, 3.4, 11), target: new THREE.Vector3(0, 0.5, -4) },
  top: { pos: new THREE.Vector3(0, 44, 0.1), target: new THREE.Vector3(0, 0, 0) },
  block: { pos: new THREE.Vector3(26, 18, 30), target: new THREE.Vector3(0, 5, 0) },
};

export default function MaquetteClient() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [kind, setKind] = useState<"loading" | "glb" | "demo">("loading");
  const [night, setNight] = useState(true);
  const [touring, setTouring] = useState(false);
  const [silk] = useState(() => ({ night: true, touring: false }));
  const apiRef = useRef<{ applyNight: (b: boolean) => void; goTo: (v: View) => void; setTour: (b: boolean) => void } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0c14, 0.0085);

    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
    camera.position.copy(VIEWS.block.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(VIEWS.block.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.minDistance = 3;
    controls.maxDistance = 120;

    // sky dome (canvas gradient)
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 4; skyCanvas.height = 256;
    const skyCtx = skyCanvas.getContext("2d")!;
    const grad = skyCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#03040a"); grad.addColorStop(0.55, "#0a0c14"); grad.addColorStop(1, "#1b1626");
    skyCtx.fillStyle = grad; skyCtx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(180, 16, 12),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(sky);

    // étoiles
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(900);
    const rand = mulberry32(42);
    for (let i = 0; i < 300; i++) {
      const r = 150, theta = rand() * Math.PI * 2, phi = rand() * Math.PI * 0.4;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) * 0.6 + 12;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, sizeAttenuation: true }));
    scene.add(stars);

    // lun
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xf3ecd8, fog: false })
    );
    moon.position.set(60, 78, -110);
    moon.lookAt(camera.position);
    scene.add(moon);
    const moonHalo = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xd9d2b8, transparent: true, opacity: 0.14, fog: false })
    );
    moonHalo.position.copy(moon.position).z += 0.5;
    scene.add(moonHalo);

    // lights
    const hemi = new THREE.HemisphereLight(0x27334f, 0x201512, 0.85);
    const key = new THREE.DirectionalLight(0xffd9b0, 1.6);
    key.position.set(38, 46, 22);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -60; key.shadow.camera.right = 60;
    key.shadow.camera.top = 60; key.shadow.camera.bottom = -60;
    key.shadow.bias = -0.0004;
    const fill = new THREE.DirectionalLight(0x3b5bff, 0.35);
    fill.position.set(-30, 18, -28);
    const lamp = new THREE.PointLight(0xffc27a, 60, 42, 1.9);
    lamp.position.set(0, 4.4, 6);
    scene.add(hemi, key, fill, lamp);

    // sol « île flottante »
    const island = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 27, 9, 28, 1),
      new THREE.MeshStandardMaterial({ color: 0x201411, roughness: 1, metalness: 0 })
    );
    base.position.y = -4.5;
    base.castShadow = true; base.receiveShadow = true;
    island.add(base);
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(36, 40),
      new THREE.MeshStandardMaterial({ color: 0x26242e, roughness: 0.95 })
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.02;
    top.receiveShadow = true;
    island.add(top);
    scene.add(island);

    // marquages au sol (simples, procéduraux)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.85 });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(64, 8.4), roadMat);
    road.rotation.x = -Math.PI / 2; road.position.y = 0.045; road.receiveShadow = true;
    scene.add(road);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8d8d8 });
    for (let x = -30; x <= 30; x += 4.6) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.22), lineMat);
      dash.rotation.x = -Math.PI / 2; dash.position.set(x, 0.05, 0);
      scene.add(dash);
    }

    const disposables: { dispose: () => void }[] = [];
    const procGroup = new THREE.Group();
    scene.add(procGroup);

    // bâtiments procéduraux (placeholder) — palette كازا
    function building(x: number, z: number, w: number, d: number, h: number, tex: THREE.CanvasTexture) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.02 });
      const roof = new THREE.MeshStandardMaterial({ color: 0x9a8a76, roughness: 0.9 });
      const mats = [side, side, roof, roof, side, side];
      const mesh = new THREE.Mesh(geo, mats);
      mesh.position.set(x, h / 2, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
      procGroup.add(mesh);
      disposables.push(geo, side, roof, tex);
      // parapet
      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.4, 0.5, d + 0.4),
        new THREE.MeshStandardMaterial({ color: 0x6f6257, roughness: 0.8 })
      );
      parapet.position.set(x, h + 0.25, z);
      parapet.castShadow = true;
      procGroup.add(parapet);
      disposables.push(parapet.geometry, parapet.material as THREE.Material);
      return mesh;
    }
    const tex1 = facadeTexture("#e8e0d0", 11); tex1.repeat.set(2.2, 1.6);
    const tex2 = facadeTexture("#cbb59a", 23); tex2.repeat.set(1.8, 2.0);
    const tex3 = facadeTexture("#b0613a", 37); tex3.repeat.set(1.6, 1.4);
    building(-15, -8, 11, 9, 16, tex1);
    building(4, -10, 9, 9, 22, tex2);
    building(15.5, -7, 8.4, 8.4, 12, tex3);
    building(-3.6, 9.6, 12, 8.4, 14, tex1);

    // enseigne néon procédurale
    const neon = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 1.9),
      new THREE.MeshBasicMaterial({ map: neonTexture("CAFE  ·  ANFA", "#ff4d6d"), transparent: true })
    );
    neon.position.set(-15, 6.4, -3.44);
    procGroup.add(neon);
    disposables.push(neon.geometry, neon.material as THREE.Material);

    // groupe pour le GLB chargé plus tard
    const glbGroup = new THREE.Group();
    scene.add(glbGroup);

    const applyNight = (isNight: boolean) => {
      silk.night = isNight;
      if (isNight) {
        scene.fog = new THREE.FogExp2(0x0a0c14, 0.0085);
        sky.visible = true;
        hemi.intensity = 0.85; key.intensity = 1.6; fill.intensity = 0.35; lamp.visible = true;
        renderer.toneMappingExposure = 1.12;
        stars.visible = true; moon.visible = true; moonHalo.visible = true;
      } else {
        scene.fog = new THREE.FogExp2(0x9fc3d8, 0.006);
        sky.visible = false;
        hemi.intensity = 1.35; key.intensity = 2.6; fill.intensity = 0.55; lamp.visible = false;
        renderer.toneMappingExposure = 1.0;
        scene.background = new THREE.Color(0xa8cbdd);
        stars.visible = false; moon.visible = false; moonHalo.visible = false;
      }
      if (!isNight) { /* background handled above */ } else scene.background = null;
    };

    const tourOrder: View[] = ["street", "station", "top", "block"];
    let tourStart = 0;
    const setTour = (on: boolean) => {
      silk.touring = on;
      setTouring(on);
      if (on) {
        tourStart = performance.now();
      }
    };
    const goTo = (view: View) => {
      const { pos, target } = VIEWS[view];
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
    };
    apiRef.current = { applyNight, goTo, setTour };

    // charge le GLB si موجود
    let cancelled = false;
    fetch(GLB_PATH, { method: "HEAD" })
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) { setKind("demo"); return; }
        const loader = new GLTFLoader();
        loader.load(
          GLB_PATH,
          (gltf) => {
            if (cancelled) { gltf.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mats = Array.isArray(m.material) ? m.material : [m.material]; mats.forEach(mm => mm?.dispose?.()); }); return; }
            // le GLB remplace l'île placeholder ; le trottoir/chaussée et le néon restent
            glbGroup.add(gltf.scene);
            // échelle/centrage auto basé sur boundingBox
            const box = new THREE.Box3().setFromObject(gltf.scene);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const scale = 58 / maxDim;
            gltf.scene.scale.setScalar(scale);
            box.setFromObject(gltf.scene);
            const center = box.getCenter(new THREE.Vector3());
            gltf.scene.position.set(-center.x, -box.min.y, -center.z); // pose dessus le sol
            gltf.scene.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
            island.visible = false; // بدل « île flottante » placeholder بالماترial الحقيقي
            procGroup.visible = false; // cacher les bâtiments procéduraux — la vraie maquette هنا
            setKind("glb");
          },
          undefined,
          () => { if (!cancelled) setKind("demo"); }
        );
      })
      .catch(() => { if (!cancelled) setKind("demo"); });

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      // Auto tour : 4 vues en 30s
      if (silk.touring) {
        const elapsed = (performance.now() - tourStart) / 1000;
        if (elapsed >= 30) {
          silk.touring = false;
          setTouring(false);
        } else {
          const idx = Math.min(tourOrder.length - 1, Math.floor(elapsed / 7.5));
          const nextIdx = Math.min(tourOrder.length - 1, idx + 1);
          const t = (elapsed % 7.5) / 7.5;
          const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          camera.position.lerpVectors(VIEWS[tourOrder[idx]].pos, VIEWS[tourOrder[nextIdx]].pos, ease);
          controls.target.lerpVectors(VIEWS[tourOrder[idx]].target, VIEWS[tourOrder[nextIdx]].target, ease);
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    const onPointer = () => { if (silk.touring) setTour(false); };
    renderer.domElement.addEventListener("pointerdown", onPointer);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointer);
      controls.dispose();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        mats.forEach((m) => m.dispose());
      });
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onNightToggle = () => {
    const next = !night;
    setNight(next);
    apiRef.current?.applyNight(next);
  };
  const go = (view: View) => apiRef.current?.goTo(view);
  const tour = () => apiRef.current?.setTour(!touring);

  return (
    <div className="mq-shell">
      <header className="mq-head">
        <div>
          <h1>Maquette — Casablanca</h1>
          <small>hybride · Blender GLB + three.js</small>
        </div>
        <span className={`mq-badge ${kind === "glb" ? "glb" : kind === "loading" ? "loading" : "demo"}`}>
          {kind === "loading" ? "⏳ كنقلب على casablanca.glb…" : kind === "glb" ? "✓ GLB Blender — الواقع" : "DÉMONSTRATION procédurale (à remplacer)"}
        </span>
      </header>

      <main className="mq-stage" aria-label="Maquette 3D Casablanca">
        <div ref={hostRef} className="mq-canvas" />
        <div className="mq-night mq-controls" style={{ top: 10, left: 10, right: "auto", bottom: "auto" }}>
          <button type="button" className={`mq-btn${!night ? " active" : ""}`} onClick={onNightToggle} aria-pressed={!night}>☀ نهار</button>
        </div>
        <div className="mq-controls">
          <button type="button" className={`mq-btn${night ? " active" : ""}`} onClick={onNightToggle} aria-pressed={night}>🌙 الليل</button>
          <button type="button" className="mq-btn" onClick={() => go("street")}>Street</button>
          <button type="button" className="mq-btn" onClick={() => go("station")}>Station</button>
          <button type="button" className="mq-btn" onClick={() => go("top")}>Top view</button>
          <button type="button" className="mq-btn" onClick={() => go("block")}>Bloc entier</button>
          <button type="button" className={`mq-btn${touring ? " active" : ""}`} onClick={tour} aria-pressed={touring}>{touring ? "⏸ Auto tour" : "▶ Auto tour"}</button>
        </div>
      </main>

      <section className="mq-note">
        <p>
          <b>كيفاش تحط الواقع ديالك:</b> صدّر منى Blender ملف <code>casablanca.glb</code> (glTF binaire, Y-up, transforms مطبّقة، textures ≤4K) وحطّو فالrepo فـ <code>public/maquettes/</code> باسم <code>casablanca.glb</code>، ثم deploy. فورص ما يبانش هنا، كاين placeholder procédural بعلامة <b>DÉMONSTRATION</b> — بلاح أي ادعاء بزعمك « الواقع ».
        </p>
        <p>
          مواصفات التصدير الكاملة (palette كازا، tri budget ≤150k، Draco اختياري، Web_PBR) فـ <code>docs/maquette-3d-glb-pipeline.md</code>. الشات يبدلها بوحدها: اكتب <b>/block2</b> بعد ما يكون <code>.glb</code> جاهز.
        </p>
        <p>اللمس والسحب = دوران · wheel/pinch = zoom · ضغطة على أي عنصر فالشاشة توقف الـAuto tour.</p>
        <p>سياق: « الواقع الحقيقي » هو القرار ديالك فـ <code>/block6</code> (بلوك6 — المشروع الحقيقي) — بلاح inventions ديال prix/formats، كلشي بweb-search أو [à remplir].</p>
      </section>

      <footer className="mq-foot">
        <span>Luxora Studio — Maquette Casablanca</span>
        <Link href="/chat">→ /chat</Link>
        <Link href="/casablanca/3d">→ /casablanca/3d (OpenGeoWorld — Casablanca réelle)</Link>
        <Link href="/echelle">→ شوف فين كيسالي السيت</Link>
      </footer>
    </div>
  );
}
