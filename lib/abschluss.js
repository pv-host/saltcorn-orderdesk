"use strict";
const { check, date, plus } = require("./hilfen");
module.exports = async function (db, b, f, log, user, now) {
  const { one, save, get, rows } = db;
  check(
    !["Archiv", "Abgelehnt", "Entwurf", "Verworfen", "Ersetzt"].includes(
      b.status,
    ),
    "Beleg ist nicht offen",
  );
  const ablehnen = f.aktion === "ablehnen";
  if (f.aktion !== "revision") {
    check(
      ablehnen
        ? b.art === "Angebot" && b.status === "Offen"
        : b.art === "Auftrag" &&
            [
              "Offen",
              "Erledigt",
              "Abgerechnet",
              "Beendet",
              "Abrechnung prüfen",
            ].includes(b.status),
      "Abschluss nicht möglich",
    );
    const tag = date(f.abschlussdatum),
      person = String(f.abschlussperson || "").trim();
    check(
      tag <= now &&
        (!b.datum || tag >= b.datum) &&
        person &&
        person.length <= 160,
      "Datum und Person prüfen",
    );
    check(
      !(await one(
        "SELECT id FROM orderdesk_beleg WHERE (quelle=$1 OR revisionvon=$1) AND (status='Entwurf' OR ($2 AND art='Auftrag' AND status NOT IN ('Verworfen','Storniert')))",
        b.id,
        ablehnen,
      )),
      "Folgebeleg oder Entwurf vorhanden",
    );
    const status = ablehnen ? "Abgelehnt" : "Abgeschlossen";
    await save(
      "beleg",
      {
        status,
        abschlussdatum: tag,
        abschlussperson: person,
        version: b.version + 1,
        ...(b.serienstatus ? { serienstatus: "Beendet" } : {}),
      },
      b.id,
    );
    await log(b.id, status, tag + " · " + person);
    return require("./ablauf").path(b);
  }
  check(
    ["Angebot", "Auftrag", "Rechnung"].includes(b.art),
    "Belegart nicht revidierbar",
  );
  const vorhanden = await one(
    "SELECT * FROM orderdesk_beleg WHERE revisionvon=$1 AND status='Entwurf'",
    b.id,
  );
  if (vorhanden) return require("./ablauf").path(vorhanden);
  const k = await get("kunde", b.kunde);
  check(k.aktiv !== "nein", "Debitor zuerst aktivieren");
  const quelle = b.art === "Rechnung" && !b.periode ? b.quelle : null;
  const r = await save("beleg", {
    art: b.art,
    kunde: b.kunde,
    revisionvon: b.id,
    quelle,
    version: 1,
    status: "Entwurf",
    stufe: 0,
    datum: now,
    faellig: b.art === "Rechnung" ? plus(now, k.ziel ?? 14) : null,
    anschrift:
      (b.art === "Rechnung" ? require("./stamm").rechnung(k) : k).anschrift ||
      b.anschrift,
    facility: b.facility,
    bestellnr: b.bestellnr,
    betreff: b.betreff,
    projekt: b.projekt,
    bearbeiter: b.bearbeiter,
    anrede: b.anrede,
    einleitung: b.einleitung,
    textvor: b.textvor,
    textnach: b.textnach,
    leistung: b.leistung,
    nksatz: b.nkinfo === "ja" ? "0" : b.nksatz,
    nkinfo: "nein",
    hinweis: "Überarbeitung zu " + b.art + " " + b.nummer,
  });
  let parent = null;
  for (const x of await rows(
    "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
    b.id,
  )) {
    const typ = require("./hilfen").typ(x);
    if (typ) {
      if (typ !== "Text") parent = null;
      if (typ === "NK") continue;
      if (typ === "Optional") {
        const neu = await save("position", {
          ...require("./positionen").option(x, r.id),
          typ,
          ursprung: quelle ? x.ursprung : x.id,
        });
        parent = neu.id;
      } else
        await save("position", {
          beleg: r.id,
          typ,
          unter: parent,
          druck: x.druck,
          pos: x.pos,
          text: x.text,
          sortierung: x.sortierung,
          nk: "nein",
        });
      continue;
    }
    const {
      sortierung,
      pos,
      text,
      menge,
      einheit,
      preis,
      rabatt,
      steuer,
      nk,
      artikel,
      artikelnummer,
      artikelversion,
    } = x;
    check(
      +menge > 0 && +preis >= 0,
      "Sonderposition mit nicht unterstütztem Preis oder Menge prüfen",
    );
    const neu = await save("position", {
      beleg: r.id,
      ursprung: quelle ? x.ursprung : null,
      takt: x.takt,
      takteinheit: x.takteinheit,
      buendel: x.buendel,
      abtag: x.abtag,
      langtext: x.langtext,
      langdruck: x.langdruck,
      optionwert: x.optionwert,
      nachtrag: x.nachtrag,
      sortierung,
      pos,
      text,
      menge,
      einheit,
      preis,
      rabatt,
      steuer,
      nk,
      artikel,
      artikelnummer,
      artikelversion,
    });
    parent = neu.id;
  }
  await require("./positionen").nummern(db, r);
  await save("beleg", { version: b.version + 1 }, b.id);
  await log(b.id, "Überarbeitung", String(r.id));
  return require("./ablauf").path(r);
};
