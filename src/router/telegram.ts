/* Webhook sortant Telegram (lot « 30 réels » n°3) : envoie une alerte au
   propriétaire si TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID sont configurés.
   Sans ces variables, la fonction ne fait rien et le dit — aucun envoi
   fantôme. WhatsApp officiel exige un compte Meta Business vérifié :
   même interface possible plus tard, pas de contournement. */

export async function notifyTelegram(text: string): Promise<{ sent: boolean; reason: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return { sent: false, reason: "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID non configurés sur le serveur." };
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 3900) }),
      signal: AbortSignal.timeout(10_000),
    });
    return r.ok ? { sent: true, reason: "Message accepté par Telegram." } : { sent: false, reason: `Telegram a refusé (HTTP ${r.status}).` };
  } catch {
    return { sent: false, reason: "Telegram injoignable depuis le serveur." };
  }
}
