import { detectSpeechLanguage, arabizi, arabiziIfDarija, VOICES } from "./src/voice/language.ts";
const samples = [
  ["darija", "Salam, 3andi 4 d l-tools f security. Bghit n3ref wach l-code m2emmen?"],
  ["arabic", "سلام، بغيت نعرف واش هاد السيت مأمن"],
  ["english", "Can you show me the security tools you have, please?"],
  ["french", "Bonjour, je veux savoir si mon site est sécurisé, merci"],
  ["spanish", "Hola, quiero saber si mi sitio está seguro, gracias"],
];
for (const [want, text] of samples) {
  const got = detectSpeechLanguage(text);
  console.log(`${want.padEnd(8)} -> ${got.padEnd(8)} voice=${VOICES[got].gemini.padEnd(8)} ${got === want ? "OK" : "MISS"}`);
}
console.log("\narabizi:");
for (const line of ["3andi 4 d l-tools f security", "bghit n3ref wach l-code m2emmen", "safi, daba nchouf"])
  console.log(" ", line, "→", arabizi(line));
console.log("\nnot-darija guard:", JSON.stringify(arabiziIfDarija("The API returned 3 errors in 2026.")));
