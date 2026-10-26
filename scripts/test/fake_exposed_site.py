#!/usr/bin/env python3
"""A deliberately badly-configured site, so the audit can be proven to catch what it claims.

It serves a page with no security headers, a `.env` file and a `.git/config`, sets a cookie with no
Secure/HttpOnly/SameSite, and links an http:// script and a target=_blank without rel=noopener.
Only useful with ZIN_AUDIT_ALLOW_PRIVATE=1 on the dev server.

    python3 scripts/test/fake_exposed_site.py 8099
"""
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8099

ENV = "APP_KEY=not-a-real-key\nDATABASE_URL=postgres://user:pw@db.internal/app\nSTRIPE_SECRET=sk_test_123\n"
GIT = "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n[remote \"origin\"]\n\turl = https://example.test/repo.git\n"
PAGE = """<!doctype html><html><head><title>Bad site</title>
<script src="http://cdn.example.test/analytics.js"></script>
<script onclick="go()">function go(){}</script>
</head><body>
<form action="http://example.test/login" method="post"><input type="password" name="pw"></form>
<a href="http://example.test" target="_blank">out</a>
</body></html>"""


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_args):
        pass

    def _send(self, status, body, content_type="text/html; charset=utf-8", extra=()):
        raw = body.encode()
        self.send_response(status)
        self.send_header("content-type", content_type)
        self.send_header("content-length", str(len(raw)))
        for name, value in extra:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/.env":
            return self._send(200, ENV, "text/plain")
        if path == "/.git/config":
            return self._send(200, GIT, "text/plain")
        if path == "/":
            return self._send(200, PAGE, extra=[("set-cookie", "sid=abc123; path=/"), ("server", "Apache/2.4.1"), ("x-powered-by", "PHP/7.2")])
        return self._send(404, "not here", "text/plain")


if __name__ == "__main__":
    print(f"bad site on http://127.0.0.1:{PORT} — .env and .git/config are readable", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
