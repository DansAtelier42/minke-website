// Gegevens van de bouw op Cloudflare (voor de feedback-tool).
export default {
  branch: process.env.CF_PAGES_BRANCH || "lokaal",
  commit: (process.env.CF_PAGES_COMMIT_SHA || "").slice(0, 7),
};
