// Où déposer les exports pour qu'ils rejoignent l'historique.
const UPLOAD_URL = "https://github.com/AymericLeFeyer/aylabs-tierlists/upload/main/history";

const DEFAULT_ROWS = [
  { label: "S", color: "#ff7f7f" },
  { label: "A", color: "#ffbf7f" },
  { label: "B", color: "#ffdf7f" },
  { label: "C", color: "#bfff7f" },
  { label: "D", color: "#7fbfff" },
];
const BOARDS = ["Domotique", "Homelab"];
const uid = () => Math.random().toString(36).slice(2, 9);
const freshRows = () => DEFAULT_ROWS.map((r) => ({ ...r, id: uid(), items: [] }));
const freshBoard = (name) => ({ id: uid(), name, rows: freshRows() });

let products = [];
let bySlug = new Map();
let state = {
  title: `Tier list ${new Date().getFullYear()}`,
  showNames: true,
  showYears: true,
  closedYears: [],
  boards: BOARDS.map(freshBoard),
  activeBoard: 0,
  excluded: [],
};
let view = "edit";
let historyItems = null;
let historyPeriod = null;
let historyBoard = 0;

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const board = () => state.boards[state.activeBoard];

/** Texte noir ou blanc selon la luminosité du fond. */
function ink(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111" : "#fff";
}

// ---------- persistance ----------
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fetch("/api/state", { method: "PUT", body: JSON.stringify(state, null, 2) }), 250);
}

/** Retire un produit de partout (lignes des deux onglets et écartés). */
function detach(slug) {
  for (const b of state.boards) for (const r of b.rows) r.items = r.items.filter((s) => s !== slug);
  state.excluded = state.excluded.filter((s) => s !== slug);
}

// ---------- tuile produit ----------
// p : { slug, title, image, url, year, category, pubDate? }
function itemEl(p, { draggable = false, action = null } = {}) {
  const a = el(p.url ? "a" : "div", "item");
  if (p.url) { a.href = p.url; a.target = "_blank"; a.rel = "noopener"; }
  a.draggable = draggable;
  if (p.slug) a.dataset.slug = p.slug;
  a.title = [p.title, [p.category, p.pubDate || p.year].filter(Boolean).join(" · "), p.url ? "Clic : ouvrir la fiche" : "Pas de fiche sur le site"].filter(Boolean).join("\n");
  const thumb = el("div", "thumb");
  const fallback = () => { thumb.innerHTML = ""; thumb.append(el("span", "fallback", p.title)); };
  if (p.image) {
    const img = el("img");
    img.src = p.image;
    img.alt = p.title;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = fallback;
    thumb.append(img);
  } else fallback();
  a.append(thumb);
  if (p.year) a.append(el("span", "yr", p.year));
  if (action) {
    const b = el("button", "act", action.icon);
    b.title = action.title;
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); action.run(); });
    a.append(b);
    if (action.cls) a.classList.add(action.cls);
  }
  a.append(el("span", "cap", p.title));
  return a;
}

const excludeAction = (slug) => ({ icon: "✕", title: "Écarter ce produit (je n'en parle pas)", run: () => { detach(slug); state.excluded.push(slug); commit(); } });

// ---------- vue Classement ----------
function renderTabs() {
  const tabs = $("#boardTabs");
  tabs.innerHTML = "";
  state.boards.forEach((b, i) => {
    const n = b.rows.reduce((s, r) => s + r.items.length, 0);
    const t = el("button", i === state.activeBoard ? "on" : "", b.name);
    t.append(el("span", "n", n));
    t.onclick = () => { state.activeBoard = i; commit(); };
    // déposer un produit sur l'onglet le range en bas de cet onglet
    t.addEventListener("dragover", (e) => { if (dragSlug) { e.preventDefault(); if (state.activeBoard !== i) { state.activeBoard = i; renderTabs(); renderRows(); } } });
    tabs.append(t);
  });
}

function renderRows() {
  const tiers = $("#tiers");
  tiers.innerHTML = "";
  const b = board();
  if (!b.rows.length) tiers.append(el("div", "empty-board", "Aucune ligne : « + Ajouter une ligne » ou « Lignes par défaut »."));
  b.rows.forEach((row, i) => {
    const r = el("div", "row");
    const label = el("div", "label");
    label.style.background = row.color;
    label.style.color = ink(row.color);
    const name = el("div", "name" + (row.label.length > 3 ? " small" : ""), row.label);
    name.contentEditable = "true";
    name.spellcheck = false;
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); name.blur(); } });
    name.addEventListener("blur", () => {
      row.label = name.textContent.trim() || "?";
      name.className = "name" + (row.label.length > 3 ? " small" : "");
      save();
    });
    label.append(name);

    const tools = el("div", "row-tools");
    const colorLbl = el("label", "", "🎨");
    colorLbl.title = "Couleur";
    const color = el("input");
    color.type = "color";
    color.value = row.color;
    color.oninput = () => { row.color = color.value; label.style.background = color.value; label.style.color = ink(color.value); save(); };
    colorLbl.append(color);
    tools.append(colorLbl);
    const btn = (txt, title, fn) => { const x = el("button", "", txt); x.title = title; x.onclick = fn; tools.append(x); };
    btn("↑", "Monter", () => moveRow(i, -1));
    btn("↓", "Descendre", () => moveRow(i, 1));
    btn("✕", "Supprimer la ligne (les produits retournent en bas)", () => {
      if (row.items.length && !confirm(`Supprimer la ligne « ${row.label} » ? Ses ${row.items.length} produit(s) retournent en bas.`)) return;
      b.rows.splice(i, 1);
      commit();
    });
    label.append(tools);

    const items = el("div", "items");
    items.dataset.row = row.id;
    for (const slug of row.items) {
      const p = bySlug.get(slug);
      if (p) items.append(itemEl(p, { draggable: true, action: excludeAction(slug) }));
    }
    r.append(label, items);
    tiers.append(r);
  });
}

function moveRow(i, d) {
  const rows = board().rows;
  const j = i + d;
  if (j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  commit();
}

function renderPool() {
  const taken = new Set([...state.boards.flatMap((b) => b.rows.flatMap((r) => r.items)), ...state.excluded]);
  const q = $("#search").value.trim().toLowerCase();
  const cat = $("#category").value;
  const pool = $("#pool");
  pool.innerHTML = "";
  const years = [...new Set(products.map((p) => p.year ?? "Sans date"))];
  for (const y of years) {
    const all = products.filter((p) => (p.year ?? "Sans date") === y);
    const list = all.filter((p) => !taken.has(p.slug) && (!cat || p.category === cat) && (!q || `${p.title} ${p.category}`.toLowerCase().includes(q)));
    const sec = el("section", "year" + (state.closedYears.includes(String(y)) ? " closed" : ""));
    const head = el("div", "year-head");
    head.append(el("span", "chev", "▾"), el("strong", "", y), el("span", "count", `${all.filter((p) => !taken.has(p.slug)).length} à classer / ${all.length}`));
    head.onclick = () => {
      const k = String(y);
      state.closedYears = state.closedYears.includes(k) ? state.closedYears.filter((x) => x !== k) : [...state.closedYears, k];
      sec.classList.toggle("closed");
      save();
    };
    const items = el("div", "pool-items");
    items.dataset.row = "pool";
    if (!list.length) items.append(el("span", "empty", q || cat ? "Aucun résultat" : "Tout est classé 🎉"));
    for (const p of list) items.append(itemEl(p, { draggable: true, action: excludeAction(p.slug) }));
    sec.append(head, items);
    pool.append(sec);
  }

  const ex = $("#excluded");
  ex.innerHTML = "";
  $("#excludedTitle").textContent = `Écartés (${state.excluded.length})`;
  if (!state.excluded.length) ex.append(el("span", "empty", "Aucun. ✕ sur un produit pour l'écarter, ou glisse-le ici."));
  for (const slug of state.excluded) {
    const p = bySlug.get(slug);
    if (p) ex.append(itemEl(p, { draggable: true, action: { icon: "↺", title: "Remettre dans la réserve", cls: "restore", run: () => { detach(slug); commit(); } } }));
  }
}

function renderEdit() {
  $("#title").textContent = state.title;
  renderTabs();
  renderRows();
  renderPool();
}

// ---------- export JSON ----------
const toItem = (slug) => {
  const p = bySlug.get(slug);
  return p ? { slug, title: p.title, image: p.image || null, url: p.url, year: p.year, category: p.category } : null;
};
function snapshot() {
  const now = new Date();
  const period = `${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
  return {
    version: 1,
    title: state.title,
    period,
    exportedAt: now.toISOString(),
    boards: state.boards.map((b) => ({
      name: b.name,
      rows: b.rows.map((r) => ({ label: r.label, color: r.color, items: r.items.map(toItem).filter(Boolean) })),
    })),
    excluded: state.excluded.map(toItem).filter(Boolean),
  };
}
function exportJson() {
  const data = snapshot();
  const file = `${data.period}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`<strong>${file}</strong> téléchargé.<br>Dépose-le dans le dossier <code>history/</code> du dépôt :<br><a href="${UPLOAD_URL}" target="_blank" rel="noopener">github.com/…/aylabs-tierlists/upload/main/history</a><br><span style="color:var(--muted)">Il apparaîtra dans l'onglet Historique au prochain « Mettre à jour ».</span>`);
}
function toast(html) {
  $("#toastBody").innerHTML = html;
  $("#toast").classList.remove("hidden");
}
$("#toastClose").onclick = () => $("#toast").classList.add("hidden");

// ---------- vue Historique ----------
async function loadHistory(pull) {
  const res = await fetch(`/api/history${pull ? "?pull=1" : ""}`).then((r) => r.json());
  historyItems = res.items;
  if (res.pullError) console.warn("git pull :", res.pullError);
  if (!historyItems.some((h) => h.file === historyPeriod)) historyPeriod = historyItems[0]?.file ?? null;
  return res.pullError;
}

function renderHistory() {
  const periods = $("#periods");
  periods.innerHTML = "";
  for (const h of historyItems ?? []) {
    const b = el("button", h.file === historyPeriod ? "on" : "", h.period || h.file.replace(".json", ""));
    b.title = h.title;
    b.onclick = () => { historyPeriod = h.file; historyBoard = 0; renderHistory(); };
    periods.append(b);
  }
  const refresh = el("button", "", "↻ Mettre à jour (git pull)");
  refresh.style.marginLeft = "auto";
  refresh.onclick = async () => {
    refresh.disabled = true;
    refresh.textContent = "…";
    const err = await loadHistory(true);
    renderHistory();
    if (err) toast(`git pull a échoué :<br><code>${err.replace(/</g, "&lt;")}</code>`);
  };
  periods.append(refresh);

  const body = $("#historyBody");
  body.innerHTML = "";
  const h = historyItems?.find((x) => x.file === historyPeriod);
  if (!h) {
    body.append(el("p", "hint", "Aucun classement dans history/. Exporte le JSON depuis l'onglet Classement et dépose-le sur GitHub."));
  } else {
    const boards = h.boards.filter((b) => b.rows.some((r) => r.items.length));
    historyBoard = Math.min(historyBoard, Math.max(boards.length - 1, 0));
    const tabs = el("div", "tabs");
    boards.forEach((b, i) => {
      const t = el("button", i === historyBoard ? "on" : "", b.name);
      t.append(el("span", "n", b.rows.reduce((s, r) => s + r.items.length, 0)));
      t.onclick = () => { historyBoard = i; renderHistory(); };
      tabs.append(t);
    });
    const tiers = el("div", "tiers");
    for (const row of boards[historyBoard]?.rows ?? []) {
      const r = el("div", "row");
      const label = el("div", "label");
      label.style.background = row.color;
      label.style.color = ink(row.color);
      label.append(el("div", "name" + (row.label.length > 3 ? " small" : ""), row.label));
      const items = el("div", "items");
      for (const it of row.items) items.append(itemEl(it));
      r.append(label, items);
      tiers.append(r);
    }
    body.append(tabs, tiers);
    if (h.excluded?.length) body.append(el("p", "note", `Écartés : ${h.excluded.map((x) => x.title).join(", ")}`));
    if (h.note) body.append(el("p", "note", h.note));
  }
  renderEvolution();
}

/** Tableau produit × classement, pour les produits classés au moins deux fois. */
function renderEvolution() {
  const cols = [...(historyItems ?? [])].reverse().map((h) => ({ name: h.period || h.file, data: h }));
  cols.push({ name: "En cours", data: snapshot() });
  const rows = new Map();
  cols.forEach((c, ci) => {
    for (const b of c.data.boards) {
      b.rows.forEach((r, ri) => {
        for (const it of r.items) {
          const key = it.slug || `t:${it.title.toLowerCase()}`;
          if (!rows.has(key)) rows.set(key, { item: it, cells: [] });
          rows.get(key).cells[ci] = { label: r.label, color: r.color, rank: ri, board: b.name };
        }
      });
    }
  });
  const list = [...rows.values()].filter((r) => r.cells.filter(Boolean).length >= 2).sort((a, b) => a.item.title.localeCompare(b.item.title, "fr"));
  const table = $("#evo");
  table.innerHTML = "";
  const head = el("tr");
  head.append(el("th", "", "Produit"));
  for (const c of cols) head.append(el("th", "tier", c.name));
  head.append(el("th", "tier", "Tendance"));
  table.append(head);
  if (!list.length) {
    const tr = el("tr");
    const td = el("td", "", "Aucun produit classé deux fois pour l'instant.");
    td.colSpan = cols.length + 2;
    td.style.color = "var(--muted)";
    tr.append(td);
    table.append(tr);
    return;
  }
  for (const r of list) {
    const tr = el("tr");
    const prod = el("div", "prod");
    if (r.item.image) { const img = el("img"); img.src = r.item.image; img.referrerPolicy = "no-referrer"; img.loading = "lazy"; prod.append(img); } else prod.append(el("span", "noimg"));
    if (r.item.url) { const a = el("a", "", r.item.title); a.href = r.item.url; a.target = "_blank"; prod.append(a); } else prod.append(el("span", "", r.item.title));
    const td = el("td");
    td.append(prod);
    tr.append(td);
    cols.forEach((_, ci) => {
      const cell = el("td", "tier");
      const c = r.cells[ci];
      if (c) {
        const pill = el("span", "pill", c.label);
        pill.style.background = c.color;
        pill.style.color = ink(c.color);
        pill.title = c.board;
        cell.append(pill);
      } else cell.append(el("span", "", "—"));
      tr.append(cell);
    });
    const seen = r.cells.filter(Boolean);
    const [prev, last] = seen.slice(-2);
    const trend = el("td", "tier");
    if (last.rank < prev.rank) { trend.className += " up"; trend.textContent = "▲ monte"; }
    else if (last.rank > prev.rank) { trend.className += " down"; trend.textContent = "▼ descend"; }
    else trend.textContent = "=";
    tr.append(trend);
    table.append(tr);
  }
}

// ---------- rendu global ----------
function render() {
  document.body.classList.toggle("names", state.showNames);
  document.body.classList.toggle("years", state.showYears);
  $("#showNames").checked = state.showNames;
  $("#showYears").checked = state.showYears;
  document.querySelectorAll(".views button").forEach((b) => b.classList.toggle("on", b.dataset.view === view));
  $("#edit").classList.toggle("hidden", view !== "edit");
  $("#history").classList.toggle("hidden", view !== "history");
  $("#title").contentEditable = String(view === "edit");
  $("#export").classList.toggle("hidden", view !== "edit");
  if (view === "edit") renderEdit();
  else {
    const h = historyItems?.find((x) => x.file === historyPeriod);
    $("#title").textContent = h ? h.title : "Historique";
    renderHistory();
  }
  document.title = $("#title").textContent;
}
function commit() { render(); save(); }

// ---------- glisser-déposer ----------
let dragSlug = null;
const placeholder = el("div", "placeholder");

document.addEventListener("dragstart", (e) => {
  const item = e.target.closest?.(".item[draggable=true]");
  if (!item) return;
  dragSlug = item.dataset.slug;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", dragSlug);
  requestAnimationFrame(() => item.classList.add("dragging"));
});
document.addEventListener("dragend", () => {
  dragSlug = null;
  placeholder.remove();
  document.querySelectorAll(".dragging, .over").forEach((x) => x.classList.remove("dragging", "over"));
});

const zoneFrom = (target) => target.closest?.("#edit .items, #edit .pool-items");

document.addEventListener("dragover", (e) => {
  if (!dragSlug) return;
  const zone = zoneFrom(e.target);
  document.querySelectorAll(".over").forEach((x) => x !== zone && x.classList.remove("over"));
  if (!zone) { placeholder.remove(); return; }
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  zone.classList.add("over");
  if (zone.dataset.row === "pool" || zone.dataset.row === "excluded") { placeholder.remove(); return; }
  // insertion avant le premier produit situé après le curseur
  const before = [...zone.querySelectorAll(".item:not(.dragging)")].find((x) => {
    const b = x.getBoundingClientRect();
    return e.clientY < b.top || (e.clientY <= b.bottom && e.clientX < b.left + b.width / 2);
  });
  if (before) zone.insertBefore(placeholder, before);
  else zone.append(placeholder);
});

document.addEventListener("drop", (e) => {
  const zone = zoneFrom(e.target);
  if (!dragSlug || !zone) return;
  e.preventDefault();
  const slug = dragSlug;
  let idx = 0;
  for (const c of zone.children) {
    if (c === placeholder) break;
    if (c.classList.contains("item") && c.dataset.slug !== slug) idx++;
  }
  detach(slug);
  if (zone.dataset.row === "excluded") state.excluded.push(slug);
  else if (zone.dataset.row !== "pool") board().rows.find((r) => r.id === zone.dataset.row)?.items.splice(idx, 0, slug);
  placeholder.remove();
  dragSlug = null;
  commit();
});

// ---------- commandes ----------
$("#title").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
$("#title").addEventListener("blur", (e) => {
  if (view !== "edit") return;
  state.title = e.target.textContent.trim() || "Tier list";
  document.title = state.title;
  save();
});
$("#search").addEventListener("input", renderPool);
$("#category").addEventListener("change", renderPool);
$("#showNames").onchange = (e) => { state.showNames = e.target.checked; commit(); };
$("#showYears").onchange = (e) => { state.showYears = e.target.checked; commit(); };
$("#export").onclick = exportJson;
$("#addRow").onclick = () => { board().rows.push({ id: uid(), label: "Nouvelle", color: "#c9c9c9", items: [] }); commit(); };
$("#reset").onclick = () => {
  if (!confirm(`Renvoyer en bas tous les produits de l'onglet ${board().name} ? Les lignes sont conservées.`)) return;
  board().rows.forEach((r) => (r.items = []));
  commit();
};
$("#defaults").onclick = () => {
  if (!confirm(`Remplacer les lignes de l'onglet ${board().name} par S, A, B, C, D ? Ses produits retournent en bas.`)) return;
  board().rows = freshRows();
  commit();
};
document.querySelectorAll(".views button").forEach((b) => {
  b.onclick = async () => {
    view = b.dataset.view;
    if (view === "history" && !historyItems) await loadHistory(false);
    render();
  };
});

// ---------- démarrage ----------
function migrate(saved) {
  // ancienne forme : une seule liste de lignes, sans onglets
  if (saved.rows && !saved.boards) {
    saved.boards = [{ id: uid(), name: BOARDS[0], rows: saved.rows }, freshBoard(BOARDS[1])];
    delete saved.rows;
  }
  return saved;
}

(async () => {
  const [prods, saved] = await Promise.all([
    fetch("/api/products").then((r) => r.json()),
    fetch("/api/state").then((r) => r.json()),
  ]);
  products = prods;
  bySlug = new Map(products.map((p) => [p.slug, p]));
  if (saved) state = { ...state, ...migrate(saved) };
  state.activeBoard = Math.min(state.activeBoard ?? 0, state.boards.length - 1);
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  for (const c of cats) { const o = el("option", "", c); o.value = c; $("#category").append(o); }
  render();
})();
