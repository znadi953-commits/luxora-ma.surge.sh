/* A WebSocket client, in about a hundred lines, because there is no dependency here.
 *
 * The Edge read-aloud service speaks WebSocket and nothing else. Node 20 has no global WebSocket
 * (it arrived in 21), and adding a package to talk to one endpoint would be a dependency to keep
 * alive for one feature. RFC 6455 is small: a handshake over TLS, then frames — and everything this
 * client needs is to send text, send a close, and hand back what arrives.
 *
 * Server-only module: it opens a socket to the internet, and it is only used by src/voice/edge.ts.
 */

import { connect as tlsConnect, type TLSSocket } from "node:tls";

export type SocketMessage =
  | { kind: "text"; text: string }
  | { kind: "binary"; data: Buffer }
  | { kind: "close"; code: number };

export type Socket = {
  send: (text: string) => void;
  close: () => void;
  /** Settles when the socket is gone, however it went. */
  done: Promise<void>;
};

/** One frame, masked as a client must. */
function frame(data: Buffer, opcode: number): Buffer {
  const length = data.length;
  let header: Buffer;
  if (length < 126) {
    header = Buffer.alloc(2);
    header[1] = 0x80 | length;
  } else if (length < 65_536) {
    header = Buffer.alloc(4);
    header[1] = 0x80 | 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  header[0] = 0x80 | opcode;
  const mask = Buffer.from([0x12, 0x34, 0x56, 0x78]);
  const masked = Buffer.alloc(length);
  for (let index = 0; index < length; index++) masked[index] = data[index]! ^ mask[index % 4]!;
  return Buffer.concat([header, mask, masked]);
}

export async function openSocket(
  url: string,
  headers: Record<string, string>,
  onMessage: (message: SocketMessage) => void,
  options: { timeoutMs?: number } = {},
): Promise<Socket> {
  const target = new URL(url);
  /* wss only: this client exists for one endpoint, and that endpoint is TLS. */
  const sock: TLSSocket = tlsConnect({
    host: target.hostname,
    port: Number(target.port || 443),
    servername: target.hostname,
  });

  const timeout = options.timeoutMs ?? 30_000;
  let writable = true;
  let settled = false;
  let buffer = Buffer.alloc(0);
  let timer: ReturnType<typeof setTimeout> | null = null;

  let markOpen: () => void = () => {};
  const opened = new Promise<void>((resolve) => {
    markOpen = resolve;
  });

  const done = new Promise<void>((resolve, reject) => {
    const settle = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve();
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      writable = false;
      if (timer) clearTimeout(timer);
      sock.destroy();
      reject(error);
    };
    timer = setTimeout(() => fail(new Error("the socket did not answer in time")), timeout);
    timer.unref?.();

    sock.on("error", (error) => fail(error instanceof Error ? error : new Error(String(error))));
    sock.on("close", settle);

    /* secureConnect, not connect: writing at "connect" races the TLS handshake. */
    sock.on("secureConnect", () => {
      const key = Buffer.from(Array.from({ length: 16 }, () => Math.floor(Math.random() * 256))).toString("base64");
      const lines = [
        `GET ${target.pathname}${target.search} HTTP/1.1`,
        `Host: ${target.hostname}`,
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Key: ${key}`,
        "Sec-WebSocket-Version: 13",
        ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
        "",
        "",
      ];
      sock.write(lines.join("\r\n"));
    });

    let handshaken = false;
    sock.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!handshaken) {
        const end = buffer.indexOf("\r\n\r\n");
        if (end < 0) return;
        const head = buffer.subarray(0, end).toString("latin1");
        buffer = buffer.subarray(end + 4);
        if (!/^HTTP\/1\.1 101/i.test(head)) {
          fail(new Error(`the socket was refused: ${head.split("\r\n")[0] ?? "no status"}`));
          return;
        }
        handshaken = true;
        /* Only now may the caller write: anything sent earlier would be queued ahead of the request
         * line and the service would read it as a malformed request. */
        markOpen();
      }
      /* frames: FIN/opcode, masked length, optional extended length, optional mask, payload */
      for (;;) {
        if (buffer.length < 2) return;
        const first = buffer[0]!;
        const second = buffer[1]!;
        const opcode = first & 0x0f;
        const masked = (second & 0x80) !== 0;
        let length = second & 0x7f;
        let offset = 2;
        if (length === 126) {
          if (buffer.length < 4) return;
          length = buffer.readUInt16BE(2);
          offset = 4;
        } else if (length === 127) {
          if (buffer.length < 10) return;
          length = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }
        const maskKey = masked ? buffer.subarray(offset, offset + 4) : null;
        if (masked) offset += 4;
        if (buffer.length < offset + length) return;
        const payload = Buffer.from(buffer.subarray(offset, offset + length));
        if (maskKey) for (let index = 0; index < payload.length; index++) payload[index] = payload[index]! ^ maskKey[index % 4]!;
        buffer = buffer.subarray(offset + length);

        if (opcode === 0x8) {
          const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
          onMessage({ kind: "close", code });
          writable = false;
          try {
            sock.write(frame(Buffer.alloc(0), 0x8));
          } catch {
            /* the peer is already gone */
          }
          sock.end();
          settle();
          return;
        }
        if (opcode === 0x9) {
          if (writable) sock.write(frame(payload, 0xa));
          continue;
        }
        if (opcode === 0xa) continue;
        /* 0x0 continuation is folded into the message it belongs to; these arrive whole here */
        if (opcode === 0x1) onMessage({ kind: "text", text: payload.toString("utf8") });
        else if (opcode === 0x2) onMessage({ kind: "binary", data: payload });
      }
    });
  });

  /* Wait for the handshake before handing the socket over; if it fails, say so here rather than
   * leaving the caller writing into a socket that will never answer. */
  await Promise.race([opened, done]);

  return {
    send: (text: string) => {
      if (writable) sock.write(frame(Buffer.from(text, "utf8"), 0x1));
    },
    close: () => {
      if (!writable) return;
      writable = false;
      try {
        sock.write(frame(Buffer.alloc(0), 0x8));
      } catch {
        /* already gone */
      }
      sock.end();
    },
    done,
  };
}
