/* What things cost in tokens, the token packs and the monthly plans — the defaults, which the
   admin can change on /admin (stored in the database). Shared by the server and the pages. */

export const BRAND = "Zin";

export type Feature =
  | "chat"
  | "chat_web"
  | "chat_picture"
  | "site"
  | "agent_step"
  | "image"
  | "image_hd"
  | "video"
  | "video_sound"
  | "voice_speak"
  | "voice_listen"
  | "voice_convert"
  | "leads_search"
  | "leads_details"
  | "leads_contacts"
  | "flow_step"
  | "enhance";

export type Pack = { id: string; name: string; tokens: number; price: number };
export type Plan = { id: string; name: string; tokens: number; price: number; popular?: boolean; perks: string[] };

export type Pricing = {
  signupBonus: number;
  costs: Record<Feature, number>;
  packs: Pack[];
  plans: Plan[];
};

export const FEATURES: { id: Feature; label: string; unit?: string }[] = [
  { id: "chat", label: "Chat message" },
  { id: "chat_web", label: "Web search (added to a message)" },
  { id: "chat_picture", label: "Picture sent in a message" },
  { id: "site", label: "Website or app (built or updated)" },
  { id: "agent_step", label: "Agent step (each action the agent takes)" },
  { id: "image", label: "Image" },
  { id: "image_hd", label: "HD image" },
  { id: "video", label: "Video clip" },
  { id: "video_sound", label: "Video clip with sound" },
  { id: "voice_speak", label: "Voice-over", unit: "per 1,000 characters" },
  { id: "voice_listen", label: "Transcription", unit: "per minute" },
  { id: "voice_convert", label: "Translation or Darija letters conversion" },
  { id: "leads_search", label: "Business search" },
  { id: "leads_details", label: "Business details" },
  { id: "leads_contacts", label: "Business e-mails & socials" },
  { id: "flow_step", label: "Workflow AI step" },
  { id: "enhance", label: "Prompt enhancer" },
];

export const DEFAULT_PRICING: Pricing = {
  signupBonus: 7000,
  costs: {
    chat: 10,
    chat_web: 10,
    chat_picture: 10,
    site: 150,
    agent_step: 10,
    image: 50,
    image_hd: 120,
    video: 400,
    video_sound: 600,
    voice_speak: 30,
    voice_listen: 30,
    voice_convert: 10,
    leads_search: 50,
    leads_details: 10,
    leads_contacts: 20,
    flow_step: 10,
    enhance: 5,
  },
  packs: [{ id: "tokens_7000", name: "7,000 tokens", tokens: 7000, price: 3 }],
  plans: [
    { id: "starter", name: "Starter", price: 5, tokens: 15000, perks: ["15,000 tokens every month", "All tools: agent, chat, images, video, sites", "Publish websites"] },
    { id: "pro", name: "Pro", price: 12, tokens: 40000, popular: true, perks: ["40,000 tokens every month", "Everything in Starter", "Best for creators and small shops"] },
    { id: "business", name: "Business", price: 29, tokens: 120000, perks: ["120,000 tokens every month", "Everything in Pro", "For agencies and teams"] },
  ],
};

export function formatTokens(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

export function formatPrice(value: number): string {
  return `$${value % 1 === 0 ? value.toFixed(0) : value.toFixed(2)}`;
}

/** Merges stored settings over the defaults, keeping only sane numbers. */
export function normalizePricing(raw: unknown): Pricing {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<Pricing>;
  const int = (value: unknown, fallback: number, max = 10_000_000) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), max) : fallback;
  const money = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : fallback);
  const text = (value: unknown, fallback: string, max = 60) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback);
  const id = (value: unknown, fallback: string) => (typeof value === "string" && /^[a-z0-9_-]{2,40}$/.test(value) ? value : fallback);
  const costs = { ...DEFAULT_PRICING.costs };
  if (input.costs && typeof input.costs === "object") {
    for (const feature of FEATURES) costs[feature.id] = int((input.costs as Record<string, unknown>)[feature.id], costs[feature.id], 1_000_000);
  }
  const packs = Array.isArray(input.packs) && input.packs.length
    ? input.packs.slice(0, 6).map((pack, index) => ({
        id: id(pack?.id, `pack_${index + 1}`),
        name: text(pack?.name, `${formatTokens(int(pack?.tokens, 1000))} tokens`),
        tokens: int(pack?.tokens, 1000),
        price: money(pack?.price, 3),
      }))
    : DEFAULT_PRICING.packs;
  const plans = Array.isArray(input.plans) && input.plans.length
    ? input.plans.slice(0, 6).map((plan, index) => ({
        id: id(plan?.id, `plan_${index + 1}`),
        name: text(plan?.name, `Plan ${index + 1}`),
        tokens: int(plan?.tokens, 10000),
        price: money(plan?.price, 10),
        popular: plan?.popular === true,
        perks: Array.isArray(plan?.perks) ? plan.perks.filter((perk): perk is string => typeof perk === "string" && Boolean(perk.trim())).slice(0, 6).map((perk) => perk.trim().slice(0, 80)) : [],
      }))
    : DEFAULT_PRICING.plans;
  return { signupBonus: int(input.signupBonus, DEFAULT_PRICING.signupBonus), costs, packs, plans };
}
