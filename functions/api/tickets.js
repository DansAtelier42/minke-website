// GET /api/tickets — alle feedbacktickets met status, voor het feedbackbord.
import { LABEL, TEST_BRANCH, ARCHIEF_LABEL, json, fout, codeKlopt, nietIngesteld, ghJson, branchSlug, metaUitBody, pagesDomein, statusVan } from "../../lib/feedback.js";

export async function onRequestGet({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  if (!codeKlopt(env, request.headers.get("x-feedback-code"))) return fout("De toegangscode klopt niet.", 401);

  try {
    const issues = await ghJson(env, `/issues?labels=${LABEL}&state=all&per_page=100&sort=created&direction=desc`);
    const testadres = `https://${branchSlug(TEST_BRANCH)}.${pagesDomein(env, request)}`;

    // Reacties in één keer voor de hele repo ophalen (per ticket apart liep tegen de
    // Cloudflare-grens van 50 aanvragen per oproep aan).
    const nodig = issues.filter((i) => !i.pull_request && i.comments > 0 && !["afgerond", "gearchiveerd"].includes(statusVan(i)));
    const reactiesPer = new Map();
    if (nodig.length) {
      const vanaf = nodig.map((i) => i.created_at).sort()[0];
      for (let pagina = 1; pagina <= 30; pagina++) {
        const deel = await ghJson(env, `/issues/comments?since=${encodeURIComponent(vanaf)}&sort=created&direction=asc&per_page=100&page=${pagina}`);
        for (const r of deel) {
          const nr = Number(String(r.issue_url || "").split("/").pop());
          if (!reactiesPer.has(nr)) reactiesPer.set(nr, []);
          reactiesPer.get(nr).push(r);
        }
        if (deel.length < 100) break;
      }
      for (const lijst of reactiesPer.values()) lijst.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id - b.id));
    }

    const tickets = await Promise.all(
      issues.filter((i) => !i.pull_request).map(async (i) => {
        const meta = metaUitBody(i.body);
        const status = statusVan(i);
        const tekstMatch = /\n> ([\s\S]*?)\n\n\|/.exec(i.body || "");
        const opmerking = tekstMatch ? tekstMatch[1].replace(/\n> ?/g, "\n") : i.title.replace(/^Feedback: /, "");

        let bericht = null;
        let wachtOpAntwoord = false;
        if (status !== "afgerond" && status !== "gearchiveerd" && i.comments > 0) {
          const reacties = reactiesPer.get(i.number) || [];
          const vanBot = reacties.filter((r) => r.user && r.user.type === "Bot");
          const laatste = vanBot[vanBot.length - 1];
          if (laatste) bericht = { tekst: laatste.body.slice(0, 1500), datum: laatste.created_at };
          // Claude heeft een vraag gesteld en er is nog geen reactie van een tester na gekomen.
          const allerlaatste = reacties[reacties.length - 1];
          wachtOpAntwoord = status === "bezig" && !!laatste && allerlaatste === laatste;
        }
        let pad = "/";
        try { if (meta.pagina) pad = new URL(meta.pagina).pathname; } catch {}

        return {
          nummer: i.number,
          url: i.html_url,
          opmerking,
          naam: meta.naam || (i.user && i.user.login),
          pagina: meta.pagina || null,
          paginatitel: meta.paginatitel || null,
          onderdeel: meta.elementtekst || null,
          screenshot: meta.screenshot || null,
          bijlagen: Array.isArray(meta.bijlagen) ? meta.bijlagen : [],
          aangemaakt: i.created_at,
          status,
          afgekeurd: i.labels.some((l) => l.name === "afgekeurd"),
          handmatigGearchiveerd: i.labels.some((l) => l.name === ARCHIEF_LABEL),
          voorbeeld: status === "testen" || status === "akkoord" ? testadres + pad : null,
          bericht,
          wachtOpAntwoord,
        };
      })
    );
    const productie = env.PRODUCTIE_URL || `https://${pagesDomein(env, request)}`;
    return json({ tickets, testadres, productie });
  } catch (e) {
    return fout(`Ophalen mislukt: ${e.message}`, 502);
  }
}
