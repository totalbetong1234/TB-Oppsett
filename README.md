# TB Oppsett – Trimble Connect prosjekt-extension

Standard egenskapssett for Total Betong-prosjekter. Målet er at alle prosjekter får det samme biblioteket «Totalbetong», slik at TB Planlegging og TB Dashbord virker likt på tvers av prosjektene.

## Standardsettet «Totalbetong»
| Felt | Type |
|---|---|
| Støpe dato | dato |
| PK-Kode | tekst |
| Avregning | dato (avregningsdato, måned leses av datoen) |
| Planlagt start | dato |
| Planlagt slutt | dato |

## Installasjon (krever prosjektadministrator)
Gå til **Innstillinger** → **Apps & Capabilities** → **+ Add Custom**, og lim inn
`https://totalbetong1234.github.io/TB-Oppsett/manifest.json`

## Bruk
- **Trinn 1 (v0.1):**
  1. Åpne «TB Oppsett» i prosjektmenyen.
  2. Trykk **Finn bibliotekene i prosjektet**, og deretter **Les** på et bibliotek. Du kan også lime inn ID eller lenke.
  3. Trykk **Kopier resultat** eller **Last ned som fil**, og send det til Krister / Claude.

  Dette trinnet bare leser. Ingenting endres, og tilgangsnøkkelen vises aldri.
- **Testfase (v0.2, bare Jåtunparken):** «Opprett temp-TB Planlegging» lager et sett med **Planlagt start** og **Planlagt slutt**.
  - Oppsettet kopieres fra et bibliotek som allerede virker i prosjektet: samme kobling, og samme datoskjema som Støpe dato.
  - Du ser hva som sendes og må bekrefte.
  - Settet huskes i nettleseren, så TB Planlegging finner det selv om det er tomt.
- **Senere:** standardsettet «Totalbetong» rulles ut når testen er godkjent.

## Versjoner
- v0.1.0 – leser eksisterende bibliotek og viser en forhåndsvisning av standardsettet.
- v0.2.0 – oppretter «temp-TB Planlegging» (testfase), med bekreftelse.
- v0.3.0 – opprettingen er slått av, så det lages ingen nye sett i Jåtunparken. Forslaget til standard er nå to sett: **TB-Status** (Støpe dato, Planlagt utførelse) og **TB-Produksjon** (Produksjonskode PK 01–PK 10). Det vises bare som forhåndsvisning.
