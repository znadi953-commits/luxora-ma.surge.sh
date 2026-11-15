"use client";

import { useMemo } from "react";

/* The figure at the centre of the face: a hooded head, a printed circuit mask, two lit eyes.
 *
 * Drawn here — no image, no font, no SVG fetched from anywhere. What makes it read as a real thing
 * rather than a flat icon is not detail, it is light: a cloth texture from feTurbulence on the hood,
 * a rim light along the hood's edge, a soft shadow under the jaw, and a specular sheen on the plate.
 * The traces are seeded, so the server and the browser draw the same picture, and the mask is
 * mirrored like a real board.
 *
 * It is deliberately not a portrait of anybody: a hood, a plate, circuits, light.
 */

function rng(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

type Trace = { d: string; w: number; dot: [number, number] | null };

function buildTraces(): Trace[] {
  const random = rng(20261027);
  const traces: Trace[] = [];
  for (let i = 0; i < 30; i += 1) {
    const x = 100 + Math.round(random() * 96);
    let y = 120 + Math.round(random() * 150);
    let d = `M ${x} ${y}`;
    const steps = 2 + Math.floor(random() * 3);
    for (let s = 0; s < steps; s += 1) {
      const dx = Math.round((random() - 0.5) * 46);
      const dy = Math.round((random() - 0.35) * 32);
      const x2 = Math.min(197, Math.max(95, x + dx));
      y += dy;
      d += ` L ${x2} ${y}`;
    }
    traces.push({ d, w: random() > 0.75 ? 1.6 : 0.9, dot: random() > 0.45 ? [Math.min(197, Math.max(95, x)), y] : null });
  }
  return traces;
}

/** the board does not stop at the face: it runs down the cloak */
function buildCloak(): Trace[] {
  const random = rng(777001);
  const traces: Trace[] = [];
  for (let i = 0; i < 26; i += 1) {
    const x = 56 + Math.round(random() * 128);
    let y = 330 + Math.round(random() * 118);
    let d = `M ${x} ${y}`;
    const steps = 2 + Math.floor(random() * 3);
    for (let s = 0; s < steps; s += 1) {
      const nx = Math.min(192, Math.max(36, x + Math.round((random() - 0.5) * 62)));
      y += Math.round(random() * 32);
      d += ` L ${nx} ${y}`;
    }
    traces.push({ d, w: random() > 0.6 ? 1.7 : 1, dot: random() > 0.5 ? [x, y] : null });
  }
  return traces;
}

export function ApexFigure({ state }: { state: "idle" | "listening" | "thinking" | "speaking" }) {
  const traces = useMemo(buildTraces, []);
  const cloak = useMemo(buildCloak, []);
  const hot = state === "listening" || state === "speaking";

  return (
    <svg className="apex-figure" viewBox="0 0 400 470" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Zin — hooded circuit mask">
      <defs>
        {/* cloth: two greys and a turbulence so the hood has weave instead of a flat fill */}
        <filter id="zn-cloth" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9 0.55" numOctaves="4" seed="7" result="noise" />
          <feColorMatrix in="noise" type="saturate" values="0" result="grey" />
          <feComponentTransfer in="grey" result="shade">
            <feFuncA type="linear" slope="0.5" intercept="0" />
          </feComponentTransfer>
          {/* the weave must live INSIDE the hood: without this clip the filter paints a grey box */}
          <feComposite in="shade" in2="SourceAlpha" operator="in" result="inside" />
          <feBlend in="SourceGraphic" in2="inside" mode="multiply" />
        </filter>
        <filter id="zn-plate-emboss" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <radialGradient id="zn-mask" cx="50%" cy="40%" r="64%">
          <stop offset="0%" stopColor="#1d4a3f" />
          <stop offset="48%" stopColor="#0c1f1b" />
          <stop offset="100%" stopColor="#030a09" />
        </radialGradient>
        <linearGradient id="zn-hood" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#1a2733" />
          <stop offset="38%" stopColor="#0a121a" />
          <stop offset="72%" stopColor="#060c12" />
          <stop offset="100%" stopColor="#02050a" />
        </linearGradient>
        <linearGradient id="zn-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6ff5da" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#1f8598" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#0b2a36" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="zn-trace" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9dffe4" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#12796f" stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id="zn-eye" cx="50%" cy="42%" r="58%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="30%" stopColor="#a6fff4" />
          <stop offset="72%" stopColor="#25d6e8" />
          <stop offset="100%" stopColor="#0b5f7a" />
        </radialGradient>
        <radialGradient id="zn-sheen" cx="38%" cy="30%" r="55%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="55%" stopColor="#bfffe8" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="zn-jaw" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </linearGradient>
        <clipPath id="zn-plate">
          <path d="M 200 128 C 238 128 252 152 254 188 C 256 224 246 258 200 286 C 154 258 144 224 146 188 C 148 152 162 128 200 128 Z" />
        </clipPath>
        <clipPath id="zn-head">
          <path d="M 200 112 C 246 112 266 146 268 190 C 270 232 256 274 200 306 C 144 274 130 232 132 190 C 134 146 154 112 200 112 Z" />
        </clipPath>
        <filter id="zn-glow" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="8" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="zn-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="zn-widesoft" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>

      {/* the light the head gives off */}
      <ellipse cx="200" cy="210" rx="168" ry="184" fill="#0f6a6a" opacity="0.22" filter="url(#zn-widesoft)" />

      {/* cloak + hood, with cloth weave and a rim light on the edge */}
      <g filter="url(#zn-cloth)">
        <path
          d="M 26 470 C 34 382 82 330 122 306 C 104 272 94 232 96 196 C 104 122 146 74 200 74 C 254 74 296 122 304 196 C 306 232 296 272 278 306 C 318 330 366 382 374 470 Z"
          fill="url(#zn-hood)"
        />
      </g>
      <path
        d="M 96 196 C 104 122 146 74 200 74 C 254 74 296 122 304 196 C 306 232 296 272 278 306"
        fill="none"
        stroke="url(#zn-rim)"
        strokeWidth="3"
        opacity="0.9"
      />
      <path d="M 104 210 C 112 148 150 106 200 106 C 250 106 288 148 296 210" fill="none" stroke="#0e2b30" strokeWidth="7" opacity="0.55" />
      {/* folds */}
      <g stroke="#0a1219" strokeWidth="4" fill="none" opacity="0.85">
        <path d="M 122 306 C 146 348 166 396 170 470" />
        <path d="M 278 306 C 254 348 234 396 230 470" />
        <path d="M 96 372 C 124 350 148 344 164 350" />
        <path d="M 304 372 C 276 350 252 344 236 350" />
      </g>

      {/* the circuit on the cloak */}
      <g stroke="#2fe0c0" fill="none" strokeLinecap="square" opacity="0.5">
        {cloak.map((trace, index) => (
          <g key={`c${index}`}>
            <path d={trace.d} strokeWidth={trace.w} />
            <path d={trace.d} strokeWidth={trace.w} transform="translate(400,0) scale(-1,1)" />
            {trace.dot ? (
              <>
                <circle cx={trace.dot[0]} cy={trace.dot[1]} r="1.9" fill="#8dffe2" stroke="none" />
                <circle cx={400 - trace.dot[0]} cy={trace.dot[1]} r="1.9" fill="#8dffe2" stroke="none" />
              </>
            ) : null}
          </g>
        ))}
      </g>

      {/* the head, in shadow inside the hood */}
      <path
        d="M 200 112 C 246 112 266 146 268 190 C 270 232 256 274 200 306 C 144 274 130 232 132 190 C 134 146 154 112 200 112 Z"
        fill="#04090a"
      />
      {/* the mask plate */}
      <g filter="url(#zn-plate-emboss)">
        <path
          d="M 200 120 C 240 120 256 148 258 186 C 260 224 250 258 200 284 C 150 258 140 224 142 186 C 144 148 160 120 200 120 Z"
          fill="url(#zn-mask)"
          stroke="#20514a"
          strokeWidth="1.6"
        />
      </g>
      {/* the printed board */}
      <g clipPath="url(#zn-plate)" opacity="0.55">
        <g stroke="#2ee0b8" strokeWidth="0.5" fill="none">
          {Array.from({ length: 17 }).map((_, row) => (
            <path key={`r${row}`} d={`M 136 ${132 + row * 10} L 264 ${132 + row * 10}`} />
          ))}
          {Array.from({ length: 14 }).map((_, col) => (
            <path key={`c${col}`} d={`M ${138 + col * 9.6} 126 L ${138 + col * 9.6} 292`} />
          ))}
        </g>
        {[
          [154, 156, 14, 6], [186, 146, 9, 5], [214, 148, 9, 5], [240, 158, 13, 5],
          [148, 192, 9, 5], [248, 192, 9, 5], [162, 238, 12, 5], [232, 238, 12, 5],
          [176, 258, 9, 4], [222, 258, 9, 4], [194, 166, 12, 4], [196, 268, 12, 4],
        ].map(([x, y, w, h], index) => (
          <rect key={`k${index}`} x={x} y={y} width={w} height={h} rx="0.8" fill={index % 4 === 0 ? "#8dffe2" : "#1d8f7c"} opacity="0.8" />
        ))}
      </g>
      {/* traces */}
      <g stroke="url(#zn-trace)" fill="none" strokeLinecap="square">
        {traces.map((trace, index) => (
          <g key={index}>
            <path d={trace.d} strokeWidth={trace.w} opacity="0.85" />
            <path d={trace.d} strokeWidth={trace.w} opacity="0.85" transform="translate(400,0) scale(-1,1)" />
            {trace.dot ? (
              <>
                <circle cx={trace.dot[0]} cy={trace.dot[1]} r="2" fill="#b6fff0" stroke="none" />
                <circle cx={400 - trace.dot[0]} cy={trace.dot[1]} r="2" fill="#b6fff0" stroke="none" />
              </>
            ) : null}
          </g>
        ))}
      </g>

      {/* specular sheen so the plate looks like a solid object */}
      <g clipPath="url(#zn-plate)">
        <ellipse cx="176" cy="160" rx="60" ry="44" fill="url(#zn-sheen)" opacity="0.55" />
        <path d="M 140 250 C 170 286 230 286 260 250 L 260 300 L 140 300 Z" fill="url(#zn-jaw)" />
      </g>

      {/* brow */}
      <path d="M 146 198 C 164 186 178 182 200 182 C 222 182 236 186 254 198" fill="none" stroke="#43e8c6" strokeWidth="2" opacity="0.6" />

      {/* eyes — the only real light in the picture */}
      <g className="zn-eyes" data-hot={hot ? "1" : undefined}>
        <ellipse cx="178" cy="211" rx="24" ry="10" fill="#22e8ff" opacity="0.4" filter="url(#zn-glow)" />
        <ellipse cx="222" cy="211" rx="24" ry="10" fill="#22e8ff" opacity="0.4" filter="url(#zn-glow)" />
        <g filter="url(#zn-glow)">
          <path d="M 156 211 C 168 196 188 196 197 212 C 185 227 165 227 156 211 Z" fill="url(#zn-eye)" />
          <path d="M 244 211 C 232 196 212 196 203 212 C 215 227 235 227 244 211 Z" fill="url(#zn-eye)" />
        </g>
        <ellipse cx="177" cy="212" rx="3.2" ry="4.6" fill="#03110f" opacity="0.85" />
        <ellipse cx="223" cy="212" rx="3.2" ry="4.6" fill="#03110f" opacity="0.85" />
      </g>

      {/* nose bridge and grill */}
      <path d="M 200 220 L 200 246" stroke="#39cdb4" strokeWidth="1.3" opacity="0.45" />
      <g stroke="#2cb49c" strokeWidth="1.1" opacity="0.55">
        <path d="M 182 252 L 218 252" />
        <path d="M 180 259 L 220 259" />
        <path d="M 183 266 L 217 266" />
        <path d="M 188 273 L 212 273" />
      </g>

      {/* cheek ports and cables */}
      <circle cx="148" cy="236" r="3.6" fill="#0c2a26" stroke="#4fedcd" strokeWidth="1" opacity="0.9" />
      <circle cx="252" cy="236" r="3.6" fill="#0c2a26" stroke="#4fedcd" strokeWidth="1" opacity="0.9" />
      <path d="M 188 292 C 188 312 186 326 178 340 M 212 292 C 212 312 214 326 222 340" fill="none" stroke="#1f766b" strokeWidth="2.4" opacity="0.8" />

      {/* light spilling inside the hood */}
      <g clipPath="url(#zn-head)">
        <ellipse cx="200" cy="140" rx="62" ry="24" fill="#45e6c6" opacity="0.12" filter="url(#zn-soft)" />
      </g>
      {/* the scan line: slow, faint, it makes the plate feel alive */}
      <g clipPath="url(#zn-plate)" opacity="0.5">
        <rect className="zn-scan" x="140" y="130" width="120" height="9" fill="#8dffe2" opacity="0.18" />
      </g>
    </svg>
  );
}
