import {
  CONVERSIONS,
  CONVERSION_TOOLS,
  FORMATS,
  FORMAT_IDS,
  INPUT_FORMAT_IDS,
  MAX_FILE_BYTES,
  formatFromName,
  getConversion,
  targetsFor,
  type ConversionSpec,
  type FormatId,
  type InputFormatId,
} from "./formats";

/* Read-only discovery for agents. This never accepts bytes and never says a file was converted:
 * it exposes the same closed matrix as /convert, with the deterministic function behind each row. */

export type ConversionDiscovery = {
  ok: boolean;
  source?: InputFormatId;
  target?: FormatId;
  routes: ConversionSpec[];
  summary: string;
  text: string;
};

/** Extract only an explicit `format → format` request. No vague document mention becomes a route. */
export function conversionRequestFromText(text: string): { source: InputFormatId; target: FormatId } | null {
  const aliases = [...new Set([...FORMAT_IDS, ...Object.values(FORMATS).flatMap((format) => format.extensions)])]
    .sort((a, b) => b.length - a.length)
    .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const match = new RegExp(`\\b(${aliases.join("|")})\\b(?:\\s+(?:files?|format|documents?|images?|spreadsheets?|presentations?|fichiers?))?\\s*(?:->|→|to|into|as|vers|en|2|l)\\s*\\b(${aliases.join("|")})\\b`, "i").exec(text.slice(0, 1200));
  if (!match) return null;
  const source = formatFromName(`fixture.${match[1]!.toLowerCase()}`);
  const target = outputFormat(match[2]!);
  return source && target ? { source, target } : null;
}

function outputFormat(value: string): FormatId | undefined {
  const extension = value.trim().toLowerCase().replace(/^\./, "");
  return FORMAT_IDS.find((id) => FORMATS[id].extensions.includes(extension));
}

export function discoverConversions(rawSource = "", rawTarget = ""): ConversionDiscovery {
  const sourceText = rawSource.trim().slice(0, 40);
  const targetText = rawTarget.trim().slice(0, 40);
  if (!sourceText) {
    const text = [
      `ZIN Convert — ${CONVERSIONS.length} real routes, ${INPUT_FORMAT_IDS.length} input formats and ${CONVERSION_TOOLS.length} deterministic engines.`,
      `Inputs: ${INPUT_FORMAT_IDS.map((id) => FORMATS[id].label).join(", ")}.`,
      `Largest input: ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MiB. Ask with a source extension to see its actual targets.`,
      "This is discovery only: upload and conversion happen on /convert, never in this text reply.",
    ].join("\n");
    return { ok: true, routes: [], summary: `${CONVERSIONS.length} advertised routes`, text };
  }

  const source = formatFromName(`fixture.${sourceText.replace(/^\./, "")}`);
  if (!source) {
    const text = `No advertised input format matches "${sourceText}". Supported inputs: ${INPUT_FORMAT_IDS.join(", ")}. Nothing was converted.`;
    return { ok: false, routes: [], summary: "Unknown input", text };
  }

  const target = targetText ? outputFormat(targetText) : undefined;
  if (targetText && !target) {
    const text = `No known target format matches "${targetText}". Ask without a target to list the real targets for ${source}. Nothing was converted.`;
    return { ok: false, source, routes: [], summary: "Unknown target", text };
  }

  const all = targetsFor(source);
  const routes = target ? all.filter((entry) => entry.to === target) : all;
  if (!routes.length) {
    const text = [
      `No real ${source} → ${target} conversion is advertised.`,
      `Available targets for ${source}: ${all.map((entry) => `${entry.to} (${entry.tool})`).join(", ") || "none"}.`,
      "No renamed extension, no placeholder and no conversion claimed. The working matrix is on /convert.",
    ].join("\n");
    return { ok: true, source, target, routes: [], summary: `No ${source} → ${target} route`, text };
  }

  const lines = routes.map((entry) => {
    const bound = getConversion(entry.from, entry.to);
    return `${entry.from} → ${entry.to} · ${bound?.tool ?? "missing"} · fidelity: ${entry.note}`;
  });
  const text = [
    `${routes.length} real route${routes.length === 1 ? "" : "s"} for ${source}${target ? ` → ${target}` : ""}:`,
    ...lines,
    "Discovery ran discoverConversions(); conversion itself runs only after a real upload on /convert.",
  ].join("\n");
  return { ok: true, source, target, routes, summary: `${routes.length} real route${routes.length === 1 ? "" : "s"}`, text };
}
