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
function zeitraum(text) {
  const str = String(text || "").replace(/\s+/g, " ");
  const bereiche = [
    ...str.matchAll(
      /\b(0?[1-9]|1[0-2])\/(20\d\d)\s*(?:-|–|bis)\s*(0?[1-9]|1[0-2])\/(20\d\d)\b/gi,
    ),
  ];
  const jahre = [...str.matchAll(/\bBerichtsjahr\s*:?\s*(20\d\d)\b/gi)];
  if (bereiche.length + jahre.length !== 1) return {};
  if (jahre.length)
    return { von: jahre[0][1] + "-01-01", bis: jahre[0][1] + "-12-31" };
  const [, m, j, n, k] = bereiche[0],
    von = j + "-" + m.padStart(2, "0") + "-01",
    bis = new Date(Date.UTC(+k, +n, 0)).toISOString().slice(0, 10);
  return von <= bis ? { von, bis } : {};
}
const stichtag = "2026-12-31",
  wechsel = "2027-01-01";
function monate(v, b) {
  return (
    (+b.slice(0, 4) - +v.slice(0, 4)) * 12 + +b.slice(5, 7) - +v.slice(5, 7) + 1
  );
}
function pruefung(x) {
  const z = x.letzte;
  if (x.grund) return x.grund;
  if (x.letzte?.zuordnung === "Fachschlüssel")
    return "Zuordnung ohne direkte Belegkette prüfen";
  if (!x.faellig) return "Kein Fälligkeitsanker";
  if (!z || !x.bis || !z.bis) return "Letzter Leistungszeitraum fehlt";
  if (x.konflikt) return "Weitere Rechnung oder unklarer Auftragsbezug";
  if (
    !x.gemeldet ||
    x.gemeldet > plus(x.bis, 45) ||
    x.gemeldet < plus(x.bis, -45)
  )
    return "Abrechnungsstand abweichend";
  if (
    x.bis !== z.bis ||
    x.bis < "2024-12-31" ||
    x.bis >= stichtag ||
    x.faellig > stichtag
  )
    return "Stichtag oder Vertragslaufzeit prüfen";
  if (
    x.monate !== 3 ||
    !x.ueberwachung ||
    +x.menge !== 3 ||
    +z.menge !== monate(z.von, z.bis) ||
    monate(plus(x.bis, 1), stichtag) % 3
  )
    return "Turnus oder Mengenbasis prüfen";
  if (
    +z.preis !== +x.preis ||
    +x.preis <= 0 ||
    z.einheit !== x.einheit ||
    z.steuer !== x.steuer ||
    z.nk !== x.nk ||
    z.rabatt ||
    x.rabatt ||
    z.satz !== x.satz
  )
    return "Konditionen oder NK abweichend";
  if (x.historie.some((y) => !y.bis && y.datum >= z.von))
    return "Weitere Rechnung ohne Leistungszeitraum";
  if (x.historie.some((y) => y !== z && y.bis >= z.von && y.von <= z.bis))
    return "Überschneidung im letzten Zeitraum";
  return "";
}
function plaene(s) {
  const heads = new Map(s.ORDER.map((o) => [o.ID, o])),
    pos = new Map(),
    historie = new Map(),
    out = new Map();
  const key = (id, p) => id + ":" + p;
  const refs = new Map(),
    andere = new Map(),
    adds = new Map(),
    kontrolle = require("./kontrolle");
  const fach = (o, x) =>
    JSON.stringify([o.FK_TBL_CONTACT, o.MATCHCODE, x.PRODUCT_ID]);
  for (const z of s.ORDER_ADDITION || []) {
    if (!adds.has(z.FK_TBL_ORDER)) adds.set(z.FK_TBL_ORDER, []);
    adds.get(z.FK_TBL_ORDER).push(z);
  }
  const satz = (id) => kontrolle.satz(adds.get(id) || []);
  for (const x of s.ORDER_ITEM) {
    const o = heads.get(x.FK_TBL_ORDER);
    if (+o?.FK_REF_ORDER_TYPE !== 22 || +x.ITEM_TYPE || !x.PRODUCT_ID) continue;
    const k = fach(o, x);
    refs.set(k, refs.has(k) ? null : o);
  }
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
    const datum = tag(o.ORDER_DATE),
      kfach = fach(o, x);
    const direkt =
      +a?.FK_REF_ORDER_TYPE === 22 &&
      a.FK_TBL_CONTACT === o.FK_TBL_CONTACT &&
      a.MATCHCODE === o.MATCHCODE;
    if (!direkt) {
      const kandidat = refs.get(kfach);
      if (
        !kandidat ||
        !o.MATCHCODE ||
        !o.FK_TBL_CONTACT ||
        a ||
        !/überwachung/i.test(x.PRODUCT_TEXT || "")
      ) {
        if (!andere.has(kfach)) andere.set(kfach, []);
        andere.get(kfach).push({ datum, ...zeitraum(x.PRODUCT_TEXT) });
        continue;
      }
      a = kandidat;
    }
    const ref = key(a.ID, x.PRODUCT_ID);
    if (!datum) {
      if (!andere.has(kfach)) andere.set(kfach, []);
      andere.get(kfach).push({ datum: "9999-12-31" });
      continue;
    }
    if (a.ORDER_DATE === null || datum < tag(a.ORDER_DATE)) continue;
    if (!historie.has(ref)) historie.set(ref, []);
    historie.get(ref).push({
      datum,
      nummer: o.USER_ID,
      zuordnung: direkt ? "Belegkette" : "Fachschlüssel",
      steuer: kontrolle.position(x).steuer,
      nk: kontrolle.position(x).nk,
      rabatt: +x.DISCOUNTVALUE || 0,
      satz: satz(o.ID),
      menge: x.QUANTITY,
      einheit: x.QUANTITY_UNIT,
      preis: x.PRODUCT_PRICE,
      ...zeitraum(x.PRODUCT_TEXT),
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
    const folge = (historie.get(k) || []).sort(
      (a, b) =>
        a.datum.localeCompare(b.datum) ||
        String(a.nummer).localeCompare(String(b.nummer)),
    );
    const bis = folge
      .map((z) => z.bis)
      .filter(Boolean)
      .sort()
      .at(-1);
    out.get(o.ID).push({
      id: r.ID,
      faellig: tag(r.DUE_DATE),
      ueberwachung:
        /überwachung/i.test(x?.PRODUCT_TEXT || "") &&
        /überwachung/i.test(r.PRODUCT_TEXT || ""),
      satz: satz(o.ID),
      nk: x ? kontrolle.position(x).nk : null,
      rabatt: +x?.DISCOUNTVALUE || 0,
      konflikt: (andere.get(fach(o, r)) || []).some((z) =>
        z.bis ? z.bis >= bis : z.datum >= bis,
      ),
      position: x?.ID,
      artikel: r.PRODUCT_ID,
      monate,
      grund,
      menge: r.QUANTITY,
      preis: r.PRODUCT_PRICE,
      einheit: r.QUANTITY_UNIT,
      steuer: require("./kontrolle").position(r).steuer,
      historie: folge,
      bis,
      letzte: folge.at(-1),
      gemeldet: tag(r.DATE_LAST_INVOICED),
    });
  }
  for (const rows of out.values())
    for (const x of rows)
      if (x.position && rows.some((y) => y !== x && y.position === x.position))
        x.grund = "Mehrere Regeln zur Position";
  for (const rows of out.values())
    for (const x of rows) {
      x.pruefen = pruefung(x);
      if (!x.pruefen && rows.length > 1)
        x.pruefen = "Weitere Regel im Auftrag prüfen";
      if (!x.pruefen) {
        x.anschluss = plus(x.bis, 1);
        x.anzahl = monate(x.anschluss, stichtag) / x.monate;
      }
    }
  return out;
}
async function abgleich(db, s, melden = () => {}) {
  melden("Wiederholungen und letzte Rechnungen zuordnen");
  await new Promise(setImmediate);
  const map = plaene(s),
    heads = new Map(s.ORDER.map((o) => [o.ID, o]));
  let anzahl = 0;
  const belege = await db.rows(
    "SELECT id,quellid,nummer,alt,version,regelplan FROM orderdesk_beleg WHERE art='Auftrag' AND quellid IS NOT NULL AND serienstatus IS NULL AND status IN ('Offen','Erledigt','Abrechnung prüfen') FOR UPDATE",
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
    if (b.regelplan) {
      const bisher = JSON.parse(b.regelplan);
      if (
        bisher.some((x) => x.start) ||
        (bisher.every((x) => x.pruefen !== undefined) &&
          JSON.stringify(bisher) === JSON.stringify(plan))
      )
        continue;
      if (
        bisher.length !== plan.length ||
        bisher.some(
          (x) =>
            !plan.some(
              (y) =>
                y.id === x.id &&
                [
                  "artikel",
                  "position",
                  "menge",
                  "preis",
                  "monate",
                  "steuer",
                  "einheit",
                  "grund",
                ].every((k) => x[k] === y[k]),
            ),
        )
      )
        continue;
    }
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
  for (const [i, x] of plan.entries())
    if (f["regel_" + x.id] === "ja" || f["regel_p" + i] === "ja") {
      check(!x.grund, "Uneindeutige Regel gesperrt");
      const beginn = f["von_" + x.id] || f["von_p" + i];
      check(
        beginn,
        "Ersten offenen Periodenbeginn für jede ausgewählte Position angeben",
      );
      x.start = date(beginn);
      x.nachlauf = !!x.ueberwachung;
      if (x.nachlauf && x.start < wechsel)
        check(
          x.start.endsWith("-01") && monate(x.start, stichtag) % x.monate === 0,
          "Für den Jahreswechsel nur vollständige Intervalle auswählen",
        );
      const komplett =
        (x.anschluss && x.start >= x.anschluss) ||
        (x.bis &&
          x.historie?.every((z) => z.bis && +z.menge > 0 && +z.preis >= 0));
      check(
        !b.datum || x.start >= b.datum,
        "Beginn liegt vor der Beauftragung",
      );
      check(
        x.start > (x.bis || "") &&
          (komplett || x.start > (x.letzte?.datum || "")) &&
          (x.anschluss ||
            (x.gemeldet <= x.letzte?.datum && komplett) ||
            x.start > (x.gemeldet || "")),
        "Ersten offenen Zeitraum nach der letzten Abrechnung wählen",
      );
    }
  for (const x of plan)
    if (
      x.start &&
      plan.some(
        (y) => y.start === x.start && x.monate === y.monate && y.nachlauf,
      )
    )
      x.nachlauf = true;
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
module.exports = {
  stichtag,
  wechsel,
  zeitraum,
  kopf,
  plaene,
  abgleich,
  aktivieren,
  weiter,
  auswahl,
};
