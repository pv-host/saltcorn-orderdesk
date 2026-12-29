"use strict";
// Definition der Tabellen, Felder, Arbeitsbereiche und eindeutigen Indizes.
const schema = {
  debitor: "nummer debitor aktiv format referenz",
  kunde: "nummer stamm:debitor name anschrift email ustid ziel:i sperre alt",
  kontakt:
    "kunde:kunde name email telefon alt " +
    require("./debitor").personenfelder.join(" "),
  artikel: "nummer name einheit preis steuer alt aktiv version:i",
  historie:
    "artikel:artikel version:i zeit benutzer:i nummer name einheit preis steuer nk aktiv",
  beleg:
    "kunde:kunde art nummer datum leistung faellig status betreff anschrift hinweis quelle:beleg netto steuer brutto sperre stufe:i naechste version:i snapshot alt debitorstand rhythmus:i einheit starttag endtag folge:i serienstatus periode bis",
  position:
    "beleg:beleg sortierung:i typ unter:i druck pos text menge einheit preis rabatt steuer alt",
  zahlung: "beleg:beleg gutschrift:beleg datum betrag referenz alt",
  dokument: "beleg:beleg art stufe:i datum frist rest status pdf pfad",
  journal: "beleg:beleg benutzer:i zeit aktion details",
  profil:
    "name anschrift steuer bank kuerzel intervalle briefkopf testlauf resetstand",
  kreis: "kennung wert:i startwert:i",
  recht: "benutzer:users rolle",
  firmenrolle: "benutzer:users rolle alle von bis vertreten:users",
  altzuordnung: "kunde:kunde nummer kontaktid belegid grund",
};
schema.beleg +=
  " testlauf projekt bearbeiter anrede einleitung nksatz abschlussdatum abschlussperson revisionvon:beleg vermerk";
schema.profil +=
  " vorgaben ausgabe iban kontakt telefon gericht register sitz vertretung";
schema.dokument += " format";
schema.position +=
  " nk ursprung:i artikel:artikel artikelversion:i artikelnummer";
schema.artikel += " nk firmen gueltigab langtext";
schema.historie += " firmen gueltigab langtext";
schema.kunde += " rechnungsemail re_name re_strasse re_plz re_ort re_land";
schema.beleg +=
  " bestellnr facility nkinfo textvor textnach mahnfreigabe regelplan regelids turnuszahl:i turnusauftrag:beleg festtag";
schema.position +=
  " langtext langdruck optionwert turnusinfo nachtrag takt:i takteinheit abtag buendel:i";
for (const t of ["artikel", "beleg"]) schema[t] += " quellid:i dublettenid:i";
schema.kunde +=
  " strasse plz ort land kundenart aktiv vorname nachname anrede titel telefon mobil";
schema.kontakt +=
  " vorname nachname aktiv personennr personkey altnummer vorzug";
schema.profil +=
  " strasse plz ort land ustid email besteuerung aktiv papier papierid:i schriften";
for (const t of Object.keys(schema))
  if (!["profil", "debitor"].includes(t)) schema[t] += " mandant:profil";
const tabs = {
  Kunden: "Debitoren",
  Angebote: "Angebote",
  Auftraege: "Aufträge",
  Vorschlaege: "Rechnungsvorschläge",
  Rechnungen: "Rechnungen",
  Posten: "Offene Posten",
  Mahnen: "Mahnwesen",
  Artikel: "Artikel und Leistungen",
  Einstellungen: "Einrichtung",
};
const indexes = [
  "kunde(mandant,nummer)",
  "artikel(mandant,nummer,COALESCE(dublettenid,0))",
  "kreis(mandant,kennung)",
  "recht(mandant,benutzer)",
  "beleg(mandant,art,nummer,COALESCE(dublettenid,0))",
  "zahlung(beleg,referenz)",
  "dokument(beleg,art,stufe)",
];
module.exports = { schema, tabs, indexes };
