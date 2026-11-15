import type { Metadata } from "next";
import { headers } from "next/headers";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { inventory, toolList } from "@/mcp/registry";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "MCP — Zin's tool registry, for other agents",
  description:
    "Zin exposes its tool registry over the Model Context Protocol: a read-only MCP server any client can connect to, with no key and no account.",
  robots: { index: false, follow: false },
};

export default async function McpPage() {
  const counts = inventory();
  const tools = toolList();
  /* the address the person is actually reading, so the snippet is copy-paste right even on a
     preview deployment */
  const head = await headers();
  const host = head.get("x-forwarded-host") || head.get("host") || "luxora-studio-blush.vercel.app";
  const origin = `https://${host}`;
  const config = JSON.stringify({ mcpServers: { zin: { type: "http", url: `${origin}/api/mcp` } } }, null, 2);
  const rows = [
    ["agent tools", counts.tools],
    ["Instagram skills", counts.skills],
    ["methods", counts.methods],
    ["game-dev briefs", counts.gameDev],
    ["radar repositories", counts.radar],
    ["Linux tools (on the site)", counts.linuxTools],
    ["tools for the local kit", counts.localKit],
    ["model providers", counts.providers],
    ["file-conversion routes", counts.conversionRoutes],
    ["deterministic conversion engines", counts.conversionEngines],
  ] as const;

  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="mcp" />
      <main style={{ maxWidth: 980, margin: "0 auto", padding: "34px 18px 80px" }}>
        <header style={{ borderBottom: "2px solid var(--line-2, #d8d2c4)", paddingBottom: 16, marginBottom: 22 }}>
          <h1 style={{ margin: 0, fontSize: 30, letterSpacing: "-.5px" }}>MCP — Zin’s registry, open to any other agent</h1>
          <p style={{ margin: "10px 0 0", color: "#9fb6b0", maxWidth: 720, lineHeight: 1.55 }}>
            Zin holds tools, skills, methods, a repo radar and a skill scan. Until now they only served our own agent.
            Today <b>any MCP client</b> (Claude Desktop, Cursor, another agent) can read them and use them —{" "}
            <b>no key, no account, read-only</b>.
          </p>
        </header>

        <section style={{ marginBottom: 26 }}>
          <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>1. How to connect</h2>
          <pre
            style={{
              background: "#0d1216",
              color: "#d6f3ee",
              padding: "14px 16px",
              borderRadius: 10,
              overflowX: "auto",
              fontSize: 13,
              lineHeight: 1.55,
              margin: 0,
            }}
          >
            {config}
          </pre>
          <p style={{ color: "#9fb6b0", fontSize: 14, marginTop: 8 }}>
            Paste this block into the client’s config file. There is nothing to install.
          </p>
        </section>

        <section style={{ marginBottom: 26 }}>
          <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>2. What the registry holds ({tools.length} tools)</h2>
          <div style={{ display: "grid", gap: 10 }}>
            {tools.map((tool) => (
              <div
                key={tool.name}
                style={{
                  border: "1px solid #243038",
                  borderRadius: 10,
                  padding: "11px 14px",
                  background: "#101619",
                }}
              >
                <code style={{ fontSize: 13.5, fontWeight: 700, color: "#6ee7d0" }}>{tool.name}</code>{" "}
                <span style={{ color: "#9fb6b0", fontSize: 13 }}>· {tool.title}</span>
                <p style={{ margin: "6px 0 0", fontSize: 13.5, lineHeight: 1.5, color: "#dfeeea" }}>{tool.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: 26 }}>
          <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>3. What sits behind the registry</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {rows.map(([label, value]) => (
              <div
                key={label}
                style={{
                  border: "1px solid #243038",
                  borderRadius: 10,
                  padding: "10px 14px",
                  minWidth: 150,
                  background: "#101619",
                }}
              >
                <div style={{ fontSize: 22, fontWeight: 800, color: "#6ee7d0" }}>{value}</div>
                <div style={{ fontSize: 12.5, color: "#9fb6b0" }}>{label}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>4. Plainly — what is not there</h2>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6, color: "#9fb6b0", fontSize: 14 }}>
            <li>No shell: nobody can run a command on this machine from outside.</li>
            <li>No GPU: no image or video is billed to anyone from here.</li>
            <li>No account: nothing is written into anybody’s account.</li>
            <li>The limits: 60 calls a minute, a 32 KB body, 15 seconds per tool.</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
