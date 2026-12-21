"use strict";
const { Decimal } = require("./hilfen");
const D = (x) => new Decimal(x || 0);
const prozent = (x) => D(x).times(100).toString();
const erlaubt = (x) => String(x.ALLOW_ADDITION) === "0";
const neben = (x) =>
  Number(x.ADDITIONTYPE) === 1 && /neben?kosten/i.test(x.CAPTION || "");
const satz = (adds) =>
  adds
    .filter(neben)
    .reduce((n, x) => n.plus(prozent(x.ADDITIONVALUE)), D(0))
    .toString();
function position(r) {
  return {
    pos: String(r.ITEM_NUMBER ?? "").trim(),
    nk: erlaubt(r) && !Number(r.ITEM_TYPE) ? "ja" : "nein",
    steuer: prozent(r.TAXVALUE),
    rabatt: prozent(r.DISCOUNTVALUE),
  };
}
function status(art, kopf, zahlungen, mitRechnung) {
  if (["Angebot", "Altangebot"].includes(art)) return "Offen";
  if (art === "Auftrag")
    return kopf.STATE === "Erledigt"
      ? "Erledigt"
      : mitRechnung
        ? "Abrechnung prüfen"
        : "Offen";
  if (art !== "Rechnung") return "Archiv";
  const soll = D(kopf.TOTAL_PRICE_INCL_TAX).toDP(2);
  const ist = zahlungen.reduce(
    (n, z) => n.plus(D(z.PAID_AMOUNT ?? z.betrag).toDP(2)),
    D(0),
  );
  if (zahlungen.length && soll.eq(ist) && !soll.isZero()) return "Archiv";
  if (Number(kopf.PAID) === 1 || soll.lte(0) || ist.gt(soll) || ist.lt(0))
    return "Zahlung prüfen";
  return ist.gt(0) ? "Teilbezahlt" : "Offen";
}
function kontrolle(b, zeilen, zahlungen = []) {
  const alt = JSON.parse(b.alt || "{}");
  let sum = D(0),
    basis = D(0),
    nk = D(0);
  const lines = zeilen.map((x) => {
    const raw = JSON.parse(x.alt || "{}").position;
    const r = raw ? { ...x, ...position(raw) } : x;
    r.typ = require("./hilfen").typ(r);
    const wert = !r.typ;
    if (!wert) r.nk = "nein";
    const netto = wert
      ? D(r.menge)
          .times(D(r.preis))
          .times(D(1).minus(D(r.rabatt).div(100)))
          .toDP(2)
      : D(0);
    sum = sum.plus(netto);
    if (r.nk === "ja") basis = basis.plus(netto);
    return { ...r, wert, netto, nkb: D(0) };
  });
  const teile = [];
  let gesamt = sum,
    grund = basis;
  for (const a of (alt.zuschlaege || []).sort(
    (x, y) => x.SORT - y.SORT || x.ID - y.ID,
  )) {
    const pro = +a.ADDITIONTYPE !== 2;
    const betrag = D(a.ADDITIONVALUE)
      .times(pro ? grund : 1)
      .toDP(2);
    if (neben(a)) {
      nk = nk.plus(betrag);
      // Kumulierte Rundung: die Centanteile ergeben exakt den Zuschlag der Basis.
      let lauf = D(0),
        verteilt = D(0);
      for (const x of lines)
        if (x.nk === "ja") {
          lauf = lauf.plus(x.netto);
          const bis = basis.eq(0)
            ? D(0)
            : lauf.times(betrag).div(basis).toDP(2);
          x.nkb = x.nkb.plus(bis.minus(verteilt));
          verteilt = bis;
        }
    }
    teile.push({
      name: a.CAPTION || "Zu-/Abschlag",
      nk: neben(a),
      satz: pro ? prozent(a.ADDITIONVALUE) : null,
      basis: grund,
      betrag,
    });
    gesamt = gesamt.plus(betrag);
    grund = grund.plus(betrag);
  }
  const bezahlt = zahlungen.reduce((n, z) => n.plus(D(z.betrag)), D(0));
  return {
    lines,
    sum,
    basis,
    nk,
    teile,
    gesamt,
    differenz: D(b.netto).minus(gesamt),
    bezahlt,
    rest: D(b.brutto).minus(bezahlt),
    zahlungen,
  };
}
async function korrigieren(db) {
  const m = db.mandant;
  const zahlungen = new Map();
  for (const z of await db.rows("SELECT beleg,betrag FROM orderdesk_zahlung")) {
    if (!zahlungen.has(z.beleg)) zahlungen.set(z.beleg, []);
    zahlungen.get(z.beleg).push(z);
  }
  const updates = [];
  for (const b of await db.rows(
    "SELECT id,art,hinweis,alt,status FROM orderdesk_beleg WHERE quellid IS NOT NULL AND alt IS NOT NULL AND nksatz IS NULL AND (status='Archiv' OR art IN ('Angebot','Auftrag')) FOR UPDATE",
  )) {
    const a = JSON.parse(b.alt);
    if (!a.kopf) continue;
    updates.push({
      id: b.id,
      nksatz: satz(a.zuschlaege || []),
      status: ["Abgelehnt", "Abgeschlossen", "Ersetzt", "Beauftragt"].includes(
        b.status,
      )
        ? b.status
        : status(
            b.art,
            a.kopf,
            zahlungen.get(b.id) || [],
            !/^Keine eindeutig/.test(b.hinweis || ""),
          ),
    });
  }
  if (!updates.length) return 0;
  const ids = updates.map((x) => x.id);
  await db.write(
    `UPDATE orderdesk_beleg_position p SET
    nk=CASE WHEN r->>'ALLOW_ADDITION'='0' AND coalesce(r->>'ITEM_TYPE','0')='0' THEN 'ja' ELSE 'nein' END,
    pos=trim(r->>'ITEM_NUMBER'), steuer=trim_scale(coalesce((r->>'TAXVALUE')::numeric,0)*100)::text,
    rabatt=trim_scale(coalesce((r->>'DISCOUNTVALUE')::numeric,0)*100)::text
    FROM (SELECT id,alt::json->'position' r FROM orderdesk_beleg_position WHERE mandant=$1 AND beleg=ANY($2::int[]) AND alt IS NOT NULL) s
    WHERE p.id=s.id AND p.mandant=$1 AND s.r IS NOT NULL`,
    m,
    ids,
  );
  await db.write(
    `UPDATE orderdesk_beleg b SET status=x.status,nksatz=x.nksatz,version=b.version+1 FROM json_to_recordset($2::json) AS x(id int,status text,nksatz text) WHERE b.id=x.id AND b.mandant=$1`,
    m,
    JSON.stringify(updates),
  );
  await db.write(
    `UPDATE orderdesk_artikel SET nk=CASE WHEN alt::json->>'ALLOW_ADDITION'='0' THEN 'ja' ELSE 'nein' END,steuer=CASE WHEN steuer::numeric IN (0.19,0.07,0.16) THEN trim_scale(steuer::numeric*100)::text ELSE steuer END WHERE mandant=$1 AND quellid IS NOT NULL AND alt IS NOT NULL AND version=1 AND alt::json->>'ALLOW_ADDITION' IS NOT NULL`,
    m,
  );
  return updates.length;
}
module.exports = {
  kontrolle,
  position,
  status,
  erlaubt,
  satz,
  prozent,
  korrigieren,
};
