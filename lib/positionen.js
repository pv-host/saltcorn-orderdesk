"use strict";
const { check, typ } = require("./hilfen");
// Bestehende freie Texte bleiben an ihrer bisherigen Stelle, sofern kein Artikel vorausgeht.
function gruppen(rows) {
  const root = [],
    byId = new Map(rows.filter((x) => x.id && !typ(x)).map((x) => [x.id, [x]]));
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
    last = typ(x) ? null : gruppe;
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
    nk: "nein",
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
module.exports = {
  gleicheSerie,
  gruppen,
  ordnen,
  entfernen,
  gleicheLeistungen,
  option,
  fehlendeOptionen,
};
