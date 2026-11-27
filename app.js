// TB Oppsett v0.2.0 – Trimble Connect prosjekt-extension (Total Betong)
// Trinn 1: LESER oppsettet til eksisterende egenskapsbibliotek (Property Set Libraries).
// Testfase (Jåtunparken): OPPRETTER settet «temp-TB Planlegging» (Planlagt start, Planlagt slutt) etter bekreftelse.
// Oppsettet kopieres fra et bibliotek som allerede virker i prosjektet (samme kobling og samme datofelt som Støpe dato).
// Tilgangsnøkkelen vises aldri i resultatet.

const MENU_CMD = "tb_oppsett";
const PSET_HOSTS = [
  "https://pset-api.eu-west-1.connect.trimble.com/v1",
  "https://pset-api.connect.trimble.com/v1",
  "https://pset-api.us-east-1.connect.trimble.com/v1",
  "https://pset-api.eu-west-2.connect.trimble.com/v1",
  "https://pset-api.ap-southeast-1.connect.trimble.com/v1",
  "https://pset-api.ap-southeast-2.connect.trimble.com/v1",
];
// Forslag til standard (Krister 2026-11-27): to sett, bare forhåndsvisning – ingenting opprettes
const STANDARD = [
  { set: "TB-Status", props: [
    { label: "Støpe dato", type: "dato (kalender)" },
    { label: "Planlagt utførelse", type: "fra–til dato eller uke nr (utforming ikke avklart)" },
  ] },
  { set: "TB-Produksjon", props: [
    { label: "Produksjonskode", type: "nedtrekksliste PK 01 – PK 10" },
  ] },
];

const el = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let api = null, project = null, token = null, waiters = [], host = null;
let result = null; // det som vises og kan kopieres

async function getToken() {
  if (token) return token;
  const r = await api.extension.requestPermission("accesstoken");
  if (r && r !== "pending" && r !== "denied") { token = r; return r; }
  if (r === "denied") throw new Error("Tilgang avslått. Godkjenn tilgang for TB Oppsett i Trimble og prøv igjen.");
  el("sub").textContent = "Godkjenn tilgang i Trimble-dialogen …";
  return new Promise((res, rej) => { waiters.push(res); setTimeout(() => rej(new Error("Fikk ikke tilgang innen 90 s")), 90000); });
}
// Kall som aldri kaster: returnerer { path, status, body }. Standard er GET.
async function probe(h, path, method = "GET", payload = undefined) {
  try {
    const r = await fetch(h + path, {
      method,
      headers: { Authorization: "Bearer " + (await getToken()), Accept: "application/json", ...(payload ? { "Content-Type": "application/json" } : {}) },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    let body = null;
    const txt = await r.text();
    try { body = txt ? JSON.parse(txt) : null; } catch (_) { body = txt.slice(0, 500); }
    return { host: h.replace("https://", "").split("/")[0], method, path, status: r.status, ok: r.ok, body };
  } catch (e) {
    return { host: h.replace("https://", "").split("/")[0], method, path, status: "nettverksfeil", ok: false, body: String(e.message || e) };
  }
}
const trimBody = (b) => { // hold resultatet lesbart
  if (b && Array.isArray(b.items) && b.items.length > 25) return { ...b, items: b.items.slice(0, 25), _note: `viser 25 av ${b.items.length}` };
  return b;
};
function show(obj) {
  result = obj;
  el("out").textContent = JSON.stringify(obj, null, 2);
  el("copyBtn").disabled = el("dlBtn").disabled = false;
}

// Bibliotek-ID-er panelene våre har lagret i denne nettleseren (fra andre prosjekter kan også ligge her)
function knownLibIds() {
  const out = new Map();
  try {
    for (const k of Object.keys(localStorage)) {
      if (!/:psetcfg$/.test(k)) continue;
      const c = JSON.parse(localStorage.getItem(k) || "null");
      for (const d of [...(c && c.defs) || [], ...(c && c.wanted) || []]) if (d.libId) out.set(d.libId, { libId: d.libId, defIds: new Set([...(out.get(d.libId)?.defIds || []), d.defId]), src: k.split(":")[0], host: c.host });
    }
  } catch (_) { /* ingen lagring */ }
  return [...out.values()];
}
const SRC_NAME = { tcb1: "TB Betong Jåtunparken", tct1: "TB Betong Trivium", tcp1: "TB Planlegging", tcd1: "TB Betong Datasenter" };

async function scan() {
  el("scanBtn").disabled = true;
  el("scanInfo").textContent = "Leter …";
  try {
    await getToken();
    const probes = [];
    // 1) Finnes en liste over biblioteker? Prøv med og uten prosjekt-id.
    for (const h of PSET_HOSTS) {
      const p = await probe(h, "/libs");
      probes.push(p);
      if (project && project.id) probes.push(await probe(h, "/libs?projectId=" + encodeURIComponent(project.id)));
      if (p.status === 200 && !host) host = h;
    }
    // 2) Biblioteker panelene kjenner fra før
    const known = knownLibIds().filter(sameProject); // bare dette prosjektet
    if (!host) host = (known.find((k) => k.host) || {}).host || PSET_HOSTS[0];
    const libs = [];
    for (const p of probes) if (p.status === 200 && p.body && Array.isArray(p.body.items)) for (const l of p.body.items) libs.push({ libId: l.id, name: l.name, src: "liste fra " + p.host });
    for (const k of known) if (!libs.some((l) => l.libId === k.libId)) libs.push({ libId: k.libId, name: "", src: SRC_NAME[k.src] || k.src, defIds: [...k.defIds] });
    el("libList").innerHTML = libs.length
      ? `<table><tr><th>Bibliotek</th><th>ID</th><th>Funnet via</th><th></th></tr>` +
        libs.map((l, i) => `<tr><td>${esc(l.name || "–")}</td><td><code>${esc(l.libId)}</code></td><td>${esc(l.src)}</td><td><button data-i="${i}">Les</button></td></tr>`).join("") + `</table>`
      : `<div class="empty">Fant ingen biblioteker automatisk. Lim inn bibliotek-ID eller lenken fra «Property Set Libraries» under.</div>`;
    el("libList").querySelectorAll("button[data-i]").forEach((b) => b.addEventListener("click", () => readLib(libs[+b.dataset.i].libId, libs[+b.dataset.i].defIds)));
    el("scanInfo").textContent = `${libs.length} bibliotek funnet. Region: ${host.replace("https://", "").split("/")[0]}`;
    show({ steg: "Leting", prosjekt: projectSummary(), oppslag: probes.map((p) => ({ ...p, body: trimBody(p.body) })) });
  } catch (e) {
    el("scanInfo").textContent = "Feil: " + (e.message || e);
  } finally { el("scanBtn").disabled = false; }
}

function parseLibInput(s) {
  s = String(s || "").trim();
  let m = /libs?\/([^/?#&\s]+)/i.exec(s) || /librar(?:y|ies)\/([^/?#&\s]+)/i.exec(s) || /[?&](?:libId|library|id)=([^&#\s]+)/i.exec(s);
  if (m) return decodeURIComponent(m[1]);
  m = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(s);
  return m ? m[0] : s;
}

async function readLib(libId, defIds = []) {
  if (!libId) return;
  el("readBtn").disabled = true;
  el("out").textContent = "Leser " + libId + " …";
  try {
    show(await readLibData(libId, defIds));
  } catch (e) {
    el("out").textContent = "Feil: " + (e.message || e);
  } finally { el("readBtn").disabled = false; }
}
// Les alle bibliotek som hører til dette prosjektet, samlet i ett resultat
async function readAll() {
  const libs = knownLibIds().filter(sameProject);
  if (!libs.length) { el("scanInfo").textContent = "Fant ingen bibliotek for dette prosjektet. Åpne TB Betong / TB Planlegging i 3D først."; return; }
  el("readAllBtn").disabled = true;
  const res = [];
  try {
    for (let i = 0; i < libs.length; i++) {
      el("out").textContent = `Leser bibliotek ${i + 1} av ${libs.length} …`;
      res.push(await readLibData(libs[i].libId, [...(libs[i].defIds || [])], SRC_NAME[libs[i].src] || libs[i].src));
    }
    show({ steg: "Les alle i prosjektet", prosjekt: projectSummary(), bibliotek: res });
    el("scanInfo").textContent = `Leste ${libs.length} bibliotek. Trykk «Last ned som fil».`;
  } catch (e) {
    el("out").textContent = "Feil: " + (e.message || e);
  } finally { el("readAllBtn").disabled = false; }
}
async function readLibData(libId, defIds = [], src = "") {
  {
    await getToken();
    const hosts = host ? [host, ...PSET_HOSTS.filter((h) => h !== host)] : PSET_HOSTS;
    const L = encodeURIComponent(libId);
    let used = null, lib = null;
    for (const h of hosts) { const p = await probe(h, `/libs/${L}`); if (p.status === 200) { used = h; lib = p; break; } if (!used) lib = p; }
    const h = used || hosts[0];
    const probes = [lib];
    // Definisjoner: liste hvis den finnes, ellers de vi kjenner
    const list = await probe(h, `/libs/${L}/defs`);
    probes.push(list);
    const ids = new Set(defIds);
    if (list.status === 200 && list.body && Array.isArray(list.body.items)) list.body.items.forEach((d) => ids.add(d.id));
    for (const d of ids) probes.push(await probe(h, `/libs/${L}/defs/${encodeURIComponent(d)}`));
    // Tilgang/kobling til prosjektet – prøver vanlige stier (bare lesing)
    for (const p of [`/libs/${L}/policy`, `/libs/${L}/policies`, `/policies?libId=${L}`]) probes.push(await probe(h, p));
    return {
      steg: "Bibliotek", bibliotek: libId, ...(src ? { funnetVia: src } : {}), region: h.replace("https://", "").split("/")[0], prosjekt: projectSummary(),
      oppslag: probes.map((p) => ({ ...p, body: trimBody(p.body) })),
    };
  }
}

function projectSummary() {
  if (!project) return null;
  const { id, name, location, region, server, ...rest } = project;
  return { id, name, location, region, server, andreFelt: Object.keys(rest) };
}

// ---------- Testfase: opprett «temp-TB Planlegging» ----------
const TEMP = { library: "temp-TB Planlegging", definition: "temp-TB Planlegging", props: ["Planlagt start", "Planlagt slutt"] };
const EXTRA_DEFS_KEY = "tb:extraDefs"; // leses av TB Planlegging
const META = /^(id|name|description|createdAt|createdBy|created|modifiedAt|modifiedBy|modified|updatedAt|updatedBy|updated|version|deleted|etag|_links|links|defs|definitions)$/i;
const DATE_LABEL = /st(ø|o)pe\s*dato|st(ø|o)pedato/i;
let plan = null; // det som skal sendes, vises før bekreftelse

function cacheGet(k) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (_) { return null; } }
function cacheSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } }
function labelOf(def, k) {
  const s = (def.schema && def.schema.props && def.schema.props[k]) || {};
  // Trimble lagrer visningsnavnet per språk: i18n["en-US"].props[nøkkel]
  for (const [loc, v] of Object.entries(def.i18n || {})) if (!loc.startsWith("__") && v && v.props && v.props[k]) return v.props[k];
  let label = s.title || s.description || k;
  const m = new RegExp(`"[^"]*${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^"]*"\\s*:\\s*"([^"]+)"`).exec(JSON.stringify(def.i18n || {}));
  return m ? m[1] : label;
}
// Finn et bibliotek i prosjektet med et datofelt (helst «Støpe dato») å kopiere oppsettet fra
// Panelene som hører til ett bestemt prosjekt. TB Planlegging (tcp1) virker i alle prosjekter.
const SRC_PROJECT = { tcb1: /j(å|a)tun/i, tct1: /trivium/i, tcd1: /datasenter/i };
function sameProject(c) {
  const pname = (project && project.name) || "";
  if (c.src === "innlimt") return true;
  if (SRC_PROJECT[c.src]) return SRC_PROJECT[c.src].test(pname);
  if (c.src === "tcp1") { // bare hvis TB Planlegging sist ble brukt i dette prosjektet
    try { return !!(project && project.id && localStorage.getItem("tcp1:snapshot:" + project.id)); } catch (_) { return false; }
  }
  return false;
}
async function findReference() {
  // Bare biblioteker fra DETTE prosjektet – aldri kopier oppsett fra et annet prosjekt
  const all = knownLibIds();
  const cands = all.filter(sameProject);
  const skipped = all.length - cands.length;
  const typed = parseLibInput(el("libInput").value);
  if (typed) cands.unshift({ libId: typed, defIds: new Set(), host: null, src: "innlimt" });
  const tried = skipped ? [`${skipped} bibliotek fra andre prosjekter hoppet over`] : [];
  let fallback = null;
  for (const c of cands) {
    const hosts = [c.host, host, ...PSET_HOSTS].filter((h, i, a) => h && a.indexOf(h) === i);
    const L = encodeURIComponent(c.libId);
    let h = null, lib = null;
    for (const hh of hosts) { const p = await probe(hh, `/libs/${L}`); if (p.status === 200) { h = hh; lib = p.body; break; } }
    if (!lib) { tried.push(`${c.libId}: fant ikke biblioteket`); continue; }
    const ids = new Set(c.defIds || []);
    const list = await probe(h, `/libs/${L}/defs`);
    if (list.status === 200 && list.body && Array.isArray(list.body.items)) list.body.items.forEach((d) => ids.add(d.id));
    let best = null;
    for (const d of ids) {
      const p = await probe(h, `/libs/${L}/defs/${encodeURIComponent(d)}`);
      if (p.status !== 200 || !p.body || !p.body.schema) continue;
      const props = p.body.schema.props || {};
      for (const k of Object.keys(props)) {
        const lab = labelOf(p.body, k), s = props[k] || {};
        const isDate = DATE_LABEL.test(lab) || /date/i.test(String(s.format || "")) || /dato|date/i.test(lab);
        if (!isDate) continue;
        const score = DATE_LABEL.test(lab) ? 2 : 1;
        if (!best || score > best.score) best = { score, def: p.body, key: k, label: lab, schema: s };
      }
    }
    const found = best && { host: h, lib, libId: c.libId, src: SRC_NAME[c.src] || c.src, ...best };
    if (found && found.score === 2) return found;      // «Støpe dato» – beste referanse
    if (found && !fallback) fallback = found;           // annet datofelt – brukes hvis ingen har Støpe dato
    if (!found) tried.push(`${c.libId}: ingen datofelt`);
  }
  if (fallback) return fallback;
  throw new Error("Fant ikke et bibliotek med datofelt å kopiere fra. Åpne TB Betong Jåtunparken eller TB Planlegging i 3D-visningen først (samme nettleser), eller lim inn bibliotek-ID over." + (tried.length ? " Prøvd: " + tried.join("; ") : ""));
}
// Feltnøkkel som Trimble selv lager: «prop_» + 32 tegn a–z/0–9
function newPropKey() {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  return "prop_" + Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => a[x % 36]).join("");
}
function buildPlan(ref) {
  // Bibliotek: kobles til prosjektet med samme tilgangsregel (policy) som referansen. Ingen andre felt kopieres.
  const policy = ref.lib && ref.lib.policy;
  if (!policy || typeof policy !== "object") throw new Error("Referansebiblioteket har ingen tilgangsregel (policy). Avbryter, så det ikke lages et bibliotek uten kobling til prosjektet.");
  if (project && project.id && !JSON.stringify(policy).includes("project:" + project.id)) throw new Error("Tilgangsregelen i referansebiblioteket gjelder ikke dette prosjektet. Avbryter.");
  const libBody = { name: TEMP.library, description: TEMP.library, policy };
  // Felt: samme nøkkelstil og samme datoskjema som Støpe Dato. Visningsnavn i i18n som Trimble gjør.
  const refKeys = Object.keys(ref.def.schema.props || {});
  const style = refKeys.length && refKeys.every((k) => /^prop_[a-z0-9]+$/.test(k)) ? "prop" : refKeys.some((k) => /[\sæøåÆØÅ]/.test(k)) ? "label" : "camel";
  const base = { ...ref.schema }; delete base.title; delete base.description;
  const props = {}, labels = {}, order = {};
  TEMP.props.forEach((lab, i) => {
    const k = style === "prop" ? newPropKey() : style === "label" ? lab : lab.toLowerCase().replace(/\s+(\w)/g, (_, c) => c.toUpperCase());
    props[k] = style === "camel" ? { ...base, title: lab } : { ...base };
    labels[k] = lab; order[k] = String(i);
  });
  const defBody = { name: TEMP.definition, description: TEMP.definition, ...(ref.def.types ? { types: ref.def.types } : {}), schema: { props } };
  const ri = ref.def.i18n || {};
  const locales = Object.keys(ri).filter((l) => !l.startsWith("__"));
  if (locales.length) {
    defBody.i18n = {};
    if (ri["__definition-sort-order__"]) defBody.i18n["__definition-sort-order__"] = { name: "__definition-sort-order__", props: { "__definition-sort-order__": "0" } };
    for (const l of locales) defBody.i18n[l] = { name: TEMP.definition, description: TEMP.definition, props: { ...labels } };
    if (ri["__prop-order__"]) defBody.i18n["__prop-order__"] = { name: "__prop-order__", props: order };
  }
  return { host: ref.host, ref: { bibliotek: ref.libId, funnetVia: ref.src, definisjon: ref.def.name || ref.def.id, datofelt: ref.label, skjema: ref.schema, nøkkelstil: style }, libBody, defBody };
}
function existingTemp() {
  const list = cacheGet(EXTRA_DEFS_KEY) || [];
  return list.find((d) => d.name === TEMP.definition && (!project || !d.projectId || d.projectId === project.id));
}
const CREATE_ENABLED = false; // Krister 2026-11-27: ingen nye sett i Jåtunparken
async function prepareCreate() {
  if (!CREATE_ENABLED) return;
  const info = el("createInfo"), box = el("createConfirm");
  box.hidden = true;
  const ex = existingTemp();
  if (ex) { info.innerHTML = `«${esc(TEMP.library)}» er allerede opprettet i dette prosjektet (${esc(new Date(ex.createdAt).toLocaleString("no-NO"))}). Bibliotek-ID: <code>${esc(ex.libId)}</code>`; return; }
  el("createBtn").disabled = true;
  info.textContent = "Finner et bibliotek å kopiere oppsettet fra …";
  try {
    await getToken();
    plan = buildPlan(await findReference());
    info.textContent = "";
    box.hidden = false;
    box.innerHTML = `<b>Opprette «${esc(TEMP.library)}» i ${esc((project && project.name) || "dette prosjektet")}?</b>` +
      `<div class="sub" style="margin:4px 0">Kopierer oppsettet fra biblioteket <code>${esc(plan.ref.bibliotek)}</code> (funnet via ${esc(plan.ref.funnetVia)}). ` +
      `Datofeltene får samme skjema som «${esc(plan.ref.datofelt)}». Biblioteket blir synlig for alle i prosjektet og kan ikke slettes herfra.</div>` +
      `<details><summary>Vis hva som sendes</summary><pre class="json">${esc(JSON.stringify({ bibliotek: plan.libBody, definisjon: plan.defBody }, null, 2))}</pre></details>` +
      `<div class="row" style="margin-top:8px"><button class="primary" id="cYes">Ja, opprett</button><button id="cNo">Avbryt</button></div>`;
    el("cNo").addEventListener("click", () => { box.hidden = true; });
    el("cYes").addEventListener("click", () => { box.hidden = true; doCreate(); });
  } catch (e) {
    info.textContent = "Feil: " + (e.message || e);
  } finally { el("createBtn").disabled = false; }
}
async function doCreate() {
  if (!CREATE_ENABLED) return;
  const info = el("createInfo");
  const h = plan.host, steps = [];
  el("createBtn").disabled = true;
  try {
    // 1) Bibliotek med tilgangsregel for prosjektet. Avvises det, stopper vi (ingen nytt forsøk uten kobling).
    info.textContent = "Oppretter bibliotek …";
    const lib = await probe(h, "/libs", "POST", plan.libBody);
    steps.push({ ...lib, sendt: plan.libBody });
    const libId = lib.ok && lib.body && lib.body.id;
    if (!libId) throw new Error(`Biblioteket ble ikke opprettet (HTTP ${lib.status}).`);
    // 2) Definisjon med de to datofeltene
    info.textContent = "Oppretter Planlagt start / Planlagt slutt …";
    const def = await probe(h, `/libs/${encodeURIComponent(libId)}/defs`, "POST", plan.defBody);
    steps.push({ ...def, sendt: plan.defBody });
    const defId = def.ok && def.body && def.body.id;
    // 3) Les tilbake (bare lesing) for kontroll
    steps.push(await probe(h, `/libs/${encodeURIComponent(libId)}`));
    if (defId) steps.push(await probe(h, `/libs/${encodeURIComponent(libId)}/defs/${encodeURIComponent(defId)}`));
    for (const p of [`/libs/${encodeURIComponent(libId)}/policy`, `/libs/${encodeURIComponent(plan.ref.bibliotek)}/policy`]) steps.push(await probe(h, p));
    const pol = steps.find((s) => s.path === `/libs/${encodeURIComponent(libId)}/policy`);
    const linked = pol && pol.status === 200 && project && JSON.stringify(pol.body || {}).includes("project:" + project.id);
    steps.push({ kontroll: linked ? "Tilgangsregel peker på dette prosjektet ✔" : "Fant ikke tilgangsregel for dette prosjektet på det nye biblioteket – send resultatet til Claude" });
    if (defId) {
      const list = (cacheGet(EXTRA_DEFS_KEY) || []).filter((d) => !(d.name === TEMP.definition && project && d.projectId === project.id));
      list.push({ projectId: (project && project.id) || "", projectName: (project && project.name) || "", host: h, libId, defId, name: TEMP.definition, createdAt: Date.now() });
      cacheSet(EXTRA_DEFS_KEY, list);
      info.innerHTML = `✔ Opprettet «${esc(TEMP.library)}». Åpne TB Planlegging i 3D-visningen og trykk «Oppdater verdier» – feltene Planlagt start og Planlagt slutt dukker opp under Endre. ` +
        `Sjekk også om biblioteket vises under Property Set Libraries, og send meg resultatet under.`;
    } else {
      info.textContent = `Biblioteket ble opprettet (${libId}), men feltene ble ikke det (HTTP ${def.status}). Send resultatet under til Claude.`;
    }
  } catch (e) {
    info.textContent = "Feil: " + (e.message || e) + " Send resultatet under til Claude.";
  } finally {
    show({ steg: "Opprett temp-sett", prosjekt: projectSummary(), referanse: plan.ref, oppslag: steps.map((p) => ({ ...p, body: trimBody(p.body) })) });
    el("createBtn").disabled = false;
  }
}

function renderPreview() {
  el("preview").innerHTML = `<tr><th>Egenskapssett</th><th>Felt</th><th>Type</th></tr>` +
    STANDARD.map((s) => s.props.map((p, i) => `<tr><td>${i ? "" : `<b>${esc(s.set)}</b>`}</td><td>${esc(p.label)}</td><td>${esc(p.type)}</td></tr>`).join("")).join("");
}

async function init() {
  renderPreview();
  el("copyBtn").addEventListener("click", async () => {
    const txt = JSON.stringify(result, null, 2);
    try { await navigator.clipboard.writeText(txt); el("copyBtn").textContent = "Kopiert ✓"; }
    catch (_) { const r = document.createRange(); r.selectNodeContents(el("out")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); el("copyBtn").textContent = "Merket – trykk Ctrl+C"; }
    setTimeout(() => (el("copyBtn").textContent = "Kopier resultat"), 2500);
  });
  el("dlBtn").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
    a.download = `TB-Oppsett_${(project && project.name) || "prosjekt"}_${new Date().toISOString().slice(0, 10)}.json`.replace(/[\\/:*?"<>|]/g, "");
    document.body.appendChild(a); a.click(); a.remove();
  });
  el("scanBtn").addEventListener("click", scan);
  el("readBtn").addEventListener("click", () => readLib(parseLibInput(el("libInput").value)));
  el("createBtn").addEventListener("click", prepareCreate);
  el("readAllBtn").addEventListener("click", readAll);

  if (typeof TrimbleConnectWorkspace === "undefined" || window.parent === window) {
    el("sub").textContent = "Åpne siden fra prosjektmenyen i Trimble Connect.";
    return;
  }
  try {
    api = await TrimbleConnectWorkspace.connect(window.parent, (event, args) => {
      if (event === "extension.accessToken") {
        const t = args && (args.data ?? args);
        if (typeof t === "string" && t !== "pending" && t !== "denied") { token = t; waiters.forEach((r) => r(t)); waiters = []; }
      }
    }, 30000);
    await api.ui.setMenu({ title: "TB Oppsett", icon: new URL("icon.svg", location.href).href, command: MENU_CMD });
    // Ikke setActiveMenuItem ved oppstart: da hopper Trimble hit når prosjektet åpnes (i stedet for Explorer)
    try { project = await api.project.getCurrentProject(); } catch (_) { try { project = await api.project.getProject(); } catch (_) { /* uten */ } }
    el("sub").textContent = project && project.name ? `Prosjekt: ${project.name}` : "Tilkoblet";
    el("scanBtn").disabled = el("readBtn").disabled = el("readAllBtn").disabled = false; // opprett-knappen forblir av
    const ex = existingTemp();
    if (ex) el("createInfo").innerHTML = `«${esc(TEMP.library)}» er opprettet i dette prosjektet. Bibliotek-ID: <code>${esc(ex.libId)}</code>`;
  } catch (e) {
    el("sub").textContent = "Fikk ikke kontakt med Trimble Connect: " + (e.message || e);
  }
}
init();
