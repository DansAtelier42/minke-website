// GET /api/vangnet — aangeroepen door een geplande GitHub-workflow (elk uur).
// Staat er een open pull request "Live zetten testronde" langer dan 15 minuten, dan krijgt de beheerder een melding.
// POST met toegangscode en {"test": true} stuurt een proefmelding (om de instellingen te controleren).
import { json, fout, codeKlopt, nietIngesteld, ghJson, meldToon } from "../../lib/feedback.js";

const bord = (request) => new URL("/feedback/", request.url).href;

export async function onRequestGet({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  try {
    const grens = Date.now() - 15 * 60 * 1000;
    const blijven = (await ghJson(env, "/pulls?state=open&base=main&per_page=50"))
      .filter((p) => p.title.startsWith("Live zetten testronde") && Date.parse(p.created_at) < grens);
    const ingesteld = { push: !!env.NTFY_TOPIC, mail: !!env.NTFY_EMAIL };
    if (!blijven.length) return json({ ok: true, hangend: [], melding_ingesteld: ingesteld });
    const melding = await meldToon(env, {
      titel: "Website: live zetten blijft hangen",
      tekst: `Open sinds meer dan 15 minuten: ${blijven.map((p) => `PR #${p.number} (${p.title})`).join(", ")}. Niets live gezet. Kijk op het feedbackbord of alles akkoord is en laat de testronde opnieuw afronden; niet handmatig mergen als er nog te-testen tickets zijn.`,
      link: bord(request),
    });
    return json({ ok: true, hangend: blijven.map((p) => p.number), melding });
  } catch (e) {
    return fout(`Vangnet mislukt: ${e.message}`, 502);
  }
}

export async function onRequestPost({ request, env }) {
  let d;
  try { d = await request.json(); } catch { return fout("Ongeldig verzoek."); }
  if (!codeKlopt(env, d.code)) return fout("De toegangscode klopt niet.", 401);
  if (!d.test) return fout("Alleen een proefmelding kan via POST.");
  const melding = await meldToon(env, {
    titel: "Website: proefmelding",
    tekst: "Dit is een test van de melding bij een mislukte testronde. Je hoeft niets te doen.",
    link: bord(request),
  });
  return json({ ok: melding.verstuurd, melding });
}
