// Tier lists des produits testés AyLabs : sert l'app (dist/) et son API. Aucune dépendance, Node >= 22.
//
// Deux modes, choisis tout seuls :
// - sur le Mac : fiches lues dans ../aylabs (dossier voisin), historique dans history/ (git pull) ;
// - en conteneur (pas de dossier voisin, pas de .git) : fiches et historique lus sur GitHub,
//   avec un cache de quelques minutes. Le classement en cours va dans DATA_DIR/state.json (volume).
import { createServer } from "node:http";
import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONTENT = process.env.AYLABS_PRODUCTS ?? join(ROOT, "..", "aylabs", "src", "content", "products");
const DATA_DIR = process.env.DATA_DIR ?? ROOT;
const STATE = join(DATA_DIR, "state.json");
const HISTORY = join(ROOT, "history");
const PORT = Number(process.env.PORT ?? 5190);
const AYLABS_REPO = process.env.AYLABS_REPO ?? "AymericLeFeyer/aylabs";
const TIERLISTS_REPO = process.env.TIERLISTS_REPO ?? "AymericLeFeyer/aylabs-tierlists";
const BRANCH = process.env.GITHUB_BRANCH ?? "main";
const TOKEN = process.env.GITHUB_TOKEN || "";
const CACHE_MS = 5 * 60_000;

const exists = (p) => access(p).then(() => true, () => false);
const LOCAL_CONTENT = await exists(CONTENT);
const LOCAL_GIT = await exists(join(ROOT, ".git"));

/** Appel GitHub : API (JSON) ou fichier brut. Le jeton, facultatif, ne sert qu'à lever la limite d'appels. */
async function github(url, raw = false) {
  const headers = { "User-Agent": "aylabs-tierlists", Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json" };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`GitHub ${res.status} sur ${url.replace(/^https:\/\/[^/]+/, "")}`);
  return raw ? res.text() : res.json();
}

/** Les fichiers d'un dossier d'un dépôt : { nom: contenu }. Un fichier inchangé (même SHA) n'est pas relu. */
const blobs = new Map();
async function remoteDir(repo, dir, filter) {
  const list = await github(`https://api.github.com/repos/${repo}/contents/${dir}?ref=${BRANCH}`);
  const out = {};
  await Promise.all(list.filter((f) => f.type === "file" && filter(f.name)).map(async (f) => {
    // sans jeton, raw.githubusercontent.com (hors limite de 60 appels/heure de l'API) ; avec, l'API (dépôt privé possible)
    const url = TOKEN ? `https://api.github.com/repos/${repo}/contents/${dir}/${f.name}?ref=${BRANCH}` : `https://raw.githubusercontent.com/${repo}/${BRANCH}/${dir}/${f.name}`;
    if (!blobs.has(f.sha)) blobs.set(f.sha, await github(url, true));
    out[f.name] = blobs.get(f.sha);
  }));
  return out;
}

/** Mémoïse une lecture distante ; en cas d'échec, garde la dernière valeur connue. */
function cached(load) {
  let value, at = 0, pending = null;
  return async (force = false) => {
    if (!force && value && Date.now() - at < CACHE_MS) return value;
    pending ??= load().then((v) => { value = v; at = Date.now(); return v; }).finally(() => { pending = null; });
    try { return await pending; } catch (e) { if (value) { console.warn(e.message); return value; } throw e; }
  };
}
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

const remoteProducts = cached(() => remoteDir(AYLABS_REPO, "src/content/products", (n) => n.endsWith(".md")));

async function productFiles(force) {
  if (!LOCAL_CONTENT) return remoteProducts(force);
  const names = (await readdir(CONTENT)).filter((f) => f.endsWith(".md"));
  return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await readFile(join(CONTENT, n), "utf8")])));
}

async function products(force = false) {
  const files = await productFiles(force);
  const list = await Promise.all(
    Object.entries(files).map(async ([file, text]) => {
      const fm = frontmatter(text);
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
const HISTORY_FILE = /^\d{2}-\d{4}\.json$/;
const remoteHistory = cached(() => remoteDir(TIERLISTS_REPO, "history", (n) => HISTORY_FILE.test(n)));

function gitPull() {
  if (!LOCAL_GIT) return Promise.resolve(null);
  return new Promise((resolve) =>
    execFile("git", ["pull", "--ff-only", "--quiet"], { cwd: ROOT, timeout: 15000 }, (err, _out, stderr) =>
      resolve(err ? String(stderr || err.message).trim() : null)),
  );
}

/** Sur le Mac : le dossier history/. En conteneur : GitHub, et à défaut la copie de l'image. */
async function historyFiles(force) {
  if (!LOCAL_GIT) {
    try { return await remoteHistory(force); } catch (e) { console.warn(`historique GitHub : ${e.message} (copie de l'image utilisée)`); }
  }
  let names = [];
  try { names = (await readdir(HISTORY)).filter((f) => HISTORY_FILE.test(f)); } catch {}
  return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await readFile(join(HISTORY, n), "utf8")])));
}

async function history(force = false) {
  const list = [];
  for (const [f, text] of Object.entries(await historyFiles(force))) {
    try { list.push({ file: f, ...JSON.parse(text) }); } catch (e) { console.warn(`${f} illisible : ${e.message}`); }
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
    if (url.pathname === "/healthz") return send(res, 200, '{"ok":true}');
    if (url.pathname === "/api/products") return send(res, 200, JSON.stringify(await products(url.searchParams.has("fresh"))));
    if (url.pathname === "/api/history") {
      const pull = url.searchParams.has("pull");
      const pullError = pull ? await gitPull() : null;
      return send(res, 200, JSON.stringify({ pullError, items: await history(pull) }));
    }
    if (url.pathname === "/api/state" && req.method === "GET") {
      try { return send(res, 200, await readFile(STATE, "utf8")); } catch { return send(res, 200, "null"); }
    }
    if (url.pathname === "/api/state" && req.method === "PUT") {
      let body = "";
      for await (const chunk of req) body += chunk;
      JSON.parse(body);
      await mkdir(DATA_DIR, { recursive: true });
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
}).listen(PORT, process.env.HOST ?? "0.0.0.0", () =>
  console.log(`Tier list : http://localhost:${PORT}  (fiches : ${LOCAL_CONTENT ? CONTENT : `github.com/${AYLABS_REPO}`}, historique : ${LOCAL_GIT ? "history/ + git pull" : `github.com/${TIERLISTS_REPO}`})`));

// Récupère les exports déposés sur GitHub depuis le dernier lancement.
gitPull().then((err) => err && console.warn(`git pull : ${err}`));
