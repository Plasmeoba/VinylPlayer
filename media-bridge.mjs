import http from "node:http";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const PORT = 4123;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PS_FILE = path.join(__dirname, "media-bridge.ps1");
const PS_EXE = `${process.env.SystemRoot || "C:\\Windows"}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
const artworkCache = new Map();

async function fetchFallbackArtwork(title, artist) {
  const key = `${title}::${artist}`;
  if (artworkCache.has(key)) return artworkCache.get(key);

  try {
    const query = encodeURIComponent(`${title} ${artist}`);
    const res = await fetch(
      `https://itunes.apple.com/search?term=${query}&entity=song&limit=1`,
    );
    const json = await res.json();
    const rawUrl = json?.results?.[0]?.artworkUrl100 || "";
    const highRes = rawUrl ? rawUrl.replace("100x100bb", "600x600bb") : "";
    artworkCache.set(key, highRes);
    return highRes;
  } catch {
    return "";
  }
}

function runMediaAction(action = "status", seekMs = 0) {
  return new Promise((resolve) => {
    const cmd = `"${PS_EXE}" -NoProfile -ExecutionPolicy Bypass -File "${PS_FILE}"`;

    exec(
      cmd,
      {
        cwd: __dirname,
        maxBuffer: 1024 * 1024 * 10,
        env: {
          ...process.env,
          MEDIA_ACTION: action,
          MEDIA_SEEK_MS: String(Math.floor(seekMs)),
        },
      },
      async (err, stdout, stderr) => {
        const cleanOut = (stdout || "").trim();
        if (err || !cleanOut) {
          console.error("Bridge exec error:", err?.message, stderr);
          resolve({
            active: false,
            error: stderr || err?.message || "Empty output",
          });
          return;
        }
        try {
          const jsonLine = cleanOut.split(/\r?\n/).pop();
          const parsed = JSON.parse(jsonLine);
          if (parsed.active && !parsed.artwork && parsed.title) {
            parsed.artwork = await fetchFallbackArtwork(
              parsed.title,
              parsed.artist || "",
            );
          }
          resolve(parsed);
        } catch {
          console.error("Bridge parse error. Raw stdout:", cleanOut);
          resolve({ active: false, raw: cleanOut });
        }
      },
    );
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (url.pathname === "/status") {
    const data = await runMediaAction("status");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
    return;
  }

  if (url.pathname === "/toggle" && req.method === "POST") {
    const data = await runMediaAction("toggle");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
    return;
  }

  if (url.pathname === "/next" && req.method === "POST") {
    const data = await runMediaAction("next");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
    return;
  }

  if (url.pathname === "/prev" && req.method === "POST") {
    const data = await runMediaAction("prev");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
    return;
  }

  if (url.pathname === "/seek" && req.method === "POST") {
    const ms = Number(url.searchParams.get("ms") || 0);
    const data = await runMediaAction("seek", ms);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Windows Media Bridge running at http://127.0.0.1:${PORT}`);
});
