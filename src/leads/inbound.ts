/* Leads entrants + mini-CRM (2026-11-23, « dir dk chi lgha ykhdem lina ») :
   le formulaire public du site crée un lead, une classification DÉTERMINISTE
   le classe (chaud/tiède/froid — signaux écrits, jamais devinés), le
   propriétaire reçoit l'alerte sur Telegram avec un brouillon de réponse et
   des boutons de statut. Aucun message n'est envoyé au client par le système :
   l'humain copie le brouillon et l'envoie lui-même (porte humaine). */

import { query, one, t } from "@/db";
import { sendTelegramKeyboard } from "@/telegram/bot";

export type LeadBand = "chaud" | "tiède" | "froid";
export type InboundLead = {
  id: number;
  name: string;
  contact: string;
  service: string;
  message: string;
  source: string;
  score: number;
  band: LeadBand;
  status: string;
  created_at: string;
};

const SIGNALS: { re: RegExp; points: number; label: string }[] = [
  { re: /(urgent|aujourd['’]hui|demain|bzaf|بسرعة|مستعجل|دابا|ghi daba|asap)/i, points: 15, label: "urgence" },
  { re: /(budget|prix|combien|بشحال|الثمن|\d[\d\s.]*\s*(MAD|DH|درهم|€|\$))/i, points: 20, label: "budget/prix évoqué" },
  { re: /(site|موقع|application|app|boutique|متجر|e-?commerce)/i, points: 15, label: "service site/app" },
  { re: /(sécurité|securite|sentinel|حماية|أمن)/i, points: 15, label: "service sécurité" },
  { re: /(vidéo|video|فيديو|film|content|contenu|محتوى|social|تسويق|seo)/i, points: 10, label: "service contenu/marketing" },
  { re: /(entreprise|société|societe|شركة|business|projet|مشروع|magasin|محل)/i, points: 10, label: "activité déclarée" },
  { re: /(je veux|je voudrais|bghit|بغيت|نبغي|3awen|عاوني|خصني|khasni)/i, points: 10, label: "intention exprimée" },
];

export function classifyLead(service: string, message: string, contact: string): { score: number; band: LeadBand; signals: string[] } {
  const text = `${service} ${message}`;
  const signals: string[] = [];
  let score = 10;
  for (const s of SIGNALS) if (s.re.test(text)) { score += s.points; signals.push(s.label); }
  if (/(0[5-7]\d{8}|\+212|@)/.test(contact)) { score += 20; signals.push("contact joignable"); }
  if (message.trim().length >= 80) { score += 10; signals.push("demande détaillée"); }
  score = Math.min(98, score);
  const band: LeadBand = score >= 60 ? "chaud" : score >= 38 ? "tiède" : "froid";
  return { score, band, signals };
}

export async function createInboundLead(input: { name: string; contact: string; service: string; message: string; source?: string }): Promise<InboundLead> {
  const { score, band } = classifyLead(input.service, input.message, input.contact);
  const rows = await query<InboundLead>(
    `insert into ${t("inbound_leads")} (name, contact, service, message, source, score, band)
     values ($1, $2, $3, $4, $5, $6, $7) returning *`,
    [input.name, input.contact, input.service, input.message, input.source ?? "site", score, band],
  );
  return rows[0];
}

export async function listInboundLeads(limit = 10): Promise<InboundLead[]> {
  return query<InboundLead>(`select * from ${t("inbound_leads")} order by created_at desc limit $1`, [limit]);
}

export async function setLeadStatus(id: number, status: string): Promise<boolean> {
  const row = await one(`update ${t("inbound_leads")} set status = $2 where id = $1 returning id`, [id, status]);
  return Boolean(row);
}

const BAND_EMOJI: Record<LeadBand, string> = { chaud: "🔥 ساخن", tiède: "🌤️ دافئ", froid: "❄️ بارد" };

/** Brouillon de réponse que le propriétaire peut copier — jamais envoyé seul. */
export function leadDraft(lead: InboundLead): string {
  const service = lead.service || "خدمتنا";
  return `مرحبًا ${lead.name}، شكرًا على تواصلك مع Luxora Studio بخصوص ${service}. وصلاتنا رسالتك وغادي نرجعو ليك بتفاصيل وعرض واضح في أقرب وقت. واش يناسبك مكالمة قصيرة اليوم؟`;
}

export async function notifyOwnerNewLead(lead: InboundLead): Promise<void> {
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;
  const text = [
    `📥 Lead جديد من الموقع — ${BAND_EMOJI[lead.band]} (${lead.score}/100)`,
    `الاسم: ${lead.name}`,
    `التواصل: ${lead.contact}`,
    `الخدمة: ${lead.service || "—"}`,
    `الرسالة: ${lead.message.slice(0, 500)}`,
    ``,
    `✍️ مسودة رد (نسخها وصيفطها بنفسك):`,
    leadDraft(lead),
  ].join("\n");
  await sendTelegramKeyboard(chatId, text, [[
    { text: "✅ مؤهل", callback_data: `leadqual:${lead.id}` },
    { text: "📞 غادي نتصل", callback_data: `leadcall:${lead.id}` },
    { text: "🗑 تجاهل", callback_data: `leadskip:${lead.id}` },
  ]]);
}

export async function leadsSummaryText(): Promise<string> {
  const leads = await listInboundLeads(10);
  if (!leads.length) return "📥 حتى lead جديد من الموقع حتى الآن. النموذج في الصفحة الرئيسية (قسم «عندك مشروع؟»).";
  const lines = leads.map((l) => `#${l.id} ${BAND_EMOJI[l.band]} ${l.score} — ${l.name} (${l.service || "—"}) · ${l.status} · ${new Date(l.created_at).toLocaleDateString("fr-MA")}`);
  return `📥 آخر ${leads.length} leads من الموقع:\n${lines.join("\n")}`;
}
