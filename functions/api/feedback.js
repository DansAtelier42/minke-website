// POST /api/feedback — maakt van een opmerking een GitHub-issue (label "feedback").
import { LABEL, SCREENSHOT_BRANCH, json, fout, codeKlopt, nietIngesteld, gh, ghJson, metaUitBody, zorgVoorScreenshotBranch, bewaarBijlagen } from "../../lib/feedback.js";

const kort = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

async function zorgVoorLabel(env, naam, kleur, uitleg) {
  const res = await gh(env, "/labels", { method: "POST", body: JSON.stringify({ name: naam, color: kleur, description: uitleg }) });
  if (res.status === 401) throw new Error("GitHub weigert het token (401). Controleer GITHUB_TOKEN in Cloudflare (Production én Preview).");
  if (!res.ok && res.status !== 422) throw new Error(`Label ${naam} aanmaken mislukt (${res.status})`);
}

async function bewaarScreenshot(env, dataUrl) {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) return null;
  if (m[2].length > 4_000_000) return null; // ~3 MB
  await zorgVoorScreenshotBranch(env);
  const ext = m[1] === "png" ? "png" : "jpg";
  const pad = `screenshots/${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  await ghJson(env, `/contents/${pad}`, {
    method: "PUT",
    body: JSON.stringify({ message: `Schermafbeelding ${pad}`, content: m[2], branch: SCREENSHOT_BRANCH }),
  });
  return pad;
}

export async function onRequestPost({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  let d;
  try { d = await request.json(); } catch { return fout("Ongeldig verzoek."); }
  if (!codeKlopt(env, d.code)) return fout("De toegangscode klopt niet.", 401);

  const tekst = String(d.tekst || "").trim().slice(0, 5000);
  const naam = kort(d.naam, 60);
  if (tekst.length < 3) return fout("Schrijf een opmerking van minstens een paar woorden.");
  if (!naam) return fout("Vul je naam in.");

  // Kenmerk van de browser: wordt dezelfde opmerking opnieuw verstuurd (wachtrij na wegnavigeren), dan geen tweede ticket.
  const clientId = /^[\w-]{8,40}$/.test(String(d.clientId || "")) ? String(d.clientId) : "";

  try {
    if (clientId) {
      const recent = await ghJson(env, `/issues?labels=${LABEL}&state=all&sort=created&direction=desc&per_page=30`);
      const al = recent.find((i) => metaUitBody(i.body).clientId === clientId);
      if (al) return json({ nummer: al.number, url: al.html_url, alBekend: true });
    }
    await zorgVoorLabel(env, LABEL, "00bf02", "Opmerking via de feedback-tool");
    await zorgVoorLabel(env, "akkoord", "0e8a16", "Tester is akkoord met de wijziging");
    await zorgVoorLabel(env, "afgekeurd", "d93f0b", "Tester vindt dat het nog niet klopt");
    await zorgVoorLabel(env, "te-testen", "fbca04", "Opgelost op de acceptatie-omgeving, klaar om te testen");

    let screenshot = null;
    try { screenshot = await bewaarScreenshot(env, d.screenshot); } catch (e) { screenshot = null; }
    const bijlagen = await bewaarBijlagen(env, d.bijlagen);

    const meta = {
      naam,
      pagina: kort(d.pagina, 500),
      paginatitel: kort(d.paginatitel, 200),
      versie: kort(d.versie, 100),
      commit: kort(d.commit, 40),
      element: kort(d.element, 300),
      elementtekst: kort(d.elementtekst, 200),
      sectie: kort(d.sectie, 200),
      scherm: kort(d.scherm, 40),
      clientId,
      screenshot,
      bijlagen,
    };

    const regels = [
      `**Opmerking van ${naam}:**`,
      "",
      tekst.split("\n").map((r) => `> ${r}`).join("\n"),
      "",
      "| | |",
      "|---|---|",
      `| Pagina | ${meta.pagina ? `[${meta.paginatitel || meta.pagina}](${meta.pagina})` : "-"} |`,
      `| Onderdeel | ${meta.elementtekst ? `"${meta.elementtekst.replace(/\|/g, "/")}"` : "hele pagina"} |`,
      `| Sectie | ${meta.sectie || "-"} |`,
      `| Selector | \`${(meta.element || "-").replace(/`/g, "'")}\` |`,
      `| Versie (branch) | ${meta.versie || "-"} |`,
      `| Scherm | ${meta.scherm || "-"} |`,
    ];
    if (screenshot) {
      regels.push(`| Schermafbeelding | [bekijken](https://github.com/${env.GITHUB_REPO || "DansAtelier42/minke-website"}/blob/${SCREENSHOT_BRANCH}/${screenshot}) |`);
    }
    if (bijlagen.length) {
      const basis = `https://github.com/${env.GITHUB_REPO || "DansAtelier42/minke-website"}/blob/${SCREENSHOT_BRANCH}/`;
      regels.push(`| Bijlagen | ${bijlagen.map((b) => `[${b.naam.replace(/[\[\]|]/g, "_")}](${basis}${b.pad})`).join(", ")} |`);
    }
    regels.push("", `<!-- feedback-meta ${JSON.stringify(meta)} -->`);

    const issue = await ghJson(env, "/issues", {
      method: "POST",
      body: JSON.stringify({ title: `Feedback: ${kort(tekst, 70)}`, body: regels.join("\n"), labels: [LABEL] }),
    });
    return json({ nummer: issue.number, url: issue.html_url });
  } catch (e) {
    return fout(`Opslaan mislukt: ${e.message}`, 502);
  }
}
