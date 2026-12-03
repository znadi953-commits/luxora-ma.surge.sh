#!/usr/bin/env python3
"""SENTINEL Server — مراقب دفاعي لسيرفر لينكس (قراءة وتنبيه فقط).

كيقرا سجل محاولات الدخول (auth.log) وكيكتشف:
  - تخمين كلمات سر SSH (فشل متكرر من نفس IP)
  - دخول ناجح من IP جديد/غريب
  - مستخدمين جدد أو تغييرات في sudoers (عبر فحص يدوي للأحداث)

الاستعمال:
  sudo python3 sentinel_server.py --log /var/log/auth.log --threshold 5
  TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... python3 sentinel_server.py --follow

لا يحظر ولا يعدّل أي شيء وحده: يطبع/ينبّه، والقرار للمالك
(مثلاً: sudo fail2ban-client set sshd banip <IP> — بيدك أنت).
"""
import argparse, os, re, sys, time, urllib.request, json
from collections import defaultdict, deque

FAIL_RE = re.compile(r"Failed (?:password|publickey) for (?:invalid user )?(\S+) from ([\d.]+)")
OK_RE = re.compile(r"Accepted (?:password|publickey) for (\S+) from ([\d.]+)")

def notify(msg: str) -> None:
    tok, chat = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("TELEGRAM_CHAT_ID")
    if not (tok and chat):
        return
    try:
        req = urllib.request.Request(
            f"https://api.telegram.org/bot{tok}/sendMessage",
            data=json.dumps({"chat_id": chat, "text": msg[:3900]}).encode(),
            headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=10).read()
    except Exception:
        pass

def scan(lines, threshold):
    fails, alerts = defaultdict(int), []
    for line in lines:
        m = FAIL_RE.search(line)
        if m:
            user, ip = m.groups(); fails[ip] += 1
            if fails[ip] == threshold:
                alerts.append(f"🔴 SSH brute force: {fails[ip]} محاولات فاشلة من {ip} (آخر مستخدم: {user})")
        m = OK_RE.search(line)
        if m:
            user, ip = m.groups()
            alerts.append(f"🟢 دخول SSH ناجح: {user} من {ip} — تأكد أنه أنت")
    return fails, alerts

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", default="/var/log/auth.log")
    ap.add_argument("--threshold", type=int, default=5)
    ap.add_argument("--follow", action="store_true", help="مراقبة مستمرة (tail)")
    args = ap.parse_args()

    if not os.path.exists(args.log):
        sys.exit(f"السجل غير موجود: {args.log} (جرب /var/log/secure في RHEL)")
    with open(args.log, errors="ignore") as f:
        lines = f.readlines()
    fails, alerts = scan(lines, args.threshold)
    print(f"== فحص {len(lines)} سطر — {len(fails)} IP عندهم محاولات فاشلة")
    for ip, n in sorted(fails.items(), key=lambda kv: -kv[1])[:20]:
        print(f"  {ip}: {n} فشل" + ("  ⛔ تجاوز العتبة" if n >= args.threshold else ""))
    for a in alerts[-20:]:
        print(a); notify("🛡️ SENTINEL Server\n" + a)

    if args.follow:
        print("== مراقبة مستمرة… Ctrl+C للإيقاف")
        seen = defaultdict(int, fails)
        with open(args.log, errors="ignore") as f:
            f.seek(0, 2)
            while True:
                line = f.readline()
                if not line:
                    time.sleep(1); continue
                _, new_alerts = scan([line], args.threshold)
                # عتبة التراكم في الوضع المستمر تُحسب محليًا:
                m = FAIL_RE.search(line)
                if m:
                    ip = m.group(2); seen[ip] += 1
                    if seen[ip] == args.threshold:
                        a = f"🔴 SSH brute force: {ip} وصل لـ {args.threshold} محاولات فاشلة"
                        print(a); notify("🛡️ SENTINEL Server\n" + a)
                for a in new_alerts:
                    if a.startswith("🟢"):
                        print(a); notify("🛡️ SENTINEL Server\n" + a)

if __name__ == "__main__":
    main()
