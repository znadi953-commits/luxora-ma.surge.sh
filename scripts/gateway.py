"""One port for two things, so a single tunnel can carry them both.

`/` and everything else -> the real studio on 127.0.0.1:3000 (Next, production build)
`/showcase` and its assets -> the standalone single-file mascot site on 127.0.0.1:8080

A sandbox can only reasonably hold one public tunnel at a time (two of them fight over the
same NAT and drop connections), so the two servers share this gateway instead.
"""
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

APP = ("127.0.0.1", 3000)
STATIC = ("127.0.0.1", 8080)
HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailers", "transfer-encoding", "upgrade"}


class Gateway(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "zin-gateway"

    def log_message(self, *args):
        pass

    def _target(self):
        path = self.path
        if path == "/showcase" or path.startswith("/showcase?"):
            path = "/" + (path[len("/showcase"):] or "")
            if path == "/":
                path = "/index.html"
            return STATIC, path
        return APP, path

    def _forward(self):
        hostport, path = self._target()
        length = int(self.headers.get("content-length") or 0)
        body = self.rfile.read(length) if length else None
        conn = http.client.HTTPConnection(*hostport, timeout=60)
        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP}
        headers["host"] = "%s:%d" % hostport
        headers["x-forwarded-host"] = self.headers.get("host", "")
        headers["x-forwarded-proto"] = "https"
        try:
            conn.request(self.command, path, body=body, headers=headers)
            response = conn.getresponse()
            payload = response.read()
        except Exception as error:  # upstream asleep or dead: say so, do not hang
            self.send_response(502)
            self.send_header("content-type", "text/plain; charset=utf-8")
            self.send_header("content-length", str(len(str(error))))
            self.end_headers()
            self.wfile.write(str(error).encode())
            return
        self.send_response(response.status, response.reason)
        for key, value in response.getheaders():
            if key.lower() in HOP or key.lower() == "content-length":
                continue
            self.send_header(key, value)
        self.send_header("content-length", str(len(payload)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)
        conn.close()

    do_GET = do_POST = do_HEAD = do_PUT = do_PATCH = do_DELETE = _forward


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 9000), Gateway).serve_forever()
