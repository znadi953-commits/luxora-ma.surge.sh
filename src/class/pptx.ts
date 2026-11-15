import { findTheme } from "./themes";
import type { Lesson } from "./lesson";

/* Export a class as a real .pptx — the one thing OpenMAIC does that a browser page cannot fake.

   No dependency: a .pptx is a ZIP of XML parts, so this writes the ZIP itself (stored entries, no
   compression — every reader accepts that) and the smallest OOXML presentation that carries one
   slide per deck scene: the kicker, the title, the bullets, the whiteboard line, and the teacher's
   narration at the bottom where a speaker expects it. Tested by opening the file with python-pptx
   and reading the text back. */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

/** "#0b1220" → "0B1220": OOXML writes colours without the hash, in upper case */
const hex = (value: string) => value.replace("#", "").toUpperCase();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.data);
    const size = file.data.length;

    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true); /* version needed */
    view.setUint16(6, 0, true); /* flags */
    view.setUint16(8, 0, true); /* stored */
    view.setUint16(10, 0, true); /* time */
    view.setUint16(12, 0x21, true); /* date: 1980-01-01 */
    view.setUint32(14, crc, true);
    view.setUint32(18, size, true);
    view.setUint32(22, size, true);
    view.setUint16(26, name.length, true);
    view.setUint16(28, 0, true);
    header.set(name, 30);

    local.push(header, file.data);

    const entry = new Uint8Array(46 + name.length);
    const entryView = new DataView(entry.buffer);
    entryView.setUint32(0, 0x02014b50, true);
    entryView.setUint16(4, 20, true); /* version made by */
    entryView.setUint16(6, 20, true);
    entryView.setUint16(8, 0, true);
    entryView.setUint16(10, 0, true);
    entryView.setUint16(12, 0, true);
    entryView.setUint16(14, 0x21, true);
    entryView.setUint32(16, crc, true);
    entryView.setUint32(20, size, true);
    entryView.setUint32(24, size, true);
    entryView.setUint16(28, name.length, true);
    entryView.setUint16(30, 0, true);
    entryView.setUint16(32, 0, true);
    entryView.setUint16(34, 0, true);
    entryView.setUint16(36, 0, true);
    entryView.setUint32(38, 0, true);
    entryView.setUint32(42, offset, true);
    entry.set(name, 46);
    central.push(entry);

    offset += header.length + size;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);

  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of [...local, ...central, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const xml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    /* control characters make PowerPoint refuse the file */
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function textBox(options: {
  id: number;
  name: string;
  x: number;
  y: number;
  cx: number;
  cy: number;
  size: number;
  bold?: boolean;
  italic?: boolean;
  color: string;
  lines: { text: string; bullet?: boolean; level?: number }[];
  align?: "l" | "ctr";
}): string {
  const paragraphs = options.lines
    .map((line) => {
      const level = line.level ?? 0;
      const indent = line.bullet ? ` marL="${342900 + level * 342900}" indent="-342900"` : "";
      const bullet = line.bullet ? '<a:buChar char="•"/>' : "<a:buNone/>";
      return (
        `<a:p><a:pPr${indent} algn="${options.align ?? "l"}">${bullet}</a:pPr>` +
        `<a:r><a:rPr lang="en-US" sz="${options.size}"${options.bold ? ' b="1"' : ""}${options.italic ? ' i="1"' : ""} dirty="0">` +
        `<a:solidFill><a:srgbClr val="${options.color}"/></a:solidFill></a:rPr><a:t>${xml(line.text)}</a:t></a:r></a:p>`
      );
    })
    .join("");
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${options.id}" name="${xml(options.name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${options.x}" y="${options.y}"/><a:ext cx="${options.cx}" cy="${options.cy}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  );
}

function slideXml(scene: { kicker: string; title: string; bullets: string[]; board?: string; narration?: string }, theme: { bg: string; accent: string }): string {
  const shapes: string[] = [];
  let id = 2;
  if (scene.kicker) {
    shapes.push(
      textBox({
        id: id++,
        name: "Kicker",
        x: 838200,
        y: 457200,
        cx: 10515600,
        cy: 340000,
        size: 1200,
        color: "1F6F4F",
        lines: [{ text: scene.kicker.toUpperCase() }],
      }),
    );
  }
  shapes.push(
    textBox({
      id: id++,
      name: "Title",
      x: 838200,
      y: 838200,
      cx: 10515600,
      cy: 1200000,
      size: 3000,
      bold: true,
      color: "0B1220",
      lines: [{ text: scene.title || " " }],
    }),
  );
  if (scene.bullets.length) {
    shapes.push(
      textBox({
        id: id++,
        name: "Body",
        x: 838200,
        y: 2100000,
        cx: 10515600,
        cy: 2600000,
        size: 1600,
        color: "1B2A41",
        lines: scene.bullets.map((text) => ({ text, bullet: true })),
      }),
    );
  }
  if (scene.board) {
    shapes.push(
      textBox({
        id: id++,
        name: "Board",
        x: 838200,
        y: 4780000,
        cx: 10515600,
        cy: 500000,
        size: 1300,
        color: "8A5A00",
        lines: [{ text: `✎ ${scene.board}` }],
      }),
    );
  }
  if (scene.narration) {
    shapes.push(
      textBox({
        id: id++,
        name: "Narration",
        x: 838200,
        y: 5450000,
        cx: 10515600,
        cy: 1000000,
        size: 1100,
        italic: true,
        color: "5A6B82",
        lines: [{ text: `Teacher: ${scene.narration}` }],
      }),
    );
  }
  return (
    `${HEAD}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
    `<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${hex(theme.bg)}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` +
    `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
    shapes.join("") +
    `</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  );
}

function themeXml(theme: { accent: string }): string {
  return `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Zin">` +
  `<a:themeElements><a:clrScheme name="Zin"><a:dk1><a:srgbClr val="0B1220"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>` +
  `<a:dk2><a:srgbClr val="1B2A41"/></a:dk2><a:lt2><a:srgbClr val="F4F7FB"/></a:lt2><a:accent1><a:srgbClr val="${hex(theme.accent)}"/></a:accent1>` +
  `<a:accent2><a:srgbClr val="2E6FB7"/></a:accent2><a:accent3><a:srgbClr val="B07D00"/></a:accent3><a:accent4><a:srgbClr val="9C3B3B"/></a:accent4>` +
  `<a:accent5><a:srgbClr val="5A6B82"/></a:accent5><a:accent6><a:srgbClr val="2C8F66"/></a:accent6><a:hlink><a:srgbClr val="2E6FB7"/></a:hlink>` +
  `<a:folHlink><a:srgbClr val="7A4FA0"/></a:folHlink></a:clrScheme>` +
  `<a:fontScheme name="Zin"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>` +
  `<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>` +
  `<a:fmtScheme name="Zin"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>` +
  `<a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="38100"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>` +
  `<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>` +
  `<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

const EMPTY_TREE =
  `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>`;

const SLIDE_MASTER =
  `${HEAD}<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
  `<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>${EMPTY_TREE}</p:cSld>` +
  `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
  `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
  `<p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3200" b="1"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1400"/></a:lvl1pPr></p:otherStyle></p:txStyles>` +
  `</p:sldMaster>`;

const SLIDE_LAYOUT =
  `${HEAD}<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">` +
  `<p:cSld name="Blank">${EMPTY_TREE}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

/** Turns a lesson into a .pptx: one slide per deck scene, narration kept as the speaker line. */
export function lessonToPptx(lesson: Lesson): Uint8Array {
  /* the download is the same deck, so it is the same palette: the slide background and the first
     accent come from the style the person picked (src/class/themes.ts) */
  const theme = findTheme(lesson.theme);
  const scenes: { kicker: string; title: string; bullets: string[]; board?: string; narration?: string }[] = [
    ...lesson.slides.map((slide) => ({ kicker: slide.kicker, title: slide.title, bullets: slide.bullets, board: slide.board, narration: slide.narration })),
    ...lesson.quiz.map((item, index) => ({
      kicker: `Check ${index + 1}`,
      title: item.question,
      bullets: item.options.map((option, optionIndex) => `${optionIndex === item.answer ? "✓ " : ""}${option}`),
      narration: item.why,
    })),
    ...(lesson.homework.length || lesson.closing
      ? [{ kicker: "Done", title: lesson.closing || "End of the class", bullets: lesson.homework.map((item) => `☐ ${item}`) }]
      : []),
  ];
  const encoder = new TextEncoder();
  const files: { name: string; data: Uint8Array }[] = [];
  const add = (name: string, content: string) => files.push({ name, data: encoder.encode(content) });

  const slideOverrides = scenes
    .map((_, index) => `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`)
    .join("");
  add(
    "[Content_Types].xml",
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      slideOverrides +
      `</Types>`,
  );
  add(
    "_rels/.rels",
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>` +
      `</Relationships>`,
  );

  const slideIds = scenes.map((_, index) => `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`).join("");
  add(
    "ppt/presentation.xml",
    `${HEAD}<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${slideIds}</p:sldIdLst>` +
      `<p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
  );
  const presentationRels = scenes
    .map((_, index) => `<Relationship Id="rId${index + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`)
    .join("");
  add(
    "ppt/_rels/presentation.xml.rels",
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>` +
      presentationRels +
      `<Relationship Id="rId${scenes.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>` +
      `</Relationships>`,
  );

  add("ppt/slideMasters/slideMaster1.xml", SLIDE_MASTER);
  add(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>` +
      `</Relationships>`,
  );
  add("ppt/slideLayouts/slideLayout1.xml", SLIDE_LAYOUT);
  add(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>` +
      `</Relationships>`,
  );
  add("ppt/theme/theme1.xml", themeXml(theme));

  scenes.forEach((scene, index) => {
    add(`ppt/slides/slide${index + 1}.xml`, slideXml(scene, theme));
    add(
      `ppt/slides/_rels/slide${index + 1}.xml.rels`,
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
        `</Relationships>`,
    );
  });

  return zip(files);
}
