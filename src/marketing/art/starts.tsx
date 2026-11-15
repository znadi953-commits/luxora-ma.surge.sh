/* The three doors — drawn the same way as the rest of the page: SVG, computed, animated in CSS.
 *
 * Each card of "three ways to start" carries a small scene rather than an icon in a box, because the
 * section's whole claim is that the doors are already open: the first is a terminal that types, the
 * second is the wall of screens in miniature, the third is the delivery sheet whose price fills in and
 * whose seal lands. None of them is a stock glyph, and all three stop still for a reader who asked for
 * less motion.
 *
 * The frames are computed from the same iso() camera as the big drawing: each scene's viewBox is its
 * own bounds plus a margin, so nothing is ever cropped by the card's rounded corner.
 */

const COS30 = Math.sqrt(3) / 2;
const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * COS30, (x + y) * 0.5 - z];
const pt = ([x, y]: [number, number]) => `${x.toFixed(1)},${y.toFixed(1)}`;

/** the floor every door stands on, and the neon edge that says it is a place and not an icon */
function Floor({ w, d }: { w: number; d: number }) {
  const slab = [iso(0, 0), iso(w, 0), iso(w, d), iso(0, d)];
  const rim = [iso(6, 6), iso(w - 6, 6), iso(w - 6, d - 6), iso(6, d - 6)];
  const edge = [iso(w, 0), iso(w, d), iso(0, d)];
  return (
    <>
      <polygon points={slab.map(pt).join(" ")} className="start-floor" />
      <polygon points={rim.map(pt).join(" ")} className="art-rim" />
      <polyline points={edge.map(pt).join(" ")} className="art-edge" />
      <polygon points={rim.map(pt).join(" ")} className="start-plinth" />
    </>
  );
}

/** door one: a terminal standing on the floor, with a line being typed and a caret that blinks */
export function StartTry({ label }: { label: string }) {
  return (
    <svg className="art art-start art-start-try" viewBox="-74 -66 196 178" role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <g transform="translate(10 0)">
        <Floor w={120} d={74} />
        {/* the window sits on the back corner of the floor, face on, so the command can be read */}
        <g className="start-screen-lift">
          <rect x="-46" y="-58" width="92" height="58" rx="6" className="start-screen" />
          <path d="M-46-46h92" className="start-screen-bar" />
          <circle cx="-38" cy="-52" r="1.9" className="art-icon-dot" />
          <circle cx="-31" cy="-52" r="1.9" className="art-icon-dot" />
          <path d="M-36-28l7 7-7 7" className="art-icon-line" />
          <path d="M-24-21h30" className="start-typed" />
          <rect x="9" y="-30" width="2.4" height="17" className="start-caret" />
        </g>
      </g>
    </svg>
  );
}

/** door two: the wall of screens in miniature — three faces of a cylinder, turning */
export function StartTour({ label }: { label: string }) {
  return (
    <svg className="art art-start art-start-tour" viewBox="-86 -54 172 116" role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <g className="start-drum">
        {[-1, 0, 1].map((step) => {
          const scale = step === 0 ? 1 : 0.74;
          return (
            <g key={step} transform={`translate(${step * 50} ${step === 0 ? 0 : 5}) scale(${scale}) skewY(${step * 8})`}>
              <rect x="-34" y="-26" width="68" height="48" rx="5" className="start-shot" />
              <rect x="-34" y="-26" width="68" height="9" rx="4" className="start-shot-bar" />
              <rect x="-26" y="-10" width="38" height="2.6" rx="1.3" className="start-line" />
              <rect x="-26" y="-3" width="48" height="2.6" rx="1.3" className="start-line" />
              <rect x="-26" y="4" width="30" height="2.6" rx="1.3" className="start-line" />
              <rect x="-26" y="11" width="42" height="2.6" rx="1.3" className="start-line-faint" />
            </g>
          );
        })}
      </g>
      <path d="M-72 34h144" className="start-underline" />
      {/* the light of the reference, in miniature */}
      <line x1="0" y1="-46" x2="0" y2="40" className="start-beam" />
    </svg>
  );
}

/** door three: the delivery sheet, its price line filling in, and a seal that lands */
export function StartOrder({ label }: { label: string }) {
  return (
    <svg className="art art-start art-start-order" viewBox="-80 -26 190 148" role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <g transform="translate(6 0)">
        <Floor w={104} d={80} />
        <g className="start-screen-lift">
          <rect x="-52" y="-16" width="104" height="62" rx="5" className="start-screen" />
          <rect x="-42" y="-8" width="56" height="3" rx="1.5" className="start-line-strong" />
          <rect x="-42" y="1" width="34" height="2.4" rx="1.2" className="start-line" />
          <rect x="-42" y="8" width="44" height="2.4" rx="1.2" className="start-line" />
          <rect x="-42" y="15" width="28" height="2.4" rx="1.2" className="start-line" />
          {/* the price line: the one thing that fills in */}
          <rect x="-46" y="24" width="88" height="11" rx="3" className="start-price" />
          {/* the seal */}
          <g transform="translate(36 -10)" className="start-seal">
            <circle r="11" className="start-seal-ring" />
            <path d="M-4 0l3 4 6-8" className="art-icon-line" />
          </g>
        </g>
      </g>
    </svg>
  );
}

export const STARTS = [StartTry, StartTour, StartOrder];
