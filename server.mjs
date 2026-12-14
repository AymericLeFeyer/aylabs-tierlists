// Tier list locale des produits testés AyLabs — aucune dépendance, Node >= 18.
// Lit les fiches à chaque requête (nouvelle fiche = visible au rechargement)
// et enregistre le classement dans state.json à côté de ce fichier.
import { createServer } from "node:http";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONTENT = process.env.AYLABS_PRODUCTS ?? join(ROOT, "..", "aylabs", "src", "content", "products");
const STATE = join(ROOT, "state.json");
const HISTORY = join(ROOT, "history");
const PORT = Number(process.env.PORT ?? 5190);
const SITE = "https://aylabs.fr";

const MONTHS = { jan: 0, feb: 1, fev: 1, mar: 2, apr: 3, avr: 3, may: 4, mai: 4, jun: 5, jui: 5, jul: 6, aug: 7, aou: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function frontmatter(text) {
  const m = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  if (!m) return out;
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z]\w*):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].trim().replace(/^"(.*)"$/, "$1");
  }
  return out;
}

function parseDate(raw = "") {
  const year = Number(raw.match(/\b(20\d\d)\b/)?.[1]);
  if (!year) return { year: null, ts: 0 };
  const mon = raw.toLowerCase().match(/[a-z]{3}/)?.[0];
  const day = Number(raw.match(/\b(\d{1,2})\b/)?.[1] ?? 1);
  const month = MONTHS[mon] ?? 0;
  return { year, ts: Date.UTC(year, month, day) };
}

async function products() {
  const files = (await readdir(CONTENT)).filter((f) => f.endsWith(".md"));
  const list = await Promise.all(
    files.map(async (file) => {
      const fm = frontmatter(await readFile(join(CONTENT, file), "utf8"));
      const slug = file.replace(/\.md$/, "");
      const { year, ts } = parseDate(fm.pubDate);
      let image = fm.image || "";
      if (image.startsWith("/")) image = SITE + image;
      return { slug, title: fm.title || slug, image, category: fm.category || "", pubDate: fm.pubDate || "", year, ts, url: `${SITE}/produit/${slug}` };
    }),
  );
  return list.sort((a, b) => b.ts - a.ts);
}

// Classements exportés : history/MM-AAAA.json, déposés à la main sur GitHub.
function gitPull() {
  return new Promise((resolve) =>
    execFile("git", ["pull", "--ff-only", "--quiet"], { cwd: ROOT, timeout: 15000 }, (err, _out, stderr) =>
      resolve(err ? String(stderr || err.message).trim() : null)),
  );
}

async function history() {
  let files = [];
  try { files = (await readdir(HISTORY)).filter((f) => /^\d{2}-\d{4}\.json$/.test(f)); } catch {}
  const list = [];
  for (const f of files) {
    try { list.push({ file: f, ...JSON.parse(await readFile(join(HISTORY, f), "utf8")) }); } catch (e) { console.warn(`${f} illisible : ${e.message}`); }
  }
  const key = (f) => { const [m, y] = f.split(/[-.]/); return Number(y) * 100 + Number(m); };
  return list.sort((a, b) => key(b.file) - key(a.file));
}

const DIST = join(ROOT, "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".json": "application/json" };

/** Sert un fichier sous `dir` (jamais au-dessus). `soft` : renvoie false au lieu d'un 404. */
async function sendFile(res, dir, rel, soft = false) {
  const path = normalize(join(dir, rel));
  if (!path.startsWith(dir + "/")) return soft ? false : send(res, 404, "not found", "text/plain");
  try {
    const body = await readFile(path);
    const cache = rel.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-store";
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Cache-Control": cache });
    res.end(body);
    return true;
  } catch {
    if (soft) return false;
    send(res, 404, "not found", "text/plain");
    return true;
  }
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/api/products") return send(res, 200, JSON.stringify(await products()));
    if (url.pathname === "/api/history") {
      const pullError = url.searchParams.has("pull") ? await gitPull() : null;
      return send(res, 200, JSON.stringify({ pullError, items: await history() }));
    }
    if (url.pathname === "/api/state" && req.method === "GET") {
      try { return send(res, 200, await readFile(STATE, "utf8")); } catch { return send(res, 200, "null"); }
    }
    if (url.pathname === "/api/state" && req.method === "PUT") {
      let body = "";
      for await (const chunk of req) body += chunk;
      JSON.parse(body);
      await writeFile(STATE, body);
      return send(res, 204, "");
    }
    // v1 (HTML + JS sans framework), gardée pour comparer : /v1/
    if (url.pathname === "/v1" || url.pathname.startsWith("/v1/")) {
      const rel = url.pathname.replace(/^\/v1\/?/, "") || "index.html";
      return sendFile(res, join(ROOT, "legacy"), rel);
    }
    // app Vibe Design construite par `npm run build` ; les routes de l'app retombent sur index.html
    const rel = decodeURIComponent(url.pathname).slice(1) || "index.html";
    if (!(await sendFile(res, DIST, rel, true))) await sendFile(res, DIST, "index.html");
  } catch (e) {
    send(res, e.code === "ENOENT" ? 404 : 500, String(e.message), "text/plain");
  }
}).listen(PORT, () => console.log(`Tier list : http://localhost:${PORT}  (fiches : ${CONTENT})`));

// Récupère les exports déposés sur GitHub depuis le dernier lancement.
gitPull().then((err) => err && console.warn(`git pull : ${err}`));
