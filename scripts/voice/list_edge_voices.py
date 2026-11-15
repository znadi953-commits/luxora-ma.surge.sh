#!/usr/bin/env python3
"""Regenerate src/voice/edge-catalog.ts from the live Edge endpoint.

The list of voices is not ours to invent: the endpoint that actually speaks is the only place that
knows which voices exist today. This script asks it (through the `edge-tts` client, which does the
same websocket handshake our own src/voice/edge.ts does) and writes the answer down as a TypeScript
module, so the page can list, search and preview real voices without a network call at render time.

    pip install edge-tts
    python3 scripts/voice/list_edge_voices.py

Nothing about a voice is guessed: the id, the locale and the gender are what the endpoint returned.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "src" / "voice" / "edge-catalog.ts"

# the locales the endpoint actually returns, named in English so the filter reads like a place
LANGUAGES = {
    "af": "Afrikaans", "am": "Amharic", "ar": "Arabic", "az": "Azerbaijani", "bg": "Bulgarian",
    "bn": "Bengali", "bs": "Bosnian", "ca": "Catalan", "cs": "Czech", "cy": "Welsh", "da": "Danish",
    "de": "German", "el": "Greek", "en": "English", "es": "Spanish", "et": "Estonian", "eu": "Basque",
    "fa": "Persian", "fi": "Finnish", "fil": "Filipino", "fr": "French", "ga": "Irish", "gl": "Galician",
    "gu": "Gujarati", "he": "Hebrew", "hi": "Hindi", "hr": "Croatian", "hu": "Hungarian",
    "hy": "Armenian", "id": "Indonesian", "is": "Icelandic", "it": "Italian", "iu": "Inuktitut",
    "ja": "Japanese", "jv": "Javanese", "ka": "Georgian", "kk": "Kazakh", "km": "Khmer", "kn": "Kannada",
    "ko": "Korean", "lo": "Lao", "lt": "Lithuanian", "lv": "Latvian", "mk": "Macedonian",
    "ml": "Malayalam", "mn": "Mongolian", "mr": "Marathi", "ms": "Malay", "mt": "Maltese",
    "my": "Burmese", "nb": "Norwegian", "ne": "Nepali", "nl": "Dutch", "pl": "Polish", "ps": "Pashto",
    "pt": "Portuguese", "ro": "Romanian", "ru": "Russian", "sk": "Slovak", "sl": "Slovenian",
    "so": "Somali", "sq": "Albanian", "sr": "Serbian", "sv": "Swedish", "sw": "Swahili", "ta": "Tamil",
    "te": "Telugu", "th": "Thai", "tr": "Turkish", "uk": "Ukrainian", "ur": "Urdu", "uz": "Uzbek",
    "vi": "Vietnamese", "wuu": "Wu Chinese", "zh": "Chinese", "zu": "Zulu",
}

# where each region is, in the words a person looking for an accent uses
REGIONS = {
    "MA": "Morocco", "EG": "Egypt", "SA": "Saudi Arabia", "AE": "UAE", "DZ": "Algeria",
    "TN": "Tunisia", "LY": "Libya", "QA": "Qatar", "JO": "Jordan", "KW": "Kuwait", "BH": "Bahrain",
    "OM": "Oman", "IQ": "Iraq", "SY": "Syria", "LB": "Lebanon", "YE": "Yemen", "PS": "Palestine",
    "FR": "France", "BE": "Belgium", "CA": "Canada", "CH": "Switzerland", "GB": "United Kingdom",
    "US": "United States", "AU": "Australia", "IE": "Ireland", "IN": "India", "NZ": "New Zealand",
    "ZA": "South Africa", "NG": "Nigeria", "KE": "Kenya", "TZ": "Tanzania", "ES": "Spain",
    "MX": "Mexico", "AR": "Argentina", "CO": "Colombia", "CL": "Chile", "PE": "Peru", "VE": "Venezuela",
    "PT": "Portugal", "BR": "Brazil", "DE": "Germany", "AT": "Austria", "IT": "Italy", "NL": "Netherlands",
    "SE": "Sweden", "NO": "Norway", "DK": "Denmark", "FI": "Finland", "PL": "Poland", "RU": "Russia",
    "TR": "Turkey", "JP": "Japan", "KR": "Korea", "CN": "China", "TW": "Taiwan", "HK": "Hong Kong",
    "IL": "Israel", "PK": "Pakistan", "BD": "Bangladesh", "IR": "Iran", "TH": "Thailand",
    "VN": "Vietnam", "ID": "Indonesia", "MY": "Malaysia", "PH": "Philippines", "SG": "Singapore",
    "UA": "Ukraine", "CZ": "Czechia", "GR": "Greece", "HU": "Hungary", "RO": "Romania",
    "BG": "Bulgaria", "HR": "Croatia", "SK": "Slovakia", "RS": "Serbia", "SI": "Slovenia",
    "EE": "Estonia", "LV": "Latvia", "LT": "Lithuania", "MT": "Malta", "IS": "Iceland",
    "GE": "Georgia", "AM": "Armenia", "AZ": "Azerbaijan", "KZ": "Kazakhstan", "UZ": "Uzbekistan",
    "MN": "Mongolia", "ET": "Ethiopia", "SO": "Somalia", "ZW": "Zimbabwe", "CY": "Cyprus",
    "MO": "Macau", "LK": "Sri Lanka", "NP": "Nepal", "MM": "Myanmar", "KH": "Cambodia",
    "LA": "Laos", "BN": "Brunei", "BA": "Bosnia", "MK": "North Macedonia", "AL": "Albania",
}


def fetch() -> list[dict]:
    raw = subprocess.run(
        [sys.executable, "-m", "edge_tts", "--list-voices"], capture_output=True, text=True, check=True
    ).stdout
    rows = []
    for line in raw.splitlines()[2:]:
        if not line.strip():
            continue
        parts = re.split(r"\s{2,}", line.strip())
        if len(parts) < 3:
            continue
        rows.append({"id": parts[0], "gender": parts[1].lower()})
    return rows


def name_of(voice_id: str) -> str:
    body = voice_id.split("-", 2)[-1]
    return re.sub(r"(Neural|Multilingual)$", "", body) or voice_id


def main() -> None:
    rows = fetch()
    seen, voices = set(), []
    for row in rows:
        voice_id = row["id"]
        if voice_id in seen:
            continue
        seen.add(voice_id)
        bits = voice_id.split("-")
        lang = "-".join(bits[:2]) if len(bits) >= 2 else voice_id
        voices.append(
            {
                "id": voice_id,
                "name": name_of(voice_id),
                "lang": lang,
                "gender": "f" if row["gender"].startswith("female") else "m",
            }
        )
    voices.sort(key=lambda voice: (voice["lang"], voice["name"]))

    locales = sorted({voice["lang"] for voice in voices})
    lines = [
        "/* The voices the Edge endpoint actually has — generated, not invented.",
        " *",
        " * Every line below came back from the endpoint that speaks, through",
        " * scripts/voice/list_edge_voices.py. Re-run that script to refresh this file; do not hand-edit",
        " * it, because a voice that is written here and missing there is a button that always fails.",
        f" *",
        f" * {len(voices)} voices · {len(locales)} locales.",
        " */",
        "",
        "export type CatalogVoice = { id: string; name: string; lang: string; gender: \"f\" | \"m\" };",
        "",
        "export const EDGE_CATALOG: CatalogVoice[] = [",
    ]
    for voice in voices:
        lines.append(
            f'  {{ id: "{voice["id"]}", name: "{voice["name"]}", lang: "{voice["lang"]}", gender: "{voice["gender"]}" }},'
        )
    lines.append("];")
    lines.append("")
    lines.append("export const CATALOG_IDS: ReadonlySet<string> = new Set(EDGE_CATALOG.map((voice) => voice.id));")
    lines.append("")
    lines.append("/** Every locale the catalogue covers, sorted. */")
    lines.append("export const CATALOG_LOCALES: string[] = [" + ", ".join(f'"{loc}"' for loc in locales) + "];")
    lines.append("")
    lines.append("/** The locale in words: `ar-MA` → “Arabic · Morocco”. */")
    lines.append("export function localeLabel(locale: string): string {")
    lines.append("  const [base, region] = locale.split(\"-\");")
    lines.append("  const language = LANGUAGES[base ?? \"\"] ?? (base ?? locale).toUpperCase();")
    lines.append("  const place = region ? REGIONS[region] : undefined;")
    lines.append("  return place ? `${language} · ${place}` : language;")
    lines.append("}")
    lines.append("")
    lines.append("export const LANGUAGES: Record<string, string> = {")
    for code, label in sorted(LANGUAGES.items()):
        if any(locale.split("-")[0] == code for locale in locales):
            lines.append(f'  "{code}": "{label}",')
    lines.append("};")
    lines.append("")
    lines.append("export const REGIONS: Record<string, string> = {")
    for code, label in sorted(REGIONS.items()):
        if any(locale.split("-")[-1] == code for locale in locales):
            lines.append(f'  "{code}": "{label}",')
    lines.append("};")
    lines.append("")
    lines.append("/** How many distinct languages (not locales) the endpoint can speak. */")
    lines.append("export const CATALOG_LANGUAGE_COUNT = new Set(CATALOG_LOCALES.map((locale) => locale.split(\"-\")[0])).size;")
    lines.append("")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{OUT}: {len(voices)} voices · {len(locales)} locales · {len({loc.split('-')[0] for loc in locales})} languages")


if __name__ == "__main__":
    main()
