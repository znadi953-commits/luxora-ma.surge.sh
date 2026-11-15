"""T125 audit — العربية الفصحى as a register, end to end.

The ask: "kolchi b fos7a". That is not a synonym for "make the answer Arabic" — it is a choice that has
to reach three places at once, or the studio lies about it:

  the PROMPT   the agent is told which register this person wants, and what Fusha forbids
  the VOICE    the MSA voice is chosen, and nothing is transliterated
  the MEMORY   the choice survives a reload, and the voice route can see it (it is an <audio src>)

Every check below is one of those three.
"""
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


register = (ROOT / "src/agent/register.ts").read_text(encoding="utf-8")
agent = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
say = (ROOT / "src/app/api/voice/say/route.ts").read_text(encoding="utf-8")
readable = (ROOT / "src/voice/readable.ts").read_text(encoding="utf-8")
edge = (ROOT / "src/voice/edge.ts").read_text(encoding="utf-8")
store = (ROOT / "src/app-shell/register-store.ts").read_text(encoding="utf-8")
client = (ROOT / "src/app-shell/agent-client.tsx").read_text(encoding="utf-8")
voices = (ROOT / "src/voice/edge-voices.ts").read_text(encoding="utf-8")
css = (ROOT / "src/app-shell/shell.css").read_text(encoding="utf-8")

# ── the register itself ────────────────────────────────────────────────────
check('export type Register = "darija" | "fusha"' in register, "two registers are declared")
check('DEFAULT_REGISTER: Register = "fusha"' in register, "Fusha is the studio default")
check("readRegister" in register and '"fos7a"' in register, "fos7a / fusha / msa are all accepted spellings")
FORBIDDEN = ["بغيت", "دابا", "مزيان", "ديال", "كاين", "كيفاش", "علاش", "غادي", "بزاف", "واخا"]
for word in FORBIDDEN:
    check(word in register.split("fusha:")[1] if "fusha:" in register else False, f"the Fusha rule names {word} as forbidden")
check("Modern Standard Arabic" in register, "the Fusha rule says what it is")
check("لوحة التحكم" in register and "تحسين محركات البحث" in register, "technical terms get their Arabic gloss")

# ── the prompt ────────────────────────────────────────────────────────────
check("registerRules(register)" in agent, "the agent's prompt takes the register")
check('body.register' in agent and "zin_register" in agent, "the register comes from the body, then the cookie")
check("readRegister(" in agent, "the value is validated, not trusted")
check("register: Register" in agent, "the prompt function is typed by it")

# ── the voice ─────────────────────────────────────────────────────────────
check('register === "fusha"' in say, "the voice route branches on the register")
check("ar-SA-HamedNeural" in say, "a voice trained on Fusha is chosen")
check('register === "fusha"' in readable and "keep the alphabet as written" in readable, "Fusha text is never transliterated")
check('register?: Register' in edge, "Edge carries the register")
check('arabic: "ar-SA-HamedNeural"' in voices, "the Arabic default is the Fusha voice")
check("Hamed" in voices, "Hamed is in the pickable list")

# ── the memory ────────────────────────────────────────────────────────────
check("REGISTER_COOKIE" in store and "document.cookie" in store, "the choice is written to a cookie the voice route can read")
check("localStorage" in store, "and kept in the browser")
check('readRegisterChoice() === "fusha"' in (ROOT / "src/os-ui/os-shell.tsx").read_text(encoding="utf-8"), "the desk summary has a Fusha version too")
check("zn-register" in client and "chooseRegister" in client, "the composer has the switch")
check("register" in client.split("JSON.stringify({ messages")[1][:60], "the request carries it")
check(".zn-register" in css, "the switch is styled")

# ── live ──────────────────────────────────────────────────────────────────
BASE = "http://127.0.0.1:3000"
FUSHA = "يمكنني بناء موقع احترافي لمطعمك في وقت قصير.\n\n**1. الدراسة**\n- ندرس المنافسين، ثم نحضّر المحتوى."
try:
    urllib.request.urlopen(f"{BASE}/api/voice/say?text=x&register=fusha", timeout=20).read()
    live = True
except Exception:
    live = False

if live:
    query = urllib.parse.urlencode({"text": FUSHA, "register": "fusha", "persona": "khabar"})
    with urllib.request.urlopen(f"{BASE}/api/voice/say?{query}", timeout=180) as response:
        spoken = urllib.parse.unquote(response.headers.get("x-zin-voice-read", ""))
        voice = response.headers.get("x-zin-voice-edge-voice", "")
        reg = response.headers.get("x-zin-voice-register", "")
        translit = response.headers.get("x-zin-voice-transliterated", "")
    check(reg == "fusha", f"the route reports register=fusha (got {reg})")
    check(voice == "ar-SA-HamedNeural", f"the Fusha voice was used (got {voice})")
    check(translit == "no", "Fusha is not transliterated")
    check("**" not in spoken and "#" not in spoken, "no markdown reached the MSA voice")
    check(spoken.startswith("يمكنني"), f"the first sentence survived intact ({spoken[:40]})")
    arabic = len(re.findall(r"[\u0600-\u06FF]", spoken))
    check(arabic > 40, f"it is Arabic script ({arabic} chars)")
else:
    print("  (no dev server on :3000 — live checks skipped)")

print(f"\n{ok} checks passed, {len(bad)} failed" + ("" if live else "  [static only]"))
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
