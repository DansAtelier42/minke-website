// Gedeelde hulpfuncties voor de feedback-tool (Cloudflare Pages Functions).
// Instellingen in Cloudflare (Settings > Variables and Secrets):
//   GITHUB_TOKEN   fine-grained token met Contents, Issues en Pull requests (alle drie lezen/schrijven) op minke-website
//   FEEDBACK_CODE  de gedeelde toegangscode voor testers
//   GITHUB_REPO    optioneel, standaard DansAtelier42/minke-website
//   NTFY_SERVER, NTFY_TOPIC  optioneel: pushmelding aan de beheerder als live zetten mislukt (secrets, niet in de repo)
//   NTFY_EMAIL     optioneel: ntfy stuurt de melding dan ook als e-mail (secret; op ntfy.sh alleen met NTFY_TOKEN van een account)
//   NTFY_TOKEN     optioneel: toegangstoken van een ntfy-account (secret)

export const LABEL = "feedback";
export const SCREENSHOT_BRANCH = "feedback-screenshots";
export const TEST_BRANCH = "acceptatie";
export const ARCHIEF_LABEL = "gearchiveerd";
export const ARCHIEF_NA_MS = 24 * 60 * 60 * 1000; // afgeronde tickets na een dag automatisch naar het archief

export function repo(env) {
  return env.GITHUB_REPO || "DansAtelier42/minke-website";
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function fout(melding, status = 400) {
  return json({ fout: melding }, status);
}

// Controleert de toegangscode (header X-Feedback-Code of veld "code").
export function codeKlopt(env, code) {
  if (!env.FEEDBACK_CODE || !env.GITHUB_TOKEN) return false;
  return typeof code === "string" && code.trim() === String(env.FEEDBACK_CODE).trim();
}

export function nietIngesteld(env) {
  if (!env.GITHUB_TOKEN || !env.FEEDBACK_CODE) {
    return fout("De feedback-tool is nog niet ingesteld (GITHUB_TOKEN of FEEDBACK_CODE ontbreekt in Cloudflare).", 500);
  }
  return null;
}

export async function gh(env, pad, opties = {}) {
  const res = await fetch(`https://api.github.com/repos/${repo(env)}${pad}`, {
    ...opties,
    headers: {
      authorization: `Bearer ${String(env.GITHUB_TOKEN).trim()}`,
      accept: opties.accept || "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "minke-feedback",
      ...(opties.body ? { "content-type": "application/json" } : {}),
    },
  });
  return res;
}

export async function ghJson(env, pad, opties = {}) {
  const res = await gh(env, pad, opties);
  const tekst = await res.text();
  let data = null;
  try { data = tekst ? JSON.parse(tekst) : null; } catch { data = tekst; }
  if (!res.ok) {
    const e = new Error(`GitHub ${res.status} op ${pad}: ${data && data.message ? data.message : tekst}`);
    e.status = res.status;
    throw e;
  }
  return data;
}

// Cloudflare Pages-voorbeeldadres van een branch: <slug>.<project>.pages.dev
export function branchSlug(branch) {
  return branch.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28).replace(/-+$/g, "");
}

export function metaUitBody(body) {
  const m = /<!-- feedback-meta (\{[\s\S]*?\}) -->/.exec(body || "");
  if (!m) return {};
  try { return JSON.parse(m[1]); } catch { return {}; }
}

// Basisadres van Cloudflare Pages (<project>.pages.dev), afgeleid van het adres waarop het bord draait.
export function pagesDomein(env, request) {
  if (env.PAGES_DOMAIN) return env.PAGES_DOMAIN;
  const host = new URL(request.url).hostname;
  if (host.endsWith(".pages.dev")) return host.split(".").slice(-3).join(".");
  return "minkeelisabrands.pages.dev";
}

// Status van een ticket, afgeleid van de labels.
export function statusVan(issue) {
  const labels = issue.labels.map((l) => (typeof l === "string" ? l : l.name));
  if (labels.includes(ARCHIEF_LABEL)) return "gearchiveerd";
  if (issue.state === "closed") {
    const dicht = issue.closed_at ? new Date(issue.closed_at).getTime() : 0;
    return dicht && Date.now() - dicht > ARCHIEF_NA_MS ? "gearchiveerd" : "afgerond";
  }
  if (labels.includes("afgekeurd")) return "bezig";
  if (labels.includes("akkoord")) return "akkoord";
  if (labels.includes("te-testen")) return "testen";
  return "bezig";
}

// Pushmelding aan de beheerder via ntfy (en e-mail als NTFY_EMAIL is ingesteld). Mag nooit de eigenlijke actie laten mislukken.
// E-mail kan op ntfy.sh alleen met een account: zet dan NTFY_TOKEN. Weigert ntfy de mail, dan gaat de push alsnog zonder mail.
export async function meldToon(env, { titel, tekst, link }) {
  if (!env.NTFY_TOPIC) return { verstuurd: false, reden: "NTFY_TOPIC ontbreekt" };
  const adres = `${(env.NTFY_SERVER || "https://ntfy.sh").replace(/\/$/, "")}/${env.NTFY_TOPIC}`;
  const stuur = async (metMail) => {
    const headers = { Title: titel, Priority: "high", Tags: "warning" };
    if (link) headers.Click = link;
    if (env.NTFY_TOKEN) headers.Authorization = `Bearer ${env.NTFY_TOKEN}`;
    if (metMail) headers.Email = env.NTFY_EMAIL;
    const res = await fetch(adres, { method: "POST", headers, body: tekst, signal: AbortSignal.timeout(5000) });
    return { verstuurd: res.ok, mail: res.ok && metMail, status: res.status, antwoord: (await res.text()).slice(0, 300) };
  };
  try {
    let r = await stuur(!!env.NTFY_EMAIL);
    if (!r.verstuurd && env.NTFY_EMAIL) r = { ...(await stuur(false)), mailFout: r.antwoord };
    return r;
  } catch (e) {
    return { verstuurd: false, reden: e.message };
  }
}

export async function zorgVoorScreenshotBranch(env) {
  const res = await gh(env, `/git/ref/heads/${SCREENSHOT_BRANCH}`);
  if (res.ok) return;
  if (res.status !== 404) throw new Error(`Branch controleren mislukt (${res.status})`);
  // Losse branch zonder geschiedenis, zodat er geen websitebestanden in staan.
  const blob = await ghJson(env, "/git/blobs", { method: "POST", body: JSON.stringify({ content: "Schermafbeeldingen van de feedback-tool.\n", encoding: "utf-8" }) });
  const tree = await ghJson(env, "/git/trees", { method: "POST", body: JSON.stringify({ tree: [{ path: "README.md", mode: "100644", type: "blob", sha: blob.sha }] }) });
  const commit = await ghJson(env, "/git/commits", { method: "POST", body: JSON.stringify({ message: "Start schermafbeeldingen", tree: tree.sha, parents: [] }) });
  await ghJson(env, "/git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${SCREENSHOT_BRANCH}`, sha: commit.sha }) });
}

// Bijlagen (documenten/afbeeldingen) die een tester meestuurt; ze komen op dezelfde losse branch als de schermafbeeldingen.
const BIJLAGE_TYPES = ["pdf", "docx", "xlsx", "txt", "md", "csv", "png", "jpg", "jpeg", "mov", "mp4"];
const MAX_BIJLAGEN = 3;
const MAX_BIJLAGE_BASE64 = 7_000_000; // ~5 MB per bestand

export async function bewaarBijlagen(env, lijst) {
  if (!Array.isArray(lijst) || !lijst.length) return [];
  const bewaard = [];
  for (const b of lijst.slice(0, MAX_BIJLAGEN)) {
    const naam = String((b && b.naam) || "").replace(/\s+/g, " ").trim().slice(0, 120).replace(/[\\/:*?"<>|]/g, "_");
    const ext = (naam.split(".").pop() || "").toLowerCase();
    const m = /^data:[^;,]*;base64,([A-Za-z0-9+/=]+)$/.exec((b && b.data) || "");
    if (!naam || !BIJLAGE_TYPES.includes(ext)) throw new Error(`Bestandstype van "${naam || "bijlage"}" wordt niet ondersteund.`);
    if (!m) throw new Error(`Bijlage "${naam}" kon niet worden gelezen.`);
    if (m[1].length > MAX_BIJLAGE_BASE64) throw new Error(`Bijlage "${naam}" is groter dan 5 MB.`);
    await zorgVoorScreenshotBranch(env);
    const veilig = naam.replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(-80);
    const pad = `bijlagen/${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 7)}-${veilig}`;
    await ghJson(env, `/contents/${pad}`, {
      method: "PUT",
      body: JSON.stringify({ message: `Bijlage ${pad}`, content: m[1], branch: SCREENSHOT_BRANCH }),
    });
    bewaard.push({ pad, naam });
  }
  return bewaard;
}

