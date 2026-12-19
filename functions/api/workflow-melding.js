// POST /api/workflow-melding — een GitHub-workflow van deze repository meldt een probleem aan de beheerder (ntfy).
// Geen gedeeld geheim: de workflow stuurt zijn GitHub-OIDC-token mee (Authorization: Bearer), dat hier wordt gecontroleerd
// (handtekening van GitHub, uitgever, doelgroep "minkeelisabrands", repository, geldigheid).
import { json, fout, meldToon, repo } from "../../lib/feedback.js";

const UITGEVER = "https://token.actions.githubusercontent.com";
const DOELGROEP = "minkeelisabrands";

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const leesDeel = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function controleerOidc(token, env) {
  const delen = String(token || "").split(".");
  if (delen.length !== 3) throw new Error("geen geldig token");
  const kop = leesDeel(delen[0]);
  const claims = leesDeel(delen[1]);
  if (kop.alg !== "RS256") throw new Error("onbekend algoritme");
  const sleutels = await (await fetch(`${UITGEVER}/.well-known/jwks`)).json();
  const jwk = (sleutels.keys || []).find((k) => k.kid === kop.kid);
  if (!jwk) throw new Error("onbekende sleutel");
  const sleutel = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const klopt = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", sleutel, b64url(delen[2]), new TextEncoder().encode(`${delen[0]}.${delen[1]}`));
  if (!klopt) throw new Error("handtekening klopt niet");
  const nu = Date.now() / 1000;
  if (claims.iss !== UITGEVER) throw new Error("verkeerde uitgever");
  if (claims.aud !== DOELGROEP) throw new Error("verkeerde doelgroep");
  if (claims.repository !== repo(env)) throw new Error("verkeerde repository");
  if (!(claims.exp > nu) || claims.nbf > nu + 60) throw new Error("token verlopen");
  return claims;
}

export async function onRequestPost({ request, env }) {
  let claims;
  try {
    claims = await controleerOidc((request.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""), env);
  } catch (e) {
    return fout(`Niet toegestaan: ${e.message}`, 401);
  }
  let d = {};
  try { d = await request.json(); } catch {}
  const kort = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
  const run = `https://github.com/${claims.repository}/actions/runs/${claims.run_id}`;
  const melding = await meldToon(env, {
    titel: kort(d.titel, 80) || "Website: workflow mislukt",
    tekst: `${kort(d.tekst, 600) || "Een workflow is mislukt."}\nWorkflow: ${kort(claims.workflow, 80)} (run ${claims.run_id}).`,
    link: run,
  });
  return json({ ok: melding.verstuurd, melding });
}
