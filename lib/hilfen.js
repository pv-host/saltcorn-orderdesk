"use strict";
const Decimal = require("./vendor/decimal").clone({ precision: 40 });
const check = (x, msg) => {
  if (!x) throw Error(msg);
};
function dec(x, places = 2, min = 0, max = 9999999999) {
  const s = String(x ?? "")
    .replace(",", ".")
    .trim();
  check(/^-?\d{1,12}(\.\d+)?$/.test(s), "Ungültige Zahl: " + s.slice(0, 25));
  const v = new Decimal(s);
  check(
    v.dp() <= places && v.gte(min) && v.lte(max),
    "Wert oder Nachkommastellen prüfen: " + s,
  );
  return v;
}
const eur = (x) =>
  new Decimal(x)
    .toFixed(2)
    .replace(".", ",")
    .replace(/\B(?=(\d{3})+,)/g, ".") + " EUR";
const menge = (x, einheit) => {
  const [ganz, rest] = new Decimal(x || 0).toFixed().split(".");
  return (
    ganz.replace(/\B(?=(\d{3})+$)/g, ".") +
    (rest ? "," + rest : "") +
    (einheit ? " " + einheit : "")
  );
};
function typ(x) {
  if (x.typ) return x.typ;
  const r = x.alt && JSON.parse(x.alt).position;
  if (!r) return null;
  if (+r.ITEM_TYPE === 4) return "Überschrift";
  if (+r.ITEM_TYPE === 2) return "Text";
  if (+r.ITEM_TYPE) return "Optional";
  return !Number(x.preis) &&
    !String(x.einheit || "").trim() &&
    !x.artikel &&
    !r.FK_TBL_PRODUCT &&
    [0, 1].includes(Number(x.menge || 0))
    ? "Text"
    : null;
}
// IT-Hau und alte Snapshots speichern Abzüge positiv. Nur die Eingabe und Anzeige sind vorzeichenorientiert.
function kondition(v) {
  return dec(
    String(v || 0)
      .trim()
      .replace(/^\+(?=\d)/, ""),
    2,
    -100,
    99999999,
  )
    .neg()
    .toString();
}
function prozent(v) {
  const z = new Decimal(v || 0).neg();
  return (z.gt(0) ? "+" : "") + z.toString().replace(".", ",");
}
function einzel(p) {
  return dec(p.preis, 6)
    .times(new Decimal(100).minus(dec(p.rabatt || 0, 2, -99999999, 100)))
    .div(100);
}
function calc(items, sign = 1, nksatz = null, nkinfo = null) {
  check(items.length, "Mindestens eine Position erforderlich");
  const groups = new Map(),
    bases = new Map();
  const lines = items.map((p) => {
    if (["Optional", "NK"].includes(typ(p)))
      return {
        ...p,
        typ: typ(p),
        sum: null,
        anzeige: "0.00",
      };
    if (typ(p)) return { ...p, typ: typ(p), sum: null };
    const rate = dec(p.steuer, 2, 0, 100).toFixed(2);
    const sum = dec(p.menge, 6, 0.000001).times(einzel(p)).times(sign).toDP(2);
    groups.set(rate, (groups.get(rate) || new Decimal(0)).plus(sum));
    if (p.nk === "ja")
      bases.set(rate, (bases.get(rate) || new Decimal(0)).plus(sum));
    return { ...p, sum: sum.toFixed(2) };
  });
  const offen = bases.size > 0 && !String(nksatz ?? "").trim();
  const pct = bases.size && !offen ? dec(nksatz, 4, 0, 100) : new Decimal(0);
  const nkzeilen = [];
  let nk = new Decimal(0);
  for (const [rate, base] of bases) {
    const teil = base.times(pct).div(100).toDP(2);
    if (nkinfo !== "ja") groups.set(rate, groups.get(rate).plus(teil));
    nk = nk.plus(teil);
    if (!pct.isZero())
      nkzeilen.push({ rate, base: base.toFixed(2), amount: teil.toFixed(2) });
  }
  let net = new Decimal(0),
    tax = new Decimal(0);
  const taxes = [...groups].map(([rate, value]) => {
    const part = value.times(rate).div(100).toDP(2);
    net = net.plus(value);
    tax = tax.plus(part);
    return { rate, base: value.toFixed(2), amount: part.toFixed(2) };
  });
  return {
    nkbasis: Decimal.sum(0, ...bases.values()).toFixed(2),
    nkOffen: offen,
    nksatz: pct.toString(),
    nkzeilen,
    nk: nk.toFixed(2),
    nkinfo,
    positionen: (nkinfo === "ja" ? net : net.minus(nk)).toFixed(2),
    lines,
    taxes,
    netto: net.toFixed(2),
    steuer: tax.toFixed(2),
    brutto: net.plus(tax).toFixed(2),
  };
}
function date(s) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      !isNaN(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
    "Ungültiges Datum",
  );
  return s;
}
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
    new Date(),
  );
const plus = (s, n) =>
  new Date(Date.parse(date(s)) + 86400000 * Number(n))
    .toISOString()
    .slice(0, 10);
const stages = [
  "Zahlungserinnerung",
  "1. Mahnung",
  "2. Mahnung",
  "Letzte Mahnung",
];
function intervals(p) {
  const a = String(p.intervalle || "3,10,10,14,7")
    .split(",")
    .map(Number);
  check(
    a.length === 5 && a.every((n) => Number.isInteger(n) && n > 0 && n <= 365),
    "Fünf Fristen von 1 bis 365 Tagen angeben",
  );
  return a;
}
function due(b, p, now = today()) {
  const alt = b.quellid && ["Offen", "Teilbezahlt"].includes(b.status);
  if (alt && !b.mahnfreigabe) return "Import prüfen und freigeben";
  if (
    b.art !== "Rechnung" ||
    (!alt && b.status !== "Fest") ||
    !b.faellig ||
    !new Decimal(b.rest).gt(0)
  )
    return "Nicht offen";
  if (b.sperre || b.kundensperre) return "Gesperrt";
  if (b.stufe >= 4)
    return now > b.naechste ? "Einzelfall prüfen" : "Frist läuft";
  if (
    b.stufe > 0
      ? !b.naechste || now <= b.naechste
      : now < plus(b.faellig, intervals(p)[0])
  )
    return "Frist läuft";
  return stages[b.stufe || 0];
}
function nkText(t) {
  const basis =
    t.nkbasis ??
    (t.nkzeilen?.length
      ? Decimal.sum(0, ...t.nkzeilen.map((z) => z.base))
      : (t.lines || []).reduce(
          (v, x) => (x.nk === "ja" && !x.typ ? v.plus(x.sum || 0) : v),
          new Decimal(0),
        ));
  return (
    "Nebenkosten " +
    String(t.nksatz || 0).replace(".", ",") +
    " % aus " +
    eur(basis)
  );
}
module.exports = {
  menge,
  kondition,
  prozent,
  einzel,
  nkText,
  typ,
  stern:
    ' <span class="od-pflicht" style="color:#d12435;font-weight:700" title="Pflichtfeld" aria-label="Pflichtfeld">*</span>',
  check,
  dec,
  eur,
  calc,
  today,
  date,
  plus,
  due,
  stages,
  intervals,
  Decimal,
};
