// POST /api/release — testronde afronden: de acceptatie-branch in één keer live zetten (samenvoegen in main).
// Kan alleen als alle openstaande feedbacktickets akkoord zijn.
import { LABEL, TEST_BRANCH, ARCHIEF_LABEL, json, fout, codeKlopt, nietIngesteld, gh, ghJson, statusVan, meldToon } from "../../lib/feedback.js";

const pauze = (ms) => new Promise((ok) => setTimeout(ok, ms));
const bord = (request) => new URL("/feedback/", request.url).href;

export async function onRequestPost({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  let d;
  try { d = await request.json(); } catch { return fout("Ongeldig verzoek."); }
  if (!codeKlopt(env, d.code)) return fout("De toegangscode klopt niet.", 401);
  const naam = String(d.naam || "").trim().slice(0, 60);
  if (!naam) return fout("Vul je naam in.");

  let prNummer = null;
  // Bij elke mislukking: de tester krijgt de fout, de beheerder een pushmelding (en mail als NTFY_EMAIL is ingesteld).
  const mislukt = async (tekst, status, voorToon) => {
    await meldToon(env, {
      titel: "Website: live zetten mislukt",
      tekst: `${naam} drukte op "Testronde afronden"${prNummer ? ` (pull request #${prNummer})` : ""}.\n${voorToon || tekst}`,
      link: bord(request),
    });
    return fout(tekst, status);
  };

  try {
    // Precies deze versie van acceptatie gaat live; komt er intussen iets bij, dan stopt het samenvoegen.
    const sha = (await ghJson(env, `/git/ref/heads/${TEST_BRANCH}`)).object.sha;
    const open = (await ghJson(env, `/issues?labels=${LABEL}&state=open&per_page=100`))
      .filter((i) => !i.pull_request && !i.labels.some((l) => l.name === ARCHIEF_LABEL));
    const nietKlaar = open.filter((i) => statusVan(i) !== "akkoord");
    if (nietKlaar.length) {
      return fout(`Nog niet alles is akkoord: ${nietKlaar.map((i) => "#" + i.number).join(", ")}. Rond die eerst af.`, 409);
    }
    const akkoord = open.map((i) => i.number);
    if (!akkoord.length) return fout("Er is niets om live te zetten.", 409);

    const verschil = await ghJson(env, `/compare/main...${TEST_BRANCH}`);
    if (!verschil.ahead_by) return fout("De acceptatie-omgeving bevat geen wijzigingen ten opzichte van de live site.", 409);

    const datum = new Date().toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam" });
    const body = `Testronde afgerond door ${naam} via het feedbackbord.\n\n${akkoord.map((n) => `Closes #${n}`).join("\n")}`;
    let pr = (await ghJson(env, `/pulls?state=open&head=${encodeURIComponent((env.GITHUB_REPO || "DansAtelier42/minke-website").split("/")[0] + ":" + TEST_BRANCH)}&base=main`))[0];
    if (pr) {
      await ghJson(env, `/pulls/${pr.number}`, { method: "PATCH", body: JSON.stringify({ title: `Live zetten testronde ${datum}`, body }) });
    } else {
      pr = await ghJson(env, `/pulls`, { method: "POST", body: JSON.stringify({ title: `Live zetten testronde ${datum}`, head: TEST_BRANCH, base: "main", body }) });
    }
    prNummer = pr.number;

    // Vlak na het aanmaken rekent GitHub nog uit of de PR samengevoegd kan worden (405); dan even wachten en opnieuw.
    let res, info = {};
    for (let poging = 1; poging <= 6; poging++) {
      res = await gh(env, `/pulls/${pr.number}/merge`, {
        method: "PUT",
        body: JSON.stringify({ merge_method: "merge", sha, commit_title: `Live zetten testronde ${datum} (#${pr.number})`, commit_message: body }),
      });
      if (res.ok) break;
      info = await res.json().catch(() => ({}));
      if (res.status !== 405 || poging === 6) break;
      await pauze(2000 * poging);
    }
    if (!res.ok) {
      const githubFout = `${res.status}: ${info.message || "onbekend"}`;
      if (res.status === 409) {
        return mislukt(
          "Er is net een nieuwe wijziging op de testomgeving gezet. Kijk op het feedbackbord welk ticket te testen is, en rond de testronde daarna opnieuw af.",
          409,
          `GitHub: ${githubFout}. Acceptatie veranderde tijdens het afronden; niets live gezet. Niets doen: na de volgende test opnieuw "Testronde afronden" (zelfde PR).`
        );
      }
      return mislukt(
        `Live zetten lukte niet (${githubFout}). Meld dit aan de beheerder.`,
        502,
        `GitHub: ${githubFout}. Niets live gezet. Bekijk PR #${pr.number}; NIET handmatig mergen als er nog te-testen tickets op acceptatie staan.`
      );
    }
    return json({ ok: true, melding: `Testronde afgerond: ${akkoord.length} wijziging(en) staan over een paar minuten live.` });
  } catch (e) {
    return mislukt(`Live zetten mislukt: ${e.message}. Meld dit aan de beheerder.`, 502, `Fout: ${e.message}`);
  }
}
