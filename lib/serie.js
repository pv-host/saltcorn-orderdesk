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
function period(b) {
  const von = at(b),
    bis = plus(at(b, b.folge + 1), -1);
  return { von, bis, ok: !b.endtag || von <= b.endtag };
}
const de = (x) => x.split("-").reverse().join(".");
const service = (t) => de(t.von) + " bis " + de(t.bis);
async function proposals(db) {
  const data = await db.rows(
    require("./daten").query +
      "WHERE k.aktiv IS DISTINCT FROM 'nein' AND b.art='Auftrag' AND b.status='Offen' AND b.serienstatus IN ('Aktiv','Pausiert')",
  );
  const pending = await db.rows(
    "SELECT id,quelle FROM orderdesk_beleg WHERE periode IS NOT NULL AND status='Entwurf'",
  );
  const map = new Map(pending.map((r) => [r.quelle, r.id]));
  return data
    .map((b) => ({ ...b, ...period(b), entwurf: map.get(b.id) }))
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
        "Faktura-Positionsplan aktiviert",
        JSON.parse(plan.regelplan)
          .filter((x) => x.start)
          .map((x) => x.monate + " Monate ab " + de(x.start))
          .join("; "),
      );
      return "Auftraege?b=" + id;
    }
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
    const t = period(b);
    check(
      b.serienstatus === "Aktiv" && t.ok && t.von <= now && t.von === f.periode,
      "Noch nicht fällig oder Vorschlag veraltet",
    );
    const k = await get("kunde", b.kunde);
    check(k.aktiv !== "nein", "Debitor ist inaktiv");
    check(k.debitor, "Debitorennummer fehlt");
    require("./debitor").nummer(k.nummer, k.debitor);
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
      hinweis: b.quellid ? "" : b.hinweis,
      datum: now,
      faellig: plus(now, k.ziel ?? 14),
      version: 1,
      stufe: 0,
      regelids: b.regelids,
      periode: t.von,
      bis: t.bis,
    });
    await require("./belegkette").kopie(db, b, r.id, {}, false);
    await update({});
    await log(id, "Serienentwurf", service(t));
    await log(r.id, "Regelauftrag", b.nummer);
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
      status: s === "Beendet" ? "Beendet" : "Offen",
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
  const t = period(a);
  check(
    t.ok &&
      t.von === b.periode &&
      t.bis === b.bis &&
      service(t) === b.leistung &&
      b.datum >= t.von,
    "Zeitraum stimmt nicht mit Regelauftrag überein",
  );
  const done = a.endtag && at(a, a.folge + 1) > a.endtag;
  return db.save(
    "beleg",
    {
      folge: a.folge + 1,
      ...(a.regelids ? require("./turnus").weiter(a, b) : {}),
      version: a.version + 1,
      status: done ? "Beendet" : "Offen",
      serienstatus: done ? "Beendet" : "Aktiv",
    },
    a.id,
  );
}
module.exports = { action, finish, proposals, at, period, service };
