// GET /api/screenshot?pad=screenshots/... — toont een schermafbeelding uit de privé-repo.
import { SCREENSHOT_BRANCH, fout, codeKlopt, nietIngesteld, gh } from "../../lib/feedback.js";

export async function onRequestGet({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  if (!codeKlopt(env, request.headers.get("x-feedback-code"))) return fout("De toegangscode klopt niet.", 401);
  const pad = new URL(request.url).searchParams.get("pad") || "";
  if (!/^screenshots\/[\w.-]+\.(?:png|jpg)$/.test(pad)) return fout("Ongeldig pad.");
  const res = await gh(env, `/contents/${pad}?ref=${SCREENSHOT_BRANCH}`, { accept: "application/vnd.github.raw+json" });
  if (!res.ok) return fout("Schermafbeelding niet gevonden.", 404);
  return new Response(res.body, {
    headers: { "content-type": pad.endsWith(".png") ? "image/png" : "image/jpeg", "cache-control": "private, max-age=86400" },
  });
}
