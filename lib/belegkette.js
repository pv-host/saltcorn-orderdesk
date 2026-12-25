"use strict";
const { Decimal, check, dec, calc, typ } = require("./hilfen");
function importPositionen(b, lines) {
  const items = lines.filter(
    (x) =>
      ["Überschrift", "Text", "Optional"].includes(typ(x)) ||
      (!typ(x) && !new Decimal(x.menge || 0).isZero()),
  );
  check(
    b.nksatz != null && items.length,
    "Importkorrektur und abrechenbare Positionen prüfen",
  );
  const t = calc(items, 1, b.nksatz);
  check(
    new Decimal(t.netto).eq(b.netto) &&
      new Decimal(t.brutto).eq(b.brutto) &&
      +t.brutto > 0,
    "Abweichende Importbeträge: Positionen, Zuschläge und Steuern prüfen",
  );
  return items;
}
async function rest(db, b) {
  const original = await db.rows(
    "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
    b.id,
  );
  const erledigt = await db.rows(
    "SELECT a.ursprung,a.menge,a.typ FROM orderdesk_beleg_position a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE b.quelle=$1 AND b.art='Rechnung' AND b.status='Fest' AND b.periode IS NULL",
    b.id,
  );
  const map = new Map(
    (b.quellid ? importPositionen(b, original) : original).map((x) => [
      x.id,
      typ(x) && !["NK", "Optional"].includes(typ(x))
        ? {
            id: x.id,
            sortierung: x.sortierung,
            pos: x.pos,
            text: x.text,
            typ: typ(x),
            unter: x.unter,
            druck: x.druck,
            nk: "nein",
            frei: new Decimal(0),
          }
        : { ...x, typ: typ(x), frei: new Decimal(x.menge || 0) },
    ]),
  );
  for (const x of erledigt) {
    if (x.typ) continue;
    const o = map.get(x.ursprung);
    check(o, "Altposition ohne eindeutigen Auftragsbezug prüfen");
    o.frei = o.frei.minus(x.menge);
    check(o.frei.gte(0), "Auftragsmenge bereits überschritten");
  }
  return [...map.values()];
}
async function kontrolliere(db, auftrag, lines) {
  const offenen = await rest(db, auftrag);
  const used = new Set();
  for (const x of lines) {
    if (typ(x)) continue;
    const o = offenen.find((z) => z.id === x.ursprung);
    check(o && !used.has(o.id), "Auftragsposition fehlt oder doppelt");
    check(
      ["preis", "steuer", "rabatt"].every((k) =>
        new Decimal(o[k] || 0).eq(x[k] || 0),
      ) && o.einheit === x.einheit,
      "Preis, Einheit, Steuer und Rabatt müssen dem Auftrag entsprechen",
    );
    used.add(o.id);
    o.frei = o.frei.minus(dec(x.menge, 6, 0.000001));
    check(o.frei.gte(0), "Mehr als die offene Menge der Auftragsposition");
  }
  return offenen.every(
    (o) => ["Optional", "NK"].includes(o.typ) || o.frei.eq(0),
  );
}
async function kopie(db, b, ziel, f, teil, n = 1) {
  const rows = b.regelids
    ? require("./turnus").auswahl(
        b,
        await db.rows(
          "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
          b.id,
        ),
      )
    : await rest(db, b);
  let anzahl = 0;
  for (const [x, ...texte] of require("./positionen").gruppen(
    require("./serie").skalieren(rows, n),
  )) {
    if (["Optional", "NK"].includes(x.typ)) {
      if (!teil || x.frei.gt(0)) {
        await db.save("position", {
          ...require("./positionen").option(x, ziel),
          typ:
            x.typ === "Optional" && teil && f["option_" + x.id] === "ja"
              ? null
              : x.typ,
          optionwert: x.typ === "Optional" ? "ja" : null,
          menge: x.frei.toString(),
          ursprung: teil ? x.id : null,
          langdruck: "nein",
        });
        anzahl++;
      }
      continue;
    }
    if (x.typ) {
      await db.save("position", {
        beleg: ziel,
        typ: x.typ,
        text: x.text,
        pos: x.pos,
        sortierung: x.sortierung,
        nk: "nein",
        druck: x.druck,
      });
      continue;
    }
    const menge = teil
      ? dec(f["menge_" + x.id] ?? x.frei.toString(), 6)
      : new Decimal(x.menge);
    check(
      menge.lte(x.frei),
      "Teilmenge überschreitet die offene Auftragsmenge",
    );
    if (menge.isZero()) continue;
    const { text, sortierung, pos, preis, steuer, rabatt, einheit, nk } = x;
    const neu = await db.save("position", {
      beleg: ziel,
      langtext: x.langtext,
      langdruck: "nein",
      artikel: x.artikel,
      artikelnummer: x.artikelnummer,
      artikelversion: x.artikelversion,
      ursprung: teil ? x.id : null,
      menge: teil ? menge.toString() : x.menge,
      text,
      sortierung,
      pos,
      preis,
      steuer,
      rabatt,
      einheit,
      nk,
    });
    for (const t of texte)
      await db.save("position", {
        beleg: ziel,
        typ: "Text",
        unter: neu.id,
        text: t.text,
        pos: t.pos,
        sortierung: t.sortierung,
        nk: "nein",
        druck: t.druck,
      });
    anzahl++;
  }
  check(anzahl, "Mindestens eine positive Menge auswählen");
}
module.exports = { rest, kontrolliere, kopie, importPositionen };
