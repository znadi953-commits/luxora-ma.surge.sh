/* Zin Live — مهارات Le Grand Chef (بحال CONBOT). كل مهارة: builtin (سلوك داخلي) أو
   real (تستدعي API حقيقي عبر /api/live-skills/*). التنفيذ مباشر (بدون تأكيد) بقرار المالك. */

export type SkillId =
  | "talk" | "call" | "agents" | "screen" | "p2p"
  | "text" | "image" | "notion" | "vercel";

export type Skill = {
  id: SkillId;
  emoji: string;
  titleAr: string;
  titleFr: string;
  descAr: string;
  kind: "builtin" | "notion" | "vercel";
  hue: string; /* لون الـblob */
  cta: string; /* نص الزر */
};

export const SKILLS: Skill[] = [
  { id: "talk", emoji: "🎙️", titleAr: "تكلم مع البوط", titleFr: "Talk With Bot", descAr: "هدرة صوتية حية بالدارجة/Français — من نفس عقل Zin Live", kind: "builtin", hue: "#c6f52e", cta: "تكلم" },
  { id: "call", emoji: "📞", titleAr: "مكالمة صوتية", titleFr: "Voice Call", descAr: "يرنّ الوكيل وتجاوب بالميك — نفس عقل Zin Live", kind: "builtin", hue: "#38bdf8", cta: "اتصل" },
  { id: "agents", emoji: "🧩", titleAr: "الوكلاء · 55", titleFr: "Agents Grid", descAr: "كل وكلاء الستوديو — اختار خبير حسب المجال", kind: "builtin", hue: "#a78bfa", cta: "شوف" },
  { id: "screen", emoji: "👁️", titleAr: "شوف الشاشة", titleFr: "Screen Watch", descAr: "يشوف شاشتك ويفهمها (Gemini Vision) ويعطي رأيو", kind: "builtin", hue: "#f472b6", cta: "شوف" },
  { id: "p2p", emoji: "📲", titleAr: "اتصال P2P", titleFr: "P2P Call", descAr: "اتصال حقيقي بينك وزبونك — WebRTC بأكواد", kind: "builtin", hue: "#fb923c", cta: "اتصل" },
  { id: "text", emoji: "✍️", titleAr: "Smart Text Writer", titleFr: "Smart Text Writer", descAr: "كيكتب ليك أي نص — يفتح الشات بالمهمة جاهزة", kind: "builtin", hue: "#facc15", cta: "كتب" },
  { id: "image", emoji: "🖼️", titleAr: "Image Generator", titleFr: "Image Generator", descAr: "ولّد صورة — يفتح الشات بطلب الصورة جاهز", kind: "builtin", hue: "#34d399", cta: "ولّد" },
  { id: "notion", emoji: "📓", titleAr: "Notion Brain", titleFr: "Notion Brain", descAr: "يبحث فـ Notion ديالك ويقرا الصفحات ويزيد صفحات جديدة — حقيقي", kind: "notion", hue: "#e5e7eb", cta: "افتح" },
  { id: "vercel", emoji: "🚀", titleAr: "Deploy Radar", titleFr: "Deploy Radar", descAr: "آخر deployments فVercel ديالك + redeploy بنقرة — حقيقي", kind: "vercel", hue: "#f97316", cta: "افتح" },
];
