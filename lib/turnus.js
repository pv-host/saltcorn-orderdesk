"use strict";
const { check, plus, date, dec } = require("./hilfen");
const tag = (x) => String(x || "").slice(0, 10);
function kopf(o, art) {
  const code = String(o.MATCHCODE || "").trim(),
    v = {};
  if (/^(?:(?:19|20)\d{2}|[A-Z]{2}\d{2})-\d+$/i.test(code)) v.projekt = code;
  else if (/^\d{4}-\d{2}$/.test(code))
    v.facility = "[" + code.slice(0, 4) + "]";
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
// Eine IT-Hau-Regel enthält bereits die Gesamtmenge je Rechnungsintervall.
function monatsposten(x) {
  return (
    x.ueberwachung &&
    (x.altMonate ?? x.monate) === 3 &&
    +(x.altMenge ?? x.menge) === 3
  );
}
function abgleichHistorie(x) {
  const rows = x.historie || [],
    ergebnis = new Map();
  let ende;
  for (const z of [...rows].sort((a, b) =>
    String(a.von || "").localeCompare(b.von || ""),
  )) {
    const hinweise = [];
    if (z.zuordnung !== "Belegkette") hinweise.push("Zuordnung prüfen");
    if (!z.von || !z.bis) hinweise.push("Zeitraum fehlt");
    else {
      const dauer = monate(z.von, z.bis);
      if (ende && z.von <= ende) hinweise.push("Überschneidung");
      else if (ende && z.von > plus(ende, 1)) hinweise.push("Lücke davor");
      if (!ende || z.bis > ende) ende = z.bis;
      if (
        !x.monate ||
        !(+x.menge > 0) ||
        !(+z.menge > 0) ||
        x.einheit !== z.einheit ||
        (!monatsposten(x) && dauer % x.monate) ||
        +z.menge * x.monate !== dauer * +x.menge
      )
        hinweise.push("Menge oder Einheit prüfen");
    }
    ergebnis.set(z, hinweise.join(" · ") || "Zeitraum und Menge passend");
  }
  return ergebnis;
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
// Nur Metadaten ergänzen. Keine Änderung an Quelle, Leistungsdaten oder PDF.
function zuordnen(belege, positionen) {
  const kopf = new Map(belege.map((b) => [b.id, b])),
    gruppen = new Map(),
    result = [];
  for (const p of positionen) {
    const b = kopf.get(p.beleg);
    if (!b || !p.artikel || +p.art || !(+p.menge > 0)) continue;
    let a = b;
    const seen = new Set();
    while (
      a?.art === "Rechnung" &&
      !seen.has(a.id) &&
      a.kunde === b.kunde &&
      a.kontakt === b.kontakt &&
      a.code === b.code
    ) {
      seen.add(a.id);
      a = kopf.get(a.quelle);
    }
    if (
      a?.art !== "Auftrag" ||
      a.kunde !== b.kunde ||
      !a.kontakt ||
      a.kontakt !== b.kontakt ||
      a.code !== b.code ||
      !a.datum ||
      !b.datum ||
      b.datum < a.datum
    )
      continue;
    const key = JSON.stringify([a.id, p.artikel]);
    if (!gruppen.has(key)) gruppen.set(key, { a, original: [], zeilen: [] });
    const g = gruppen.get(key);
    if (b === a) g.original.push(p);
    else g.zeilen.push({ ...p, ...zeitraum(p.text) });
  }
  for (const { a, original, zeilen } of gruppen.values()) {
    if (original.length !== 1 || !zeilen.length) continue;
    const o = original[0],
      regeln = JSON.parse(a.regelplan || "[]").filter(
        (r) => String(r.position) === o.pid && String(r.artikel) === o.artikel,
      );
    if (regeln.length > 1 || regeln[0]?.grund) continue;
    const regel = regeln[0];
    const monatlich = (p) =>
      /überwachung/i.test(p.text) && /monatlich/i.test(p.text);
    const plausibel = zeilen.filter(
      (p) => p.bis && monatlich(p) && +p.menge === monate(p.von, p.bis),
    );
    const wiederholt =
      monatlich(o) &&
      plausibel.some((p) =>
        plausibel.some((q) => q.beleg !== p.beleg && q.von > p.bis),
      );
    if (!regel && !wiederholt) continue;
    const label = regel
      ? regel.monate === 3
        ? "quartalsweise"
        : regel.monate === 12
          ? "jährlich"
          : regel.monate + " Monate"
      : "monatliche Leistung · historisch";
    const treffer = regel ? zeilen : plausibel;
    for (const p of treffer)
      result.push({
        id: p.id,
        beleg: p.beleg,
        auftrag: a.id,
        info: label + (p.bis ? " · " + require("./serie").service(p) : ""),
      });
    if (!regel)
      result.push({ id: o.id, beleg: a.id, auftrag: null, info: label });
  }
  return result;
}
async function kennzeichnen(db) {
  // Nur eindeutige Artikel derselben Angebotskette. Keine Änderung an Alttext, Beträgen oder Originaldaten.
  await db.write(
    `WITH zuordnung AS (
 SELECT a.id, z.alt::json->'position'->>'PRODUCT_ID' artikel,
 min(z.id) pid, min((r->>'monate')::int) takt
 FROM orderdesk_beleg a JOIN orderdesk_beleg b ON b.quelle=a.id AND b.kunde=a.kunde AND b.mandant=a.mandant
 JOIN orderdesk_beleg_position z ON z.beleg=a.id AND z.mandant=a.mandant
 CROSS JOIN LATERAL jsonb_array_elements(b.regelplan::jsonb) r
 WHERE a.mandant=$1 AND a.art='Angebot' AND a.quellid IS NOT NULL AND b.art='Auftrag' AND b.quellid IS NOT NULL
 AND z.alt::json->'position'->>'PRODUCT_ID'=r->>'artikel' AND coalesce(r->>'grund','')='' AND (r->>'monate')::int>0
 AND coalesce(z.alt::json->'position'->>'ITEM_TYPE','0')='0'
 GROUP BY a.id,z.alt::json->'position'->>'PRODUCT_ID' HAVING count(*)=1)
 UPDATE orderdesk_beleg_position p SET takt=q.takt,takteinheit='Monate' FROM zuordnung q
 WHERE p.id=q.pid AND p.mandant=$1 AND p.takt IS NULL`,
    db.mandant,
  );
  const belege = await db.rows(
    "SELECT id,art,kunde,quelle,datum,regelplan,alt::json->'kopf'->>'FK_TBL_CONTACT' kontakt,alt::json->'kopf'->>'MATCHCODE' code FROM orderdesk_beleg WHERE quellid IS NOT NULL AND alt IS NOT NULL AND art IN ('Auftrag','Rechnung')",
  );
  if (!belege.length) return;
  const pos = await db.rows(
    "SELECT id,beleg,text,menge,alt::json->'position'->>'ID' pid,alt::json->'position'->>'PRODUCT_ID' artikel,alt::json->'position'->>'ITEM_TYPE' art FROM orderdesk_beleg_position WHERE alt IS NOT NULL",
  );
  const daten = zuordnen(belege, pos);
  await db.write(
    `WITH x AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(id int,beleg int,auftrag int,info text)),
 p AS (UPDATE orderdesk_beleg_position z SET turnusinfo=x.info FROM x WHERE z.mandant=$2 AND z.id=x.id AND z.beleg=x.beleg AND z.turnusinfo IS DISTINCT FROM x.info)
 UPDATE orderdesk_beleg b SET turnusauftrag=x.auftrag FROM (SELECT DISTINCT beleg,auftrag FROM x WHERE auftrag IS NOT NULL) x
 WHERE b.mandant=$2 AND b.id=x.beleg AND b.art='Rechnung' AND b.turnusauftrag IS DISTINCT FROM x.auftrag`,
    JSON.stringify(daten),
    db.mandant,
  );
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
  melden("Turnusrechnungen und Positionen kennzeichnen");
  await kennzeichnen(db);
  return anzahl;
}
function eigen(b) {
  return !!b.regelplan && !!JSON.parse(b.regelplan)[0]?.lokal;
}
function positionsplan(b, lines) {
  const plan = lines
    .filter((x) => !require("./hilfen").typ(x) && x.takt)
    .map((x) => {
      const anker = x.abtag || b.datum;
      check(
        anker >= b.datum && anker <= "2200-12-31",
        "Position " +
          x.pos +
          ": erster Turnustermin muss am oder nach dem Auftragsdatum liegen",
      );
      return {
        lokal: true,
        id: x.id,
        anker,
        start: anker,
        folge: 0,
        takt: x.takt,
        zeit: x.takteinheit,
        buendel: x.buendel || 1,
        menge: x.menge,
        einheit: x.einheit,
        preis: x.preis,
        rabatt: x.rabatt,
        steuer: x.steuer,
        nk: x.nk,
      };
    });
  return plan.length ? { ...lokalWeiter(plan), serienstatus: "Aktiv" } : null;
}
function lokalWeiter(plan) {
  const intervall = (x) => x.takt * (x.buendel || 1);
  const termin = (x) =>
    x.buendel > 1
      ? require("./serie").at(
          { starttag: x.anker, einheit: x.zeit, rhythmus: intervall(x) },
          x.folge + 1,
        )
      : x.start;
  const x = plan
    .slice()
    .sort((a, b) => termin(a).localeCompare(termin(b)) || a.id - b.id)[0];
  return {
    starttag: x.anker,
    folge: x.folge,
    rhythmus: intervall(x),
    einheit: x.zeit,
    regelplan: JSON.stringify(plan),
    regelids: plan
      .filter(
        (z) =>
          z.anker === x.anker &&
          z.folge === x.folge &&
          intervall(z) === intervall(x) &&
          Boolean(z.buendel > 1) === Boolean(x.buendel > 1) &&
          z.zeit === x.zeit,
      )
      .map((z) => z.id)
      .sort()
      .join(","),
  };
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
      const intervall = f["intervall_" + x.id] ?? f["intervall_p" + i];
      if (intervall != null) {
        check(
          monatsposten(x) && [1, 3, 6, 12].includes(+intervall),
          "Abrechnungsintervall der Importposition prüfen",
        );
        x.altMonate = x.monate;
        x.altMenge = x.menge;
        x.monate = +intervall;
        x.menge = x.monate;
      }
      x.geprueftAb = x.start;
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
  if (eigen(a)) {
    for (const x of plan)
      if (a.regelids.split(",").includes(String(x.id))) {
        x.folge += b.turnuszahl || 1;
        x.start = plus(b.bis, 1);
      }
    return lokalWeiter(plan);
  }
  for (const x of plan)
    if (a.regelids.split(",").includes(String(x.id))) x.start = plus(b.bis, 1);
  return naechste(plan);
}
function auswahl(a, rows) {
  if (!a.regelids) return rows;
  if (eigen(a)) {
    const ids = a.regelids.split(",").map(Number);
    const faktoren = new Map(
      JSON.parse(a.regelplan).map((x) => [x.id, x.buendel || 1]),
    );
    const blocks = require("./positionen")
      .gruppen(
        rows.slice().sort((x, y) => x.sortierung - y.sortierung || x.id - y.id),
      )
      .filter(([x]) => ids.includes(x.id) && !x.typ);
    check(blocks.length === ids.length, "Turnusposition fehlt im Auftrag");
    return blocks.flatMap(([x, ...texte]) => [
      { ...x, buendel: faktoren.get(x.id), frei: dec(x.menge, 6, 0.000001) },
      ...texte,
    ]);
  }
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
  eigen,
  monatsposten,
  abgleichHistorie,
  positionsplan,
  stichtag,
  wechsel,
  kennzeichnen,
  zuordnen,
  zeitraum,
  kopf,
  plaene,
  abgleich,
  aktivieren,
  weiter,
  auswahl,
};
