/* Zin JARVIS — طبقة الفهم الصوتي ديال الوضع Hands-free فـ /copilot.
   Pure TypeScript (بلا React) باش تبقى قابلة للتجربة والتحقق من المنطق :
   - stripWakeWord : تشوف واش التفريغ بداه/فيه « يا زين » (أو مرادفاتها اللاتينية) وتشيلها.
   - matchJarvisCommand : أوامر التحكم فالسيت (وضع الصورة/التصميم/الوكيل/عادي · وقف).
   ماكيتحكم فحتى زر موتور — الأوامر كتبدّل غير الـ state ديال الـ UI ولا كيسدو الوضع. */

export type JarvisMode = "image" | "design" | "agent" | "normal";
export type JarvisCommand = { type: "exit" } | { type: "mode"; mode: JarvisMode } | { type: "none" };

/* « زين » وحده ماشي wake-word (اسم عادي فالمغربي) — كنطلبو العبارة كاملة. */
const WAKE_PATTERNS: RegExp[] = [
  /يا\s*زين/i,
  /وا\s*زين/i,
  /آه?\s*زين/i,
  /hey\s+(?:zin|zen|zayn|zain)\b/i,
  /ok(?:ay)?\s*(?:zin|zen)\b/i,
  /(?:يا|وا)\s*zen\b/i,
  /ez?\s*zen\b/i,
];

const EXIT_PATTERNS: RegExp[] = [
  /^(يا\s*)?(زين\s*)?وقف(\s*زين)?$/,
  /^(يا\s*)?زين\s+وقف$/,
  /^سكت(ي)?$/,
  /^صمت$/,
  /^خرج(\s+من)?\s*(الـ)?(jarvis|جارفيس)?$/,
  /^stop(\s+(jarvis|zin))?$/i,
  /^(quit|exit|close|disable)\s+(jarvis|voice)(\s+mode)?$/i,
  /^goodbye[,!]?\s*(zin|jarvis)?$/i,
];

const MODE_PATTERNS: Array<[RegExp, JarvisMode]> = [
  [/^(وضع\s+(الـ)?|mode\s+)?(صورة|الصورة|image|picture)$/i, "image"],
  [/^(وضع\s+(الـ)?|mode\s+)?(تصميم|التصميم|design)$/i, "design"],
  [/^(وضع\s+(الـ)?|mode\s+)?(وكيل|الوكيل|عميل|العميل|agent)$/i, "agent"],
  [/^(وضع\s+(الـ)?|mode\s+)?(عادي|العادي|normal|chat)$/i, "normal"],
];

const stripPunct = (s: string) =>
  s
    .replace(/[؟?!.،,;:«»"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** تشوف الwake-word فالتفريغ وتعزل الأمر اللي من بعدها. */
export function stripWakeWord(raw: string): { woke: boolean; command: string } {
  const text = raw.trim();
  for (const pattern of WAKE_PATTERNS) {
    const match = pattern.exec(text);
    if (match) {
      const command = stripPunct(text.slice(0, match.index) + " " + text.slice(match.index + match[0].length));
      return { woke: true, command };
    }
  }
  return { woke: false, command: stripPunct(text) };
}

/** تفريغ كامل (بعد حذف الwake-word) → أمر تحكم فالسيت، ولا none إلا كان سؤال عادي. */
export function matchJarvisCommand(command: string): JarvisCommand {
  const c = stripPunct(command).toLowerCase();
  if (!c) return { type: "none" };
  for (const pattern of EXIT_PATTERNS) if (pattern.test(c)) return { type: "exit" };
  for (const [pattern, mode] of MODE_PATTERNS) if (pattern.test(c)) return { type: "mode", mode };
  return { type: "none" };
}

/** واش التفريغ فيه طلب صورة (معروف مسبقاً فالـ UI — هنا غير للتوثيق/لاختبارات). */
export const JARVIS_WAKE_HINT = "يا زين";
