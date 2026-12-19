#!/usr/bin/env python3
"""Haalt de bijlagen van open feedbacktickets op voor Claude (workflow feedback-claude.yml).

Gebruik: bijlagen.py <tickets.json> <doelmap> <owner/repo>
- tickets.json: uitvoer van `gh issue list --label feedback --state open --json number,body`
- Per ticket komen de bestanden in <doelmap>/<nummer>/.
- Van .docx en .xlsx wordt ernaast een .txt gemaakt met de tekst, zodat Claude de inhoud kan lezen.
"""
import json, os, re, subprocess, sys, zipfile
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def docx_tekst(pad):
    with zipfile.ZipFile(pad) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    regels = []
    for p in root.iter(W + "p"):
        stijl = p.find(f"{W}pPr/{W}pStyle")
        tekst = "".join(
            (t.text or "") if t.tag == W + "t" else ("\t" if t.tag == W + "tab" else "\n")
            for t in p.iter() if t.tag in (W + "t", W + "tab", W + "br")
        )
        if stijl is not None and stijl.get(W + "val", "").lower().startswith(("heading", "kop")):
            tekst = "## " + tekst
        regels.append(tekst)
    return "\n".join(regels).strip() + "\n"


def kolomnummer(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for c in letters:
        n = n * 26 + ord(c) - 64
    return n - 1


def xlsx_tekst(pad):
    with zipfile.ZipFile(pad) as z:
        gedeeld = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(S + "si"):
                gedeeld.append("".join(t.text or "" for t in si.iter(S + "t")))
        boek = ET.fromstring(z.read("xl/workbook.xml"))
        namen = [s.get("name") for s in boek.iter(S + "sheet")]
        bladen = sorted((n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n)),
                        key=lambda n: int(re.search(r"(\d+)", n).group(1)))
        uit = []
        for i, blad in enumerate(bladen):
            uit.append(f"## Tabblad: {namen[i] if i < len(namen) else blad}")
            for rij in ET.fromstring(z.read(blad)).iter(S + "row"):
                cellen = {}
                for c in rij.iter(S + "c"):
                    v = c.find(S + "v")
                    if c.get("t") == "s" and v is not None:
                        waarde = gedeeld[int(v.text)]
                    elif c.get("t") == "inlineStr":
                        waarde = "".join(t.text or "" for t in c.iter(S + "t"))
                    else:
                        waarde = v.text if v is not None else ""
                    cellen[kolomnummer(c.get("r", "A1"))] = waarde
                if any(str(x).strip() for x in cellen.values()):
                    uit.append("\t".join(str(cellen.get(k, "")) for k in range(max(cellen) + 1)))
            uit.append("")
    return "\n".join(uit)


def main():
    tickets_json, doel, repo = sys.argv[1:4]
    tickets = json.load(open(tickets_json, encoding="utf-8"))
    for t in tickets:
        lijst = []
        # Bijlagen bij het ticket zelf en bij reacties (afkeuring "Klopt nog niet" of antwoord op een vraag).
        teksten = [(t.get("body") or "", r"<!-- feedback-meta (\{[\s\S]*?\}) -->", "bijlagen")]
        r = subprocess.run(["gh", "api", f"repos/{repo}/issues/{t['number']}/comments?per_page=100"], capture_output=True, text=True)
        try:
            reacties = json.loads(r.stdout) if r.returncode == 0 else []
        except ValueError:
            reacties = []
        teksten += [((c or {}).get("body") or "", r"<!-- feedback-bijlagen (\[[\s\S]*?\]) -->", None) for c in reacties]
        for tekst, patroon, sleutel in teksten:
            m = re.search(patroon, tekst)
            if not m:
                continue
            try:
                data = json.loads(m.group(1))
            except ValueError:
                continue
            lijst += (data.get(sleutel) or []) if sleutel else data
        for b in lijst:
            if not isinstance(b, dict):
                continue
            pad, naam = b.get("pad", ""), os.path.basename(b.get("naam", "bijlage"))
            if not re.match(r"^bijlagen/[\w.-]+$", pad):
                continue
            map_ = os.path.join(doel, str(t["number"]))
            os.makedirs(map_, exist_ok=True)
            bestand = os.path.join(map_, naam)
            with open(bestand, "wb") as f:
                r = subprocess.run(["gh", "api", f"repos/{repo}/contents/{pad}?ref=feedback-screenshots",
                                    "-H", "Accept: application/vnd.github.raw"], stdout=f)
            if r.returncode != 0:
                print(f"#{t['number']}: ophalen van {pad} mislukt")
                continue
            try:
                ext = naam.lower().rsplit(".", 1)[-1]
                if ext == "docx":
                    open(bestand + ".txt", "w", encoding="utf-8").write(docx_tekst(bestand))
                elif ext == "xlsx":
                    open(bestand + ".txt", "w", encoding="utf-8").write(xlsx_tekst(bestand))
            except Exception as e:  # tekst ophalen mislukt: Claude krijgt alleen het origineel
                print(f"#{t['number']}: tekst uit {naam} halen mislukt: {e}")
            print(f"#{t['number']}: {bestand}")


if __name__ == "__main__":
    main()
