// GET /api/bijlage?pad=bijlagen/...&naam=... — downloadt een bijlage van een feedbackticket uit de privé-repo.
import { SCREENSHOT_BRANCH, fout, codeKlopt, nietIngesteld, gh } from "../../lib/feedback.js";

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  mov: "video/quicktime",
  mp4: "video/mp4",
};

export async function onRequestGet({ request, env }) {
  const mis = nietIngesteld(env);
  if (mis) return mis;
  if (!codeKlopt(env, request.headers.get("x-feedback-code"))) return fout("De toegangscode klopt niet.", 401);
  const pad = new URL(request.url).searchParams.get("pad") || "";
  const m = /^bijlagen\/[\w.-]+\.(\w+)$/.exec(pad);
  if (!m || !TYPES[m[1].toLowerCase()]) return fout("Ongeldig pad.");
  // Bestanden groter dan 1 MB geeft de contents-API alleen in "raw"-vorm terug; die vragen we hier altijd.
  const res = await gh(env, `/contents/${pad}?ref=${SCREENSHOT_BRANCH}`, { accept: "application/vnd.github.raw+json" });
  if (!res.ok) return fout("Bijlage niet gevonden.", 404);
  return new Response(res.body, {
    headers: { "content-type": TYPES[m[1].toLowerCase()], "cache-control": "private, max-age=86400" },
  });
}
