# Instructies voor Claude

Lees eerst `AGENTS.md` (werkwijze en huisstijl) en `LEESMIJ.md` (waar alle inhoud staat). Die gelden ook voor jou.

## Feedback van testers (acceptatietest)

Testers plaatsen opmerkingen via de knop op het testadres (acceptatie.minkeelisabrands.pages.dev). Die worden GitHub-issues met label `feedback`
in DansAtelier42/minke-website. Normaal verwerkt `.github/workflows/feedback-claude.yml` ze automatisch. Doe je het met de hand ("verwerk de nieuwe feedback"):

- Werk uitsluitend op branch `acceptatie` (eerst `git merge origin/main`). Geen aparte branches of pull requests per ticket. Nooit rechtstreeks op `main`.
- Te verwerken: open tickets zonder label `te-testen` en zonder `akkoord`, plus tickets met `afgekeurd`
  (`gh issue list --label feedback --state open --json number,title,labels`). Laagste nummer eerst.
- Per ticket:
  - Lees ticket en reacties (`gh issue view <nr> --comments`). "🔁 Opnieuw" is een afkeuring met toelichting; "💬 Antwoord" is het antwoord van de tester op jouw vraag.
  - Bekijk de schermafbeelding (branch `feedback-screenshots`, het onderdeel heeft een rood kader). Bijlagen staan in `/tmp/bijlagen/<nr>/`; neem teksten daaruit letterlijk over.
  - Pas alleen aan wat nodig is. Teksten staan in de JSON-bestanden in `src/_data/`. Verzin geen teksten, data, prijzen of namen.
  - `npm run build` moet slagen. Commit "Feedback #<nr>: <korte omschrijving>", `git push origin acceptatie`.
  - Label `te-testen` erbij en `afgekeurd` eraf, en een korte reactie (1 tot 3 zinnen) in gewoon Nederlands.
- Onduidelijk of ontbrekende informatie? Niets wijzigen, stel je vraag als reactie op het ticket en zet `te-testen` NIET.
- Live zetten gebeurt niet door jou, maar via "Testronde afronden" op het feedbackbord (`/feedback/`): dat voegt `acceptatie` samen in `main`.
