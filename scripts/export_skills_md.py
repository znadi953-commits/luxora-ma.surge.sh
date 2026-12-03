#!/usr/bin/env python3
"""Exporte les compétences internes du chat au format officiel Agent Skills
(agentskills.io) : un dossier par skill, SKILL.md avec frontmatter name/description.
Source : src/router/chat-skills.generated.ts (entrées JSON). Tri par les déclencheurs
réels de l'utilisateur. Usage : python3 scripts/export_skills_md.py [dossier_sortie]"""
import json, re, sys
from pathlib import Path

src = Path(__file__).resolve().parent.parent / "src/router/chat-skills.generated.ts"
out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/home/user/skill-exports")
text = src.read_text(encoding="utf-8")

entries = []
for m in re.finditer(r'\{\s*"id":\s*"((?:[^"\\]|\\.)*)",\s*"label":\s*"((?:[^"\\]|\\.)*)",\s*"kw":\s*"((?:[^"\\]|\\.)*)",\s*"body":\s*"((?:[^"\\]|\\.)*)"\s*\}', text):
    sid, label, kw, body = (json.loads(f'"{g}"') for g in m.groups())
    entries.append((sid, label, kw, body))

if len(entries) < 100:
    sys.exit(f"export suspect : {len(entries)} skills lues (attendu 100+) — rien écrit")

out.mkdir(parents=True, exist_ok=True)
index = []
for sid, label, kw, body in entries:
    d = out / sid
    d.mkdir(exist_ok=True)
    triggers = ", ".join(w.strip() for w in kw.split()[:14] if len(w) > 2)
    desc = f"{label}. À utiliser quand la demande contient : {triggers}."
    md = f"---\nname: {sid}\ndescription: \"{desc.replace(chr(34), chr(39))}\"\n---\n\n# {label}\n\n{body.strip()}\n"
    (d / "SKILL.md").write_text(md, encoding="utf-8")
    index.append(f"- [{sid}]({sid}/SKILL.md) — {label}")
(out / "INDEX.md").write_text(
    "# Compétences du studio — export au format Agent Skills (agentskills.io)\n\n"
    "Une skill = un dossier avec un SKILL.md (frontmatter name/description, puis les instructions). "
    "Divulgation progressive : l'agent lit d'abord les descriptions, puis le corps de la skill choisie.\n\n"
    + "\n".join(index) + "\n", encoding="utf-8")
print(f"{len(entries)} skills exportées → {out}")
