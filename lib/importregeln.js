"use strict";
const arten = { 1: "Angebot", 2: "Auftrag", 3: "Rechnung", 7: "Mahnung" };
const firmen = { 1: "IB", 2: "GC", 3: "EU", 4: "GC" };
function nummern(s) {
  const typen = new Map(s.REF_ORDER_TYPE.map((t) => [t.ID, t.TYPENAME]));
  const ids = new Map(s.ORDER.map((x) => [x.ID, x]));
  const info = { alt: 0, gc: 0, fehler: [], arten: new Map() };
  for (const x of s.ORDER) {
    const typ = typen.get(x.FK_REF_ORDER_TYPE);
    if (!/^(IB|GC|EU)-/.test(typ)) continue;
    const n = /^(?:\d{4}-)?(\d)(\d)\d{4}(?:-\d+)?$/.exec(
      String(x.USER_ID).trim(),
    );
    if (!n) {
      info.fehler.push(x.ID);
      continue;
    }
    const art = arten[n[1]],
      parent = ids.get(x.PARENT_ID);
    let kreis = firmen[n[2]];
    if (n[2] === "0" && typ.startsWith("IB-")) {
      kreis = "IB";
      info.alt++;
    }
    if (
      /^2023-33000[012]$/.test(x.USER_ID) &&
      typ === "GC-Rechnung" &&
      typen.get(parent?.FK_REF_ORDER_TYPE) === "GC-Rechnung" &&
      x.FK_TBL_CONTACT &&
      parent.FK_TBL_CONTACT === x.FK_TBL_CONTACT
    ) {
      kreis = "GC";
      info.gc++;
    }
    if (!art || !kreis || typ !== kreis + "-" + art) info.fehler.push(x.ID);
    else info.arten.set(x.ID, art);
  }
  return info;
}
function intervall(daten) {
  const monate = daten
    .map((x) =>
      /^\d{4}-\d{2}/.test(x)
        ? Number(x.slice(0, 4)) * 12 + Number(x.slice(5, 7))
        : NaN,
    )
    .sort((a, b) => a - b);
  const abstand = monate[1] - monate[0];
  return monate.length >= 3 &&
    [1, 2, 3, 6, 12].includes(abstand) &&
    monate.every((m, i) => !i || m - monate[i - 1] === abstand)
    ? abstand
    : null;
}
function ketten(orders, kunden, arten) {
  const rechnungen = new Map(),
    stamm = new Map();
  for (const x of orders.values()) {
    const art = arten.get(x.ID);
    const ziel = {
      Rechnung: "Auftrag",
      Auftrag: "Angebot",
      Mahnung: "Rechnung",
    }[art];
    if (!ziel || !kunden.get(x.ID) || kunden.get(x.ID) === "archiv") continue;
    let y = orders.get(x.PARENT_ID);
    const seen = new Set([x.ID]);
    while (y && !seen.has(y.ID) && kunden.get(y.ID) === kunden.get(x.ID)) {
      seen.add(y.ID);
      if (arten.get(y.ID) === ziel) {
        stamm.set(x.ID, y.ID);
        if (art === "Rechnung") {
          if (!rechnungen.has(y.ID)) rechnungen.set(y.ID, []);
          rechnungen.get(y.ID).push(String(x.ORDER_DATE));
        }
        break;
      }
      if (arten.get(y.ID) !== art) break;
      y = orders.get(y.PARENT_ID);
    }
  }
  return { rechnungen, stamm };
}
function mahnbezug(src, kunden, arten) {
  const index = new Map(),
    links = new Map();
  for (const x of src.ORDER) {
    const k = kunden.get(x.ID);
    if (!k || k === "archiv" || arten.get(x.ID) !== "Rechnung") continue;
    const key = k + ":" + String(x.USER_ID).trim();
    index.set(key, index.has(key) ? null : x.ID);
  }
  for (const rows of [src.ORDER_ITEM, src.ORDER_TEXT])
    for (const row of rows) {
      const id = row.FK_TBL_ORDER;
      if (arten.get(id) !== "Mahnung") continue;
      for (const nr of String(row.PRODUCT_TEXT ?? row.ORDERTEXT ?? "").match(
        /\b\d{4}-3\d{5}(?:-\d+)?\b/g,
      ) || []) {
        const re = index.get(kunden.get(id) + ":" + nr);
        if (!re) continue;
        for (const [x, y] of [
          [id, re],
          [re, id],
        ]) {
          if (!links.has(x)) links.set(x, new Set());
          links.get(x).add(y);
        }
      }
    }
  return links;
}
module.exports = { nummern, intervall, ketten, mahnbezug };
