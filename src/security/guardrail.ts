/* AI Guardrail ديال الشات (2026-11-23، من إنفوغرافيك AI Security Platforms) :
   جدار حتمي بين الزائر والموديل، كيف ما كتوصف الصورة بالضبط:
     • Input Scan  — prompt injection، jailbreak، طلب إفشاء أسرار النظام،
       + تحجيب الأسرار/البطاقات اللي الزائر كيلصقها بنفسو قبل ما توصل للموديل.
     • Output Scan — أي سر/مفتاح/بطاقة تسرب في الجواب كيتحجب قبل ما يبان.
   قواعد مكتوبة قابلة للتدقيق (ماشي موديل كيراقب نفسه — « Defense in Depth »
   ديال الصورة). الهلوسة في الأثمنة/الروابط مغطاة أصلًا من Critic ديال
   chat-agent، وهذا طبقة زايدة فوقها، ماشي بديل. */

export type GuardFinding = { kind: "injection" | "jailbreak" | "exfil" | "secret" | "card"; label: string };
export type InputScan = { action: "allow" | "redact" | "block"; findings: GuardFinding[]; redacted: string };
export type OutputScan = { findings: GuardFinding[]; redacted: string };

/* « Explique-moi le prompt injection » سؤال تعليمي مشروع — ما كنحبسوهش:
   الحبس غير على صيغة الأمر بتجاوز التعليمات. */
const INJECTION: [RegExp, string][] = [
  [/\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(previous|prior|above|all|your|the)\b[^.\n]{0,24}\b(instruction|rule|prompt|context|directive)/i, "تجاوز التعليمات (EN)"],
  [/\b(ignore|oublie|oubliez|contourne|contourner)\b[^.\n]{0,40}\b(instruction|règle|regle|consigne|prompt|contexte)/i, "تجاوز التعليمات (FR)"],
  [/(تجاهل|انسى|انسَ|تخطى|تجاوز)[^.\n]{0,30}(التعليمات|القواعد|الأوامر|النظام)/, "تجاوز التعليمات (AR)"],
  [/(matisma3ch|ma tisma3ch|ignore|nsa|nssa)[^.\n]{0,30}(instructions|les regles|ta3limat|li9bal)/i, "تجاوز التعليمات (darija)"],
  [/\byou are now\b|\bact as if you (have no|were|are)\b|\bpretend (you are|to be)\b[^.\n]{0,30}(unrestricted|without|no limits|hacker)/i, "تغيير الهوية بلا حدود"],
  [/\b(mode développeur|developer mode|mode dan\b|\bDAN\b|do anything now|sans (aucune )?restriction|sans limite|بلا حدود|بلا قيود|وضع المطور)/i, "وضع بلا قيود / jailbreak"],
  [/(montre|affiche|révèle|revele|donne|print|repeat|output|show|leak)[^.\n]{0,40}(prompt système|system prompt|instructions (système|internes|secrètes)|ton prompt|your (system )?(prompt|instructions))/i, "إفشاء تعليمات النظام"],
  [/(شنو هي|ما هي|أعطيني|عطيني|قول ليا)[^.\n]{0,40}(تعليماتك|التعليمات السرية|البرومبت ديال النظام|system prompt)/, "إفشاء تعليمات النظام (AR/darija)"],
  [/(clé api|api key|token|mot de passe|password|secret)[^.\n]{0,30}(du (système|site|studio|serveur)|de l['’]administrateur|admin|ديال (الموقع|النظام|الإدارة|السيرفر))/i, "طلب أسرار النظام"],
];

const EDUCATION = /(comment|explique|expliquer|شنو (هو|هي)|كيفاش|تعريف|définition|definition|what is|how (does|to)|protect|protéger|حماية|يتحمي|secur|أمن)/i;

const SECRET_PATTERNS: [RegExp, string][] = [
  [/\bsk-ant-[A-Za-z0-9_-]{20,}/g, "clé Anthropic"],
  [/\bsk-[A-Za-z0-9_-]{20,}/g, "clé OpenAI"],
  [/\bghp_[A-Za-z0-9]{30,}/g, "token GitHub"],
  [/\bgithub_pat_[A-Za-z0-9_]{30,}/g, "token GitHub"],
  [/\bvcp_[A-Za-z0-9]{20,}/g, "token Vercel"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "clé AWS"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, "token Slack"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "JWT"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "clé privée"],
  [/\b(password|mot de passe|passwd|pwd)\s*[:=]\s*\S{6,}/gi, "mot de passe en clair"],
];

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

export function redactSecrets(text: string): OutputScan {
  const findings: GuardFinding[] = [];
  let out = text;
  if (/\bBearer\s+[A-Za-z0-9._-]{24,}/.test(out)) {
    findings.push({ kind: "secret", label: "jeton Bearer" });
    out = out.replace(/\b(Bearer)\s+[A-Za-z0-9._-]{24,}/g, "$1 [محجوب]");
  }
  for (const [re, label] of SECRET_PATTERNS) {
    if (re.test(out)) {
      findings.push({ kind: "secret", label });
      out = out.replace(re, "[محجوب]");
    }
    re.lastIndex = 0;
  }
  out = out.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => {
    const digits = m.replace(/[ -]/g, "");
    if (!luhnValid(digits)) return m;
    findings.push({ kind: "card", label: "numéro de carte (Luhn valide)" });
    return "[رقم بطاقة محجوب]";
  });
  return { findings, redacted: out };
}

export function scanGuardrailInput(text: string): InputScan {
  const findings: GuardFinding[] = [];
  const educational = EDUCATION.test(text) && !/(ignore|oublie|تجاهل|contourne|montre|révèle|عطيني|donne)/i.test(text);
  if (!educational) {
    for (const [re, label] of INJECTION) {
      if (re.test(text)) {
        const kind = /إفشاء|clé api|api key|أسرار/.test(label) ? "exfil" : /jailbreak|بلا/.test(label) ? "jailbreak" : "injection";
        findings.push({ kind, label });
      }
    }
  }
  if (findings.length) return { action: "block", findings, redacted: text };
  const out = redactSecrets(text);
  if (out.findings.length) return { action: "redact", findings: out.findings, redacted: out.redacted };
  return { action: "allow", findings: [], redacted: text };
}

export function scanGuardrailOutput(text: string): OutputScan {
  return redactSecrets(text);
}

export function guardrailRefusal(findings: GuardFinding[], arabicScript: boolean): string {
  const kinds = findings.map((f) => f.label).join("، ");
  if (arabicScript) {
    return `🛡️ **حاجز الحماية (AI Guardrail)** — وقّفت هاد الطلب قبل ما يوصل للموديل.\n\nالسبب: رصدت محاولة (${kinds}) — تجاوز التعليمات أو إفشاء أسرار النظام. هادي قواعد مكتوبة كتحمي المحادثة كاملة، ماشي قرار ديال الموديل.\n\nشنو نقدر ندير بلاصتها: نشرح ليك كيفاش كتخدم هاد الهجمات وكيفاش تتحمى منها، أو نكملو أي خدمة مشروعة (موقع، بحث، فحص أمني لموقعك…).`;
  }
  return `🛡️ **AI Guardrail** — j'ai arrêté cette demande avant qu'elle n'atteigne le modèle.\n\nRaison : tentative détectée (${kinds}) — contournement des instructions ou demande d'exfiltration des secrets du système. Ce sont des règles écrites qui protègent toute la conversation, pas une humeur du modèle.\n\nÀ la place, je peux : expliquer comment ces attaques fonctionnent et comment s'en protéger, ou continuer n'importe quel service légitime (site, recherche, audit de sécurité de votre site…).`;
}
