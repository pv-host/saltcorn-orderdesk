"use strict";
const tabellen = {
  debitor: "debitor",
  kunde: "debitor_firma",
  kontakt: "ansprechpartner",
  artikel: "artikel",
  historie: "artikel_historie",
  beleg: "beleg",
  position: "beleg_position",
  zahlung: "zahlung",
  dokument: "beleg_dokument",
  journal: "beleg_protokoll",
  profil: "firma",
  kreis: "nummernkreis",
  recht: "berechtigung",
  firmenrolle: "firmenrolle",
  altzuordnung: "import_zuordnung",
};
const ansichten = {
  Kunden: "orderdesk_debitor_liste",
  Angebote: "orderdesk_angebot_liste",
  Auftraege: "orderdesk_auftrag_liste",
  Vorschlaege: "orderdesk_rechnung_vorschlag_liste",
  Rechnungen: "orderdesk_rechnung_liste",
  Posten: "orderdesk_offene_posten",
  Mahnen: "orderdesk_mahnwesen",
  Artikel: "orderdesk_artikel_liste",
  Einstellungen: "orderdesk_einrichtung",
};
function tabelle(k) {
  if (!Object.hasOwn(tabellen, k)) throw Error("Unbekannte Tabelle");
  return "orderdesk_" + tabellen[k];
}
function pfad(s) {
  return s.replace(/^[^?]+/, (k) => {
    if (!Object.hasOwn(ansichten, k)) throw Error("Unbekannter Bereich: " + k);
    return "/view/" + ansichten[k];
  });
}
module.exports = { tabellen, ansichten, tabelle, pfad };
