#!/usr/bin/env python3
"""Two drawings of how Telegram actually protects a message — the protocol, and the two chat modes.

Everything on the canvas is taken from Telegram's own specification (core.telegram.org/mtproto,
/mtproto/description, /api/end-to-end) and from the two independent analyses that matter:

  · Miculan, Ni Zhan, `MTProto 2.0 proved in ProVerif` (University of Udine, 2020) — the symbolic
    proof of authentication, integrity, confidentiality and forward secrecy.
  · Albrecht, Mareková, Paterson, Watson, `Four Attacks and a Proof for Telegram` (eprint 2023/469) —
    the flaws in the stateful Encrypt-and-MAC and the small protocol changes that fix them.

Numbers are the protocol's own: 2048-bit auth_key, 128-bit msg_key cut from the middle of a SHA-256,
AES-256 in IGE mode, 8-byte auth_key_id, 12–1024 padding bytes, 64-bit server_salt and session_id,
SRP-2048 for the cloud password.

  python3 scripts/diagram/telegram.py
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from book import AMBER, CYAN, DIM, FAINT, LINE, MINT, PINK, VIOLET, Canvas  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reports" / "diagrams"

GREY = "#8e93a8"
RED = "#ff5b5b"


def wrap(text: str, width: int) -> list[str]:
    """Greedy word wrap: the panels are 660 px wide and a string cut mid-word reads as a bug."""
    words, lines, line = text.split(), [], ""
    for word in words:
        candidate = f"{line} {word}".strip()
        if len(candidate) <= width:
            line = candidate
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


# ── D7 · the protocol ───────────────────────────────────────────────────────
def d7() -> str:
    c = Canvas(1440, 1090)
    c.head(
        "D7 · TELEGRAM, THE PROTOCOL",
        "How one message is sealed",
        "MTProto 2.0 is a bespoke protocol (there is no TLS inside). Read it as four layers and one envelope: "
        "nothing here is a black box.",
    )

    # ── the envelope, left to right ──────────────────────────────────────
    y = 150
    c.text(40, y, "1 · THE ENVELOPE  —  what actually goes on the wire", 13, PINK, 700)
    fields = [
        ("auth_key_id", "8 bytes · which key", "SHA-1(auth_key)[96:160]", CYAN, 170),
        ("msg_key", "16 bytes · the MAC", "cut from the middle of a SHA-256", MINT, 186),
        ("encrypted payload", "n bytes · multiple of 16", "server_salt · session_id · msg_id · seq · body · 12–1024 random pad", VIOLET, 470),
    ]
    fx = 40
    for name, size, what, colour, w in fields:
        c.rect(fx, y + 18, w, 92, stroke=colour, fill_opacity=0.06)
        c.text(fx + 14, y + 44, name, 13, colour, 700)
        c.text(fx + 14, y + 64, size, 10.5, DIM, mono=True)
        c.text(fx + 14, y + 86, what, 9.5, FAINT)
        fx += w + 10
    c.text(40 + 890, y + 44, "the whole thing is sealed with", 10, DIM)
    c.text(40 + 890, y + 66, "AES-256-IGE", 13, AMBER, 800)
    c.text(40 + 890, y + 88, "no TLS, no AEAD, no AES-GCM", 9.5, FAINT)

    # ── the key maths ────────────────────────────────────────────────────
    y2 = 300
    c.text(40, y2, "2 · WHERE THE TWO KEYS COME FROM  —  every message, from scratch", 13, PINK, 700)
    steps = [
        ("auth_key", "2048 bits", "made once per session by Diffie–Hellman, never sent", CYAN),
        ("msg_key", "128 bits", "middle of SHA-256(auth_key[704+x:960+x] ‖ payload)", MINT),
        ("aes_key + aes_iv", "256 + 256", "SHA-256(msg_key ‖ auth_key[x:288+x]) and its partner", AMBER),
        ("ciphertext", "AES-256-IGE", "the payload, chained block to block", VIOLET),
    ]
    bx = 40
    for index, (name, size, what, colour) in enumerate(steps):
        c.rect(bx, y2 + 18, 300, 96, stroke=colour, fill_opacity=0.05)
        c.text(bx + 14, y2 + 44, name, 13, colour, 700)
        c.text(bx + 286, y2 + 44, size, 10, colour, 600, "end", mono=True)
        c.text(bx + 14, y2 + 68, what[:46], 9.5, DIM)
        if len(what) > 46:
            c.text(bx + 14, y2 + 84, what[46:92], 9.5, DIM)
        if index < 3:
            c.arrow(bx + 304, y2 + 66, bx + 328, y2 + 66)
        bx += 336
    c.text(40, y2 + 140, "x = 0 from client to server, x = 8 the other way. Padding is random and inside the hash, so a "
                         "replayed or edited packet fails the tag instead of decrypting.", 10.5, FAINT)

    # ── the four layers, left column ─────────────────────────────────────
    y3 = 500
    c.text(40, y3, "3 · THE FOUR LAYERS  —  bottom to top", 13, PINK, 700)
    layers = [
        ("Transport", "TCP :443 (or an obfuscated stream that looks like TLS), plus HTTP and WebSocket fallbacks", CYAN),
        ("MTProto envelope", "the envelope above: auth_key_id + msg_key + AES-256-IGE", MINT),
        ("Chat layer", "cloud chat (client↔server) or secret chat (client↔client, DH inside)", PINK),
        ("Storage", "cloud chats live on Telegram's servers; secret chats live only on the two devices", VIOLET),
    ]
    ly = y3 + 22
    for name, what, colour in layers:
        c.rect(40, ly, 660, 66, stroke=colour, fill_opacity=0.045)
        c.parts.append(f'<rect x="40" y="{ly}" width="4" height="66" rx="2" fill="{colour}"/>')
        c.text(58, ly + 26, name, 12.5, colour, 700)
        c.text(58, ly + 48, what, 10.5, DIM)
        ly += 74

    # ── the handshake, right column ──────────────────────────────────────
    hx = 740
    c.text(hx, y3, "4 · THE HANDSHAKE  —  how the auth_key is agreed (never sent)", 13, PINK, 700)
    hs = [
        ("client → server", "nonce (128 bits)", CYAN),
        ("server → client", "server_nonce + fingerprint of an RSA key (2048/4096)", CYAN),
        ("client → server", "new_nonce + pq, encrypted with that RSA key", MINT),
        ("both", "factor pq into p and q, then Diffie–Hellman on a 2048-bit safe prime", AMBER),
        ("both", "auth_key = g^(ab) mod p — 2048 bits, stored on the device only", PINK),
        ("daily", "a temporary auth_key is agreed too; that is where forward secrecy comes from", VIOLET),
    ]
    hy = y3 + 22
    for who, what, colour in hs:
        c.rect(hx, hy, 660, 48, stroke=colour, fill_opacity=0.035)
        c.text(hx + 14, hy + 21, who, 10, colour, 700, mono=True)
        c.text(hx + 132, hy + 21, what, 10.5, DIM)
        hy += 54
    c.text(hx, hy + 12, "the key itself is never on the wire: an interceptor sees numbers that only make sense with the "
                        "RSA fingerprint agreeing.", 10, FAINT)

    # ── who sees what ────────────────────────────────────────────────────
    y4 = 936
    c.rect(40, y4, 1360, 104, stroke=LINE, fill_opacity=0.025)
    c.text(58, y4 + 26, "5 · WHO SEES WHAT  —  the honest table", 12.5, AMBER, 700)
    heads = ["", "network attacker", "Telegram's server", "your other device", "phone seized"]
    cw = [222, 280, 300, 270, 270]
    cx = 58
    for index, head in enumerate(heads):
        if head:
            c.text(cx, y4 + 52, head, 10, DIM, 700)
        cx += cw[index]
    rows = [
        ("cloud chat", "ciphertext only", "can decrypt — it holds the keys", "yes, by design", "yes, if unlocked"),
        ("secret chat", "ciphertext only", "cannot decrypt — no keys", "no, the chat dies with the device", "no, if locked"),
    ]
    ry = y4 + 74
    for name, a, b, d, e in rows:
        c.text(58, ry, name, 10.5, MINT if name == "secret chat" else AMBER, 700)
        cx = 58 + cw[0]
        for value, w in ((a, cw[1]), (b, cw[2]), (d, cw[3]), (e, cw[4])):
            c.text(cx, ry, value, 10, DIM)
            cx += w
        ry += 22

    c.foot(
        "source: core.telegram.org/mtproto (2.0 · cloud chats · end-to-end) · ProVerif proof, Univ. of Udine 2020 · "
        "Four Attacks and a Proof for Telegram, eprint 2023/469"
    )
    return c.svg()


# ── D8 · the two chat modes ─────────────────────────────────────────────────
def d8() -> str:
    c = Canvas(1440, 904)
    c.head(
        "D8 · TELEGRAM, THE TWO MODES",
        "A cloud chat and a secret chat are not the same product",
        "This is the single fact most people get wrong: the default chat is encrypted to Telegram, not to the other person.",
    )

    # the two panels
    panel_w = 660
    c.rect(40, 150, panel_w, 406, stroke=AMBER, fill_opacity=0.04)
    c.parts.append(f'<rect x="40" y="150" width="{panel_w}" height="4" rx="2" fill="{AMBER}"/>')
    c.text(62, 186, "CLOUD CHAT", 15, AMBER, 800, spacing=2)
    c.text(62, 208, "the default — every group, every channel, every normal conversation", 10.5, DIM)
    cloud = [
        ("who holds the keys", "Telegram. Your device and the server each hold a copy; there is no key on the other person's side."),
        ("what it protects from", "the network, the ISP, the café Wi-Fi, a passive tap on the wire."),
        ("what it does not", "Telegram itself. The server decrypts to route, store, sync and show it on your other devices."),
        ("why it is built that way", "multi-device sync, search across years, groups of 200 000, files, no device pairing dance."),
        ("their answer to the risk", "data and keys are split across data centres in different jurisdictions, so one court order is not enough."),
        ("one more lock you control", "the cloud password — SRP-2048, so the password itself never crosses the wire."),
    ]
    yy = 240
    for head, what in cloud:
        c.text(62, yy, head, 10.5, AMBER, 700)
        rows = wrap(what, 104)
        for index, line in enumerate(rows):
            c.text(62, yy + 16 + index * 14, line, 10, DIM)
        yy += 40 + len(rows) * 14

    x2 = 740
    c.rect(x2, 150, panel_w, 406, stroke=MINT, fill_opacity=0.04)
    c.parts.append(f'<rect x="{x2}" y="150" width="{panel_w}" height="4" rx="2" fill="{MINT}"/>')
    c.text(x2 + 22, 186, "SECRET CHAT", 15, MINT, 800, spacing=2)
    c.text(x2 + 22, 208, "opt-in, one-to-one only, started from the contact's profile", 10.5, DIM)
    secret = [
        ("who holds the keys", "the two devices, and nobody else. A Diffie–Hellman runs inside the chat itself."),
        ("what it protects from", "the network AND the server — Telegram relays ciphertext it cannot open."),
        ("what it costs you", "no cloud sync: lose the phone and the chat is gone. No groups, no channels, no bots."),
        ("verification", "both sides get the same picture of the key fingerprint; comparing it out loud catches a swapped key."),
        ("self-destruct", "a timer from one second to a week; no forwarding; a screenshot notice where the OS allows it."),
        ("the honest weakness", "the key lives for the whole chat, so a seized unlocked device still opens its history."),
    ]
    yy = 240
    for head, what in secret:
        c.text(x2 + 22, yy, head, 10.5, MINT, 700)
        rows = wrap(what, 104)
        for index, line in enumerate(rows):
            c.text(x2 + 22, yy + 16 + index * 14, line, 10, DIM)
        yy += 40 + len(rows) * 14

    # the comparison strip
    y3 = 590
    c.text(40, y3, "WHERE TELEGRAM SITS  —  the same question asked of four apps", 12.5, PINK, 700)
    rows = [
        ("Signal", "all chats, always", "server never has the keys", "MINT"),
        ("WhatsApp", "all chats, always", "server has the metadata, not the text", "MINT"),
        ("iMessage", "all chats, always", "plus an opt-in encrypted backup", "MINT"),
        ("Telegram", "secret chats only (opt-in, 2 people)", "cloud chats are readable by the service", "AMBER"),
    ]
    ry = y3 + 26
    for name, e2e, note, colour in rows:
        tone = MINT if colour == "MINT" else AMBER
        c.rect(40, ry - 16, 1360, 30, stroke="none", fill_opacity=0.0, rx=6)
        c.text(56, ry + 4, name, 11.5, tone, 700)
        c.text(200, ry + 4, e2e, 10.5, DIM)
        c.text(700, ry + 4, note, 10.5, FAINT)
        ry += 32

    # what to copy
    y4 = 766
    c.rect(40, y4, 1360, 96, stroke=CYAN, fill_opacity=0.03)
    c.text(58, y4 + 26, "WHAT IS WORTH COPYING IF YOU BUILD YOUR OWN", 12.5, CYAN, 700)
    c.text(58, y4 + 48, "1 · a session list you can see and revoke per device  2 · SRP for the password (it never leaves the device)  "
                        "3 · a per-session salt and a message counter", 10.5, DIM)
    c.text(58, y4 + 70, "4 · an obfuscated transport when the network blocks you  5 · keys split across jurisdictions  6 · self-destruct "
                        "+ no-forwarding as real features, not settings", 10.5, DIM)
    c.foot(
        "and the one thing not to copy: designing your own end-to-end protocol — use the Signal protocol, or MLS for groups, "
        "and write MTProto's lessons into your product instead"
    )
    return c.svg()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for ident, svg in (("d7-telegram-protocol", d7()), ("d8-telegram-modes", d8())):
        (OUT / f"{ident}.svg").write_text(svg, encoding="utf-8")
        print(f"reports/diagrams/{ident}.svg — {len(svg):,} bytes")


if __name__ == "__main__":
    main()
