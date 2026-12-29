"use strict";
const {
  check,
  calc,
  dec,
  Decimal,
  date,
  today,
  plus,
  due,
  intervals,
  stages,
} = require("./hilfen");
const { query } = require("./daten");
const daten = require("./datum");
const stammNr = require("./debitor");
const pdf = require("./pdf");
const str = (v, max = 2000) => {
  const t = String(v ?? "").trim();
  check(t.length <= max, "Text zu lang");
  return t;
};
const need = (v, max) => {
  const t = str(v, max);
  check(t, "Pflichtfeld fehlt");
  return t;
};
const num = (v, max = 2147483647) => {
  check(/^\d+$/.test(String(v)) && +v <= max, "Ungültige Ganzzahl");
  return +v;
};
const profile = async (db) =>
  (await db.one("SELECT * FROM orderdesk_firma ORDER BY id LIMIT 1")) || {};
async function right(db, user) {
  if (!user?.id) return "";
  if (+user.role_id === 1) return "Admin";
  return db.access(user.id);
}
function adresse(f, kunde = false) {
  if (!f.strasse && !f.plz && !f.ort) return { anschrift: need(f.anschrift) };
  const strasse = need(f.strasse, 200),
    plz = need(f.plz, 20),
    ort = need(f.ort, 160),
    land = need(f.land || "Deutschland", 100);
  return {
    strasse,
    plz,
    ort,
    land,
    anschrift: [kunde ? need(f.name) : "", strasse, plz + " " + ort, land]
      .filter(Boolean)
      .join("\n"),
  };
}
async function oneAktiv(db, m) {
  return db.write(
    "SELECT id FROM orderdesk_firma WHERE id<>$1 AND name IS NOT NULL AND aktiv IS DISTINCT FROM 'nein' LIMIT 1",
    m,
  );
}
function tagGueltig(wert) {
  return (
    typeof wert === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(wert) &&
    Number.isFinite(Date.parse(wert)) &&
    new Date(wert).toISOString().slice(0, 10) === wert
  );
}
function kopfFehler(p, b, now) {
  const liste = [];
  const re = b.art === "Rechnung";
  const feld = re ? "Rechnungsdatum" : "Belegdatum";
  if (!p.name?.trim())
    liste.push(
      "Firmenname fehlt beim Aussteller " + (p.kuerzel || "des Belegs") + ".",
    );
  if (!b.anschrift?.trim())
    liste.push(
      "Empfänger fehlt im Entwurf. Unter „Kopf bearbeiten“ die Anschrift eintragen und speichern.",
    );
  if (!tagGueltig(b.datum))
    liste.push(
      feld +
        " fehlt oder ist ungültig. Unter „Kopf bearbeiten“ ein gültiges Datum wählen.",
    );
  else if (b.datum > now)
    liste.push(
      feld +
        " " +
        daten.de(b.datum) +
        " liegt in der Zukunft. Heute ist " +
        daten.de(now) +
        ".",
    );
  if (re) {
    if (!tagGueltig(b.faellig))
      liste.push("Fälligkeit fehlt oder ist ungültig.");
    else if (tagGueltig(b.datum) && b.faellig < b.datum)
      liste.push(
        "Fälligkeit " +
          daten.de(b.faellig) +
          " liegt vor dem Rechnungsdatum " +
          daten.de(b.datum) +
          ".",
      );
    if (!daten.lesen(b.leistung))
      liste.push(
        "Leistungszeitraum fehlt oder ist ungültig. " +
          (b.periode
            ? "Zeitraum des Turnusvorschlags prüfen."
            : "Unter „Kopf bearbeiten“ Von und Bis im Kalender wählen."),
      );
  }
  return liste;
}
async function flow(db, user, f) {
  const { get, one, rows, save, write, mandant } = db,
    role = await right(db, user);
  const a = f.aktion,
    id = num(f.id || 0),
    now = today();
  check(
    ["kunde", "kontakt", "artikel"].includes(a)
      ? require("./rechte").darf(role).stamm
      : require("./rechte").darf(role).edit,
    "Keine Schreibberechtigung",
  );
  const admin = role === "Admin",
    finance = admin || role === "Buchhaltung";
  const log = (beleg, aktion, details = "") =>
    save("journal", {
      beleg,
      zeit: new Date().toISOString(),
      benutzer: user.id,
      aktion,
      details,
    });
  if (a === "testreset") return require("./reset").change(db, user, f);
  const p = await write(
    "SELECT * FROM orderdesk_firma WHERE id=$1 FOR UPDATE",
    mandant,
  );
  check(
    f.standort === undefined || f.standort === (p.resetstand || ""),
    "Bestand zurückgesetzt. Seite neu laden.",
  );
  check(
    !p.testlauf,
    "Alten Testbestand vor der produktiven Nutzung prüfen. Nur Lesemodus.",
  );
  if (a === "artikelcsv") return require("./artikel").importiere(db, user, f);
  if (["firmenrolle", "entziehen"].includes(a)) {
    check(admin, "Administration erforderlich");
    return require("./rechte").aendern(db, f, log);
  }
  check(p.aktiv !== "nein" || a === "profil", "Mandant deaktiviert");
  if (a === "uebergang") return require("./serie").sammeln(db, f, log, now);
  if (a === "importkorrektur") {
    check(
      admin && f.sicherung === "ja",
      "Administration und Sicherung erforderlich",
    );
    const n = await require("./kontrolle").korrigieren(db);
    await log(null, a, n + " Importbelege korrigiert");
    return "Einstellungen?korrektur=" + n;
  }
  if (a === "umstellen") {
    check(admin, "Nur Administratoren dürfen zentrale Nummern umstellen");
    const k = await get("kunde", id);
    check(
      k && (!k.debitor || k.debitor === k.nummer),
      "Bereits vergebenes Konto prüfen",
    );
    const neu = require("./debitor").nummer(k.nummer, null);
    check(neu && neu === f.zielnr, "Umstellung prüfen");
    const r = await write(
      "UPDATE orderdesk_debitor SET debitor=$1 WHERE id=$2 AND nummer=$3 AND (debitor IS NULL OR debitor=nummer) RETURNING id",
      neu,
      k.stamm,
      k.nummer,
    );
    check(r, "Stamm geändert, bitte neu laden");
    await log(null, a, k.nummer + " → " + neu);
    return "Kunden?k=" + id;
  }
  const vorgaben = require("./vorgaben");
  if (["texte", "nummern"].includes(a)) {
    check(admin, "Administration erforderlich");
    await log(null, a, await vorgaben.speichern(db, p, f));
    return "Einstellungen" + (a === "nummern" ? "?jahr=" + f.jahr : "");
  }
  if (["profil", "firma_neu", "recht", "kreis"].includes(a)) {
    check(admin, "Administration erforderlich");
    if (a === "profil" || a === "firma_neu") {
      intervals(f);
      const kuerzel = need(f.kuerzel, 24);
      const papier = await require("./papier").auswahl(
        f,
        a === "profil" ? p : {},
      );
      if (f.aktiv === "nein")
        check(
          a === "profil" && (await oneAktiv(db, mandant)),
          "Mindestens ein aktiver Mandant muss bleiben.",
        );
      check(/^[A-Za-z0-9_-]+$/.test(kuerzel), "Kürzel prüfen");
      check(
        a === "firma_neu" || !p.kuerzel || kuerzel === p.kuerzel,
        "Ablagekürzel ist fest",
      );
      const created = await save(
        "profil",
        {
          name: need(f.name),
          ...adresse(f),
          email: str(f.email),
          ustid: str(f.ustid),
          besteuerung: f.besteuerung === "Ist" ? "Ist" : "Bilanz",
          aktiv: f.aktiv === "nein" ? "nein" : "ja",
          steuer: need(f.steuer),
          bank: need(f.bank),
          iban: str(f.iban).replace(/\s/g, "").toUpperCase(),
          telefon: str(f.telefon),
          kontakt: str(f.kontakt),
          gericht: str(f.gericht, 100),
          register: str(f.register, 60),
          sitz: str(f.sitz, 120),
          vertretung: str(f.vertretung, 350),
          ausgabe: f.ausgabe === "ZUGFeRD" ? "ZUGFeRD" : "PDF",
          ...papier,
          ...(await require("./schrift").auswahl(f)),
          kuerzel,
          intervalle: f.intervalle,
        },
        a === "profil" ? p.id : undefined,
      );
      if (
        a === "firma_neu" ||
        !p.name ||
        (p.aktiv === "nein" && f.aktiv !== "nein")
      )
        await require("./stamm").verteilen(db, null, created.id);
      if (a === "firma_neu") {
        await log(null, a, kuerzel);
        return "Einstellungen?m=" + created.id;
      }
    } else if (a === "recht") {
      const benutzer = num(f.benutzer);
      check(
        ["Lesen", "Bearbeitung", "Buchhaltung", "Kein Zugriff"].includes(
          f.rolle,
        ),
        "Rolle",
      );
      await db.grant(benutzer, f.rolle, f.alle === "ja");
    } else {
      check(/^(AN|AU|RE|ST|GS)-\d{4}$/.test(f.kennung), "Kreis z. B. RE-2026");
      await write(
        "INSERT INTO orderdesk_nummernkreis(kennung,wert,mandant,startwert) VALUES ($1,$2,$3,$2) ON CONFLICT(mandant,kennung) DO UPDATE SET wert=EXCLUDED.wert,startwert=EXCLUDED.wert WHERE orderdesk_nummernkreis.wert<EXCLUDED.wert",
        f.kennung,
        num(f.wert),
        mandant,
      );
    }
    await log(null, a, f.kennung || f.rolle || p.name);
    return "Einstellungen";
  }
  if (["kunde", "kontakt", "artikel"].includes(a)) {
    const old = id ? await get(a, id) : null;
    check(!id || old, "Datensatz fehlt");
    let data = {
      name:
        a === "kontakt" && f.nachname
          ? [str(f.vorname, 100), need(f.nachname, 160)]
              .filter(Boolean)
              .join(" ")
          : need(f.name, 200),
    };
    if (a !== "artikel")
      data.aktiv = (f.aktiv ?? old?.aktiv) === "nein" ? "nein" : "ja";
    if (a === "kunde") {
      check(
        old?.kundenart !== "Archiv" && f.nummer !== "ARCHIV-IT-HAU",
        "Sammeldebitor ist gesperrt",
      );
      data.kundenart =
        (f.kundenart ?? old?.kundenart) === "Privatkunde"
          ? "Privatkunde"
          : "Firma";
      for (const feld of ["vorname", "nachname", "anrede", "titel"])
        data[feld] = str(f[feld] ?? old?.[feld]);
      check(
        !id || !f.nummer || old.nummer === f.nummer,
        "Kundennummer ist fest",
      );
      const nummer = old?.nummer || (await stammNr.naechste(db));
      const debitor = id
        ? str(f.debitor ?? old.debitor, 80) || null
        : stammNr.nummer(nummer);
      check(
        !old?.debitor || old.debitor === debitor,
        "Debitorennummer ist fest",
      );
      Object.assign(data, {
        debitor,
        nummer,
        ...adresse(f, true),
        ...(f.re_aktiv === undefined
          ? {}
          : f.re_aktiv === "ja"
            ? {
                re_name: need(f.re_name || data.name, 200),
                re_strasse: need(f.re_strasse, 200),
                re_plz: need(f.re_plz, 20),
                re_ort: need(f.re_ort, 160),
                re_land: need(f.re_land || "Deutschland", 100),
              }
            : {
                re_name: null,
                re_strasse: null,
                re_plz: null,
                re_ort: null,
                re_land: null,
              }),
        email: stammNr.mail(f.email ?? old?.email, "Kommunikations-E-Mail"),
        rechnungsemail: stammNr.mail(
          f.rechnungsemail ?? old?.rechnungsemail,
          "Rechnungs-E-Mail",
        ),
        ustid: str(f.ustid),
        ziel: num(f.ziel, 365),
        sperre: str(f.sperre),
      });
    } else if (a === "kontakt") {
      const zielkunde = await get("kunde", num(f.kunde));
      check(
        zielkunde && zielkunde.kundenart !== "Archiv",
        "Debitor fehlt oder ist gesperrt",
      );
      check(!id || old.kunde === +f.kunde, "Zuordnung gesperrt");
      if (id) await stammNr.sperre(db);
      const personennr = old?.personennr || (await stammNr.naechste(db));
      Object.assign(data, {
        kunde: zielkunde.id,
        personennr,
        personkey: old?.personkey || "n:" + personennr,
        vorzug:
          data.aktiv === "ja" && (f.vorzug ?? old?.vorzug) === "ja"
            ? "ja"
            : "nein",
        email: stammNr.mail(f.email ?? old?.email),
        telefon: stammNr.tel(f.telefon ?? old?.telefon),
        vorname: str(f.vorname ?? old?.vorname, 100),
        nachname: str(f.nachname ?? old?.nachname, 160),
        ...Object.fromEntries(
          stammNr.personenfelder.map((key) => [
            key,
            str(f[key] ?? old?.[key], 255),
          ]),
        ),
      });
      data.mobil = stammNr.tel(data.mobil, "Mobil");
      if (f.briefart === "bestand" && old?.briefanrede)
        data.briefanrede = old.briefanrede;
      else if (f.briefart === "frei")
        data.briefanrede = need(f.briefanrede, 255);
      else if (f.briefart || !data.briefanrede)
        data.briefanrede = stammNr.brief(data, f.briefart);
      if (data.vorzug === "ja")
        await write(
          "UPDATE orderdesk_ansprechpartner SET vorzug='nein' WHERE kunde=$1 AND vorzug='ja'",
          zielkunde.id,
        );
    } else
      Object.assign(data, {
        nummer: need(f.nummer, 80),
        nk: f.nk === "ja" ? "ja" : "nein",
        preis: dec(f.preis, 6).toString(),
        steuer: dec(f.steuer, 2, 0, 100).toString(),
        einheit: need(f.einheit, 40),
      });
    if (a === "artikel") {
      if (id) {
        const aktuell = await write(
          "SELECT version FROM orderdesk_artikel WHERE id=$1 AND $2=ANY(string_to_array(firmen,',')::int[]) FOR UPDATE",
          id,
          mandant,
        );
        check(
          aktuell && aktuell.version === +f.version,
          "Artikel wurde geändert. Bitte neu laden.",
        );
      }
      data.gueltigab = date(f.gueltigab || now);
      data.langtext = str(f.langtext ?? old?.langtext, 12000);
      data.aktiv = f.aktiv ?? old?.aktiv ?? "ja";
      data.firmen = await require("./artikel").auswahl(db, user, f, old);
      await write(
        "SELECT pg_advisory_xact_lock(192478,hashtext(lower($1)))",
        data.nummer,
      );
      if (!old || old.nummer !== data.nummer || old.firmen !== data.firmen) {
        const doppelt = await write(
          "SELECT id FROM orderdesk_artikel WHERE id<>$1 AND lower(nummer)=lower($2) AND ($3::boolean OR string_to_array(firmen,',')::int[] && string_to_array($4,',')::int[] AND (quellid IS NULL OR quellid=$5 OR $5 IS NULL)) LIMIT 1",
          id || 0,
          data.nummer,
          !old || old.nummer !== data.nummer,
          data.firmen,
          old?.quellid || null,
        );
        check(
          !doppelt,
          "Artikelnummer bereits vorhanden. Firmen beim bestehenden Artikel auswählen.",
        );
      }
      check(["ja", "nein"].includes(data.aktiv), "Aktiv auswählen");
      await write(
        "SELECT set_config('orderdesk.benutzer',$1,true)",
        String(user.id),
      );
    }
    const r = await save(a, data, id);

    if (a === "kunde") await require("./stamm").gemeinsam(db, r, f, !id);
    await log(null, a, String(r.id));
    return a === "artikel" ? "Artikel" : "Kunden?k=" + (r.kunde || r.id);
  }
  if (a === "neu") {
    const k = await get("kunde", num(f.kunde));
    check(
      k?.aktiv !== "nein" && k?.kundenart !== "Archiv",
      "Debitor ist inaktiv",
    );
    check(
      k && ["Angebot", "Auftrag", "Rechnung"].includes(f.art),
      "Kunde oder Art fehlt",
    );
    const b = await save("beleg", {
      art: f.art,
      kunde: k.id,
      anrede: await stammNr.anrede(db, k.id, f.kontakt),
      anschrift:
        f.art === "Rechnung"
          ? require("./stamm").rechnung(k).anschrift
          : k.anschrift,
      bestellnr: str(f.bestellnr, 120),
      status: "Entwurf",
      betreff: need(f.betreff),
      datum: date(f.datum || now),
      leistung: f.art === "Rechnung" ? daten.leistung(f) : null,
      faellig: f.art === "Rechnung" ? plus(f.datum || now, k.ziel ?? 14) : null,
      version: 1,
      stufe: 0,
    });
    await log(b.id, "Angelegt");
    return path(b);
  }
  await one("SELECT id FROM orderdesk_beleg WHERE id=$1 FOR UPDATE", id);
  const b = await one(query + "WHERE b.id=$1", id);
  check(b && b.version === +f.version, "Daten geändert. Bitte neu laden.");
  const blindtext =
    !b.quellid && b.hinweis && !require("./hinweise").belegtext(b.hinweis);
  if (blindtext) b.hinweis = "";
  const importzahlung =
    b.alt &&
    b.quellid &&
    b.art === "Rechnung" &&
    ["Offen", "Teilbezahlt"].includes(b.status) &&
    [
      "zahlung",
      "gutschrift",
      "mahnstart",
      "mahnen",
      "versandt",
      "verwerfen_mahnung",
      "sperren",
    ].includes(a);
  const importAuftrag =
    b.alt &&
    b.quellid &&
    b.art === "Auftrag" &&
    [
      "abrechnen",
      "serie",
      "pause",
      "fortsetzen",
      "beenden",
      "vorschlag",
    ].includes(a);
  check(!b.testlauf, "Testbeleg ist schreibgeschützt");
  if (a === "angebotstakt") {
    check(
      b.quellid && b.alt && b.art === "Angebot" && b.status === "Offen",
      "Nur offene Importangebote",
    );
    check(
      !(await one(
        "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND art='Auftrag' AND status NOT IN ('Verworfen','Storniert')",
        id,
      )),
      "Auftragsentwurf bereits vorhanden",
    );
    const z = await get("position", num(f.pid)),
      pos = require("./positionen");
    check(z?.beleg === id && pos.leistung(z), "Angebotsposition prüfen");
    const daten = pos.taktFelder(f, z);
    await save("position", { ...daten, takt: daten.takt || 0 }, z.id);
    await save("beleg", { version: b.version + 1 }, id);
    await log(
      id,
      "Turnus für Folgeauftrag",
      [z.pos, z.text.slice(0, 80), pos.taktText(daten)].join(" · "),
    );
    return path(b);
  }
  if (a === "vermerk") {
    check(!["Archiv", "Abgelehnt"].includes(b.status), "Archiv gesperrt");
    const vermerk = str(f.vermerk, 4000);
    await save("beleg", { vermerk, version: b.version + 1 }, id);
    await log(id, "Bearbeitungsvermerk", vermerk);
    return path(b);
  }
  if (["ablehnen", "abschliessen", "revision"].includes(a))
    return require("./abschluss")(db, b, f, log, user, now);
  const importAngebot = b.quellid && b.art === "Angebot" && a === "beauftragen";
  check(
    !b.alt || importzahlung || importAuftrag || importAngebot,
    "Altbeleg schreibgeschützt",
  );
  if (importAuftrag && ["abrechnen", "serie"].includes(a)) {
    check(
      f.geprueft === "ja",
      "Bisherige Abrechnung und offene Leistung bestätigen",
    );
    if (a === "abrechnen")
      check(
        !b.regelplan || require("./turnus").eigen(b),
        "Positionsplan prüfen",
      );
    if (a === "abrechnen")
      check(
        !(await one(
          "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND art='Rechnung' AND quellid IS NOT NULL",
          id,
        )),
        "Importierte Folgerechnung prüfen",
      );
    if (a !== "serie" || !b.regelplan)
      await require("./belegkette").rest(db, b);
  }
  const upd = async (data) =>
    save(
      "beleg",
      {
        ...(blindtext && b.status === "Entwurf" ? { hinweis: "" } : {}),
        ...data,
        version: b.version + 1,
      },
      id,
    );
  const items = () =>
    rows(
      "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
      id,
    );
  const doc = async (s, art, level = 0, m = null) => {
    const k = ["Rechnung", "Storno", "Gutschrift"].includes(art)
      ? await get("kunde", s.b.kunde)
      : null;
    const format =
      k?.format === "XRechnung" ||
      (s.empfaenger?.format === "XRechnung" &&
        ["Storno", "Gutschrift"].includes(art))
        ? "XRechnung"
        : k && s.p.ausgabe === "ZUGFeRD"
          ? "ZUGFeRD"
          : "PDF";
    const xml =
      format === "PDF"
        ? null
        : require("./erechnung").xml(
            s,
            s.empfaenger || require("./stamm").rechnung(k),
            format === "XRechnung",
          );
    const bytes =
      format === "XRechnung"
        ? xml
        : await pdf(
            {
              ...s,
              p: {
                ...s.p,
                briefkopf: p.briefkopf,
                papierid: p.papierid,
                schriften: p.schriften,
                kuerzel: p.kuerzel,
              },
              xml,
            },
            m,
          );
    return save("dokument", {
      beleg: s.b.id,
      datum: m ? m.datum : s.b.datum,
      art,
      stufe: level,
      status: m ? "Erstellt" : "Fest",
      rest: m?.rest,
      frist: m?.frist,
      format,
      pdf: bytes.toString("base64"),
    });
  };
  const number = (art, d) => vorgaben.vergeben(db, p, art, d);
  if (a === "reaktivieren") {
    await require("./belegkette").reaktivieren(db, b);
    await upd({ status: "Entwurf" });
    await log(id, "Entwurf reaktiviert");
    return path(b);
  }
  const pos = require("./positionen");
  let details = "";
  if (
    [
      "kopf",
      "position",
      "entfernen",
      "verschieben",
      "nachholen",
      "optionen",
      "optionwechsel",
      "druck",
      "fest",
      "verwerfen",
      "nk",
    ].includes(a)
  ) {
    check(b.status === "Entwurf", "Kein Entwurf");
    if (a === "optionwechsel") {
      const x = await get("position", num(f.pid));
      check(
        x?.beleg === id &&
          (x.typ === "Optional" ||
            (!x.typ && (x.optionwert === "ja" || b.art === "Auftrag"))),
        "Optionale Position auswählen",
      );
      check(
        !x.typ || Number(x.menge) > 0,
        "Zuerst die Menge der optionalen Position ändern",
      );

      const ursprung =
        b.art === "Auftrag" && b.quelle && x.ursprung
          ? await get("position", x.ursprung)
          : null;
      const zurueck =
        x.typ &&
        ursprung?.beleg === b.quelle &&
        ursprung &&
        !require("./hilfen").typ(ursprung);
      await save(
        "position",
        {
          typ: x.typ ? null : "Optional",
          optionwert: zurueck ? null : "ja",
          ...(zurueck ? { menge: ursprung.menge } : {}),
        },
        x.id,
      );
      await upd({});
    }
    if (a === "nachholen") {
      const lines = await items(),
        missing = await pos.wiederherstellbar(db, b, lines);
      const auswahl = missing.filter(([x]) => f["hole_" + x.id] === "ja");
      check(auswahl.length, "Mindestens eine fehlende Position auswählen");
      let nr = Math.max(0, ...lines.map((x) => x.sortierung));
      for (const g of auswahl) {
        const x = g[0];
        await pos.kopiere(db, id, g, {
          sortierung: ++nr,
          nachtrag: x.nachtrag === "angebot" ? "angebot" : null,
          menge: x.frei.toString(),
          optionwert: x.typ === "Optional" ? "ja" : null,
        });
      }
      await pos.ordnen(db, id, await items());
      await pos.nummern(db, b);
      await upd({});
      details = auswahl
        .map(
          ([x]) =>
            (x.nachtrag === "angebot"
              ? "Bestätigter Angebotsnachtrag"
              : "Vorgänger") +
            " Pos. " +
            x.pos,
        )
        .join(", ");
    }
    if (a === "optionen") {
      const fehlend = await pos.fehlendeOptionen(db, b, await items());
      check(fehlend.length, "Keine fehlenden optionalen Positionen");
      const original = await rows(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
        b.revisionvon,
      );
      for (const block of pos.gruppen(original))
        if (fehlend.some((x) => x.id === block[0].id))
          await pos.kopiere(db, b.id, block, { typ: "Optional" });
      await pos.nummern(db, b);
      details = fehlend.length + " optionale Positionen wiederhergestellt";
      await upd({});
    }
    if (a === "verwerfen") {
      await upd({ status: "Verworfen" });
    }
    if (a === "nk") {
      check(
        (await items()).some((x) => x.nk === "ja"),
        "Keine NK-Position",
      );
      check(!b.periode, "NK im Regelauftrag ändern");
      await upd({
        nkinfo: "nein",
        nksatz: dec(f.nksatz, 4, 0, 100).toString(),
      });
    }
    if (a === "kopf") {
      await upd({
        projekt: str(f.projekt, 80),
        facility: str(f.facility ?? b.facility, 40),
        bestellnr: str(f.bestellnr ?? b.bestellnr, 120),
        bearbeiter: str(f.bearbeiter, 100),
        anrede: f.kontakt
          ? await stammNr.anrede(db, b.kunde, num(f.kontakt))
          : str(f.anrede, 255),
        einleitung: str(f.einleitung, 5000),
        textvor: f.textvor == null ? b.textvor : str(f.textvor, 5000),
        textnach: f.textnach == null ? b.textnach : str(f.textnach, 5000),
        betreff: need(f.betreff),
        leistung:
          b.art === "Rechnung"
            ? b.periode
              ? b.leistung
              : daten.leistung(f)
            : null,
        anschrift: need(f.anschrift),
        datum: date(f.datum),
        faellig: b.art === "Rechnung" ? date(f.faellig) : null,
        hinweis: require("./hinweise").belegtext(str(f.hinweis, 5000)),
      });
    }
    if (a === "verschieben" || a === "druck") {
      const pid = num(f.pid);
      const x = await get("position", pid);
      check(x?.beleg === id, "Fremde Position");
      if (a === "verschieben")
        await pos.ordnen(db, id, await items(), pid, f.richtung || "fehlt");
      else {
        check(["Text", "Freitext"].includes(x.typ), "Nur bei Textpositionen");
        await save(
          "position",
          { druck: x.druck === "nein" ? "ja" : "nein" },
          pid,
        );
      }
      details = String(pid);
      await upd({});
    }
    if (a === "position" || a === "entfernen") {
      const pid = num(f.pid || 0);
      if (pid)
        check((await get("position", pid))?.beleg === id, "Fremde Position");
      if (a === "entfernen") await pos.entfernen(db, b, await items(), pid);
      else {
        check(
          pid ||
            !b.quelle ||
            b.art !== "Rechnung" ||
            (!b.periode && f.nachtrag === "ja") ||
            ["Text", "Freitext", "Überschrift"].includes(f.typ),
          "Nur vorhandene Auftragspositionen sind abrechenbar",
        );
        const bisher = pid ? await get("position", pid) : null;
        const typ = f.typ === "Leistung" ? null : f.typ || null;
        check(
          !typ ||
            (["Text", "Freitext", "Überschrift"].includes(typ) && !f.artikel) ||
            (typ === "NK" && bisher?.typ === "NK") ||
            (typ === "Optional" &&
              (pid || ["Angebot", "Auftrag"].includes(b.art))),
          "Positionsart prüfen",
        );
        if (pid)
          check(
            ((await get("position", pid)).typ || null) === typ,
            "Positionsart ist fest",
          );
        if (typ && !["Optional", "NK"].includes(typ)) {
          let unter = null;
          if (typ === "Text") {
            const ziel = f.unter
              ? await get("position", num(f.unter))
              : pid
                ? null
                : (await items()).filter(pos.leistung).at(-1);
            check(
              ziel?.beleg === id && pos.leistung(ziel),
              "Text einer Leistungsposition desselben Belegs zuordnen",
            );
            check(
              !bisher?.unter || bisher.unter === ziel.id,
              "Der Text gehört zur gewählten Position",
            );
            unter = ziel.id;
          }
          const neuText = await save(
            "position",
            {
              beleg: id,
              typ,
              unter,
              druck:
                typ !== "Überschrift" &&
                (f.druck ?? (typ === "Freitext" ? "ja" : "nein")) !== "ja"
                  ? "nein"
                  : "ja",
              sortierung: unter
                ? (bisher?.sortierung ??
                  Math.max(0, ...(await items()).map((z) => z.sortierung)) + 1)
                : num(f.sortierung),
              pos: bisher?.pos || null,
              text: need(f.text, 12000),
              nk: "nein",
            },
            pid,
          );
          if (typ === "Freitext" && !pid && f.nach != null) {
            const liste = await items(),
              neu = liste.find((x) => x.id === neuText.id);
            const blocks = pos.gruppen(liste.filter((x) => x !== neu)),
              nach = num(f.nach);
            const index = nach
              ? blocks.findIndex(([x]) => x.id === nach) + 1
              : 0;
            check(!nach || index, "Einfügeposition prüfen");
            blocks.splice(index, 0, [neu]);
            await pos.ordnen(db, id, blocks.flat());
          }
        } else {
          check(!pid || !f.artikel, "Bestehende Artikelzuordnung ist fest");
          const kopf = f.artikel
            ? await write(
                "SELECT * FROM orderdesk_artikel WHERE id=$1 AND $2=ANY(string_to_array(firmen,',')::int[]) FOR SHARE",
                num(f.artikel),
                mandant,
              )
            : null;
          const artikel = kopf
            ? (await require("./artikel").stand(db, b.datum, kopf.id))[0]
            : null;
          if (f.artikel) {
            check(
              artikel?.aktiv === "ja",
              "Artikel ist inaktiv oder nicht verfügbar",
            );
            check(
              artikel.version === +f.revision,
              "Artikel wurde geändert. Bitte neu laden und erneut auswählen.",
            );
          }
          const gebunden = !!(artikel || bisher?.artikel || bisher?.ursprung);
          const festEinheit = artikel ? artikel.einheit : bisher?.einheit;
          check(
            !gebunden || f.einheit == null || f.einheit === festEinheit,
            "Einheit ist durch Artikel oder Vorgänger festgelegt",
          );
          const fix =
            bisher &&
            b.art === "Auftrag" &&
            b.quelle &&
            bisher.ursprung &&
            !typ;
          check(
            !fix || f.menge == null || dec(f.menge, 6).eq(bisher.menge),
            "Angebotsmenge ist fest. Für eine abweichende Menge zuerst als Bedarf markieren.",
          );
          const data = {
            ...(["Angebot", "Auftrag"].includes(b.art) && typ !== "NK"
              ? pos.taktFelder(f, bisher)
              : {}),
            ...(!pid && b.art === "Rechnung" && b.quelle && f.nachtrag === "ja"
              ? { nachtrag: "ja" }
              : {}),
            ...(artikel
              ? {
                  artikel: artikel.id,
                  artikelversion: artikel.version,
                  artikelnummer: artikel.nummer,
                }
              : {}),
            beleg: id,
            typ,
            langtext: str(
              f.langtext ?? bisher?.langtext ?? artikel?.langtext,
              12000,
            ),
            langdruck: b.art === "Angebot" ? "ja" : "nein",
            nk:
              (!typ || typ === "Optional") &&
              (f.nk ?? bisher?.nk ?? artikel?.nk) === "ja"
                ? "ja"
                : "nein",
            text: need(f.text, 12000),
            sortierung:
              bisher?.sortierung ??
              (b.quelle
                ? Math.max(0, ...(await items()).map((x) => x.sortierung)) + 1
                : num(f.sortierung)),
            pos: bisher?.pos || null,
            menge: dec(
              fix ? bisher.menge : f.menge,
              6,
              typ === "Optional" ? 0 : 0.000001,
            ).toString(),
            einheit: gebunden ? festEinheit : need(f.einheit, 40),
            preis: dec(f.preis, 6).toString(),
            rabatt: require("./hilfen").kondition(f.rabatt),
            steuer: dec(f.steuer, 2, 0, 100).toString(),
          };
          await save("position", data, pid);
        }
      }
      await pos.ordnen(db, id, await items());
      await pos.nummern(db, b);
      await upd({});
    }
    if (a === "fest") {
      if (b.art === "Rechnung") {
        const datum = f.datum ?? b.datum;
        const tage = (Date.parse(b.faellig) - Date.parse(b.datum)) / 86400000;
        b.faellig =
          f.faellig ??
          (datum === b.datum || !tagGueltig(datum)
            ? b.faellig
            : plus(
                datum,
                Number.isInteger(tage) && tage >= 0
                  ? tage
                  : ((await get("kunde", b.kunde)).ziel ?? 14),
              ));
        b.datum = datum;
        b.festtag = now;
      }
      const probleme = kopfFehler(p, b, now);
      check(!probleme.length, probleme[0]);
      if (b.revisionvon) {
        const sperre = await vorgaben.sperre(db, b);
        if (sperre)
          throw Object.assign(new Error(sperre.text), { revision: b.id });
        const original = await get("beleg", b.revisionvon);
        check(
          original?.kunde === b.kunde &&
            original.art === b.art &&
            !["Archiv", "Abgelehnt", "Ersetzt"].includes(original.status),
          "Ursprungsbeleg prüfen",
        );
        if (b.art === "Rechnung") {
          check(
            !(await one(
              "SELECT id FROM orderdesk_beleg WHERE revisionvon=$1 AND status='Fest'",
              original.id,
            )),
            "Ersatzrechnung vorhanden",
          );
        } else {
          check(
            !(await one(
              "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
              original.id,
            )),
            "Folgeentwurf zuerst bearbeiten",
          );
          check(
            !["Aktiv", "Pausiert"].includes(original.serienstatus),
            "Alte Serie zuerst beenden",
          );
          await save(
            "beleg",
            { status: "Ersetzt", version: original.version + 1 },
            original.id,
          );
        }
        await log(original.id, "Neue Fassung", String(id));
      }
      if (b.art === "Rechnung") {
        require("./debitor").nummer(b.kn, b.debitor);
      }
      check(
        b.art !== "Rechnung" || b.debitor,
        "Vor Rechnungsabschluss Debitorennummer ergänzen",
      );

      await pos.nummern(db, b);
      check(
        b.nkinfo !== "ja" || !+b.nksatz,
        "Alte NK-Einstellung: 0 % oder den vereinbarten Zuschlag speichern.",
      );
      const totals = calc(await items(), 1, b.nksatz, b.nkinfo);

      check(!totals.nkOffen, "Nebenkostensatz bestätigen, ggf. 0 %");
      check(
        +totals.brutto > 0 ||
          (["Auftrag", "Angebot"].includes(b.art) &&
            totals.lines.some((x) => x.typ === "Optional") &&
            !totals.lines.some((x) => !x.typ)),
        "Betrag muss positiv sein",
      );
      const plan =
        b.art === "Auftrag"
          ? require("./turnus").positionsplan(b, totals.lines)
          : null;
      check(
        !totals.taxes.some((x) => +x.rate === 0) || b.hinweis,
        "Steuerhinweis ergänzen",
      );
      const x = {
        ...b,
        debitorstand: b.debitor,
        nummer: await number(b.art, b.datum),
        status: b.art === "Rechnung" ? "Fest" : "Offen",
        netto: totals.netto,
        steuer: totals.steuer,
        brutto: totals.brutto,
        bezug: b.quelle ? (await get("beleg", b.quelle)).nummer : "",
      };
      if (b.quelle) {
        const original = await get("beleg", b.quelle);
        check(
          original &&
            original.kunde === b.kunde &&
            (b.art === "Rechnung" && !b.periode
              ? require("./belegkette").abrechenbar(original)
              : original.status === "Offen") &&
            !original.testlauf,
          "Quelle nicht offen oder nicht zugeordnet",
        );
        if (b.art === "Auftrag") {
          check(original.art === "Angebot", "Angebotsbezug prüfen");
          await save(
            "beleg",
            { status: "Beauftragt", version: original.version + 1 },
            original.id,
          );
        } else {
          check(original.art === "Auftrag", "Auftragsbezug prüfen");
          if (b.periode) {
            const src = original.quellid
              ? original.regelids
                ? await rows(
                    "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
                    original.id,
                  )
                : await require("./belegkette").rest(db, original)
              : JSON.parse(original.snapshot).totals.lines;
            check(
              require("./positionen").gleicheSerie(
                require("./serie").skalieren(
                  require("./turnus").auswahl(original, src),
                  b.turnuszahl || 1,
                  !!original.regelids,
                ),
                totals.lines,
              ) && b.nksatz === original.nksatz,
              "Regelauftrag vollständig übernehmen",
            );
            check(
              await require("./serie").finish(db, b),
              "Regelauftrag bereits abgerechnet",
            );
          } else {
            check(
              !original.serienstatus || require("./turnus").eigen(original),
              "Regelauftrag über Vorschläge abrechnen",
            );
            const fertig = await require("./belegkette").kontrolliere(
              db,
              original,
              totals.lines,
              f.mehrmenge === "ja",
            );
            if (f.mehrmenge === "ja") details = "Mehrmenge bestätigt";
            await save(
              "beleg",
              {
                status:
                  fertig && !original.serienstatus ? "Abgerechnet" : "Offen",
                version: original.version + 1,
              },
              original.id,
            );
          }
        }
      }
      const s = { p, b: x, totals };
      if (b.art === "Rechnung") {
        const {
          name,
          strasse,
          plz,
          ort,
          land,
          email,
          ustid,
          anschrift,
          referenz,
          format,
        } = require("./stamm").rechnung(await get("kunde", b.kunde));
        s.empfaenger = {
          name,
          strasse,
          plz,
          ort,
          land,
          email,
          ustid,
          anschrift,
          referenz,
          format,
        };
      }
      await upd({
        debitorstand: b.debitor,
        nummer: x.nummer,
        ...(b.art === "Rechnung"
          ? { datum: b.datum, faellig: b.faellig, festtag: b.festtag }
          : {}),
        ...plan,
        status: x.status,
        netto: x.netto,
        steuer: x.steuer,
        brutto: x.brutto,
        snapshot: JSON.stringify({ ...s, p: { ...p, papier: undefined } }),
      });
      await doc(s, b.art);
      details =
        x.nummer +
        (details ? " · " + details : "") +
        (b.art === "Rechnung"
          ? " · Rechnungsdatum " +
            daten.de(b.datum) +
            " · Festschreibung " +
            daten.de(now)
          : "");
    }
  } else if (
    ["serie", "pause", "fortsetzen", "beenden", "vorschlag"].includes(a)
  ) {
    if (a === "serie")
      check(
        !(await one(
          "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Fest'",
          id,
        )),
        "Bereits teilweise abgerechnet",
      );
    return require("./serie").action(db, b, f, log, now);
  } else if (a === "auftrag_storno") {
    check(!b.serienstatus, "Serienauftrag stattdessen beenden");
    check(b.art === "Auftrag" && b.status === "Offen", "Kein offener Auftrag");
    check(
      !(await one(
        "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
        id,
      )),
      "Zuerst Rechnungsentwurf verwerfen",
    );
    check(
      !(await one(
        "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Fest'",
        id,
      )),
      "Zuerst Teilrechnungen stornieren",
    );
    details = need(f.grund);
    await upd({ status: "Storniert" });
    if (b.quelle) {
      const an = await one(
        "SELECT * FROM orderdesk_beleg WHERE id=$1 FOR UPDATE",
        b.quelle,
      );
      if (
        an?.art === "Angebot" &&
        an.kunde === b.kunde &&
        an.status === "Beauftragt" &&
        !(await one(
          "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND art='Auftrag' AND status NOT IN ('Verworfen','Storniert')",
          an.id,
        ))
      ) {
        await save(
          "beleg",
          { status: "Offen", version: an.version + 1 },
          an.id,
        );
        await log(
          an.id,
          "Erneut beauftragbar",
          "Auftrag " + b.nummer + " storniert",
        );
      }
    }
  } else if (a === "abrechnen" || a === "beauftragen") {
    const angebot = a === "beauftragen";
    if (angebot)
      check(
        !(await one(
          "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND art='Auftrag' AND status NOT IN ('Verworfen','Storniert')",
          id,
        )),
        "Auftrag bereits vorhanden",
      );
    check(
      !b.serienstatus || require("./turnus").eigen(b),
      "Rechnungsvorschläge verwenden",
    );
    check(
      angebot
        ? b.art === "Angebot" && b.status === "Offen"
        : b.art === "Auftrag" && require("./belegkette").abrechenbar(b),
      "Quelle nicht offen",
    );
    check(
      !(await one(
        "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
        id,
      )),
      "Rechnungsentwurf bereits vorhanden",
    );
    const k = await get("kunde", b.kunde);
    check(k.aktiv !== "nein", "Debitor ist inaktiv");
    const r = await save("beleg", {
      projekt: b.projekt,
      bearbeiter: b.bearbeiter,
      anrede: b.anrede,
      einleitung: b.einleitung,
      kunde: b.kunde,
      art: angebot ? "Auftrag" : "Rechnung",
      nkinfo: "nein",
      nksatz: b.nkinfo === "ja" ? "0" : (b.nksatz ?? "0"),
      status: "Entwurf",
      quelle: id,
      betreff: b.betreff,
      leistung: angebot ? null : daten.leistung(f),
      anschrift: angebot
        ? k.anschrift
        : require("./stamm").rechnung(k).anschrift,
      bestellnr: str(f.bestellnr ?? b.bestellnr, 120),
      facility: b.facility,
      hinweis: b.quellid ? "" : b.hinweis,
      datum: now,
      faellig: angebot ? null : plus(now, k.ziel ?? 14),
      version: 1,
      stufe: 0,
    });
    await require("./belegkette").kopie(db, b, r.id, f, !angebot);
    await upd({});
    await log(
      id,
      angebot ? "Auftragsentwurf" : "Rechnungsentwurf",
      String(r.id),
    );
    await log(r.id, angebot ? "Aus Angebot" : "Aus Auftrag", b.nummer);
    return path(r);
  } else {
    check(
      finance && b.art === "Rechnung" && (b.status === "Fest" || importzahlung),
      "Buchhaltung und festgeschriebene Rechnung erforderlich",
    );
    const pending = await one(
      "SELECT * FROM orderdesk_beleg_dokument WHERE beleg=$1 AND status='Erstellt'",
      id,
    );
    if (a === "mahnstart") {
      check(
        importzahlung &&
          !b.mahnfreigabe &&
          +b.rest > 0 &&
          f.geprueft === "ja" &&
          b.nummer &&
          b.datum &&
          b.anschrift &&
          p.name,
        "Originalrechnung, Rechnungsempfänger und offenen Saldo bestätigen",
      );
      const stufe = num(f.stufe, 4),
        faellig = date(f.faellig);
      check(
        faellig >= b.datum && stufe >= (b.stufe || 0),
        "Fälligkeit oder bisherige Mahnstufe prüfen",
      );
      const naechste = stufe ? date(f.naechste) : null;
      check(!naechste || naechste >= faellig, "Letzte Mahnfrist prüfen");
      await upd({ faellig, stufe, naechste, mahnfreigabe: now });
      details = "Mahnlauf freigegeben · " + faellig + " · Stufe " + stufe;
    } else if (a === "gutschrift") {
      const grund = need(f.grund, 300);
      const totals = await require("./gutschrift").berechne(db, b, f, grund);
      const original = JSON.parse(b.snapshot || "{}");
      const r = await save("beleg", {
        kunde: b.kunde,
        quelle: id,
        art: "Gutschrift",
        status: "Fest",
        nummer: await number("Gutschrift", now),
        datum: now,
        version: 1,
        anschrift: b.anschrift,
        debitorstand: b.debitorstand || b.debitor,
        betreff:
          "Rechnungskorrektur zu " +
          b.nummer +
          " vom " +
          b.datum.split("-").reverse().join("."),
        leistung: daten.lesen(b.leistung) ? b.leistung : daten.leistung(f),
        projekt: b.projekt,
        facility: b.facility,
        bestellnr: b.bestellnr,
        hinweis:
          "Mit der Rechnung " +
          b.nummer +
          " verrechnet. Kein gesonderter Zahlungseingang.",
        netto: totals.netto,
        steuer: totals.steuer,
        brutto: totals.brutto,
      });
      for (const { sum, ...x } of totals.lines)
        await save("position", { ...x, beleg: r.id });
      const s = {
        p,
        empfaenger: original.empfaenger,
        totals,
        b: { ...r, kn: b.kn, bezug: b.nummer, faellig: now },
      };
      await doc(s, "Gutschrift");
      await save(
        "beleg",
        { snapshot: JSON.stringify({ ...s, p: { ...p, papier: undefined } }) },
        r.id,
      );
      const amount = new Decimal(r.brutto).neg();
      await save("zahlung", {
        beleg: id,
        datum: now,
        gutschrift: r.id,
        referenz: "Gutschrift: " + r.nummer,
        betrag: amount.toFixed(2),
      });
      await upd(
        importzahlung
          ? { status: amount.eq(b.rest) ? "Archiv" : "Teilbezahlt" }
          : {},
      );
      details = r.nummer + " / " + amount.toFixed(2) + " EUR / " + grund;
      await log(r.id, "Rechnungskorrektur", b.nummer + " / " + grund);
    } else if (a === "gegenbuchung") {
      const z = await get("zahlung", num(f.zid));
      check(
        z?.beleg === id && !z.gutschrift && new Decimal(z.betrag).gt(0),
        "Zahlung prüfen",
      );
      const referenz = "KORREKTUR:" + z.id;
      await save("zahlung", {
        beleg: id,
        datum: now,
        referenz,
        betrag: new Decimal(z.betrag).neg().toFixed(2),
      });
      details = referenz + " " + need(f.grund);
      await upd({ sperre: "Gegenbuchung prüfen: " + details });
    } else if (a === "zahlung") {
      check(
        !/^(KORREKTUR|Gutschrift):/i.test(String(f.referenz).trim()),
        "Reservierte Referenz",
      );
      const amount = dec(f.betrag);
      check(
        amount.gt(0) && amount.lte(b.rest) && date(f.datum) <= now,
        "Zahlung oder Datum prüfen",
      );
      check(
        !(await one(
          "SELECT id FROM orderdesk_zahlung WHERE beleg=$1 AND referenz=$2",
          id,
          need(f.referenz, 160),
        )),
        "Zahlungsreferenz für diese Rechnung bereits erfasst. Vorhandene Zahlung prüfen.",
      );
      const z = await save("zahlung", {
        beleg: id,
        betrag: amount.toFixed(2),
        datum: f.datum,
        referenz: need(f.referenz, 160),
      });
      details = z.referenz + " / " + z.betrag;
      await upd(
        importzahlung
          ? { status: amount.eq(b.rest) ? "Archiv" : "Teilbezahlt" }
          : {},
      );
    } else if (a === "sperren") {
      details = str(f.sperre);
      await upd({ sperre: details });
    } else if (a === "storno") {
      check(new Decimal(b.rest).eq(b.brutto), "Zahlungen zuerst klären");
      const old = JSON.parse(b.snapshot),
        totals = calc(old.totals.lines, -1, old.b.nksatz, old.b.nkinfo);
      const r = await save("beleg", {
        projekt: b.projekt,
        bearbeiter: b.bearbeiter,
        debitorstand: b.debitorstand,
        kunde: b.kunde,
        art: "Storno",
        status: "Fest",
        quelle: id,
        betreff: need(f.grund),
        datum: now,
        leistung: b.leistung,
        anschrift: b.anschrift,
        nummer: await number("Storno", now),
        version: 1,
        netto: totals.netto,
        steuer: totals.steuer,
        brutto: totals.brutto,
      });
      const s = {
        p: { ...old.p, vorgaben: p.vorgaben },
        empfaenger: old.empfaenger,
        totals,
        b: {
          ...r,
          kn: b.kn,
          bezug: b.nummer,
          nksatz: b.nksatz,
          nkinfo: b.nkinfo,
          faellig: now,
        },
      };
      await save("beleg", { snapshot: JSON.stringify(s) }, r.id);
      await doc(s, "Storno");
      await upd({ status: "Storniert" });
      details = r.nummer;
      await log(r.id, "Storno", f.grund);
      if (b.quelle && !b.periode)
        await write(
          "UPDATE orderdesk_beleg SET status='Offen',version=version+1 WHERE id=$1 AND status='Abgerechnet' AND mandant=$2",
          b.quelle,
          mandant,
        );
    } else if (a === "verwerfen_mahnung") {
      check(pending, "Kein Schreiben");
      await upd({});
    } else if (a === "mahnen" || a === "versandt") {
      const stage = (b.stufe || 0) + 1;
      check(stages.includes(due(b, p, now)), "Nicht mahnfähig");
      if (a === "mahnen") {
        check(!pending, "Schreiben bereits erstellt");
        const m = {
          stufe: stage,
          datum: now,
          frist: plus(now, intervals(p)[stage]),
          rest: b.rest,
        };
        m.texte = vorgaben.lesen(p, "Mahnung");
        await doc(
          importzahlung ? { p, b } : { ...JSON.parse(b.snapshot) },
          "Mahnung",
          stage,
          m,
        );
        await upd({});
        details = stages[stage - 1];
      } else {
        check(
          pending &&
            pending.datum === now &&
            pending.stufe === stage &&
            new Decimal(pending.rest).eq(b.rest),
          "Schreiben veraltet. Verwerfen und neu erstellen.",
        );
        await save("dokument", { status: "Versandt" }, pending.id);
        await upd({ stufe: stage, naechste: pending.frist });
        details = stages[stage - 1] + " / " + need(f.weg);
      }
    } else throw Error("Unbekannte Aktion");
    if (
      pending &&
      [
        "zahlung",
        "gutschrift",
        "gegenbuchung",
        "sperren",
        "storno",
        "verwerfen_mahnung",
      ].includes(a)
    )
      await save(
        "dokument",
        { status: "Ungültig", stufe: -pending.id },
        pending.id,
      );
  }
  await log(id, a, details);
  return path(b);
}
const path = (b) =>
  (["Angebot", "Altangebot"].includes(b.art)
    ? "Angebote"
    : b.art === "Auftrag"
      ? "Auftraege"
      : "Rechnungen") +
  "?b=" +
  b.id;
module.exports = { flow, right, profile, path, num, kopfFehler };
