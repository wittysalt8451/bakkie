# Modular Planner

Persoonlijke module-library: zoeken op functie in plaats van op paneel.
Flow: functie → modules → chain → case.

## Gebruik

```bash
npm install
npm run dev
```

Lokaal (`npm run dev`) schrijft de app elke wijziging direct naar `data/*.json`. Committen = je data versiebeheren.

Online (GitHub Pages, deploy bij elke push naar `main`) is de site statisch: hij start met de data uit de repo van de laatste build, en wijzigingen blijven in de browser (localStorage). Breng ze terug naar de repo via **⋯ → Exporteren** en zet de inhoud in `data/`, of importeer de export lokaal.

## Schermen

- **Modules**: je modules als frontpanelen op een rack-plank, breedte op schaal van HP. Filter op functie (alle gekozen functies moeten kloppen), status en ontbrekende HP. Klik een paneel om het te bewerken; het voorbeeld tekent live mee. Paneelkleur is per merk automatisch of zelf te kiezen. De gekleurde streep onder de naam toont de functiegroepen.
- **Chains**: een reeks functies met patchkabels ertussen. Sleep modules uit het dock naar een stap, sleep stappen aan de greep om de volgorde te veranderen, sleep een module terug naar het dock om hem los te koppelen. Klik een stap om alleen passende modules te zien. Zijn de aansluitingen van twee modules ingevuld, dan kleurt de kabel naar signaaltype (audio, gate, CV) en waarschuwt hij als ze niet op elkaar aansluiten.
- **Cases**: de case als rack. Kies welke chains erin moeten; hun modules komen in "Nog te plaatsen". Sleep ze op een plek (overlap wordt geweigerd, er wordt naar de dichtstbijzijnde vrije plek gesnapt), schuif ze, of sleep ze terug. Losse modules zoals een voeding voeg je onderaan toe. Meters tonen HP en stroom tegen het budget; "2×" op een paneel = gedeeld door twee chains.
- **Functies**: de functie-tags in groepen. Sleep tussen groepen, klik om te hernoemen of samen te voegen.

Alles is ongedaan te maken met Ctrl/⌘+Z of de knop in de melding. Sneltoetsen: `1`–`4` tabs, `/` zoeken, `Esc` sluiten.

## Data

| bestand | inhoud |
|---|---|
| `data/modules.json` | modules (`hp: 0` = onbekend; `panel` = paneelkleur, optioneel) |
| `data/chains.json` | chains: rollen (functie-tags) met toegewezen module of leeg |
| `data/cases.json` | cases: HP per rij, rijen, stroombudget, gekozen chains, `layout` met plek per module |
| `data/tags.json` | functies in groepen |

Datamodel: `src/types.ts`. De voorbeeld-chain en -case zijn gewoon te verwijderen.

## Code

- `src/logic.ts`: filteren, kandidaten, signaalcheck, case-samenvatting, plaatsen (met tests in `logic.test.ts`)
- `src/ui/panel.ts`: tekent een module als eurorack-paneel
- `src/ui/drag.ts`: slepen met pointer events (muis, pen, touch met even vasthouden)
- `src/views/*`: de vier schermen

```bash
npm run check && npm test
```
