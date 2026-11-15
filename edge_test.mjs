import WebSocket from "ws";
import crypto from "node:crypto";

const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
function gec() {
  const ticks = Math.floor(Date.now() / 1000 + 11644473600) * 10000000;
  const rounded = Math.floor(ticks / 3_000_000_000) * 3_000_000_000;
  return crypto.createHash("sha256").update(`${rounded}${TOKEN}`, "ascii").digest("hex").toUpperCase();
}
const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TOKEN}&Sec-MS-GEC=${gec()}&Sec-MS-GEC-Version=1-130.0.2849.68&ConnectionId=${crypto.randomUUID().replace(/-/g,"")}`;
const VOICE = process.argv[2] || "ar-MA-JamalNeural";
const TEXT = process.argv[3] || "سلام، أنا زين، شنو بغيتي ندير ليك اليوم؟";
const t0 = Date.now();
const ws = new WebSocket(url, { headers: { Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold", "User-Agent": "Mozilla/5.0" } });
let audio = Buffer.alloc(0), done = false;
ws.on("open", () => {
  ws.send(`X-Timestamp:${new Date().toString()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`);
  const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='ar-MA'><voice name='${VOICE}'><prosody pitch='-8%' rate='0%'>${TEXT}</prosody></voice></speak>`;
  ws.send(`X-RequestId:${crypto.randomUUID().replace(/-/g,"")}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${new Date().toString()}Z\r\nPath:ssml\r\n\r\n${ssml}`);
});
ws.on("message", (data, isBinary) => {
  if (isBinary) {
    const buf = Buffer.from(data);
    const sep = buf.indexOf(Buffer.from("Path:audio\r\n"));
    if (sep >= 0) audio = Buffer.concat([audio, buf.subarray(sep + 12)]);
  } else {
    const text = data.toString();
    if (text.includes("Path:turn.end")) { done = true; ws.close(); }
  }
});
ws.on("close", () => {
  console.log(JSON.stringify({ voice: VOICE, bytes: audio.length, ms: Date.now() - t0, ok: audio.length > 2000 }));
  if (audio.length) process.stdout.write("");
  if (process.env.OUT) require("fs").writeFileSync(process.env.OUT, audio);
});
ws.on("error", (e) => { console.log("ERR", e.message); });
setTimeout(() => { if (!done) { console.log(JSON.stringify({ timeout: true, bytes: audio.length })); process.exit(0); } }, 15000);
