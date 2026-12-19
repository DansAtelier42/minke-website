// Eleventy-instellingen. Inhoud staat in src/_data (zie LEESMIJ.md).
import fs from "node:fs";
import path from "node:path";

export default function (eleventyConfig) {
  // Sitemap na het bouwen, uit alle gebouwde pagina's (zonder feedbackbord en 404).
  eleventyConfig.on("eleventy.after", async ({ dir }) => {
    const uit = dir.output;
    const basis = "https://www.minkeelisabrands.nl";
    const vandaag = new Date().toISOString().slice(0, 10);
    const urls = [];
    const loop = (map) => {
      for (const naam of fs.readdirSync(map)) {
        const vol = path.join(map, naam);
        if (fs.statSync(vol).isDirectory()) loop(vol);
        else if (naam === "index.html") {
          const rel = "/" + path.relative(uit, map).split(path.sep).join("/");
          const url = rel === "/" ? "/" : rel + "/";
          if (url.startsWith("/feedback")) continue;
          urls.push(url);
        }
      }
    };
    loop(uit);
    urls.sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b)));
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map((u) => `  <url><loc>${basis}${u}</loc><lastmod>${vandaag}</lastmod></url>`).join("\n") + "\n</urlset>\n";
    fs.writeFileSync(path.join(uit, "sitemap.xml"), xml);
  });

  eleventyConfig.addPassthroughCopy({
    "src/img": "img", "src/css": "css", "src/js": "js", "src/downloads": "downloads",
    "src/_headers": "_headers", "src/_redirects": "_redirects", "src/robots.txt": "robots.txt",
  });
  // favicon.ico staat bij de andere afbeeldingen; ook op de vaste plek /favicon.ico zetten.
  eleventyConfig.addPassthroughCopy({ "src/img/favicon.ico": "favicon.ico" });

  eleventyConfig.addFilter("gesorteerd", (lijst) => [...(lijst || [])].sort((a, b) => (a.volgorde ?? 999) - (b.volgorde ?? 999)));
  eleventyConfig.addFilter("vanGroep", (lijst, groep) => (lijst || []).filter((x) => !groep || x.groep === groep));
  eleventyConfig.addFilter("jaar", () => new Date().getFullYear());
  // Een foto mag een tekst ("/img/a.jpg") of een object ({ src, alt }) zijn.
  eleventyConfig.addFilter("fotoSrc", (f) => (f && typeof f === "object" ? f.src : f) || "");
  eleventyConfig.addFilter("fotoAlt", (f) => (f && typeof f === "object" ? f.alt : "") || "");
  // Fotolijst zonder de hoofdfoto (die staat al bovenaan).
  eleventyConfig.addFilter("zonderFoto", (lijst, hoofd) => {
    const h = hoofd && typeof hoofd === "object" ? hoofd.src : hoofd;
    return (lijst || []).filter((f) => (f && typeof f === "object" ? f.src : f) !== h);
  });
  // Vimeo- of YouTube-adres omzetten naar een insluitadres.
  eleventyConfig.addFilter("insluiten", (url) => {
    const u = String(url || "");
    let m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return `https://player.vimeo.com/video/${m[1]}?dnt=1`;
    m = u.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
    if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
    return u;
  });

  return { dir: { input: "src", output: "_site" }, templateFormats: ["njk", "md"] };
}
