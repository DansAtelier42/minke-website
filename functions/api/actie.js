// POST /api/actie — tester keurt de oplossing van één ticket goed of af (op de acceptatie-omgeving), beantwoordt een vraag van Claude,
// of archiveert een ticket (weg van het bord) en zet het eventueel terug.
import { ARCHIEF_LABEL, json, fout, codeKlopt, nietIngesteld, gh, ghJson, bewaarBijlagen, SCREENSHOT_BRANCH } from "../../lib/feedback.js";

// Tekstblok met bijlagen onder een reactie: zichtbare links plus een verborgen lijst voor .github/scripts/bijlagen.py.
function bijlageBlok(env, bijlagen) {
  if (!bijlagen.length) return "";
  const basis = `https://github.com/${env.GITHUB_REPO || "DansAtelier42/minke-website"}/blob/${SCREENSHOT_BRANCH}/`;
  const links = bijlagen.map((b) => `[${b.naam.replace(/[\[\]|]/g, "_")}](${basis}${b.pad})`).join(", ");
  return `\n\nBijlagen: ${links}\n\n<!-- feedback-bijlagen ${JSON.stringify(bijlagen)} -->`;
}

export async function onRequestPost({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  let d;
  try { d = await request.json(); } catch { return fout("Ongeldig verzoek."); }
  if (!codeKlopt(env, d.code)) return fout("De toegangscode klopt niet.", 401);

  const nummer = parseInt(d.nummer, 10);
  const naam = String(d.naam || "").trim().slice(0, 60);
  const toelichting = String(d.toelichting || "").trim().slice(0, 3000);
  if (!nummer) return fout("Ticketnummer ontbreekt.");
  if (!naam) return fout("Vul je naam in.");

  try {
    const issue = await ghJson(env, `/issues/${nummer}`);
    if (!issue.labels.some((l) => l.name === "feedback")) return fout("Dit is geen feedbackticket.", 403);
    const weg = (label) => gh(env, `/issues/${nummer}/labels/${label}`, { method: "DELETE" });

    if (d.actie === "akkoord") {
      await ghJson(env, `/issues/${nummer}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: `✅ **Akkoord** van ${naam}.${toelichting ? `\n\n> ${toelichting.replace(/\n/g, "\n> ")}` : ""}\n\nDit gaat live bij het afronden van de testronde.` }),
      });
      await weg("afgekeurd");
      await weg("te-testen");
      await ghJson(env, `/issues/${nummer}/labels`, { method: "POST", body: JSON.stringify({ labels: ["akkoord"] }) });
      return json({ ok: true });
    }
    if (d.actie === "afkeuren") {
      if (toelichting.length < 3) return fout("Schrijf kort wat er nog niet klopt.");
      const bijlagen = await bewaarBijlagen(env, d.bijlagen);
      await weg("akkoord");
      await weg("te-testen");
      await ghJson(env, `/issues/${nummer}/labels`, { method: "POST", body: JSON.stringify({ labels: ["afgekeurd"] }) });
      // Deze reactie start Claude opnieuw (zie .github/workflows/feedback-claude.yml).
      await ghJson(env, `/issues/${nummer}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: `🔁 Opnieuw — ${naam} vindt dat het nog niet klopt:\n\n> ${toelichting.replace(/\n/g, "\n> ")}${bijlageBlok(env, bijlagen)}` }),
      });
      return json({ ok: true });
    }
    if (d.actie === "antwoorden") {
      if (toelichting.length < 2) return fout("Schrijf je antwoord in het vak.");
      const bijlagen = await bewaarBijlagen(env, d.bijlagen);
      // Deze reactie start Claude opnieuw (zie .github/workflows/feedback-claude.yml).
      await ghJson(env, `/issues/${nummer}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: `💬 Antwoord van ${naam}:\n\n> ${toelichting.replace(/\n/g, "\n> ")}${bijlageBlok(env, bijlagen)}` }),
      });
      return json({ ok: true });
    }
    if (d.actie === "archiveren") {
      // Label zetten (GitHub maakt het label zo nodig aan). Een open ticket wordt ook gesloten, zodat Claude het niet meer oppakt.
      await ghJson(env, `/issues/${nummer}/labels`, { method: "POST", body: JSON.stringify({ labels: [ARCHIEF_LABEL] }) });
      if (issue.state === "open") {
        await ghJson(env, `/issues/${nummer}/comments`, {
          method: "POST",
          body: JSON.stringify({ body: `🗄️ Gearchiveerd door ${naam} via het feedbackbord.` }),
        });
        await ghJson(env, `/issues/${nummer}`, { method: "PATCH", body: JSON.stringify({ state: "closed", state_reason: "not_planned" }) });
      }
      return json({ ok: true });
    }
    if (d.actie === "terugzetten") {
      await weg(ARCHIEF_LABEL);
      if (issue.state === "closed" && issue.state_reason === "not_planned") {
        await ghJson(env, `/issues/${nummer}`, { method: "PATCH", body: JSON.stringify({ state: "open" }) });
        await ghJson(env, `/issues/${nummer}/comments`, {
          method: "POST",
          body: JSON.stringify({ body: `↩️ Teruggezet uit het archief door ${naam}.` }),
        });
      }
      return json({ ok: true });
    }
    return fout("Onbekende actie.");
  } catch (e) {
    return fout(`Opslaan mislukt: ${e.message}`, 502);
  }
}
