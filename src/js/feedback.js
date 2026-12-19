/* Feedback-tool Minke Elisa Brands
   Alleen actief op testadressen (*.pages.dev) en op je eigen computer, nooit op minkeelisabrands.nl. */
(function () {
  const host = location.hostname;
  const testomgeving = host.endsWith(".pages.dev") || host === "localhost" || host === "127.0.0.1";
  if (!testomgeving || location.pathname.startsWith("/feedback")) return;

  const script = document.currentScript;
  const versie = (script && script.dataset.branch) || "";
  const commit = (script && script.dataset.commit) || "";
  const opslag = {
    get: (k) => { try { return localStorage.getItem("mb-fb-" + k) || ""; } catch { return ""; } },
    set: (k, v) => { try { localStorage.setItem("mb-fb-" + k, v); } catch {} },
  };

  // Zet een tijdslimiet op een stap die kan blijven hangen (bijv. schermafbeelding op een telefoon).
  const metLimiet = (belofte, ms, wat) => Promise.race([
    belofte,
    new Promise((_, mis) => setTimeout(() => mis(new Error(wat + " duurde te lang.")), ms)),
  ]);
  // Concept van de opmerking blijft bewaard tot het versturen gelukt is.
  const conceptSleutel = "concept-" + location.pathname;

  const css = `
  #fb-root{all:initial;font:15px/1.45 "Open Sans",system-ui,sans-serif;color:#444444}
  #fb-root *{box-sizing:border-box;font:inherit}
  .fb-knop{position:fixed;right:18px;bottom:18px;z-index:2147483000;background:#8dc63f;color:#2b2b2b;border:0;border-radius:999px;padding:12px 18px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}
  body{padding-bottom:72px}
  .fb-knop:hover{background:#7bb02f}
  .fb-tip{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483001;background:#444444;color:#fff;padding:10px 16px;border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.3)}
  .fb-tip button{margin-left:10px;background:#fff;color:#444444;border:0;border-radius:6px;padding:4px 10px;cursor:pointer}
  .fb-kader{position:fixed;z-index:2147482999;pointer-events:none;border:3px solid #8dc63f;background:rgba(141,198,63,.14);border-radius:4px;transition:all .05s}
  .fb-paneel{position:fixed;right:18px;bottom:18px;z-index:2147483001;width:min(380px,calc(100vw - 36px));background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.3);padding:18px;max-height:calc(100vh - 36px);overflow:auto}
  .fb-paneel h3{margin:0 0 10px;font-weight:700;font-size:17px}
  .fb-paneel label{display:block;margin:10px 0 4px;font-weight:500;font-size:14px}
  .fb-paneel input[type=text],.fb-paneel input[type=password],.fb-paneel textarea{width:100%;border:1px solid #c9cdd2;border-radius:8px;padding:8px 10px;background:#fff;color:#444444}
  .fb-paneel textarea{min-height:110px;resize:vertical}
  .fb-onderdeel{background:#f3f4f5;border-radius:8px;padding:8px 10px;font-size:13px;color:#5d6570}
  .fb-vink{display:flex;gap:8px;align-items:center;margin-top:10px;font-size:14px}
  .fb-rij{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}
  .fb-rij button{border:0;border-radius:8px;padding:9px 14px;cursor:pointer;font-weight:500}
  .fb-primair{background:#8dc63f;color:#2b2b2b}.fb-primair:disabled{opacity:.6;cursor:wait}
  .fb-secundair{background:#e2e4e7;color:#444444}
  .fb-melding{margin-top:10px;font-size:14px}.fb-fout{color:#c0392b}
  .fb-melding.fb-fout{background:#fdecea;border:2px solid #c0392b;border-radius:8px;padding:10px 12px;font-weight:500}
  .fb-ok{background:#f1f8e6;border:2px solid #8dc63f;border-radius:8px;padding:12px;font-size:16px;font-weight:700;margin:6px 0 4px}
  .fb-blok{position:fixed;inset:0;z-index:2147483003;background:rgba(68,68,68,.45);display:flex;align-items:center;justify-content:center;cursor:wait}
  .fb-blok div{background:#fff;color:#444444;border-radius:10px;padding:14px 18px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.3)}
  .fb-blok span{display:inline-block;width:14px;height:14px;border:2px solid #8dc63f;border-right-color:transparent;border-radius:50%;margin-right:8px;vertical-align:-2px;animation:fb-draai .7s linear infinite}
  @keyframes fb-draai{to{transform:rotate(360deg)}}
  .fb-toast{position:fixed;right:18px;top:18px;z-index:2147483002;max-width:min(360px,calc(100vw - 36px));color:#fff;padding:12px 16px;border-radius:8px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.3)}
  .fb-toast-ok{background:#4f7a14}.fb-toast-fout{background:#c0392b}
  .fb-klein{font-size:13px;color:#5d6570;margin-top:8px}
  .fb-klein a{color:#0088d0}
  .fb-paneel input[type=file]{width:100%;font-size:13px;margin-top:2px}
  .fb-bestanden{font-size:13px;color:#5d6570;margin-top:4px}`;

  const root = document.createElement("div");
  root.id = "fb-root";
  const stijl = document.createElement("style");
  stijl.textContent = css;
  document.head.appendChild(stijl);
  document.body.appendChild(root);

  const knop = el("button", { className: "fb-knop", type: "button", textContent: "💬 Opmerking" });
  root.appendChild(knop);
  knop.addEventListener("click", startKiezen);

  let kader = null, tip = null, gekozen = null, kiezen = false;

  // Kader blijft bij het gekozen onderdeel, ook als de pagina scrolt of van grootte verandert.
  const volg = () => { if (gekozen && kader && kader.style.display !== "none") toonKader(gekozen); };
  addEventListener("scroll", volg, { passive: true });
  addEventListener("resize", volg);

  function el(tag, props = {}, kinderen = []) {
    const e = Object.assign(document.createElement(tag), props);
    kinderen.forEach((k) => e.appendChild(typeof k === "string" ? document.createTextNode(k) : k));
    return e;
  }

  function startKiezen() {
    knop.style.display = "none";
    kiezen = true;
    kader = el("div", { className: "fb-kader" });
    tip = el("div", { className: "fb-tip" }, ["Klik op het onderdeel waar je opmerking over gaat."]);
    const algemeen = el("button", { type: "button", textContent: "Hele pagina" });
    const stop = el("button", { type: "button", textContent: "Annuleren" });
    tip.append(algemeen, stop);
    root.append(kader, tip);
    algemeen.addEventListener("click", (e) => { e.stopPropagation(); stopKiezen(); openPaneel(null); });
    stop.addEventListener("click", (e) => { e.stopPropagation(); stopKiezen(); knop.style.display = ""; });
    document.addEventListener("mousemove", beweeg, true);
    document.addEventListener("click", klik, true);
    document.addEventListener("keydown", toets, true);
  }

  function stopKiezen() {
    kiezen = false;
    document.removeEventListener("mousemove", beweeg, true);
    document.removeEventListener("click", klik, true);
    document.removeEventListener("keydown", toets, true);
    if (tip) tip.remove();
    if (kader) kader.style.display = "none";
  }

  function toets(e) { if (e.key === "Escape") { stopKiezen(); knop.style.display = ""; } }

  function beweeg(e) {
    if (!kiezen || root.contains(e.target)) return;
    toonKader(e.target);
  }

  function toonKader(doel) {
    const r = doel.getBoundingClientRect();
    Object.assign(kader.style, { display: "block", left: r.left - 3 + "px", top: r.top - 3 + "px", width: r.width + 6 + "px", height: r.height + 6 + "px" });
  }

  function klik(e) {
    if (!kiezen || root.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    gekozen = e.target;
    stopKiezen();
    toonKader(gekozen);
    openPaneel(gekozen);
  }

  function selector(e) {
    const delen = [];
    while (e && e.nodeType === 1 && e !== document.body && delen.length < 6) {
      if (e.id) { delen.unshift("#" + e.id); break; }
      let deel = e.tagName.toLowerCase();
      const klasse = [...e.classList].filter((k) => !k.startsWith("fb-"))[0];
      if (klasse) deel += "." + klasse;
      const broers = e.parentElement ? [...e.parentElement.children].filter((b) => b.tagName === e.tagName) : [];
      if (broers.length > 1) deel += `:nth-of-type(${broers.indexOf(e) + 1})`;
      delen.unshift(deel);
      e = e.parentElement;
    }
    return delen.join(" > ");
  }

  function sectieVan(e) {
    let s = e;
    while (s && s !== document.body) {
      if (s.tagName === "SECTION" || s.tagName === "HEADER" || s.tagName === "FOOTER") break;
      s = s.parentElement;
    }
    const kop = s && s.querySelector && s.querySelector("h1,h2,h3");
    return kop ? kop.textContent.trim().slice(0, 120) : "";
  }

  const BIJLAGE_EXT = ["pdf", "docx", "xlsx", "txt", "md", "csv", "png", "jpg", "jpeg", "mov", "mp4"];
  const MAX_BIJLAGEN = 3, MAX_BYTES = 5 * 1024 * 1024;

  function leesBestand(f) {
    return new Promise((ok, mis) => {
      const r = new FileReader();
      r.onload = () => ok({ naam: f.name, data: r.result });
      r.onerror = () => mis(new Error(`Kon "${f.name}" niet lezen.`));
      r.readAsDataURL(f);
    });
  }

  function controleerBestanden(lijst) {
    if (lijst.length > MAX_BIJLAGEN) return `Maximaal ${MAX_BIJLAGEN} bijlagen.`;
    for (const f of lijst) {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      if (!BIJLAGE_EXT.includes(ext)) return `"${f.name}": dit bestandstype kan niet. Wel: ${BIJLAGE_EXT.join(", ")}.`;
      if (f.size > MAX_BYTES) return `"${f.name}" is groter dan 5 MB.`;
    }
    return "";
  }

  function openPaneel(doel) {
    const paneel = el("div", { className: "fb-paneel" });
    const onderdeelTekst = doel ? (doel.innerText || doel.alt || doel.getAttribute("aria-label") || doel.tagName.toLowerCase()).trim().replace(/\s+/g, " ").slice(0, 160) : "";
    const tekst = el("textarea", { placeholder: "Wat valt je op? Wat zou anders moeten?", value: opslag.get(conceptSleutel) });
    tekst.addEventListener("input", () => opslag.set(conceptSleutel, tekst.value));
    const naam = el("input", { type: "text", value: opslag.get("naam"), placeholder: "Je naam" });
    const code = el("input", { type: "password", value: opslag.get("code"), placeholder: "Toegangscode" });
    const foto = el("input", { type: "checkbox", checked: true });
    const bestanden = el("input", { type: "file", multiple: true, accept: BIJLAGE_EXT.map((x) => "." + x).concat(["video/quicktime", "video/mp4"]).join(",") });
    const bestandInfo = el("div", { className: "fb-bestanden", textContent: `Bijv. een document met nieuwe tekst. Max. ${MAX_BIJLAGEN} bestanden van 5 MB.` });
    bestanden.addEventListener("change", () => {
      const lijst = [...bestanden.files];
      const probleem = controleerBestanden(lijst);
      bestandInfo.className = "fb-bestanden" + (probleem ? " fb-fout" : "");
      bestandInfo.textContent = probleem || (lijst.length ? "📎 " + lijst.map((f) => f.name).join(", ") : `Bijv. een document met nieuwe tekst. Max. ${MAX_BIJLAGEN} bestanden van 5 MB.`);
    });
    const melding = el("div", { className: "fb-melding" });
    const verstuur = el("button", { type: "button", className: "fb-primair", textContent: "Versturen" });
    const annuleer = el("button", { type: "button", className: "fb-secundair", textContent: "Annuleren" });

    paneel.append(
      el("h3", { textContent: "Opmerking over deze pagina" }),
      el("div", { className: "fb-onderdeel", textContent: doel ? `Onderdeel: "${onderdeelTekst || "(afbeelding of vlak)"}"` : "Over de hele pagina" }),
      el("label", { textContent: "Je opmerking" }), tekst,
      el("label", { textContent: "Je naam" }), naam,
      ...(opslag.get("code") ? [] : [el("label", { textContent: "Toegangscode" }), code]),
      el("label", { textContent: "Bijlage (optioneel)" }), bestanden, bestandInfo,
      el("label", { className: "fb-vink" }, [foto, "Schermafbeelding meesturen"]),
      el("div", { className: "fb-rij" }, [annuleer, verstuur]),
      melding,
      el("div", { className: "fb-klein", innerHTML: 'Alle opmerkingen en hun status: <a href="/feedback/" target="_blank">feedbackbord</a>' })
    );
    root.appendChild(paneel);
    tekst.focus();

    function sluit() { paneel.remove(); if (kader) kader.style.display = "none"; gekozen = null; knop.style.display = ""; }
    annuleer.addEventListener("click", () => { opslag.set(conceptSleutel, ""); sluit(); });

    verstuur.addEventListener("click", async () => {
      melding.className = "fb-melding";
      if (tekst.value.trim().length < 3) { melding.className += " fb-fout"; melding.textContent = "Schrijf eerst je opmerking."; return; }
      if (!naam.value.trim()) { melding.className += " fb-fout"; melding.textContent = "Vul je naam in."; return; }
      const toegangscode = code.value.trim() || opslag.get("code");
      if (!toegangscode) { melding.className += " fb-fout"; melding.textContent = "Vul de toegangscode in."; return; }
      const gekozenBestanden = [...bestanden.files];
      const probleem = controleerBestanden(gekozenBestanden);
      if (probleem) { melding.className += " fb-fout"; melding.textContent = probleem; return; }
      let bijlagen = [];
      try {
        bijlagen = await Promise.all(gekozenBestanden.map(leesBestand));
      } catch (e) {
        melding.className += " fb-fout"; melding.textContent = e.message; return;
      }
      // De opmerking gaat eerst in de wachtrij van de browser en blijft daar tot de server het ticketnummer geeft.
      // Navigeert de tester meteen weg, dan verstuurt de volgende pagina hem alsnog (zie verstuurWachtrij).
      const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
      const item = {
        id, conceptSleutel, gemaakt: Date.now(),
        lichaam: {
          clientId: id, code: toegangscode, naam: naam.value.trim(), tekst: tekst.value.trim(),
          pagina: location.href, paginatitel: document.title,
          versie, commit,
          element: doel ? selector(doel) : "", elementtekst: onderdeelTekst, sectie: doel ? sectieVan(doel) : "",
          scherm: `${innerWidth}×${innerHeight}`, screenshot: null, bijlagen,
        },
      };
      {
        await wachtrij.zet(item);
        opslag.set(conceptSleutel, "");
        opslag.set("naam", item.lichaam.naam);
        // Paneel meteen weg: de tester kan direct door met de volgende opmerking.
        sluit();
        if (foto.checked) {
          // Scherm even blokkeren (grijze laag) tot de schermafbeelding klaar is: zo kan de tester niet wegklikken
          // en klopt de afbeelding met wat er stond. De laag zit in #fb-root en komt dus niet op de afbeelding.
          const blok = el("div", { className: "fb-blok" }, [el("div", {}, [el("span"), "Schermafbeelding maken…"])]);
          root.appendChild(blok);
          try { item.lichaam.screenshot = await metLimiet(maakScreenshot(doel), 8000, "De schermafbeelding"); }
          catch (e) { item.lichaam.screenshot = null; }
          finally { blok.remove(); }
          await wachtrij.zet(item);
        }
      }
      verstuurItem(item);
    });
  }

  function melding3s(tekst, goed) {
    const m = el("div", { className: "fb-toast " + (goed ? "fb-toast-ok" : "fb-toast-fout"), textContent: tekst });
    root.appendChild(m);
    setTimeout(() => m.remove(), 3000);
  }

  // Wachtrij in de browser (IndexedDB: ruimte genoeg voor schermafbeelding en bijlagen). Lukt IndexedDB niet,
  // dan in localStorage zonder schermafbeelding en bijlagen, zodat in elk geval de tekst niet verloren gaat.
  const wachtrij = (() => {
    let dbBelofte = null;
    const db = () => dbBelofte || (dbBelofte = new Promise((ok, mis) => {
      const r = indexedDB.open("minke-feedback", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("wachtrij", { keyPath: "id" });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mis(r.error);
    }));
    const stap = (modus, doe) => db().then((d) => new Promise((ok, mis) => {
      const t = d.transaction("wachtrij", modus);
      const verzoek = doe(t.objectStore("wachtrij"));
      t.oncomplete = () => ok(verzoek.result);
      t.onerror = () => mis(t.error);
    }));
    const reserve = "wachtrij-";
    return {
      async zet(item) {
        try { await stap("readwrite", (w) => w.put(item)); }
        catch {
          const klein = { ...item, lichaam: { ...item.lichaam, screenshot: null, bijlagen: [] } };
          opslag.set(reserve + item.id, JSON.stringify(klein));
        }
      },
      async weg(id) {
        opslag.set(reserve + id, "");
        try { localStorage.removeItem("mb-fb-" + reserve + id); } catch {}
        try { await stap("readwrite", (w) => w.delete(id)); } catch {}
      },
      async alle() {
        let lijst = [];
        try { lijst = await stap("readonly", (w) => w.getAll()); } catch {}
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith("mb-fb-" + reserve) && localStorage.getItem(k)) {
              const item = JSON.parse(localStorage.getItem(k));
              if (!lijst.some((x) => x.id === item.id)) lijst.push(item);
            }
          }
        } catch {}
        return lijst.sort((a, b) => a.gemaakt - b.gemaakt);
      },
    };
  })();

  // Geen waarschuwing bij wegnavigeren nodig: wat nog niet aankwam, verstuurt de volgende pagina vanuit de wachtrij.
  const bezigMet = new Set();

  async function verstuurItem(item) {
    if (bezigMet.has(item.id)) return;
    bezigMet.add(item.id);
    try {
      const stop = new AbortController();
      const klok = setTimeout(() => stop.abort(), 45000);
      let res;
      try {
        res = await fetch("/api/feedback", {
          method: "POST", signal: stop.signal,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(item.lichaam),
        });
      } finally { clearTimeout(klok); }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.nummer) {
        await wachtrij.weg(item.id);
        opslag.set("code", item.lichaam.code);
        melding3s(`✅ Ticket #${data.nummer} aangemaakt`, true);
        return;
      }
      if (res.status >= 400 && res.status < 500) {
        // Afgewezen (bijv. toegangscode): niet steeds opnieuw proberen; tekst terug in het opmerkingenveld van die pagina.
        await wachtrij.weg(item.id);
        if (res.status === 401) opslag.set("code", "");
        if (!opslag.get(item.conceptSleutel)) opslag.set(item.conceptSleutel, item.lichaam.tekst);
        const reden = (data.fout || `Fout ${res.status}`).replace(/\.?$/, ".");
        melding3s(`⚠️ Niet verstuurd: ${reden} Je tekst is bewaard; open Opmerking op die pagina om het opnieuw te proberen.`, false);
        return;
      }
      throw new Error(data.fout || `Fout ${res.status}`);
    } catch (e) {
      // Verbinding of server: blijft in de wachtrij en gaat mee met de volgende pagina die je opent.
      const reden = e.name === "AbortError" ? "Geen antwoord van de server." : e.message.replace(/\.?$/, ".");
      melding3s(`⚠️ Nog niet verstuurd: ${reden} Wordt automatisch opnieuw geprobeerd.`, false);
    } finally {
      bezigMet.delete(item.id);
    }
  }

  // Bij het openen van elke pagina (en als de verbinding terugkomt): wat nog in de wachtrij staat alsnog versturen.
  async function verstuurWachtrij() {
    for (const item of await wachtrij.alle()) await verstuurItem(item);
  }
  verstuurWachtrij();
  addEventListener("online", verstuurWachtrij);

  function laadHtml2canvas() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    return new Promise((ok, mis) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
      s.onload = () => ok(window.html2canvas);
      s.onerror = mis;
      document.head.appendChild(s);
    });
  }

  async function maakScreenshot(doel) {
    const h2c = await laadHtml2canvas();
    const schaal = Math.min(1, 1400 / innerWidth);
    const canvas = await h2c(document.documentElement, {
      x: scrollX, y: scrollY, width: innerWidth, height: innerHeight,
      windowWidth: innerWidth, windowHeight: innerHeight,
      scale: schaal, useCORS: true, logging: false,
      ignoreElements: (e) => e.id === "fb-root",
    });
    if (doel) {
      const r = doel.getBoundingClientRect();
      const ctx = canvas.getContext("2d");
      ctx.strokeStyle = "#e0245e";
      ctx.lineWidth = 4;
      ctx.strokeRect((r.left - 4) * schaal, (r.top - 4) * schaal, (r.width + 8) * schaal, (r.height + 8) * schaal);
    }
    return canvas.toDataURL("image/jpeg", 0.75);
  }
})();
