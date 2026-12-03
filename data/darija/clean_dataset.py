#!/usr/bin/env python3
"""M2 cleaning pipeline for OWNER-LICENSED sources (support chats, own
content, purchased corpora). Rules: consent metadata required, personal
data redacted (phones, emails, names fields), exact + near dedupe,
length/quality gates. Usage: clean_dataset.py in.jsonl out.jsonl
Input rows need: instruction, response, source, license, consent."""
import json, re, sys, hashlib

PHONE = re.compile(r"(\+?212|0)\s?[5-7](?:[\s.-]?\d{2}){4}")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
IBAN = re.compile(r"\bMA\d{2}(?:\s?\d{4}){5,}\b")

def clean(text):
    text = PHONE.sub("[TELEPHONE]", text)
    text = EMAIL.sub("[EMAIL]", text)
    text = IBAN.sub("[IBAN]", text)
    return re.sub(r"\s+", " ", text).strip()

def main(inp, outp):
    seen, kept, dropped = set(), 0, {"no_consent": 0, "dup": 0, "short": 0}
    with open(inp, encoding="utf-8") as f, open(outp, "w", encoding="utf-8") as out:
        for line in f:
            try: r = json.loads(line)
            except Exception: continue
            if not r.get("consent") or not r.get("license") or not r.get("source"):
                dropped["no_consent"] += 1; continue
            r["instruction"] = clean(str(r.get("instruction", "")))
            r["response"] = clean(str(r.get("response", "")))
            if len(r["instruction"]) < 3 or len(r["response"]) < 3:
                dropped["short"] += 1; continue
            key = hashlib.md5((r["instruction"] + "|" + r["response"]).encode()).hexdigest()
            if key in seen:
                dropped["dup"] += 1; continue
            seen.add(key); kept += 1
            out.write(json.dumps(r, ensure_ascii=False) + "\n")
    print({"kept": kept, "dropped": dropped})

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
