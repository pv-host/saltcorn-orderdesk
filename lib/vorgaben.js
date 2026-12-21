"use strict";
const { check } = require("./hilfen");
const arten = {
  Angebot: "AN",
  Auftrag: "AU",
  Rechnung: "RE",
  Gutschrift: "GS",
  Storno: "ST",
  Mahnung: "MA",
};
function lesen(p, art) {
  const v = JSON.parse(p.vorgaben || "{}")[art] || {};
  return {
    praefix: "OD-" + arten[art] + "-{JJJJ}-",
    stellen: 5,
    vor: "",
    nach: "",
    ...v,
  };
}
const kreis = (art, jahr) => arten[art] + "-" + jahr;
const nummer = (v, jahr, n) =>
  v.praefix.replaceAll("{JJJJ}", jahr).replaceAll("{JJ}", jahr.slice(-2)) +
  String(n).padStart(v.stellen, "0");
async function frei(db, art, n) {
  check(
    !(await db.one(
      "SELECT id FROM orderdesk_beleg WHERE nummer=$1 AND art=$2 LIMIT 1",
      n,
      art,
    )),
    "Nummer " +
      n +
      " schon vergeben. In Einrichtung → Nummernkreise die nächste freie Nummer wählen.",
  );
}
async function speichern(db, p, f) {
  const art = f.art;
  check(Object.hasOwn(arten, art), "Belegart prüfen");
  const daten = JSON.parse(p.vorgaben || "{}");
  const v = lesen(p, art);
  if (f.aktion === "texte") {
    for (const k of ["vor", "nach"]) {
      v[k] = String(f[k] || "").trim();
      check(v[k].length <= 5000, "Maximal 5.000 Zeichen pro Text");
    }
  } else {
    check(art !== "Mahnung" && /^20\d\d$/.test(f.jahr), "Belegjahr prüfen");
    const jahr = String(f.jahr),
      n = Number(f.naechste);
    v.praefix = String(f.praefix || "").trim();
    v.stellen = Number(f.stellen);
    check(
      v.praefix.length <= 24 &&
        /^(?:[A-Za-z0-9._-]|\{JJJJ\}|\{JJ\})*$/.test(v.praefix),
      "Präfix: Buchstaben, Ziffern, Punkt, Bindestrich, Unterstrich, {JJJJ} oder {JJ}",
    );
    check(
      Number.isInteger(v.stellen) &&
        v.stellen >= 1 &&
        v.stellen <= 10 &&
        Number.isInteger(n) &&
        n > 0 &&
        n <= 2147483647,
      "Stellenzahl oder nächste Nummer prüfen",
    );
    const name = kreis(art, jahr);
    await frei(db, art, nummer(v, jahr, n));
    const stand = await db.write(
      "INSERT INTO orderdesk_nummernkreis(kennung,wert,mandant,startwert) VALUES ($1,$2,$3,$2) ON CONFLICT(mandant,kennung) DO UPDATE SET wert=EXCLUDED.wert,startwert=EXCLUDED.wert WHERE orderdesk_nummernkreis.wert<=EXCLUDED.wert RETURNING wert",
      name,
      n - 1,
      db.mandant,
    );
    check(
      stand,
      "Nummernstand darf nicht zurückgesetzt werden. Ansicht neu laden und nächste freie Nummer wählen.",
    );
  }
  daten[art] = v;
  await db.save("profil", { vorgaben: JSON.stringify(daten) }, p.id);
  return (
    art +
    (f.aktion === "texte" ? "" : ": " + nummer(v, String(f.jahr), f.naechste))
  );
}
async function vergeben(db, p, art, datum) {
  const jahr = datum.slice(0, 4);
  const stand = await db.write(
    "INSERT INTO orderdesk_nummernkreis(kennung,wert,mandant) VALUES($1,1,$2) ON CONFLICT(mandant,kennung) DO UPDATE SET wert=orderdesk_nummernkreis.wert+1 RETURNING wert",
    kreis(art, jahr),
    db.mandant,
  );
  const n = nummer(lesen(p, art), jahr, stand.wert);
  await frei(db, art, n);
  return n;
}
async function sperre(db, b) {
  if (!b.revisionvon || b.art !== "Rechnung") return;
  const o = await db.one(
    require("./daten").query + "WHERE b.id=$1",
    b.revisionvon,
  );
  check(
    o && o.kunde === b.kunde && o.art === "Rechnung",
    "Ursprungsbeleg prüfen",
  );
  if (o.status === "Storniert") return;
  const grund = o.quellid
    ? "Importrechnung: In orderDesk ist dafür kein Storno möglich. Die Buchhaltung muss die Korrektur im Ursprungssystem prüfen. Diesen Ersatzentwurf nicht als zweite Rechnung buchen. Bei einer Preisminderung stattdessen die Gutschrift am Original prüfen."
    : o.mitgs || Number(o.rest) !== Number(o.brutto)
      ? "Es sind Zahlungen oder Gutschriften verrechnet. Im Original die Zahlungseingänge prüfen. Die Buchhaltung darf nur eine falsch zugeordnete Zahlung per Gegenbuchung korrigieren. Bei einer Preisminderung stattdessen am Original eine Gutschrift bis zum offenen Betrag erstellen."
      : "Die Buchhaltung muss zuerst das Original stornieren: Ursprungsrechnung öffnen, „Stornieren“ wählen, Begründung eingeben und „Gegenbeleg erstellen“ bestätigen. Danach diesen Entwurf neu laden, prüfen und festschreiben.";
  return {
    id: o.id,
    text: "Die Rechnung " + o.nummer + " ist nicht storniert. " + grund,
  };
}
module.exports = { arten, lesen, kreis, nummer, speichern, vergeben, sperre };
