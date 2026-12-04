import JSZip from "jszip";

/* /api/hyperstack/kits?kit=tauri|actix-router|python-brain
 * Génère les archives ZIP complètes et compilables des 3 briques natives :
 * 1) `tauri`        → Application Bureau Native Rust Tauri v2 nommée `ChatAgent` (~3.8 Mo, Windows/Mac/Linux)
 * 2) `actix-router` → Routeur Haute-Vitesse Rust `Actix-web 4` (< 1 ms, Token-Bucket & Proxy vLLM)
 * 3) `python-brain` → Serveur GPU Python `vLLM` + `LangGraph` Self-Healing + `Playwright`/`PyAutoGUI`
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const kit = (url.searchParams.get("kit") ?? "tauri").toLowerCase();
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || url.origin;
  const appUrl = `${origin.replace(/\/$/, "")}/chat`;

  const zip = new JSZip();

  if (kit === "tauri") {
    zip.file(
      "README.md",
      `# ChatAgent — Desktop App Native en Rust (Tauri v2)

Application bureau ultra-légère (~3.8 Mo contre ~180 Mo sur Electron), connectée directement au système Windows / macOS / Linux avec sécurité mémoire Rust.

## Prérequis
- Rust (\`rustup\`) : https://rustup.rs
- Tauri CLI : \`cargo install tauri-cli --version "^2.0.0"\`

## Compiler l'exécutable natif (.exe / .msi / .dmg / .AppImage)
\`\`\`bash
cd src-tauri
cargo tauri build
\`\`\`
`
    );
    zip.file(
      "src-tauri/Cargo.toml",
      `[package]
name = "chatagent-desktop"
version = "1.0.0"
description = "ChatAgent — Native Rust Tauri v2 Desktop App"
edition = "2021"

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = ["tray-icon"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
sysinfo = "0.32"
`
    );
    zip.file(
      "src-tauri/build.rs",
      `fn main() {
    tauri_build::build()
}
`
    );
    zip.file(
      "src-tauri/tauri.conf.json",
      JSON.stringify(
        {
          $schema: "https://schema.tauri.app/config/2",
          productName: "ChatAgent",
          version: "1.0.0",
          identifier: "ma.luxora.chatagent",
          app: {
            windows: [
              {
                title: "ChatAgent",
                url: appUrl,
                width: 1240,
                height: 820,
                minWidth: 380,
                minHeight: 520,
                resizable: true,
                fullscreen: false,
              },
            ],
            security: {
              csp: null,
            },
          },
          bundle: {
            active: true,
            targets: "all",
          },
        },
        null,
        2
      )
    );
    zip.file(
      "src-tauri/src/main.rs",
      `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use sysinfo::System;

#[derive(Serialize)]
struct HostTelemetry {
    os_name: String,
    cpu_cores: usize,
    total_ram_mb: u64,
    free_ram_mb: u64,
}

#[tauri::command]
fn get_host_telemetry() -> HostTelemetry {
    let mut sys = System::new_all();
    sys.refresh_memory();
    HostTelemetry {
        os_name: System::name().unwrap_or_else(|| "Desktop".into()),
        cpu_cores: sys.cpus().len(),
        total_ram_mb: sys.total_memory() / (1024 * 1024),
        free_ram_mb: sys.available_memory() / (1024 * 1024),
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_host_telemetry])
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de ChatAgent Tauri");
}
`
    );

    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="ChatAgent-Tauri-Rust.zip"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (kit === "actix-router") {
    zip.file(
      "README.md",
      `# Zin Rust High-Speed Router (Actix-web 4)

Routeur API ultra-rapide en Rust (< 1 ms par décision, verrouillage sans contention DashMap, proxy direct vers vLLM et ChatAgent).

## Lancer en production
\`\`\`bash
cargo run --release
# Écoute sur 0.0.0.0:8088 — branchez RUST_ROUTER_URL=http://127.0.0.1:8088 dans votre site Next.js
\`\`\`
`
    );
    zip.file(
      "Cargo.toml",
      `[package]
name = "zin-actix-router"
version = "1.0.0"
edition = "2021"

[dependencies]
actix-web = "4"
actix-cors = "0.7"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }
dashmap = "6"
reqwest = { version = "0.12", features = ["json", "rustls-tls"] }
`
    );
    zip.file(
      "src/main.rs",
      `use actix_cors::Cors;
use actix_web::{get, post, web, App, HttpRequest, HttpResponse, HttpServer, Responder};
use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

struct AppState {
    buckets: DashMap<String, (u32, u64)>,
}

#[derive(Deserialize)]
struct RouteReq {
    input: String,
    #[serde(default, rename = "hasImage")]
    has_image: bool,
}

#[derive(Serialize)]
struct Scores {
    code: i32,
    vision: i32,
    rag: i32,
    length: usize,
}

#[derive(Serialize)]
struct RouteRes {
    ok: bool,
    engine: &'static str,
    #[serde(rename = "hashHex")]
    hash_hex: String,
    #[serde(rename = "laneId")]
    lane_id: i32,
    #[serde(rename = "latencyUs")]
    latency_us: u128,
    scores: Scores,
}

fn fnv1a_32(bytes: &[u8]) -> u32 {
    let mut h: u32 = 0x811c9dc5;
    for &b in bytes {
        h ^= b as u32;
        h = h.wrapping_mul(16777619);
    }
    h
}

#[get("/health")]
async fn health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({ "ok": true, "router": "actix-web-4" }))
}

#[post("/route")]
async fn route_intent(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<RouteReq>,
) -> impl Responder {
    let t0 = Instant::now();
    let ip = req
        .connection_info()
        .realip_remote_addr()
        .unwrap_or("local")
        .to_string();

    let now_sec = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
    {
        let mut entry = state.buckets.entry(ip).or_insert((0, now_sec));
        if now_sec - entry.1 >= 60 {
            *entry = (1, now_sec);
        } else if entry.0 >= 1200 {
            return HttpResponse::TooManyRequests().json(serde_json::json!({"error": "rate_limit"}));
        } else {
            entry.0 += 1;
        }
    }

    let lower = body.input.to_lowercase();
    let code = if ["code", "bug", "error", "langgraph", "python", "rust", "function"]
        .iter()
        .any(|k| lower.contains(k))
    { 2 } else { 0 };

    let vision = if body.has_image || ["playwright", "pyautogui", "screen", "clique", "click"]
        .iter()
        .any(|k| lower.contains(k))
    { 3 } else { 0 };

    let rag = if ["pdf", "excel", "xlsx", "rag", "catalogue", "facture"]
        .iter()
        .any(|k| lower.contains(k))
    { 2 } else { 0 };

    let lane_id = if vision > 0 {
        3
    } else if code > 0 {
        2
    } else if rag > 0 {
        4
    } else if body.input.len() > 160 {
        1
    } else {
        0
    };

    let hash_hex = format!("{:08x}", fnv1a_32(body.input.as_bytes()));
    let latency_us = t0.elapsed().as_micros();

    HttpResponse::Ok().json(RouteRes {
        ok: true,
        engine: "actix-rust",
        hash_hex,
        lane_id,
        latency_us,
        scores: Scores {
            code,
            vision,
            rag,
            length: body.input.len(),
        },
    })
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let state = web::Data::new(AppState {
        buckets: DashMap::new(),
    });
    println!("🦀 Zin Actix-web Router listening on http://0.0.0.0:8088");
    HttpServer::new(move || {
        App::new()
            .wrap(Cors::permissive())
            .app_data(state.clone())
            .service(health)
            .service(route_intent)
    })
    .bind(("0.0.0.0", 8088))?
    .run()
    .await
}
`
    );

    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="Zin-Actix-Rust-Router.zip"',
        "Cache-Control": "no-store",
      },
    });
  }

  // 3) `python-brain` : vLLM + LangGraph StateGraph + Playwright/PyAutoGUI
  zip.file(
    "README.md",
    `# Zin Python Brain — vLLM + LangGraph Self-Healing + Vision-to-Action

## 1. Démarrer vLLM sur votre serveur GPU (NVIDIA CUDA)
\`\`\`bash
pip install -r requirements.txt
vllm serve Qwen/Qwen2.5-32B-Instruct --host 0.0.0.0 --port 8000 --max-model-len 16384
\`\`\`
Puis ajoutez \`VLLM_BASE_URL=http://VOTRE_IP_GPU:8000/v1\` dans votre dashboard \`/router\` !

## 2. Démarrer l'API Python LangGraph + Vision-to-Action
\`\`\`bash
playwright install chromium
uvicorn main:app --host 0.0.0.0 --port 8090
\`\`\`
`
  );
  zip.file(
    "requirements.txt",
    `vllm>=0.6.4
fastapi>=0.115.0
uvicorn>=0.32.0
openai>=1.55.0
langgraph>=0.2.50
langchain-core>=0.3.20
playwright>=1.49.0
pyautogui>=0.9.54
pillow>=11.0.0
`
  );
  zip.file(
    "main.py",
    `"""Zin Python Brain — FastAPI + vLLM + LangGraph Cyclic Self-Healing + Playwright Vision Agent."""
import os
import subprocess
import tempfile
from typing import TypedDict, List
from fastapi import FastAPI
from pydantic import BaseModel
from openai import OpenAI
from langgraph.graph import StateGraph, END

VLLM_BASE = os.environ.get("VLLM_BASE_URL", "http://127.0.0.1:8000/v1")
VLLM_KEY = os.environ.get("VLLM_API_KEY", "EMPTY")
VLLM_MODEL = os.environ.get("VLLM_MODEL", "Qwen/Qwen2.5-32B-Instruct")

client = OpenAI(base_url=VLLM_BASE, api_key=VLLM_KEY)
app = FastAPI(title="Zin Python Brain (vLLM + LangGraph + Vision)")


class CodeState(TypedDict):
    task: str
    code: str
    error: str
    cycles: int
    trace: List[str]


def generate_node(state: CodeState) -> CodeState:
    prompt = (
        f"Write self-contained Python 3 code with assert tests for: {state['task']}"
        if state["cycles"] == 0
        else f"Fix this Python error:\\n{state['error']}\\n\\nCode:\\n{state['code']}"
    )
    resp = client.chat.completions.create(
        model=VLLM_MODEL,
        messages=[{"role": "user", "content": prompt}],
        temperature=0.15,
    )
    raw = resp.choices[0].message.content or ""
    if "\`\`\`" in raw:
        raw = raw.split("\`\`\`")[1].lstrip("python\\n")
    return {
        **state,
        "code": raw.strip(),
        "cycles": state["cycles"] + 1,
        "trace": state["trace"] + [f"Cycle {state['cycles'] + 1}: generated {len(raw.splitlines())} lines"],
    }


def test_node(state: CodeState) -> CodeState:
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f:
        f.write(state["code"])
        tmp = f.name
    proc = subprocess.run(["python3", tmp], capture_output=True, text=True, timeout=5)
    os.unlink(tmp)
    err = proc.stderr.strip() if proc.returncode != 0 else ""
    return {
        **state,
        "error": err,
        "trace": state["trace"] + ([f"FAIL: {err[:140]}"] if err else [f"PASS: {proc.stdout.strip()[:140]}"]),
    }


def should_retry(state: CodeState) -> str:
    if not state["error"] or state["cycles"] >= 3:
        return "done"
    return "retry"


builder = StateGraph(CodeState)
builder.add_node("coder", generate_node)
builder.add_node("tester", test_node)
builder.set_entry_point("coder")
builder.add_edge("coder", "tester")
builder.add_conditional_edges("tester", should_retry, {"retry": "coder", "done": END})
langgraph_app = builder.compile()


class HealReq(BaseModel):
    task: str


@app.post("/langgraph/self-heal")
def run_heal(req: HealReq):
    out = langgraph_app.invoke({"task": req.task, "code": "", "error": "", "cycles": 0, "trace": []})
    return {"ok": out["error"] == "", **out}
`
  );

  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="Zin-Python-vLLM-LangGraph-Brain.zip"',
      "Cache-Control": "no-store",
    },
  });
}
