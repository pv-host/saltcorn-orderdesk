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
    "SELECT a.ursprung,a.menge,a.typ,a.nachtrag FROM orderdesk_beleg_position a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE b.quelle=$1 AND b.art='Rechnung' AND b.status='Fest' AND b.periode IS NULL",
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
    if (
      x.typ ||
      x.nachtrag === "angebot" ||
      (x.nachtrag === "ja" && !x.ursprung)
    )
      continue;
    const o = map.get(x.ursprung);
    check(o, "Altposition ohne eindeutigen Auftragsbezug prüfen");
    if (o.typ === "Optional") {
      o.frei = Decimal.max(0, o.frei.minus(x.menge));
      continue;
    }
    o.frei = o.frei.minus(x.menge);
    check(o.frei.gte(0), "Auftragsmenge bereits überschritten");
  }
  if (require("./turnus").eigen(b)) {
    const wieder = new Set(JSON.parse(b.regelplan).map((x) => x.id));
    return require("./positionen")
      .gruppen([...map.values()])
      .filter(([x]) => !wieder.has(x.id))
      .flat();
  }
  return [...map.values()];
}
async function kontrolliere(db, auftrag, lines) {
  const offenen = await rest(db, auftrag);
  const used = new Set();
  for (const x of lines) {
    if (typ(x) || (x.nachtrag === "ja" && !x.ursprung)) continue;
    if (x.nachtrag === "angebot") {
      const z = await db.one(
        "SELECT a.* FROM orderdesk_beleg_position a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE b.id=$1 AND b.art='Angebot' AND b.kunde=$2 AND b.status='Beauftragt' AND a.id=$3",
        auftrag.quelle,
        auftrag.kunde,
        x.ursprung,
      );
      check(
        z &&
          z.pos === x.pos &&
          !used.has(z.id) &&
          !offenen.some((o) => o.pos === z.pos) &&
          !(await db.one(
            "SELECT a.id FROM orderdesk_beleg_position a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE b.quelle=$1 AND b.status='Fest' AND a.nachtrag='angebot' AND a.ursprung=$2 AND a.typ IS NULL",
            auftrag.id,
            z.id,
          )),
        "Angebotsnachtrag fehlt oder bereits berechnet",
      );
      used.add(z.id);
      continue;
    }
    const o = offenen.find((z) => z.id === x.ursprung);
    check(o && !used.has(o.id), "Auftragsposition fehlt oder doppelt");
    check(
      ["preis", "steuer", "rabatt"].every((k) =>
        new Decimal(o[k] || 0).eq(x[k] || 0),
      ) && o.einheit === x.einheit,
      "Preis, Einheit, Steuer und Rabatt/Zuschlag müssen dem Auftrag entsprechen",
    );
    used.add(o.id);
    check(!o.pos || x.pos === o.pos, "Positionsnummer weicht vom Auftrag ab");
    if (o.typ === "Optional") {
      dec(x.menge, 6, 0.000001);
      continue;
    }
    o.frei = o.frei.minus(dec(x.menge, 6, 0.000001));
    check(o.frei.gte(0), "Mehr als die offene Menge der Auftragsposition");
  }
  return offenen.every(
    (o) => ["Optional", "NK"].includes(o.typ) || o.frei.eq(0),
  );
}
async function kopie(db, b, ziel, f, teil, n = 1) {
  const rows =
    !teil && b.regelids
      ? require("./turnus").auswahl(
          b,
          await db.rows(
            "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
            b.id,
          ),
        )
      : await rest(db, b);
  if (teil && require("./turnus").eigen(b))
    for (const x of JSON.parse(b.regelplan))
      check(!+f["menge_" + x.id], "Turnusposition über Vorschläge abrechnen");
  let anzahl = 0;
  for (const [x, ...texte] of require("./positionen").gruppen(
    require("./serie").skalieren(rows, n),
  )) {
    if (x.typ === "NK") continue;
    if (
      b.art === "Angebot" &&
      b.quellid &&
      require("./positionen").leistung(x) &&
      f["takt_" + x.id] != null
    )
      Object.assign(
        x,
        require("./positionen").taktFelder(
          {
            takt: f["takt_" + x.id],
            takteinheit: f["takteinheit_" + x.id],
            abtag: f["abtag_" + x.id],
          },
          x,
        ),
      );
    if (x.typ === "Optional") {
      const eingabe = teil ? f["menge_" + x.id] : null;
      const menge = eingabe == null ? x.frei : dec(eingabe, 6);
      if (teil && eingabe != null && menge.isZero()) continue;
      if (teil && x.frei.isZero() && +x.menge > 0) {
        check(!menge.gt(0), "Bedarfsposition bereits abgerechnet");
        continue;
      }
      const gewaehlt =
        teil &&
        menge.gt(0) &&
        (eingabe != null || f["option_" + x.id] === "ja");
      await require("./positionen").kopiere(db, ziel, [x, ...texte], {
        typ: gewaehlt ? null : "Optional",
        optionwert: "ja",
        menge: menge.toString(),
        ursprung: x.id,
      });
      anzahl++;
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
    await require("./positionen").kopiere(db, ziel, [x, ...texte], {
      menge: teil ? menge.toString() : x.menge,
      ursprung: x.id,
      optionwert: null,
    });
    anzahl++;
  }
  check(anzahl, "Mindestens eine positive Menge auswählen");
  await require("./positionen").nummern(db, { id: ziel, quelle: b.id });
}
module.exports = { rest, kontrolliere, kopie, importPositionen };
