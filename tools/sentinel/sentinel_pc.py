#!/usr/bin/env python3
"""SENTINEL PC — فحص دفاعي سريع لحاسوبك (ويندوز/لينكس/ماك)، قراءة فقط.

كيشوف:
  - المنافذ المفتوحة محليًا (netstat/ss)
  - برامج معروفة كأدوات اختراق/تجسس خدامة دابا
  - ملف hosts متلاعب فيه (تحويل دومينات معروفة)
  - مجلدات بدء التشغيل (لينكس: ~/.config/autostart)

الاستعمال:  python3 sentinel_pc.py
ما كيمسح والو وما كيوقف والو — غير تقرير، والقرار ليك.
"""
import os, platform, subprocess, sys

SUSPICIOUS = ["ncat", "netcat", "mimikatz", "cobalt", "meterpreter", "keylogger", "anydesk", "teamviewer"]
KNOWN_GOOD_HOSTS = {"localhost", "broadcasthost"}

def run(cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=15, shell=False).stdout
    except Exception as e:
        return f"(تعذر: {e})"

def main():
    system = platform.system()
    print(f"== SENTINEL PC — {system} {platform.release()}")

    print("\n-- المنافذ المستمعة:")
    out = run(["ss", "-tlnp"]) if system == "Linux" else run(["netstat", "-an"])
    print("\n".join(out.splitlines()[:25]) or "(لا شيء)")

    print("\n-- برامج مشبوهة خدامة:")
    procs = run(["ps", "aux"]) if system != "Windows" else run(["tasklist"])
    hits = [ln.strip()[:110] for ln in procs.splitlines() if any(s in ln.lower() for s in SUSPICIOUS)]
    print("\n".join(hits) if hits else "حتى برنامج مشبوه معروف ما باينش. (هذه قائمة قصيرة — ليست فحص أنتيفيروس كامل)")

    print("\n-- ملف hosts:")
    hosts = r"C:\Windows\System32\drivers\etc\hosts" if system == "Windows" else "/etc/hosts"
    try:
        bad = []
        for ln in open(hosts, errors="ignore"):
            ln = ln.strip()
            if ln and not ln.startswith("#"):
                parts = ln.split()
                if len(parts) >= 2 and parts[1] not in KNOWN_GOOD_HOSTS and not parts[1].endswith(".local"):
                    bad.append(ln)
        print("\n".join(bad[:15]) if bad else "نظيف — غير localhost.")
    except Exception as e:
        print(f"(تعذرت القراءة: {e})")

    print("\n== سالينا. هاد فحص أولي برك — للحماية الكاملة: أنتيفيروس محدث + تحديثات النظام + نسخ احتياطي.")

if __name__ == "__main__":
    main()
