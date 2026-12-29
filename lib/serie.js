"use strict";
const { date, plus, today, check } = require("./hilfen");
function at(b, n = b.folge) {
  const start = date(b.starttag),
    count = n * b.rhythmus;
  if (b.einheit !== "Monate")
    return plus(start, count * (b.einheit === "Wochen" ? 7 : 1));
  const [y, m, d] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + count, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + count, Math.min(d, last)))
    .toISOString()
    .slice(0, 10);
}
const turnus = require("./turnus");
const { calc, Decimal, typ } = require("./hilfen");
function period(b, now = today(), fest = null) {
  const von = at(b),
    nachlauf =
      b.regelids &&
      JSON.parse(b.regelplan).some(
        (x) =>
          (x.nachlauf || x.buendel > 1) &&
          b.regelids.split(",").includes(String(x.id)),
      );
  const umstellung = !!nachlauf && !turnus.eigen(b) && von < turnus.wechsel;
  // Auch ältere, bereits aktivierte Regeln am Jahresabschluss trennen.
  if (
    !umstellung &&
    !(nachlauf && turnus.eigen(b)) &&
    fest === null &&
    von < turnus.wechsel &&
    now >= turnus.wechsel
  ) {
    const ende = period(b, turnus.stichtag);
    if (ende.ok && ende.bis === turnus.stichtag)
      return { ...ende, jahresabschluss: true };
  }
  const grenze = umstellung ? turnus.stichtag : now;
  const faellig = (n) =>
    nachlauf ? at(b, b.folge + n) : at(b, b.folge + n - 1);
  let n = fest ?? 1;
  check(
    Number.isSafeInteger(n) && n >= 1 && n <= 120000 && +b.rhythmus > 0,
    "Turnusanzahl prüfen",
  );
  if (fest === null) {
    const passt = (k) =>
      (!b.endtag || at(b, b.folge + k - 1) <= b.endtag) &&
      (umstellung
        ? at(b, b.folge + k) <= turnus.wechsel
        : faellig(k) <= grenze);
    let hoch = 2;
    while (hoch <= 120000 && passt(hoch)) {
      n = hoch;
      hoch *= 2;
    }
    while (hoch - n > 1) {
      const m = Math.floor((hoch + n) / 2);
      if (m <= 120000 && passt(m)) n = m;
      else hoch = m;
    }
  }
  const bis = plus(at(b, b.folge + n), -1);
  return {
    von,
    bis,
    n,
    umstellung,
    jahresabschluss:
      bis === turnus.stichtag && (umstellung || now >= turnus.wechsel),
    termin: umstellung ? turnus.wechsel : faellig(n),
    ok:
      (!b.endtag || at(b, b.folge + n - 1) <= b.endtag) &&
      (!umstellung || bis === turnus.stichtag),
  };
}
function skalieren(rows, n, jeIntervall = false) {
  return rows.map((x) => {
    const faktor = n * (jeIntervall ? x.buendel || 1 : 1);
    if (faktor === 1 || typ(x)) return x;
    const frei = new Decimal(x.menge).times(faktor);
    return { ...x, menge: frei.toString(), frei };
  });
}
function geplant(b, t) {
  if (!b.regelids) return new Decimal(b.netto || 0).times(t.n).toFixed(2);
  const a = JSON.parse(b.regelplan).filter((x) =>
    b.regelids.split(",").includes(String(x.id)),
  );
  return calc(skalieren(a, t.n, true), 1, b.nksatz, b.nkinfo).netto;
}

const de = (x) => x.split("-").reverse().join(".");
const service = (t) => de(t.von) + " bis " + de(t.bis);
async function wechselListe(rows) {
  const daten = await rows(
    require("./daten").query +
      "WHERE b.art='Auftrag' AND b.quellid IS NOT NULL AND b.regelplan IS NOT NULL AND b.serienstatus IS NULL AND b.status IN ('Offen','Abrechnung prüfen') AND b.testlauf IS NULL AND k.aktiv IS DISTINCT FROM 'nein' AND k.debitor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM orderdesk_beleg a WHERE a.quelle=b.id AND a.quellid IS NULL AND a.status NOT IN ('Verworfen','Storniert')) ORDER BY b.nummer,b.id",
  );
  return daten.flatMap((b) => {
    const plan = JSON.parse(b.regelplan),
      x = plan[0];
    if (
      plan.length !== 1 ||
      !x.anschluss ||
      x.pruefen !== "" ||
      x.start ||
      !b.debitor ||
      +b.nksatz !== +x.satz ||
      b.datum > x.anschluss
    )
      return [];
    return [
      {
        ...b,
        regel: x,
        netto: geplant({ ...b, regelids: String(x.id) }, { n: x.anzahl }),
      },
    ];
  });
}
async function sammeln(db, f, log, now) {
  check(f.geprueft === "ja", "Offene Leistung und Vertragsbestand bestätigen");
  const auswahl = String(f.auswahl || "").split(",");
  const ids = auswahl.map((z) => Number(z.split(":")[0]));
  check(
    ids.length && ids.every((n) => Number.isSafeInteger(n) && n > 0),
    "Mindestens einen Auftrag auswählen",
  );
  await db.rows(
    "SELECT id FROM orderdesk_beleg WHERE id=ANY($1::int[]) ORDER BY id FOR UPDATE",
    ids,
  );
  const liste = await wechselListe(db.rows);
  const set = liste.filter((b) => auswahl.includes(b.id + ":" + b.version));
  check(
    set.length && set.length === auswahl.length,
    "Auswahl geändert. Bitte Vorschläge neu laden.",
  );
  for (const b of set) {
    await action(
      db,
      b,
      {
        aktion: "serie",
        einheit: "Monate",
        regel_p0: "ja",
        von_p0: b.regel.anschluss,
      },
      log,
      now,
    );
    const aktiv = await db.get("beleg", b.id);
    await action(
      db,
      aktiv,
      {
        aktion: "vorschlag",
        periode: b.regel.anschluss,
        bis: turnus.stichtag,
        jahresende: f.jahresende,
      },
      log,
      now,
    );
    await log(
      b.id,
      "Umstellung",
      "Offene Überwachung gemeinsam bestätigt bis 31.12.2026",
    );
  }
  return "Vorschlaege";
}
async function proposals(db) {
  const data = await db.rows(
    require("./daten").query +
      "WHERE k.aktiv IS DISTINCT FROM 'nein' AND b.art='Auftrag' AND b.status='Offen' AND b.serienstatus IN ('Aktiv','Pausiert')",
  );
  const pending = await db.rows(
    "SELECT id,quelle,periode,bis,turnuszahl FROM orderdesk_beleg WHERE art='Rechnung' AND status='Entwurf'",
  );
  const map = new Map(pending.map((r) => [r.quelle, r]));
  return data
    .map((b) => {
      const r = map.get(b.id),
        t = period(b, today(), r?.periode ? r.turnuszahl || 1 : null);
      return { ...b, ...t, netto: geplant(b, t), entwurf: r?.id };
    })
    .sort((a, b) => a.von.localeCompare(b.von) || a.id - b.id);
}
async function action(db, b, f, log, now) {
  const { one, save, write, get, mandant } = db,
    id = b.id;
  check(
    b.art === "Auftrag" &&
      (b.status === "Offen" ||
        (f.aktion === "serie" &&
          b.quellid &&
          ["Erledigt", "Abrechnung prüfen"].includes(b.status))),
    "Offener Auftrag erforderlich",
  );
  check(
    !(await one(
      "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
      id,
    )),
    "Zuerst vorhandenen Entwurf bearbeiten",
  );
  const update = (x) => save("beleg", { ...x, version: b.version + 1 }, id);
  const a = f.aktion;
  if (a === "serie") {
    if (f.positionsplan === "ja") {
      check(!b.serienstatus && !b.regelplan, "Positionsplan bereits vorhanden");
      const offen = await require("./belegkette").rest(db, b);
      const zeilen = offen
        .filter((x) => !x.typ)
        .map((x) => ({
          ...x,
          ...require("./positionen").taktFelder({
            takt: f["takt_" + x.id],
            takteinheit: f["takteinheit_" + x.id],
            buendel: f["buendel_" + x.id],
            abtag: f["abtag_" + x.id],
          }),
        }));
      check(
        zeilen.every((x) => !x.takt || x.abtag),
        "Ersten offenen Termin je Turnusposition wählen",
      );
      const plan = turnus.positionsplan(b, zeilen);
      check(plan, "Mindestens eine wiederkehrende Leistung wählen");
      await update({ ...plan, status: "Offen" });
      await log(
        id,
        "Positionsplan aktiviert",
        JSON.parse(plan.regelplan)
          .map(
            (x) =>
              x.takt +
              " " +
              x.zeit +
              " · je " +
              (x.buendel || 1) +
              " Turnus(se) ab " +
              de(x.start),
          )
          .join("; "),
      );
      return "Auftraege?b=" + id;
    }
    check(
      !b.serienstatus && ["Monate", "Wochen", "Tage"].includes(f.einheit),
      "Serienregel prüfen",
    );
    if (b.regelplan) {
      const plan = require("./turnus").aktivieren(b, f);
      require("./turnus").auswahl(
        plan,
        await db.rows(
          "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
          id,
        ),
      );
      await update({ ...plan, status: "Offen", serienstatus: "Aktiv" });
      await log(
        id,
        "Faktura-Positionsplan aktiviert · bisherige Abrechnungen bestätigt",
        JSON.parse(plan.regelplan)
          .filter((x) => x.start)
          .map(
            (x) =>
              "Pos. " +
              x.artikel +
              " · " +
              x.monate +
              " Monate ab " +
              de(x.start) +
              (x.bis ? " · erkannt bis " + de(x.bis) : ""),
          )
          .join("; "),
      );
      return "Auftraege?b=" + id;
    }
    // Ältere Formulare sind nur bei genau einer abrechenbaren Leistung eindeutig.
    check(
      (await require("./belegkette").rest(db, b)).filter((x) => !x.typ)
        .length === 1,
      "Turnus einzeln je Position festlegen",
    );
    const rhythmus = +f.rhythmus;
    check(
      Number.isInteger(rhythmus) && rhythmus >= 1 && rhythmus <= 365,
      "Intervall 1–365",
    );
    const starttag = date(f.starttag),
      endtag = f.endtag ? date(f.endtag) : null;
    check(
      starttag >= "1900-01-01" &&
        starttag <= "2200-12-31" &&
        (!endtag || endtag >= starttag),
      "Ersten und letzten Abrechnungstermin prüfen",
    );
    await update({
      status: "Offen",
      starttag,
      endtag,
      einheit: f.einheit,
      rhythmus,
      folge: 0,
      serienstatus: "Aktiv",
    });
    await log(
      id,
      "Regelauftrag",
      starttag + " / alle " + rhythmus + " " + f.einheit,
    );
  } else if (a === "vorschlag") {
    const t = period(b, now);
    check(
      b.serienstatus === "Aktiv" &&
        t.ok &&
        (t.umstellung || t.termin <= now) &&
        t.von === f.periode &&
        (!f.bis || t.bis === f.bis),
      "Noch nicht fällig oder Vorschlag veraltet",
    );
    const k = await get("kunde", b.kunde);
    check(k.aktiv !== "nein", "Debitor ist inaktiv");
    check(k.debitor, "Debitorennummer fehlt");
    require("./debitor").nummer(k.nummer, k.debitor);
    check(
      f.jahresende !== "ja" || t.jahresabschluss,
      "Rechnungsdatum 31.12.2026 nur für den Jahresabschluss 2026 wählen",
    );
    const datum =
      t.jahresabschluss && f.jahresende === "ja"
        ? turnus.stichtag
        : t.umstellung && now < turnus.wechsel
          ? turnus.wechsel
          : now;
    const r = await save("beleg", {
      projekt: b.projekt,
      bearbeiter: b.bearbeiter,
      anrede: b.anrede,
      einleitung: b.einleitung,
      kunde: b.kunde,
      art: "Rechnung",
      nksatz: b.nksatz,
      nkinfo: b.nkinfo,
      status: "Entwurf",
      quelle: id,
      betreff: b.betreff,
      leistung: service(t),
      anschrift: require("./stamm").rechnung(k).anschrift,
      facility: b.facility,
      bestellnr: b.bestellnr,
      hinweis: b.quellid ? "" : require("./hinweise").belegtext(b.hinweis),
      datum,
      turnuszahl: t.n,
      rhythmus: b.rhythmus,
      einheit: b.einheit,
      faellig: plus(datum, k.ziel ?? 14),
      version: 1,
      stufe: 0,
      regelids: b.regelids,
      periode: t.von,
      bis: t.bis,
    });
    await require("./belegkette").kopie(db, b, r.id, {}, false, t.n);
    await update({});
    await log(id, "Serienentwurf", service(t));
    await log(
      r.id,
      "Turnusabrechnung",
      b.nummer + " · Rechnungsdatum " + de(datum) + " · " + service(t),
    );
    return "Rechnungen?b=" + r.id;
  } else {
    const s = { pause: "Pausiert", fortsetzen: "Aktiv", beenden: "Beendet" }[a];
    check(
      s &&
        ["Aktiv", "Pausiert"].includes(b.serienstatus) &&
        s !== b.serienstatus,
      "Serienstatus prüfen",
    );
    await update({
      serienstatus: s,
      status: s === "Beendet" && !turnus.eigen(b) ? "Beendet" : "Offen",
    });
    await log(id, "Regelauftrag", s);
  }
  return "Auftraege?b=" + id;
}
async function finish(db, b) {
  const a = await db.one(
    "SELECT * FROM orderdesk_beleg WHERE id=$1 FOR UPDATE",
    b.quelle,
  );
  check(
    a?.serienstatus === "Aktiv" && a.status === "Offen" && a.kunde === b.kunde,
    "Serie nicht aktiv",
  );
  const t = period(a, today(), b.turnuszahl || 1);
  check(
    !t.umstellung || today() >= turnus.wechsel,
    "Übergangsrechnung erst ab 01.01.2027 festschreiben",
  );
  check(
    t.ok &&
      t.von === b.periode &&
      t.bis === b.bis &&
      service(t) === b.leistung &&
      b.datum >= t.von &&
      (!t.umstellung || b.datum >= turnus.stichtag) &&
      today() >= t.termin,
    "Zeitraum stimmt nicht mit Regelauftrag überein",
  );
  const done = a.endtag && at(a, a.folge + t.n) > a.endtag;
  return db.save(
    "beleg",
    {
      folge: a.folge + t.n,
      ...(a.regelids ? require("./turnus").weiter(a, b) : {}),
      version: a.version + 1,
      status: done ? "Beendet" : "Offen",
      serienstatus: done ? "Beendet" : "Aktiv",
    },
    a.id,
  );
}
module.exports = {
  wechselListe,
  sammeln,
  skalieren,
  geplant,
  action,
  finish,
  proposals,
  at,
  period,
  service,
};
