/**
 * Preisaktionen, die nur in Stockcheck gelten (SelectLine bleibt unverändert).
 *
 * von/bis: Kalendertage (deutsche Zeit), jeweils einschließlich.
 * artikel: feste Aktionspreise je Artikel (Streichpreis + Aktionspreis, brutto).
 * rabatte: Prozent-Nachlass auf den Kassenpreis aus SelectLine für alle Artikel, die passen:
 *          hersteller  = Herstellerlieferant (Lieferantennummer), z. B. '71610' BMS Burger (All'Grill)
 *          gruppen     = nur diese SelectLine-Artikelgruppen (leer = alle)
 *          ohneGruppen = diese Artikelgruppen ausnehmen, z. B. '401' Grills
 *          ausnahmen   = diese Artikelnummern nie reduzieren
 *          zusaetzlich = diese Artikelnummern des Herstellers auch außerhalb der Gruppen reduzieren
 *          Ein Artikel passt nur, wenn der Hersteller passt UND (Gruppe passt ODER er unter „zusaetzlich“ steht).
 * Feste Artikelpreise gehen immer vor.
 */
module.exports = [
  {
    id: 'megasale-2026',
    name: 'XXL MEGASALE',
    von: '2026-12-16',
    bis: '2026-12-20',
    artikel: require('./megasale-2026-grills'),
    rabatte: [
      // Nur Grillzubehör (Artikelgruppe 402) dieser beiden Lieferanten – keine anderen Lieferanten, keine Grills.
      // 72142 The Old Com B.V. (Camp Chef); der Crossray-Grill TCS4EU50 steht dort auch unter 402 und ist ausgenommen.
      { name: 'Camp Chef Grillzubehör', prozent: 20, gruppen: ['402'], hersteller: ['72142'], ausnahmen: ['TCS4EU50'] },
      // 71610 BMS Burger (All'Grill). Kein Zubehör: Paella-Grill-Sets und Gasringbrenner (wie die Hockerkocher).
      // Zusätzlich Zubehör, das in SelectLine unter „Haushalt“ steht: Grillbürste, Grillkorb, Plancha-Grillplatte,
      // Räucher-Set, Kartoffel-Halter, Hähnchenhalter, Schaschlik-Set.
      {
        name: "All'Grill Grillzubehör", prozent: 20, gruppen: ['402'], hersteller: ['71610'],
        ausnahmen: ['100201', '100301', '240100101', '1502', '1503', '250001505', '250015011'],
        zusaetzlich: ['9823', '9861', '11038', '2020-41', '9812', '9824', '88003'],
      },
    ],
  },
];
