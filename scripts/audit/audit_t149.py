"""T149 audit — the ops shell: the Linux commands that can be run for real, and the ones that cannot.

The owner asked for an agent that answers ANY Linux command, runs the tests, scans a host, audits a
site, and behaves like a security service for companies and clients: find the attack surface, find
the breach, give the fix, explain it in detail. This audit checks the honest version of that claim,
which is a stronger claim because it can be proven:

  REAL                    nmap opens TCP sockets and reports the ports that answered; -sV reads the
                          banner; dig returns real records; openssl s_client completes a real TLS
                          handshake and reads the certificate; curl gets the real status and headers;
                          whois reads the registry; nc and ping test reachability; the text tools
                          (sha256sum, base64, jq, head, grep) are exact and pipe together.
  BOUNDED                 one target, at most 64 ports, a few seconds — a web request, not a scanner.
  REFUSED                 private/loopback addresses never get a socket; brute-forcers and exploit
                          launchers (hydra, sqlmap, metasploit, hashcat, masscan, nikto, gobuster) come
                          back with what they are, why not, the legal path and the safe alternative.
  HONEST                  what needs root or a real machine (sudo, apt, docker, tcpdump, traceroute,
                          chmod, git, systemctl) comes back as the exact line to run locally, never as
                          fake success; whoami/uname say they describe the cloud box, not the user's PC.

Run: python3 scripts/audit/audit_t149.py [base_url]
"""
from __future__ import annotations

import hashlib
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = next((arg for arg in sys.argv[1:] if arg.startswith("http")), "http://localhost:3000").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def run(line: str, timeout: int = 120) -> tuple[int, dict]:
    request = urllib.request.Request(
        f"{BASE}/api/terminal",
        data=json.dumps({"line": line}).encode(),
        headers={"content-type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read().decode())
        except Exception:
            return error.code, {}


def flat(payload: dict) -> str:
    return "\n".join(str(row.get("v", "")) for row in payload.get("lines", []))


def main() -> int:
    print(f"T149 · {BASE}")

    # ---- 1. nmap really opens sockets ------------------------------------------------------
    status, data = run("nmap -p 22,80,443 scanme.nmap.org")
    text = flat(data)
    check(status == 200 and data.get("kind") == "ops", f"nmap answers as a command (got {status}/{data.get('kind')})")
    check("22/tcp" in text and "open" in text, "nmap reports port 22 open on scanme.nmap.org")
    check("80/tcp" in text, "nmap reports port 80")
    check("open" in text and ("closed or filtered" in text or "3 open" in text), "nmap counts open and filtered ports")
    check("scanme.nmap.org" in text, "nmap names the host it scanned")
    check("permission" in text.lower(), "nmap prints the permission warning")
    check("closed or filtered" in text, "nmap counts the ports that did not answer")
    check(int(data.get("ms", 99_999)) < 20_000, f"nmap stays inside the request budget ({data.get('ms')} ms)")

    status, versioned = run("nmap -sV -p 80,443 scanme.nmap.org")
    vtext = flat(versioned)
    check(status == 200 and "open" in vtext, "-sV still returns the open ports")
    check("Apache" in vtext or "HTTP/1." in vtext or "nginx" in vtext, "-sV reads a real banner from the service")

    status, capped = run("nmap -p 1-1000 scanme.nmap.org")
    check("64" in flat(capped) or "skipped" in flat(capped), "a 1000-port range is capped and says so")

    # ---- 2. the guards ---------------------------------------------------------------------
    for private in ["127.0.0.1", "localhost", "192.168.1.1", "10.0.0.5"]:
        status, blocked = run(f"nmap -p 80 {private}")
        message = flat(blocked)
        check(status == 200 and ("not public" in message.lower()), f"{private} is refused before a socket opens")
    status, two = run("nmap -p 80 scanme.nmap.org vercel.com")
    check("one target" in flat(two).lower(), "two targets in one run are refused")

    # ---- 3. attack tools are refused with the reason, not run ------------------------------
    for tool, line in [
        ("hydra", "hydra -l admin -P pass.txt ssh://host"),
        ("sqlmap", "sqlmap -u https://site/?id=1"),
        ("metasploit", "msfconsole"),
        ("hashcat", "hashcat -m 0 hashes.txt words.txt"),
        ("masscan", "masscan 10.0.0.0/8 -p80"),
        ("nikto", "nikto -h https://site"),
        ("gobuster", "gobuster dir -u https://site -w list.txt"),
    ]:
        status, refusal = run(line)
        message = flat(refusal)
        check(status == 200 and "does not run here" in message, f"{tool} is refused by name")
        check("instead" in message.lower(), f"{tool} offers the legal alternative")
        check(any(word in message.lower() for word in ["legal", "permission", "authorisation", "crime", "own"]), f"{tool} says why (law/ownership)")

    # ---- 4. DNS, TLS, HTTP, registry: real answers ----------------------------------------
    status, dns_data = run("dig vercel.com MX")
    dns_text = flat(dns_data)
    check(status == 200 and "MX" in dns_text and "google" in dns_text.lower(), "dig returns the real MX records")
    status, short = run("dig vercel.com +short")
    check(any(ch.isdigit() for ch in flat(short)), "dig +short returns addresses")

    status, cert = run("openssl s_client -connect vercel.com:443")
    cert_text = flat(cert)
    check("CN=" in cert_text or "subject" in cert_text.lower(), "openssl reads a certificate subject")
    check("Let's Encrypt" in cert_text or "issuer" in cert_text.lower(), "openssl names the issuer")
    check("days left" in cert_text or "EXPIRED" in cert_text, "openssl says how long the certificate lasts")
    check("TLSv1." in cert_text, "openssl reports the negotiated protocol")

    status, headers = run("curl -I https://vercel.com")
    head_text = flat(headers)
    check(status == 200 and "200" in head_text, "curl returns the status line")
    check("content-type" in head_text.lower(), "curl prints the real headers")
    check("server" in head_text.lower(), "curl shows the server header")

    status, registry = run("whois vercel.com")
    who_text = flat(registry)
    check("Registrar" in who_text, "whois returns a registrar")
    check("Expires" in who_text, "whois returns the expiry date")

    status, port = run("nc -zv vercel.com 443")
    check("open" in flat(port), "nc reports an open port")

    status, ping = run("ping -c 2 vercel.com")
    ping_text = flat(ping)
    check("TCP" in ping_text and "received" in ping_text, "ping measures latency and says it is TCP, not ICMP")

    # ---- 5. the text tools are exact -------------------------------------------------------
    digest = hashlib.sha256(b"hello world").hexdigest()
    status, hashed = run("sha256sum hello world")
    check(digest in flat(hashed), "sha256sum matches the reference digest")
    status, decoded = run("base64 -d aGVsbG8gd29ybGQ=")
    check("hello world" in flat(decoded), "base64 -d decodes correctly")
    status, piped = run("echo '{\"a\":{\"b\":42}}' | jq .a.b")
    check("42" in flat(piped), "jq walks a path through a pipe")
    status, tail = run("dig vercel.com +short | head -2")
    tail_text = flat(tail).strip().splitlines()
    check(2 <= len([row for row in tail_text if row.strip()]) <= 3, f"a pipe returns the last command's output ({len(tail_text)} rows)")
    status, counted = run("echo one two three | wc")
    check("3" in flat(counted), "wc counts words through a pipe")

    # ---- 6. honest explanations, never fake success ---------------------------------------
    for command in ["sudo apt install nmap", "tcpdump -i any", "chmod 777 file", "docker ps", "git status", "systemctl restart nginx", "traceroute vercel.com"]:
        status, explained = run(command)
        message = flat(explained)
        check(status == 200 and "does not run here" in message, f"{command.split()[0]} is explained, not faked")
        check("On your machine" in message or "on your machine" in message or "your machine" in message, f"{command.split()[0]} gives the line to run locally")

    status, uname = run("uname -a")
    uname_text = flat(uname)
    check("not your computer" in uname_text, "uname says which machine answered")
    check("node" in uname_text.lower(), "uname reports the real runtime")

    status, which = run("which nmap")
    check("runs here" in flat(which), "which nmap says it runs here")

    # ---- 7. help and the code --------------------------------------------------------------
    status, help_data = run("help")
    help_text = flat(help_data)
    check("nmap" in help_text and "dig" in help_text, "help lists the real commands")

    exec_src = (ROOT / "src/ops/exec.ts").read_text(encoding="utf-8", errors="replace")
    tools_src = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8", errors="replace")
    route_src = (ROOT / "src/app/api/terminal/route.ts").read_text(encoding="utf-8", errors="replace")
    check("node:net" in exec_src, "the scan opens real TCP sockets (node:net)")
    check("node:tls" in exec_src, "the certificate check does a real handshake (node:tls)")
    check("assertPublicHost" in exec_src, "private addresses are blocked by the shared guard")
    check("MAX_PORTS" in exec_src, "the scan is capped")
    check("EXPLAIN" in exec_src, "the commands that cannot run have explanations")
    check("hydra" in exec_src and "sqlmap" in exec_src and "metasploit" in exec_src, "the attack tools are named in the refusals")
    check("isOpsCommand" in route_src, "the terminal routes commands to the ops shell")
    check("nmap -p 22,80,443 host" in tools_src, "the agent's tool description teaches the new commands")

    # ---- 7b. generators and pipelines -------------------------------------------------------
    status, seq = run("seq 1 5 | head -3")
    check(status == 200 and seq.get("kind") == "ops", f"seq feeds a pipe (got {seq.get('kind')})")
    check([row.get("v") for row in seq.get("lines", []) if row.get("v") in {"1", "2", "3", "4", "5"}][-3:] == ["1", "2", "3"], "head -3 keeps the first three numbers of seq")
    check("4" not in [row.get("v") for row in seq.get("lines", [])], "the pipeline prints only the last stage")

    # ---- 8. a sentence about a site is answered by auditing that site ----------------------
    status, asked = run("9alb liya 3la les vulnerabilites dyal https://example.com", timeout=90)
    asked_text = flat(asked)
    check(status == 200 and asked.get("kind") == "audit", f"a Darija question about a site runs an audit (got {status}/{asked.get('kind')})")
    check("grade" in asked_text.lower() and "/100" in asked_text, "the audit prints a grade and a score")
    check("saw" in asked_text and "fix" in asked_text, "every finding prints what was seen and the fix")
    check("keyless" in asked_text.lower(), "the audit says it really ran")
    check("not covered" in asked_text.lower(), "the audit says what it did not cover")
    check("example.com" in asked_text, "the audit names the host it read")

    status, cmd = run("audit scanme.nmap.org", timeout=90)
    cmd_text = flat(cmd)
    check(status == 200 and cmd.get("kind") == "audit", "the audit command works without an account")
    check("grade" in cmd_text.lower(), "the audit command prints a grade")

    status, not_audit = run("chkoun nta")
    check(not_audit.get("kind") != "audit", "a question with no address is not hijacked by the audit")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
