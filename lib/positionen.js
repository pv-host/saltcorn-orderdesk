"use strict";
const { check, typ } = require("./hilfen");
const leistung = (x) => !typ(x) || typ(x) === "Optional";
async function nummern(db, b) {
  const vor =
    b.art === "Rechnung" && b.quelle ? await db.get("beleg", b.quelle) : null;
  const rows = await db.rows(
    "SELECT id,pos,typ,beleg FROM orderdesk_beleg_position WHERE beleg=ANY($1::int[]) ORDER BY sortierung,id",
    [
      b.id,
      b.quelle,
      b.revisionvon,
      vor?.art === "Auftrag" ? vor.quelle : null,
    ].filter(Boolean),
  );
  let max = 0;
  for (const x of rows) if (/^\d+$/.test(x.pos)) max = Math.max(max, +x.pos);
  for (const x of rows)
    if (x.beleg === b.id && !x.pos && leistung(x))
      await db.save("position", { pos: String(++max) }, x.id);
}
async function wiederherstellbar(db, b, lines) {
  if (
    b.periode ||
    b.status !== "Entwurf" ||
    !b.quelle ||
    !["Auftrag", "Rechnung"].includes(b.art)
  )
    return [];
  const q = await db.get("beleg", b.quelle);
  if (
    q?.kunde !== b.kunde ||
    q.art !== (b.art === "Auftrag" ? "Angebot" : "Auftrag") ||
    !(b.art === "Rechnung"
      ? require("./belegkette").abrechenbar(q)
      : q.status === "Offen")
  )
    return [];
  const rows = await require("./belegkette").rest(db, q);
  if (b.art === "Rechnung" && q.quelle && !q.quellid) {
    const an = await db.get("beleg", q.quelle);
    if (
      an?.art === "Angebot" &&
      an.kunde === b.kunde &&
      an.status === "Beauftragt" &&
      !an.quellid
    ) {
      const schon = await db.rows(
        "SELECT a.ursprung FROM orderdesk_beleg_position a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE b.quelle=$1 AND b.art='Rechnung' AND b.status='Fest' AND a.nachtrag='angebot' AND a.typ IS NULL",
        q.id,
      );
      for (const [x, ...texte] of gruppen(
        await require("./belegkette").rest(db, an),
      )) {
        if (
          !leistung(x) ||
          x.takt ||
          !x.pos ||
          schon.some((z) => z.ursprung === x.id) ||
          rows.some((y) => y.ursprung === x.id || x.pos === y.pos)
        )
          continue;
        rows.push({ ...x, nachtrag: "angebot" }, ...texte);
      }
    }
  }
  return gruppen(rows).filter(
    ([x]) =>
      leistung(x) &&
      (x.frei.gt(0) || (x.typ === "Optional" && !+x.menge)) &&
      !lines.some(
        (y) => y.ursprung === x.id || (!y.ursprung && x.pos && y.pos === x.pos),
      ),
  );
}
async function kopiere(db, beleg, [x, ...texte], daten) {
  const neu = await db.save("position", {
    ...option(x, beleg),
    langdruck: "nein",
    typ: typ(x),
    nk: x.nk || "nein",
    ...daten,
  });
  for (const t of texte)
    await db.save("position", {
      beleg,
      typ: "Text",
      unter: neu.id,
      text: t.text,
      pos: t.pos,
      sortierung: daten.sortierung ?? t.sortierung,
      nk: "nein",
      druck: t.druck,
    });
  return neu;
}
// Bestehende freie Texte bleiben an ihrer bisherigen Stelle, sofern kein Artikel vorausgeht.
function gruppen(rows) {
  const root = [],
    byId = new Map(
      rows.filter((x) => x.id && leistung(x)).map((x) => [x.id, [x]]),
    );
  let last = null;
  for (const x of rows) {
    if (typ(x) === "Text") {
      const ziel = x.unter ? byId.get(x.unter) : last;
      if (ziel) {
        ziel.push(x);
        continue;
      }
    }
    const gruppe = byId.get(x.id) || [x];
    root.push(gruppe);
    last = leistung(x) ? gruppe : null;
  }
  return root;
}
async function ordnen(db, beleg, rows, pid, richtung) {
  const blocks = gruppen(rows);
  if (richtung) {
    const i = blocks.findIndex((g) => g[0].id === pid);
    const j = i + (richtung === "hoch" ? -1 : 1);
    check(
      ["hoch", "runter"].includes(richtung) &&
        i >= 0 &&
        j >= 0 &&
        j < blocks.length,
      "Verschieben nicht möglich",
    );
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }
  const order = blocks.flatMap((g) =>
    g.map((x, i) => ({ id: x.id, unter: i ? g[0].id : null })),
  );
  await db.write(
    "UPDATE orderdesk_beleg_position p SET sortierung=z.nr,unter=z.unter FROM (SELECT (v->>'id')::int id,(v->>'unter')::int unter,i::int nr FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(v,i)) z WHERE p.id=z.id AND p.beleg=$2 AND p.mandant=$3 AND (p.sortierung,p.unter) IS DISTINCT FROM (z.nr,z.unter)",
    JSON.stringify(order),
    beleg,
    db.mandant,
  );
}
async function entfernen(db, b, rows, pid) {
  const block = gruppen(rows).find((g) => g[0].id === pid);
  const ids = block ? block.map((x) => x.id) : [pid];
  await db.write(
    "DELETE FROM orderdesk_beleg_position WHERE id=ANY($1::int[]) AND beleg=$2 AND mandant=$3",
    ids,
    b.id,
    db.mandant,
  );
}
function gleicheLeistungen(a, b) {
  // Reihenfolge und Zusatztexte dürfen variieren, abrechenbare Leistungen nicht.
  const werte = (liste) =>
    liste
      .filter((x) => !typ(x))
      .map((x) =>
        JSON.stringify(
          [
            "text",
            "menge",
            "einheit",
            "preis",
            "rabatt",
            "steuer",
            "nk",
            "pos",
            "artikel",
            "artikelversion",
          ].map((k) => x[k] || ""),
        ),
      )
      .sort();
  return JSON.stringify(werte(a)) === JSON.stringify(werte(b));
}
function option(x, beleg) {
  const { sortierung, pos, text, menge, einheit, preis, rabatt, steuer } = x;
  return {
    beleg,
    takt: x.takt,
    takteinheit: x.takteinheit,
    buendel: x.buendel,
    abtag: x.abtag,
    langtext: x.langtext,
    langdruck: x.langdruck,
    artikel: x.artikel,
    artikelnummer: x.artikelnummer,
    artikelversion: x.artikelversion,
    typ: "Optional",
    sortierung,
    pos,
    text,
    menge,
    einheit,
    preis,
    rabatt,
    steuer,
    nk: x.nk || "nein",
    druck: "ja",
    ursprung: x.id,
  };
}
async function fehlendeOptionen(db, b, lines) {
  if (!b.revisionvon || b.status !== "Entwurf" || b.art !== "Angebot")
    return [];
  const o = await db.get("beleg", b.revisionvon);
  if (o?.art !== "Angebot" || o.kunde !== b.kunde) return [];
  const quellIds = new Set(
    lines.filter((x) => x.typ === "Optional").map((x) => x.ursprung),
  );
  return (
    await db.rows(
      "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
      o.id,
    )
  ).filter((x) => typ(x) === "Optional" && !quellIds.has(x.id));
}
function gleicheSerie(src, lines) {
  // Alte Aufträge ohne Drucknummer: nur die in der Kopie ergänzte Nummer ausnehmen.
  lines = lines.map((x) =>
    x.ursprung && src.some((y) => y.id === x.ursprung && !y.pos)
      ? { ...x, pos: null }
      : x,
  );
  const optional = src.filter((x) => typ(x) === "Optional");
  const extra = lines.filter((x) => !typ(x) && x.optionwert === "ja");
  for (const x of extra) {
    const i = optional.findIndex((y) =>
      gleicheLeistungen([{ ...y, alt: null, typ: null }], [x]),
    );
    if (i < 0) return false;
    optional.splice(i, 1);
  }
  return gleicheLeistungen(
    src,
    lines.filter((x) => !extra.includes(x)),
  );
}
function taktText(x) {
  if (!x.takt) return "Einmalig";
  const n = x.takt,
    u = x.takteinheit || "Monate";
  const name =
    u === "Monate"
      ? {
          1: "Monatlich",
          3: "Quartalsweise",
          6: "Halbjährlich",
          12: "Jährlich",
        }[n]
      : n === 1
        ? u === "Tage"
          ? "Täglich"
          : "Wöchentlich"
        : null;
  return (
    (name || "Alle " + n + " " + u) +
    (x.abtag ? " ab " + require("./datum").de(x.abtag) : "") +
    (x.buendel > 1
      ? " · Abrechnung nach " +
        n * x.buendel +
        " " +
        (u === "Monate" ? "Monaten" : u === "Tage" ? "Tagen" : u) +
        " (" +
        x.buendel +
        " × Positionsmenge)"
      : "") +
    (typ(x) === "Optional" ? " · nur bei Abruf" : "")
  );
}
function taktFelder(f, x) {
  const takt = Number(f.takt ?? x?.takt ?? 0),
    takteinheit = f.takteinheit || x?.takteinheit || "Monate";
  check(
    Number.isInteger(takt) &&
      takt >= 0 &&
      takt <= 365 &&
      ["Tage", "Wochen", "Monate"].includes(takteinheit),
    "Turnus: 0 für einmalig oder 1 bis 365 wählen",
  );
  const abtag = f.abtag ?? x?.abtag;
  const buendel = Number(f.buendel ?? x?.buendel ?? 1);
  check(
    !takt ||
      (Number.isInteger(buendel) &&
        buendel >= 1 &&
        buendel <= 365 &&
        takt * buendel <= 365),
    "Abrechnungsintervall: ganze Anzahl von Leistungsturnussen, insgesamt höchstens 365 Zeiteinheiten",
  );
  return takt
    ? {
        takt,
        takteinheit,
        buendel: buendel > 1 ? buendel : null,
        abtag: abtag ? require("./hilfen").date(abtag) : null,
      }
    : { takt: null, takteinheit: null, abtag: null, buendel: null };
}
module.exports = {
  taktText,
  taktFelder,
  nummern,
  wiederherstellbar,
  kopiere,
  leistung,
  gleicheSerie,
  gruppen,
  ordnen,
  entfernen,
  gleicheLeistungen,
  option,
  fehlendeOptionen,
};
