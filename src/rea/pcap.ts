import { Reader } from "./bytes";

/* Packet captures without Wireshark: read the global header, walk every record, peel Ethernet →
   IP → TCP/UDP, and report who talked to whom, on which ports, and which names were looked up.
   Classic .pcap and .pcapng both. Nothing is decoded beyond what the bytes prove. */

export type Flow = { a: string; b: string; protocol: string; aPort: number; bPort: number; packets: number; bytes: number };

export type PcapReport = {
  kind: string;
  facts: { key: string; value: string }[];
  details: { title: string; lines: string[] }[];
  /** 0–100, how loud the capture is */
  noise: number;
};

const LINK_TYPES: Record<number, string> = {
  0: "BSD loopback",
  1: "Ethernet",
  101: "raw IP",
  105: "IEEE 802.11",
  113: "Linux cooked (SLL)",
  127: "radiotap",
  276: "Linux cooked v2",
};

function ipv4(reader: Reader, offset: number): string {
  return `${reader.u8(offset)}.${reader.u8(offset + 1)}.${reader.u8(offset + 2)}.${reader.u8(offset + 3)}`;
}

function ipv6(reader: Reader, offset: number): string {
  const groups: string[] = [];
  for (let index = 0; index < 16; index += 2) groups.push(reader.u16(offset + index, false).toString(16));
  /* compress the longest run of zero groups, the way every other tool prints IPv6 */
  let bestStart = -1;
  let bestLength = 0;
  let start = -1;
  for (let index = 0; index <= groups.length; index++) {
    if (index < groups.length && groups[index] === "0") {
      if (start < 0) start = index;
    } else if (start >= 0) {
      if (index - start > bestLength) {
        bestLength = index - start;
        bestStart = start;
      }
      start = -1;
    }
  }
  if (bestLength < 2) return groups.join(":");
  return `${groups.slice(0, bestStart).join(":")}::${groups.slice(bestStart + bestLength).join(":")}`;
}

function dnsQuestion(payload: Uint8Array): string | null {
  if (payload.length < 13) return null;
  const reader = new Reader(payload);
  const labels: string[] = [];
  let cursor = 12;
  for (let guard = 0; guard < 32; guard++) {
    const length = reader.u8(cursor);
    if (!length) break;
    if (length > 63 || cursor + 1 + length > payload.length) return null;
    labels.push(reader.utf8(cursor + 1, length));
    cursor += 1 + length;
    if (labels.length > 12) break;
  }
  const name = labels.join(".");
  return name ? name : null;
}

type Walk = {
  flows: Map<string, Flow>;
  dnsNames: string[];
  httpHosts: string[];
  protocols: Map<string, number>;
  totalBytes: number;
  packets: number;
};

function walkPacket(bytes: Uint8Array, offset: number, length: number, linkType: number, walk: Walk): void {
  if (offset + length > bytes.length || length < 20) return;
  const reader = new Reader(bytes);
  let cursor = offset;

  if (linkType === 1) {
    if (length < 14) return;
    cursor += 14;
    const etherType = reader.u16(offset + 12, false);
    if (etherType === 0x8100) cursor += 4; /* VLAN tag */
    else if (etherType !== 0x0800 && etherType !== 0x86dd) return;
  } else if (linkType === 113) {
    if (length < 16) return;
    cursor += 16;
  } else if (linkType === 0) {
    cursor += 4;
  }

  const version = reader.u8(cursor) >> 4;
  let protocol = "other";
  let source = "";
  let destination = "";
  let payloadAt = 0;
  let payloadLength = 0;

  if (version === 4) {
    if (cursor + 20 > bytes.length) return;
    const headerLength = (reader.u8(cursor) & 0x0f) * 4;
    const proto = reader.u8(cursor + 9);
    source = ipv4(reader, cursor + 12);
    destination = ipv4(reader, cursor + 16);
    payloadAt = cursor + headerLength;
    payloadLength = reader.u16(cursor + 2, false) - headerLength;
    protocol = proto === 6 ? "TCP" : proto === 17 ? "UDP" : proto === 1 ? "ICMP" : `IP/${proto}`;
    if (protocol === "ICMP") {
      walk.protocols.set("ICMP", (walk.protocols.get("ICMP") ?? 0) + 1);
      return;
    }
  } else if (version === 6) {
    if (cursor + 40 > bytes.length) return;
    const next = reader.u8(cursor + 6);
    source = ipv6(reader, cursor + 8);
    destination = ipv6(reader, cursor + 24);
    payloadAt = cursor + 40;
    payloadLength = reader.u16(cursor + 4, false);
    protocol = next === 6 ? "TCP" : next === 17 ? "UDP" : `IPv6/${next}`;
    if (next !== 6 && next !== 17) {
      walk.protocols.set(protocol, (walk.protocols.get(protocol) ?? 0) + 1);
      return;
    }
  } else {
    walk.protocols.set("non-IP", (walk.protocols.get("non-IP") ?? 0) + 1);
    return;
  }

  if (payloadAt + (protocol === "TCP" ? 20 : 8) > bytes.length) return;
  const sourcePort = reader.u16(payloadAt, false);
  const destinationPort = reader.u16(payloadAt + 2, false);
  const dataAt = payloadAt + (protocol === "TCP" ? (reader.u8(payloadAt + 12) >> 4) * 4 : 8);
  const dataLength = Math.max(0, payloadLength - (dataAt - payloadAt));

  walk.protocols.set(protocol, (walk.protocols.get(protocol) ?? 0) + 1);

  /* The pair is ordered so both directions land in one flow. */
  const forward = source < destination || (source === destination && sourcePort <= destinationPort);
  const key = forward
    ? `${source}:${sourcePort}>${destination}:${destinationPort}/${protocol}`
    : `${destination}:${destinationPort}>${source}:${sourcePort}/${protocol}`;
  const flow = walk.flows.get(key) ?? {
    a: forward ? source : destination,
    b: forward ? destination : source,
    aPort: forward ? sourcePort : destinationPort,
    bPort: forward ? destinationPort : sourcePort,
    protocol,
    packets: 0,
    bytes: 0,
  };
  flow.packets += 1;
  flow.bytes += length;
  walk.flows.set(key, flow);

  if (dataAt + dataLength <= bytes.length && dataLength > 0) {
    const data = bytes.subarray(dataAt, dataAt + Math.min(dataLength, 1400));
    if (destinationPort === 53 || sourcePort === 53) {
      const name = dnsQuestion(data);
      if (name && walk.dnsNames.length < 60) walk.dnsNames.push(name);
    } else if (destinationPort === 80 || sourcePort === 80 || /HTTP/.test(protocol)) {
      const head = new TextDecoder("latin1").decode(data.subarray(0, 400));
      const host = /^[A-Z]+\s+\S+\s+HTTP\/1\.[01]\r?\n(?:.*\r?\n)*?host:\s*([^\r\n]+)/i.exec(head)?.[1];
      if (host && !walk.dnsNames.includes(host.trim())) {
        if (walk.httpHosts.length < 40) walk.httpHosts.push(host.trim());
      }
    }
  }
}

function newWalk(): Walk {
  return { flows: new Map(), dnsNames: [], httpHosts: [], protocols: new Map(), totalBytes: 0, packets: 0 };
}

export function parsePcap(bytes: Uint8Array): PcapReport | null {
  if (bytes.length < 24) return null;
  const reader = new Reader(bytes);
  const magicLE = reader.u32(0, true);
  const magicBE = reader.u32(0, false);

  /* pcapng */
  if (magicLE === 0x0a0d0d0a) return parsePcapng(bytes);

  const little = magicLE === 0xa1b2c3d4 || magicLE === 0xa1b23c4d;
  const big = magicBE === 0xa1b2c3d4 || magicBE === 0xa1b23c4d;
  if (!little && !big) return null;
  const nanos = (little ? magicLE : magicBE) === 0xa1b23c4d;

  const linkType = reader.u32(20, little);
  const snapLength = reader.u32(16, little);
  const walk = newWalk();
  let cursor = 24;
  let firstAt = 0;
  let lastAt = 0;

  while (cursor + 16 <= bytes.length) {
    const seconds = reader.u32(cursor, little);
    const fraction = reader.u32(cursor + 4, little);
    const captured = reader.u32(cursor + 8, little);
    if (captured > 262_144 || cursor + 16 + captured > bytes.length) break;
    const at = seconds + fraction / (nanos ? 1e9 : 1e6);
    if (!firstAt) firstAt = at;
    lastAt = at;
    walk.totalBytes += captured;
    walk.packets += 1;
    walkPacket(bytes, cursor + 16, captured, linkType, walk);
    cursor += 16 + captured;
  }

  return finish("pcap", "classic libpcap", linkType, bytes.length - cursor, walk, firstAt, lastAt, snapLength);
}

function parsePcapng(bytes: Uint8Array): PcapReport | null {
  const reader = new Reader(bytes);
  const walk = newWalk();
  let cursor = 0;
  let linkType = 1;
  let firstAt = 0;
  let lastAt = 0;
  let interfaces = 0;

  while (cursor + 12 <= bytes.length) {
    const type = reader.u32(cursor, true);
    const length = reader.u32(cursor + 4, true);
    if (length < 12 || cursor + length > bytes.length) break;
    if (type === 0x00000001) {
      interfaces += 1;
      linkType = reader.u16(cursor + 8, true);
      cursor += length;
      continue;
    }
    if (type === 0x00000006 || type === 0x00000002) {
      /* enhanced packet block / obsolete packet block */
      const headerAt = cursor + (type === 0x00000006 ? 20 : 20);
      const captured = reader.u32(cursor + (type === 0x00000006 ? 12 : 12), true);
      if (captured <= 262_144 && headerAt + captured <= bytes.length) {
        const seconds = reader.u32(cursor + (type === 0x00000006 ? 4 : 4), true);
        const fraction = reader.u32(cursor + 8, true);
        const at = seconds + fraction / 1e6;
        if (!firstAt) firstAt = at;
        lastAt = at;
        walk.packets += 1;
        walk.totalBytes += captured;
        walkPacket(bytes, headerAt, captured, linkType, walk);
      }
    }
    cursor += length;
  }

  return finish("pcapng", "pcap-ng", linkType, bytes.length - cursor, walk, firstAt, lastAt, 0, interfaces);
}

function finish(
  kind: string,
  label: string,
  linkType: number,
  trailing: number,
  walk: Walk,
  firstAt: number,
  lastAt: number,
  snapLength: number,
  interfaces = 1,
): PcapReport {
  const flows = [...walk.flows.values()].sort((left, right) => right.bytes - left.bytes);
  const talkers = new Map<string, number>();
  for (const flow of flows) {
    talkers.set(flow.a, (talkers.get(flow.a) ?? 0) + flow.bytes);
    talkers.set(flow.b, (talkers.get(flow.b) ?? 0) + flow.bytes);
  }
  const topTalkers = [...talkers.entries()].sort((left, right) => right[1] - left[1]).slice(0, 10);
  const protocols = [...walk.protocols.entries()].sort((left, right) => right[1] - left[1]);
  const duration = Math.max(0, lastAt - firstAt);

  const facts = [
    { key: "Format", value: `${kind} (${label})` },
    { key: "Link layer", value: LINK_TYPES[linkType] ?? `type ${linkType}` },
    { key: "Interfaces", value: String(interfaces) },
    { key: "Packets", value: walk.packets.toLocaleString("en-US") },
    { key: "Bytes captured", value: walk.totalBytes.toLocaleString("en-US") },
    ...(snapLength ? [{ key: "Snap length", value: snapLength.toLocaleString("en-US") }] : []),
    { key: "Duration", value: duration ? `${duration < 60 ? `${duration.toFixed(2)} s` : `${(duration / 60).toFixed(1)} min`}` : "—" },
    { key: "First packet", value: firstAt ? new Date(firstAt * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "—" },
    { key: "Protocols", value: protocols.map(([name, count]) => `${name} ${count}`).join(" · ") || "none decoded" },
    { key: "Conversations", value: String(flows.length) },
    ...(trailing > 0 ? [{ key: "Trailing bytes", value: `${trailing.toLocaleString("en-US")} — the file is truncated or padded` }] : []),
  ];

  const details = [
    {
      title: "Conversations (wireshark → Conversations)",
      lines: flows.length
        ? flows.slice(0, 25).map((flow) => `  ${flow.a}:${flow.aPort} ⇄ ${flow.b}:${flow.bPort} ${flow.protocol} · ${flow.packets} pkt · ${flow.bytes.toLocaleString("en-US")} B`)
        : ["  no TCP/UDP conversations — probably encrypted, or the capture is empty"],
    },
    {
      title: "Top talkers",
      lines: topTalkers.length ? topTalkers.map(([host, bytes]) => `  ${host.padEnd(18, " ")} ${bytes.toLocaleString("en-US")} B`) : ["  none"],
    },
    { title: "DNS lookups", lines: walk.dnsNames.length ? walk.dnsNames.map((name) => `  ${name}`) : ["  no plaintext DNS in this capture"] },
    {
      title: "HTTP hosts",
      lines: walk.httpHosts.length
        ? walk.httpHosts.map((host) => `  ${host}`)
        : ["  no plaintext HTTP Host header — if the traffic is TLS, decrypt it with the key log ('SSLKEYLOGFILE') in Wireshark."],
    },
  ];

  const noise = Math.min(100, Math.round(walk.packets / 60));

  return { kind, facts, details, noise };
}
