# Modular Planner

Persoonlijke module-library: zoeken op functie in plaats van op paneel.
Flow: functie → modules → chain → case.

## Gebruik

```bash
npm install
npm run dev
```

Lokaal (`npm run dev`) schrijft de app elke wijziging direct naar `data/*.json`. Committen = je data versiebeheren.

Online (GitHub Pages) is de site statisch: hij start met de data uit de repo op het moment van de build, en wijzigingen blijven in de browser (localStorage). Breng ze terug naar de repo via **Export** en vervang de bestanden in `data/`, of importeer de export lokaal (`npm run dev` → Import).

## Data

| bestand | inhoud |
|---|---|
| `data/modules.json` | modules (HP/stroom `0` = onbekend, getoond als `?`) |
| `data/chains.json` | chains: rollen (functie-tags) met toegewezen module of gat |
| `data/cases.json` | cases: HP, rijen, stroombudget, gekozen chains |
| `data/tags.json` | tag-vocabulaire in groepen |

Datamodel: `src/types.ts`. `scripts/seed.mjs` heeft de startdata gemaakt; niet opnieuw draaien, dat overschrijft `data/`.

## Schermen

- **Library**: modules toevoegen/bewerken, filteren op status, tags (EN) en ontbrekende specs.
- **Chains**: rollen toevoegen; per rol kandidaten op tag-match (eigen modules eerst, wishlist gemarkeerd). `line-in` matcht ook op de vlag "line/gitaar direct in". Lege rol = gat.
- **Cases**: chains kiezen → unieke modules, gedeelde modules, totaal HP en mA tegen budget, gaten met kandidaten.
- **Tags**: hernoemen (ook samenvoegen), groeperen, verwijderen.

Fysieke layout (fase 3b) is nog niet gebouwd.

## Checks

```bash
npm run check && npm test
```
