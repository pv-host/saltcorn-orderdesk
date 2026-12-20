"use strict";
const { check } = require("./hilfen");
const ziele = Object.freeze({ IB: 1, GC: 2, EU: 3 });
function profil(s) {
  const typen = new Map(s.REF_ORDER_TYPE.map((t) => [t.ID, t.TYPENAME]));
  const kreise = new Set();
  for (const o of s.ORDER) {
    const k = /^(IB|GC|EU)-(Angebot|Auftrag|Rechnung|Mahnung)$/i.exec(
      typen.get(o.FK_REF_ORDER_TYPE),
    );
    if (k) kreise.add(k[1].toUpperCase());
  }
  return [...kreise];
}
function zielkreis(s, id) {
  const keys = profil(s);
  if (!keys.length) return "";
  const k = keys.find((x) => ziele[x] === id);
  check(
    k && Object.keys(bestand(s).kreise).every((x) => keys.includes(x)),
    "Belegkreise oder Mandanten-ID prüfen: IB → 1, GC → 2, EU → 3",
  );
  return k;
}
const zahl = (rows, key) =>
  rows.reduce(
    (m, x) => (m.set(x[key], (m.get(x[key]) || 0) + 1), m),
    new Map(),
  );
function dubletten(rows, key) {
  const ids = new Map();
  for (const r of rows) {
    const n = key(r);
    if (!n) continue;
    if (!ids.has(n)) ids.set(n, []);
    ids.get(n).push(r.ID);
  }
  return [...ids.values()].filter((a) => a.length > 1);
}
function bestand(s) {
  const typen = new Map(s.REF_ORDER_TYPE.map((t) => [t.ID, t.TYPENAME]));
  const kreis = (o) =>
    /^([A-Za-z0-9]+)-(Angebot|Auftrag|Rechnung|Mahnung)$/i.exec(
      typen.get(o.FK_REF_ORDER_TYPE),
    )?.[1] || "Sonstige";
  const belege = new Map(s.ORDER.map((x) => [x.ID, kreis(x)]));
  const kontakte = new Set(s.CONTACT.map((c) => c.ID));
  const kreise = Object.fromEntries(
    zahl(
      s.ORDER.map((o) => ({ k: kreis(o) })),
      "k",
    ),
  );
  return {
    kreise,
    kreis,
    belege,
    quer: s.ORDER.filter(
      (x) =>
        x.PARENT_ID &&
        belege.has(x.PARENT_ID) &&
        kreis(x) !== belege.get(x.PARENT_ID),
    ).length,
    ohne: s.ORDER.filter((x) => !kontakte.has(x.FK_TBL_CONTACT)).length,
    artikel: dubletten(s.PRODUCT, (x) => String(x.USER_ID ?? "").trim()),
    rechnungen: dubletten(
      s.ORDER,
      (x) =>
        x.USER_ID && [x.FK_REF_ORDER_TYPE, String(x.USER_ID).trim()].join(":"),
    ),
  };
}
function teil(s, wahl) {
  const { kreise, kreis, belege } = bestand(s);
  if (Object.keys(kreise).length < 2) return s;
  check(
    wahl === "*" || Object.hasOwn(kreise, wahl),
    "Belegkreis für den Zielmandanten wählen",
  );
  if (wahl === "*") return s;
  const t = { ...s, ORDER: s.ORDER.filter((o) => kreis(o) === wahl) };
  const ids = new Set(t.ORDER.map((o) => o.ID));
  const pos = new Set(
    s.ORDER_ITEM.filter((x) => ids.has(x.FK_TBL_ORDER)).map((x) => x.ID),
  );
  for (const key of [
    "ORDER_ITEM",
    "ORDER_PROPERTY",
    "ORDER_ADDITION",
    "ORDER_TEXT",
    "ORDER_ANTICIPATED_PAYMENT",
    "PAYMENT",
  ])
    t[key] = s[key].filter(
      (x) => ids.has(x.FK_TBL_ORDER) || !belege.has(x.FK_TBL_ORDER),
    );
  const alle = new Set(s.ORDER_ITEM.map((x) => x.ID));
  t.ORDER_ITEM_PROPERTY = s.ORDER_ITEM_PROPERTY.filter(
    (x) => pos.has(x.FK_TBL_ORDER_ITEM) || !alle.has(x.FK_TBL_ORDER_ITEM),
  );
  t.externeVorgaenger = new Set(
    t.ORDER.filter(
      (o) => o.PARENT_ID && belege.has(o.PARENT_ID) && !ids.has(o.PARENT_ID),
    ).map((o) => o.ID),
  );
  return t;
}
module.exports = { bestand, teil, ziele, profil, zielkreis };
