"use strict";
const { check, plus, date, dec } = require("./hilfen");
const tag = (x) => String(x || "").slice(0, 10);
function kopf(o, art) {
  const code = String(o.MATCHCODE || "").trim(),
    v = {};
  if (/^\d{4}-\d{2}$/.test(code)) v.facility = "[" + code.slice(0, 4) + "]";
  if (/^[A-Z]{2}\d{2}-\d{3}$/i.test(code)) v.projekt = code;
  if (
    art === "Rechnung" &&
    /^\d{1,3}$/.test(o.NETDAYS) &&
    /^\d{4}-\d\d-\d\d$/.test(tag(o.ORDER_DATE))
  ) {
    try {
      v.faellig = plus(date(tag(o.ORDER_DATE)), +o.NETDAYS);
    } catch {}
  }
  return v;
}
function plaene(s) {
  const heads = new Map(s.ORDER.map((o) => [o.ID, o])),
    pos = new Map(),
    letzte = new Map(),
    out = new Map();
  const key = (id, p) => id + ":" + p;
  for (const x of s.ORDER_ITEM) {
    const o = heads.get(x.FK_TBL_ORDER);
    if (!o || +x.ITEM_TYPE || !x.PRODUCT_ID) continue;
    const k = key(o.ID, x.PRODUCT_ID);
    pos.set(k, pos.has(k) ? null : x);
    if (+o.FK_REF_ORDER_TYPE !== 23) continue;
    let a = o;
    const seen = new Set();
    while (
      a &&
      +a.FK_REF_ORDER_TYPE === 23 &&
      !seen.has(a.ID) &&
      a.FK_TBL_CONTACT === o.FK_TBL_CONTACT
    ) {
      seen.add(a.ID);
      a = heads.get(a.PARENT_ID);
    }
    if (
      !a ||
      +a.FK_REF_ORDER_TYPE !== 22 ||
      a.FK_TBL_CONTACT !== o.FK_TBL_CONTACT ||
      a.MATCHCODE !== o.MATCHCODE
    )
      continue;
    const ref = key(a.ID, x.PRODUCT_ID);
    if (!letzte.has(ref) || tag(o.ORDER_DATE) > letzte.get(ref).datum)
      letzte.set(ref, {
        datum: tag(o.ORDER_DATE),
        nummer: o.USER_ID,
        menge: x.QUANTITY,
      });
  }
  for (const r of s.AUTOMATED_SETTLEMENT || []) {
    const o = heads.get(r.FK_TBL_ORDER_SOURCE);
    if (!o || +o.FK_REF_ORDER_TYPE !== 22) continue;
    const k = key(o.ID, r.PRODUCT_ID),
      x = pos.get(k),
      monate =
        +r.INTERVAL_TYPE === 3 && +r.DUE_INTERVAL === 3
          ? 3
          : +r.INTERVAL_TYPE === 4 && +r.DUE_INTERVAL === 1
            ? 12
            : 0;
    if (!out.has(o.ID)) out.set(o.ID, []);
    const grund = !x
      ? "Quellposition nicht eindeutig"
      : r.FK_TBL_CONTACT !== o.FK_TBL_CONTACT
        ? "Kontakt abweichend"
        : r.ORDER_MATCHCODE !== o.MATCHCODE
          ? "Matchcode abweichend"
          : !monate
            ? "Unbekannter Turnus"
            : !(+r.QUANTITY > 0 && +r.PRODUCT_PRICE >= 0 && r.QUANTITY_UNIT)
              ? "Konditionen prüfen"
              : "";
    out.get(o.ID).push({
      id: r.ID,
      position: x?.ID,
      artikel: r.PRODUCT_ID,
      monate,
      grund,
      menge: r.QUANTITY,
      preis: r.PRODUCT_PRICE,
      einheit: r.QUANTITY_UNIT,
      steuer: require("./kontrolle").position(r).steuer,
      letzte: letzte.get(k),
      gemeldet: tag(r.DATE_LAST_INVOICED),
    });
  }
  for (const rows of out.values())
    for (const x of rows)
      if (x.position && rows.some((y) => y !== x && y.position === x.position))
        x.grund = "Mehrere Regeln zur Position";
  return out;
}
async function abgleich(db, s, melden = () => {}) {
  melden("Wiederholungen und letzte Rechnungen zuordnen");
  await new Promise(setImmediate);
  const map = plaene(s),
    heads = new Map(s.ORDER.map((o) => [o.ID, o]));
  let anzahl = 0;
  const belege = await db.rows(
    "SELECT id,quellid,nummer,alt,version FROM orderdesk_beleg WHERE art='Auftrag' AND quellid IS NOT NULL AND regelplan IS NULL AND serienstatus IS NULL AND status IN ('Offen','Erledigt','Abrechnung prüfen') FOR UPDATE",
  );
  const phase = "Positionspläne abgleichen";
  let i = 0;
  const stand = () =>
    melden(phase, { i, n: belege.length, info: anzahl + " ergänzt" });
  stand();
  for (const b of belege) {
    if (i % 250 === 0) {
      stand();
      await new Promise(setImmediate);
    }
    i++;
    const plan = map.get(b.quellid),
      o = heads.get(b.quellid);
    if (!plan || !b.alt || String(o.USER_ID).trim() !== b.nummer) continue;
    const original = JSON.parse(b.alt).kopf;
    if (
      !original ||
      original.FK_TBL_CONTACT !== o.FK_TBL_CONTACT ||
      original.MATCHCODE !== o.MATCHCODE ||
      original.ID !== o.ID
    )
      continue;
    if (
      await db.one(
        "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND quellid IS NULL AND status NOT IN ('Verworfen','Storniert')",
        b.id,
      )
    )
      continue;
    await db.save(
      "beleg",
      { regelplan: JSON.stringify(plan), version: b.version + 1 },
      b.id,
    );
    anzahl++;
  }
  stand();
  return anzahl;
}
function naechste(plan) {
  const x = plan
    .filter((z) => z.start)
    .sort((a, b) => a.start.localeCompare(b.start) || a.monate - b.monate)[0];
  check(x, "Mindestens eine eindeutige Regel auswählen");
  return {
    starttag: x.start,
    rhythmus: x.monate,
    einheit: "Monate",
    folge: 0,
    regelplan: JSON.stringify(plan),
    regelids: plan
      .filter((z) => z.start === x.start && z.monate === x.monate)
      .map((z) => z.id)
      .sort()
      .join(","),
  };
}
function aktivieren(b, f) {
  const plan = JSON.parse(b.regelplan);
  for (const x of plan)
    if (f["regel_" + x.id] === "ja") {
      check(!x.grund, "Uneindeutige Regel gesperrt");
      x.start = date(f["von_" + x.id]);
      check(
        x.start > (x.letzte?.datum || "") && x.start > (x.gemeldet || ""),
        "Ersten offenen Zeitraum nach der letzten Abrechnung wählen",
      );
    }
  return naechste(plan);
}
function weiter(a, b) {
  check(a.regelids === b.regelids, "Turnus geändert");
  const plan = JSON.parse(a.regelplan);
  for (const x of plan)
    if (a.regelids.split(",").includes(String(x.id))) x.start = plus(b.bis, 1);
  return naechste(plan);
}
function auswahl(a, rows) {
  if (!a.regelids) return rows;
  return JSON.parse(a.regelplan)
    .filter((x) => a.regelids.split(",").includes(String(x.id)))
    .map((x) => {
      const p = rows.find(
        (y) => y.alt && JSON.parse(y.alt).position?.ID === x.position,
      );
      check(
        p &&
          !p.typ &&
          !x.grund &&
          JSON.parse(p.alt).position.PRODUCT_ID === x.artikel,
        "Faktura-Position prüfen",
      );
      const menge = dec(x.menge, 6, 0.000001);
      return {
        ...p,
        menge: menge.toString(),
        frei: menge,
        preis: dec(x.preis, 6).toString(),
        steuer: dec(x.steuer, 2, 0, 100).toString(),
        einheit: x.einheit,
      };
    });
}
module.exports = { kopf, plaene, abgleich, aktivieren, weiter, auswahl };
