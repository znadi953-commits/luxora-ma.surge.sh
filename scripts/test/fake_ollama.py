#!/usr/bin/env python3
"""A stand-in for a local Ollama server, so the OpenAI-compatible adapter can be tested here.

It speaks exactly what Ollama serves: GET /v1/models, POST /v1/chat/completions (JSON and SSE) and
GET /api/tags. It is not a model — it answers with one fixed line so a test can see that the request
arrived with the right shape.

    python3 scripts/test/fake_ollama.py 11434 &
    OLLAMA_BASE_URL=http://127.0.0.1:11434 npx next dev --port 3005
"""
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 11434
MODELS = ["gpt-oss:20b", "llama3.2", "qwen3"]
REPLY = "Salam from a local model on your own machine — no key, no bill."


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_args):
        pass

    def _send(self, status, payload, content_type="application/json"):
        body = payload.encode() if isinstance(payload, str) else json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("content-type", content_type)
        self.send_header("content-length", str(len(body)))
        self.send_header("access-control-allow-origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.rstrip("/").endswith("/v1/models"):
            return self._send(200, {"object": "list", "data": [
                {"id": model, "object": "model", "created": int(time.time()), "owned_by": "library"}
                for model in MODELS
            ]})
        if self.path.rstrip("/").endswith("/api/tags"):
            return self._send(200, {"models": [
                {"name": model, "model": model, "size": 4_000_000_000, "details": {"family": "test"}}
                for model in MODELS
            ]})
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        length = int(self.headers.get("content-length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return self._send(400, {"error": "bad json"})
        if not self.path.rstrip("/").endswith("/v1/chat/completions"):
            return self._send(404, {"error": "not found"})
        model = body.get("model") or MODELS[0]
        if body.get("stream"):
            self.send_response(200)
            self.send_header("content-type", "text/event-stream")
            self.send_header("cache-control", "no-cache")
            self.send_header("connection", "close")
            self.end_headers()
            for piece in (REPLY[:20], REPLY[20:]):
                chunk = {"id": "chatcmpl-local", "object": "chat.completion.chunk", "created": int(time.time()), "model": model,
                         "choices": [{"index": 0, "delta": {"content": piece}, "finish_reason": None}]}
                self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
                self.wfile.flush()
            last = {"id": "chatcmpl-local", "object": "chat.completion.chunk", "created": int(time.time()), "model": model,
                    "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}
            self.wfile.write(f"data: {json.dumps(last)}\n\n".encode())
            self.wfile.write(b"data: [DONE]\n\n")
            self.wfile.flush()
            self.close_connection = True
            return None
        return self._send(200, {
            "id": "chatcmpl-local", "object": "chat.completion", "created": int(time.time()), "model": model,
            "choices": [{"index": 0, "message": {"role": "assistant", "content": REPLY}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 12, "completion_tokens": 18, "total_tokens": 30},
        })


if __name__ == "__main__":
    print(f"fake ollama on http://127.0.0.1:{PORT} · models {', '.join(MODELS)}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
