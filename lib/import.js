"use strict";
// Gemeinsame Importlogik für Admin-Oberfläche und CLI.
const { check, Decimal } = require("./hilfen");
const kontrolle = require("./kontrolle");
const fs = require("node:fs");
const { store } = require("./daten");
const { aktiv, konto } = require("./zuordnung");
const { ausMap } = require("./empfaenger");
const { profil, zielkreis, ziele } = require("./bestand");
function schluessel() {
  const gesehen = new Set();
  return (r, nummer, art = "") => {
    const key = JSON.stringify([art, nummer]);
    const doppelt = gesehen.has(key);
    gesehen.add(key);
    return { quellid: r.ID, dublettenid: doppelt ? r.ID : null };
  };
}
const names =
  "CONTACT CONTACT_CATEGORY CONTACT_PHONE CONTACT_RELATION REF_CONTACT_RELATION_TYPE REF_ORDER_TYPE PRODUCT PRODUCT_TAX ORDER ORDER_ITEM ORDER_ITEM_PROPERTY ORDER_PROPERTY ORDER_ADDITION ORDER_TEXT ORDER_ANTICIPATED_PAYMENT PAYMENT".split(
    " ",
  );
const by = (a, key) => {
  const m = new Map();
  for (const r of a) {
    if (!m.has(r[key])) m.set(r[key], []);
    m.get(r[key]).push(r);
  }
  return (k) => m.get(k) || [];
};
const unique = (a) => new Map(a.map((x) => [x.ID, x]));
const txt = (x) => String(x ?? "").trim();
const raw = (x) => JSON.stringify(x);
const amount = (x) => {
  check(x != null && txt(x) !== "", "Betrag fehlt");
  return new Decimal(x).toFixed(2);
};
const address = (c) =>
  [
    c.COMPANY,
    [c.FIRSTNAME, c.LASTNAME].filter(Boolean).join(" "),
    c.ADDRESS,
    [c.ZIP, c.CITY].filter(Boolean).join(" "),
    c.COUNTRY,
  ]
    .filter(Boolean)
    .join("\n");
function plan(src) {
  const fest = profil(src).length > 0;
  const { regeln, offen } = require("./zuordnung");
  const reg = regeln(src),
    kunden = {},
    kontakte = {},
    offeneKontakte = {};
  for (const [k, v] of Object.entries(reg)) {
    if (offen(v)) {
      offeneKontakte[k] = v.konflikt || v.grund;
      continue;
    }
    if (konto(v)) kunden[k] = { name: v.name, nummer: v.nummer, art: v.art };
    if (v.art === "Archivkontakt")
      kontakte[k] = { archivkontakt: true, nummer: v.nummer };
    if (v.art === "Person")
      kontakte[k] = { kunde: v.kunde, nummer: v.nummer, grund: v.grund };
  }
  const verlauf = ausMap(src, { kunden, kontakte, ausnahmen: {} });
  return {
    kunden,
    belegkreis: "",
    belegkreise: require("./bestand").bestand(src).kreise,
    mandant: null,
    debitorAusKundennummer: true,
    kontakte,
    offeneKontakte,
    ausnahmen: {},
    historischeVorschlaege: verlauf.ausnahmen,
    historischePrueffaelle: verlauf.gruppen.map((g) => g.ids),
    typen: Object.fromEntries(
      src.REF_ORDER_TYPE.map((t) => [
        t.ID,
        {
          alt: t.TYPENAME,
          ziel: fest ? t.TYPENAME.replace(/^(IB|GC|EU)-/, "") : "",
        },
      ]),
    ),
    nummernfeld: fest ? "USER_ID" : "",
    artikelnummernfeld: fest ? "USER_ID" : "",
    artikelsteuer: {},
    kontakte_pruefen: src.CONTACT.map((c) => [
      c.ID,
      c.FK_TBL_CONTACT_MASTER,
      c.FK_TBL_CONTACT_CATEGORY,
    ]),
    beziehungen: src.CONTACT_RELATION.map((c) => [
      c.FK_TBL_CONTACT_PARENT,
      c.FK_TBL_CONTACT_RELATED,
      c.FK_REF_CONTACT_RELATION_TYPE,
    ]),
    beziehungstypen: src.REF_CONTACT_RELATION_TYPE.map((x) => [
      x.ID,
      x.TYPENAME,
    ]),
  };
}
function umfang(s, map, anzahl = 1) {
  return (
    anzahl *
      (Object.keys(map.kunden).length + s.CONTACT.length + s.PRODUCT.length) +
    2 * s.ORDER.length +
    s.ORDER_ITEM.length +
    s.PAYMENT.length
  );
}
async function load(db, src, map, progress = () => {}, verbund = false) {
  const kreis = zielkreis(src, db.mandant);
  check(
    !kreis || !map.belegkreis || map.belegkreis === kreis,
    "Belegkreis und Mandant widersprechen sich",
  );
  src = require("./bestand").teil(src, kreis || map.belegkreis);
  const gesamt = umfang(src, map);
  let fertig = 0;
  const phase = (name, info = {}) =>
    progress(name, { fertig, gesamt, ...info });
  phase("Belegarten und Nummernkreise prüfen");
  await new Promise(setImmediate);
  const regeln = require("./importregeln"),
    pruefung = regeln.nummern(src);
  check(
    !pruefung.fehler.length,
    "Nummernkreis und Belegtyp prüfen, Quell-ID: " +
      pruefung.fehler.slice(0, 10).join(", "),
  );
  phase("Zielbestand und Schreibsperre prüfen");
  // Erst nach erfolgreicher Verarbeitung eines Eintrags weiterzählen.
  function* folge(phase, eintraege) {
    let i = 0;
    const melden = () =>
      progress(phase, { fertig, gesamt, i, n: eintraege.length });
    melden();
    for (const eintrag of eintraege) {
      yield eintrag;
      fertig++;
      i++;
      melden();
    }
  }
  const kategorien = new Map(
    src.CONTACT_CATEGORY.map((x) => [x.ID, x.CATEGORYNAME]),
  );
  const artikelKey = schluessel(),
    belegKey = schluessel();
  const { save, one, rows } = db;
  check(
    map.mandant === db.mandant && (await db.get("profil", db.mandant)),
    "Gültige Mandanten-ID erforderlich",
  );
  await require("./debitor").sperre(db);
  await db.write(
    "LOCK TABLE orderdesk_debitor_firma, orderdesk_beleg, orderdesk_artikel, orderdesk_import_zuordnung IN SHARE ROW EXCLUSIVE MODE",
  );
  for (const t of [
    "kunde",
    "beleg",
    ...(verbund && db.mandant !== 1 ? [] : ["artikel"]),
    "altzuordnung",
    "zahlung",
    "position",
    "kontakt",
  ])
    check(
      !(await one(
        "SELECT 1 FROM " + require("./namen").tabelle(t) + " LIMIT 1",
      )),
      "Nur in leeren Erstbestand importieren: " + t,
    );
  const contacts = unique(src.CONTACT),
    orders = unique(src.ORDER),
    products = unique(src.PRODUCT),
    tax = unique(src.PRODUCT_TAX);
  const phones = by(src.CONTACT_PHONE, "FK_TBL_CONTACT"),
    relations = by(src.CONTACT_RELATION, "FK_TBL_CONTACT_PARENT");
  const customers = new Map(),
    heads = new Map(),
    pos = new Map();
  check(
    ["ID", "USER_ID", "MATCHCODE", "MANUELL"].includes(map.nummernfeld),
    "Bestätigtes Nummernfeld für Belege fehlt",
  );
  check(
    ["ID", "USER_ID", "MATCHCODE", "MANUELL"].includes(map.artikelnummernfeld),
    "Bestätigtes Artikelnummernfeld fehlt",
  );
  progress("Historische Empfänger prüfen", { fertig, gesamt });
  const verlauf = ausMap(src, map);
  const empfaenger = new Map(
    src.ORDER.map((x) => [
      x.ID,
      verlauf.ausnahmen[x.ID]?.kunde ??
        (map.kunden[x.FK_TBL_CONTACT]
          ? x.FK_TBL_CONTACT
          : map.kontakte[x.FK_TBL_CONTACT]?.kunde),
    ]),
  );
  phase("Belegketten und Mahnbezüge ermitteln");
  await new Promise(setImmediate);
  const kette = regeln.ketten(orders, empfaenger, pruefung.arten);
  const mahnlinks = regeln.mahnbezug(src, empfaenger, pruefung.arten);
  const ohneBezug = new Set(
    src.ORDER.filter(
      (x) =>
        pruefung.arten.get(x.ID) === "Mahnung" &&
        !kette.stamm.has(x.ID) &&
        !mahnlinks.has(x.ID),
    ).map((x) => x.ID),
  );
  const standard = new Set(verlauf.standard);
  check(
    !verlauf.gruppen.length,
    "Historischen Empfänger prüfen: " +
      verlauf.gruppen
        .slice(0, 10)
        .map((g) => g.id)
        .join(", "),
  );
  function kanal(id, pattern) {
    const treffer = phones(id).filter(
      (x) => pattern.test(txt(x.NUMBER_TYPE)) && txt(x.PHONE_NUMER),
    );
    return treffer.length === 1 ? txt(treffer[0].PHONE_NUMER) : "";
  }
  if (
    verlauf.sammel.length ||
    Object.values(map.kontakte).some((x) => x.archivkontakt)
  ) {
    const archiv = await save("kunde", {
      nummer: "ARCHIV-IT-HAU",
      debitor: "ARCHIV-IT-HAU",
      kundenart: "Archiv",
      aktiv: "nein",
      name: "Historischer Datenbestand – ungeklärt",
      sperre: "Nur Archiv – keine Mahnung",
      ziel: 0,
    });
    customers.set("archiv", archiv.id);
  }
  for (const [key, item] of folge("Debitoren", Object.entries(map.kunden))) {
    const c = contacts.get(+key);
    check(c && txt(item.nummer), "Kundenzuordnung fehlt: " + key);
    const name = txt(item.name) || txt(c.COMPANY);
    check(txt(name), "Name fehlt: " + key);
    const k = await save("kunde", {
      kundenart: item.art === "Privatkunde" ? "Privatkunde" : "Firma",
      aktiv: aktiv(c, kategorien),
      vorname: txt(c.FIRSTNAME),
      nachname: txt(c.LASTNAME),
      anrede: txt(c.GENDER),
      titel: txt(c.TITLE),
      telefon: kanal(c.ID, /^(telefon|tel|phone|festnetz)$/i),
      mobil: kanal(c.ID, /^(mobil|mobiltelefon|mobile|handy)$/i),
      nummer: txt(item.nummer),
      debitor:
        txt(item.debitor) ||
        (map.debitorAusKundennummer === true
          ? require("./debitor").nummer(txt(item.nummer), null) ||
            txt(item.nummer)
          : null),
      name,
      anschrift: item.anschrift || address(c),
      strasse: txt(item.strasse ?? c.ADDRESS),
      plz: txt(item.plz ?? c.ZIP),
      ort: txt(item.ort ?? c.CITY),
      land: txt(item.land ?? c.COUNTRY),
      rechnungsemail:
        txt(item.rechnungsemail) ||
        kanal(c.ID, /^(rechnungsemail|rechnung[s-]*e-mail|rechnungsversand)$/i),
      email: txt(item.email) || kanal(c.ID, /^(email|e-mail|mail)$/i),
      ustid: txt(c.TRADE_ID),
      ziel: item.ziel ?? 14,
      alt: raw({
        id: c.ID,
        aktiv: c.ISACTIVE,
        kategorie: c.FK_TBL_CONTACT_CATEGORY,
        telefone: phones(c.ID),
        beziehungen: relations(c.ID),
      }),
    });
    customers.set(c.ID, k.id);
  }
  for (const c of folge("Kontakte prüfen und verknüpfen", [
    ...contacts.values(),
  ])) {
    const cfg = map.kontakte[c.ID];
    if (customers.has(c.ID)) {
      check(!cfg, "Doppelte Kontaktregel " + c.ID);
      continue;
    }
    check(cfg, "Kontakt ohne Entscheidung: " + c.ID);
    if (cfg.nurArchiv === true) continue;
    const kunde = customers.get(cfg.archivkontakt ? "archiv" : +cfg.kunde);
    check(kunde && txt(cfg.nummer), "Kontaktzuordnung fehlt: " + c.ID);
    await save("altzuordnung", {
      kunde,
      nummer: txt(cfg.nummer),
      kontaktid: String(c.ID),
      grund: txt(cfg.grund) || "geprüfte Kontaktregel",
    });
    const werte = phones(c.ID);
    const kanal = (pattern) => {
      const found = werte.filter(
        (r) => pattern.test(txt(r.NUMBER_TYPE)) && txt(r.PHONE_NUMER),
      );
      return found.length === 1 ? txt(found[0].PHONE_NUMER) : "";
    };
    await save("kontakt", {
      kunde,
      aktiv: cfg.archivkontakt ? "nein" : aktiv(c, kategorien),
      personennr: txt(cfg.nummer),
      vorname: txt(cfg.vorname ?? c.FIRSTNAME),
      nachname: txt(cfg.nachname ?? c.LASTNAME),
      anrede: txt(
        cfg.anrede ??
          (/^(Herr|Frau|Herrn)$/i.test(txt(c.GENDER)) ? c.GENDER : ""),
      ),
      titel: txt(cfg.titel ?? c.TITLE),
      briefanrede: txt(cfg.briefanrede ?? c.SALUTATION),
      funktion: txt(cfg.funktion),
      position: txt(cfg.position),
      abteilung: txt(cfg.abteilung),
      mobil: txt(cfg.mobil ?? kanal(/^(mobil|mobiltelefon|mobile|handy)$/i)),
      name:
        cfg.name ||
        [c.FIRSTNAME, c.LASTNAME].filter(Boolean).join(" ") ||
        c.COMPANY ||
        c.MATCHCODE ||
        "Quellkontakt " + c.ID,
      email: txt(cfg.email ?? kanal(/^(email|e-mail|mail)$/i)),
      telefon: txt(cfg.telefon ?? kanal(/^(telefon|tel|phone|festnetz)$/i)),
      alt: raw({
        id: c.ID,
        telefone: phones(c.ID),
        beziehungen: relations(c.ID),
      }),
    });
  }
  for (const r of folge(
    "Artikel",
    [...products.values()].sort((a, b) => a.ID - b.ID),
  )) {
    const nummer = txt(map.artikelnummern?.[r.ID] ?? r[map.artikelnummernfeld]);
    const steuer =
      map.artikelsteuer?.[r.ID] ?? tax.get(r.FK_TBL_PRODUCT_TAX)?.TAXVALUE;
    check(
      nummer && steuer != null && r.PRICE != null,
      "Artikelnummer, Preis oder Steuer fehlt: " + r.ID,
    );
    if (verbund && db.mandant !== 1) continue;
    const eintrag = {
      ...artikelKey(r, nummer),
      aktiv: "nein",
      nummer,
      name: r.PRODUCTNAME || r.DESCRIPTION || nummer,
      preis: txt(r.PRICE),
      steuer:
        map.artikelsteuer?.[r.ID] != null
          ? txt(steuer)
          : kontrolle.prozent(steuer),
      nk: kontrolle.erlaubt(r) ? "ja" : "nein",
      einheit: txt(r.QUANTITY_UNIT),
      alt: raw(r),
    };
    if (verbund)
      eintrag.firmen = Object.values(ziele)
        .sort((a, b) => a - b)
        .join(",");
    else {
      const found = await db.write(
        "SELECT id,firmen FROM orderdesk_artikel WHERE quellid=$1 AND alt=$2 AND nummer=$3 AND preis=$4 AND steuer=$5 AND name=$6 AND einheit=$7 AND nk=$8 AND aktiv='nein' AND NOT EXISTS(SELECT 1 FROM orderdesk_artikel_historie h WHERE h.artikel=orderdesk_artikel.id AND (h.name,h.preis,h.nummer,h.steuer,h.nk,h.einheit,h.aktiv) IS DISTINCT FROM (orderdesk_artikel.name,orderdesk_artikel.preis,orderdesk_artikel.nummer,orderdesk_artikel.steuer,orderdesk_artikel.nk,orderdesk_artikel.einheit,orderdesk_artikel.aktiv)) ORDER BY id LIMIT 1 FOR UPDATE",
        r.ID,
        eintrag.alt,
        nummer,
        eintrag.preis,
        eintrag.steuer,
        eintrag.name,
        eintrag.einheit,
        eintrag.nk,
      );
      if (found) {
        const firmen = [
          ...new Set([...require("./artikel").ids(found), db.mandant]),
        ]
          .sort((a, b) => a - b)
          .join(",");
        await db.write(
          "UPDATE orderdesk_artikel SET firmen=$1 WHERE id=$2",
          firmen,
          found.id,
        );
        continue;
      }
    }
    await save("artikel", eintrag);
  }
  const props = by(src.ORDER_PROPERTY, "FK_TBL_ORDER"),
    zahlungen = by(src.PAYMENT, "FK_TBL_ORDER"),
    texts = by(src.ORDER_TEXT, "FK_TBL_ORDER"),
    adds = by(src.ORDER_ADDITION, "FK_TBL_ORDER"),
    adv = by(src.ORDER_ANTICIPATED_PAYMENT, "FK_TBL_ORDER"),
    features = by(src.ORDER_ITEM_PROPERTY, "FK_TBL_ORDER_ITEM");
  for (const r of folge(
    "Belege",
    [...orders.values()].sort((a, b) => a.ID - b.ID),
  )) {
    const exception = verlauf.ausnahmen[r.ID],
      cid = r.FK_TBL_CONTACT,
      cfg = map.kontakte[cid];
    const kunde = customers.get(
      exception?.kunde === "archiv"
        ? "archiv"
        : +(exception?.kunde ?? (customers.has(cid) ? cid : cfg?.kunde)),
    );
    check(
      kunde && (!exception || txt(exception.grund)),
      "Beleg ohne bestätigten Kunden: " + r.ID,
    );
    const art = txt(map.typen[r.FK_REF_ORDER_TYPE]?.ziel).replace(
      /^Altangebot$/,
      "Angebot",
    );
    const daten = kette.rechnungen.get(r.ID) || [],
      rhythmus = regeln.intervall(daten);
    const nummer = txt(map.belegnummern?.[r.ID] ?? r[map.nummernfeld]);
    check(art && nummer, "Belegart oder Nummer fehlt: " + r.ID);
    if (pruefung.arten.has(r.ID))
      check(
        art === pruefung.arten.get(r.ID) && nummer === txt(r.USER_ID),
        "Originalnummer oder Belegart geändert: " + r.ID,
      );
    const netto = amount(r.TOTAL_PRICE),
      brutto = amount(r.TOTAL_PRICE_INCL_TAX);
    const b = await save("beleg", {
      ...belegKey(r, nummer, art),
      kunde,
      art,
      nummer,
      datum: txt(r.ORDER_DATE).slice(0, 10),
      status: kontrolle.status(art, r, zahlungen(r.ID), daten.length),
      nksatz: kontrolle.satz(adds(r.ID)),
      ...(ohneBezug.has(r.ID) ? { hinweis: "Rechnungsbezug prüfen" } : {}),
      ...(art === "Auftrag"
        ? {
            hinweis: rhythmus
              ? "Intervall prüfen: alle " +
                rhythmus +
                " Monat(e) · " +
                daten.length +
                " Rechnungen · nicht aktiv"
              : daten.length > 1
                ? daten.length + " Rechnungen · Abschläge oder Intervall prüfen"
                : daten.length === 1
                  ? "Eine Folgerechnung"
                  : "Keine eindeutig verknüpfte Rechnung",
          }
        : {}),
      ...require("./turnus").kopf(r, art),
      betreff: txt(r.MATCHCODE),
      anschrift: txt(r.BILL_TO),
      netto,
      brutto,
      steuer: new Decimal(brutto).minus(netto).toFixed(2),
      stufe: Number(r.DUNNINGLEVEL) || 0,
      version: 1,
      alt: raw({
        kopf: r,
        stammID: kette.stamm.get(r.ID),
        mahnbezug: mahnlinks.has(r.ID)
          ? Array.from(mahnlinks.get(r.ID))
          : undefined,
        empfaengerID:
          exception?.kunde ?? (customers.has(cid) ? cid : cfg?.kunde),
        zuordnungsgrund:
          exception?.grund ||
          (standard.has(r.ID)
            ? "Standardzuordnung über Stamm"
            : "Bestätigter Empfänger"),
        alteNummer: exception?.nummer || cfg?.nummer || map.kunden[cid]?.nummer,
        merkmale: props(r.ID),
        texte: texts(r.ID),
        zuschlaege: adds(r.ID),
        vorauszahlungen: adv(r.ID),
      }),
    });
    heads.set(r.ID, b.id);
    if (exception)
      await save("altzuordnung", {
        kunde,
        nummer: txt(exception.nummer || cfg?.nummer || map.kunden[cid]?.nummer),
        kontaktid: txt(cid),
        belegid: txt(r.ID),
        grund: exception.grund,
      });
  }
  for (const r of folge("Belegverknüpfungen prüfen", [...orders.values()]))
    if (r.PARENT_ID != null && !src.externeVorgaenger?.has(r.ID)) {
      check(
        heads.has(r.PARENT_ID) && r.PARENT_ID !== r.ID,
        "Vorgänger prüfen: " + r.ID,
      );
      const seen = new Set();
      let x = r;
      while (x) {
        check(!seen.has(x.ID), "Belegzyklus " + r.ID);
        seen.add(x.ID);
        x = orders.get(x.PARENT_ID);
      }
      if (
        empfaenger.get(r.ID) === empfaenger.get(r.PARENT_ID) &&
        empfaenger.get(r.ID) !== "archiv"
      )
        await save(
          "beleg",
          { quelle: heads.get(r.PARENT_ID) },
          heads.get(r.ID),
        );
    }
  phase("Auftragsbezüge der Angebote aktualisieren");
  await db.write(
    "UPDATE orderdesk_beleg a SET status='Beauftragt' WHERE a.mandant=$1 AND a.art='Angebot' AND a.quellid IS NOT NULL AND EXISTS(SELECT 1 FROM orderdesk_beleg b WHERE b.mandant=a.mandant AND b.quelle=a.id AND b.art='Auftrag')",
    db.mandant,
  );
  for (const r of folge("Positionen", src.ORDER_ITEM)) {
    const beleg = heads.get(r.FK_TBL_ORDER);
    check(beleg, "Position ohne Kopf: " + r.ID);
    const l = await save("position", {
      beleg,
      sortierung: r.SORT || 0,
      text: txt(r.PRODUCT_TEXT),
      menge: txt(r.QUANTITY),
      einheit: txt(r.QUANTITY_UNIT),
      preis: txt(r.PRODUCT_PRICE),
      ...kontrolle.position(r),
      alt: raw({ position: r, merkmale: features(r.ID) }),
    });
    pos.set(r.ID, l.id);
  }
  for (const r of folge("Zahlungen", src.PAYMENT)) {
    const beleg = heads.get(r.FK_TBL_ORDER);
    check(beleg, "Zahlung ohne Kopf: " + r.ID);
    await save("zahlung", {
      beleg,
      referenz: "IT-Hau:" + r.ID,
      datum: txt(r.PAID_DATE).slice(0, 10),
      betrag: amount(r.PAID_AMOUNT),
      alt: raw(r),
    });
  }
  phase("Detailprüfung");
  for (const key of [
    "ORDER_PROPERTY",
    "ORDER_ADDITION",
    "ORDER_TEXT",
    "ORDER_ANTICIPATED_PAYMENT",
    "ORDER_ITEM_PROPERTY",
  ]) {
    phase("Detailprüfung · " + key, { n: src[key].length, i: 0 });
    for (const x of src[key])
      check(
        key === "ORDER_ITEM_PROPERTY"
          ? pos.has(x.FK_TBL_ORDER_ITEM)
          : heads.has(x.FK_TBL_ORDER),
        "Verwaister Detaildatensatz: " + key + " " + x.ID,
      );
    phase("Detailprüfung · " + key, { n: src[key].length, i: src[key].length });
  }
  if (!verbund) {
    phase("Gemeinsamen Debitorenstamm abgleichen");
    await db.write(require("./stamm").abgleich);
    await require("./stamm").verteilen(db);
    await require("./debitor").abgleichen(db);
  }
  let plaene = 0;
  if (src.AUTOMATED_SETTLEMENT?.length)
    plaene = await require("./turnus").abgleich(db, src, phase);
  else {
    phase("Wiederholungen", { hinweis: "Keine Regeln vorhanden" });
    await require("./turnus").kennzeichnen(db);
  }
  return {
    Positionspläne: plaene,
    kunden: customers.size,
    belege: heads.size,
    positionen: pos.size,
    zahlungen: src.PAYMENT.length,
    artikel: products.size,
    "Mahnungen ohne Rechnungsbezug": ohneBezug.size,
    "Intervalle prüfen": [...kette.rechnungen.values()].filter(regeln.intervall)
      .length,
    sammel: verlauf.sammel.length,
    abweichend: verlauf.gewechselt,
    standard: standard.size,
  };
}
async function gemeinsam(c, src, map, progress = () => {}) {
  check(
    profil(src).length === 3,
    "Für den gemeinsamen Import werden IB, GC und EU benötigt",
  );
  const gesamt = {};
  const schritte = umfang(src, map, Object.keys(ziele).length);
  progress("Gemeinsamen Zielbestand sperren und prüfen", {
    fertig: 0,
    gesamt: schritte,
  });
  await require("./debitor").sperre(store(c, 1));
  await c.query(
    "LOCK TABLE orderdesk_debitor_firma, orderdesk_beleg, orderdesk_artikel, orderdesk_import_zuordnung IN SHARE ROW EXCLUSIVE MODE",
  );
  check(
    !(
      await c.query(
        "SELECT 1 FROM orderdesk_artikel WHERE string_to_array(firmen,',')::int[] && $1::int[] LIMIT 1",
        [Object.values(ziele)],
      )
    ).rowCount,
    "Nur in leeren Artikelbestand importieren",
  );
  let offset = 0;
  for (const [k, id] of Object.entries(ziele)) {
    check(
      (
        await c.query(
          "SELECT id FROM orderdesk_firma WHERE id=$1 AND aktiv IS DISTINCT FROM 'nein' AND NULLIF(trim(name),'') IS NOT NULL FOR SHARE",
          [id],
        )
      ).rowCount,
      "Aktiver Mandant fehlt: " + id,
    );
    let lokal = 0;
    const ergebnis = await load(
      store(c, id),
      src,
      { ...map, mandant: id, belegkreis: k },
      (x, p) => {
        lokal = p.fertig;
        progress(k + " → " + id + " · " + x, {
          ...p,
          mandant: k,
          lokal,
          umfang: p.gesamt,
          fertig: offset + lokal,
          gesamt: schritte,
        });
      },
      true,
    );
    offset += lokal;
    gesamt[k + " → " + id + " · Belege"] = ergebnis.belege;
    for (const feld of [
      "belege",
      "positionen",
      "zahlungen",
      "sammel",
      "abweichend",
      "standard",
      "Mahnungen ohne Rechnungsbezug",
      "Positionspläne",
      "Intervalle prüfen",
    ])
      gesamt[feld] = (gesamt[feld] || 0) + ergebnis[feld];
  }
  progress("Mengenkontrolle über alle Mandanten", {
    fertig: offset,
    gesamt: schritte,
  });
  check(
    gesamt.belege === src.ORDER.length &&
      gesamt.positionen === src.ORDER_ITEM.length &&
      gesamt.zahlungen === src.PAYMENT.length,
    "Mengenkontrolle fehlgeschlagen",
  );
  progress("Gemeinsamen Debitorenstamm abgleichen", {
    fertig: offset,
    gesamt: schritte,
  });
  await require("./debitor").abgleichen(store(c, 1));
  await c.query(require("./stamm").abgleich);
  await require("./stamm").verteilen({
    write: (sql, ...args) => c.query(sql, args),
  });
  return gesamt;
}
async function lesen(config, progress = () => {}) {
  progress("MariaDB-Treiber laden");
  const mysql = require("./vendor/mysql2"),
    src = {};
  progress(
    config.ssl
      ? "MariaDB-Verbindung und Anmeldung mit TLS"
      : "MariaDB-Verbindung und Anmeldung ohne TLS",
  );
  const m = await mysql.createConnection({
    ...config,
    dateStrings: true,
    connectTimeout: 15000,
    multipleStatements: false,
    flags: "-LOCAL_FILES",
  });
  try {
    progress("MariaDB: Transaktionsisolation einstellen");
    await m.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    progress("MariaDB: schreibgeschützten Datenstand öffnen");
    await m.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const tabellen = [];
    const titel = {
      CONTACT: "Kontakte",
      CONTACT_CATEGORY: "Kontaktgruppen",
      CONTACT_PHONE: "Telefon und E-Mail",
      CONTACT_RELATION: "Kontaktbeziehungen",
      REF_CONTACT_RELATION_TYPE: "Beziehungsarten",
      REF_ORDER_TYPE: "Belegarten",
      PRODUCT: "Artikel",
      PRODUCT_TAX: "Steuersätze",
      ORDER: "Belege",
      ORDER_ITEM: "Positionen",
      ORDER_ITEM_PROPERTY: "Positionsmerkmale",
      ORDER_PROPERTY: "Belegmerkmale",
      ORDER_ADDITION: "Zu- und Abschläge",
      ORDER_TEXT: "Belegtexte",
      ORDER_ANTICIPATED_PAYMENT: "Vorauszahlungen",
      PAYMENT: "Zahlungen",
      AUTOMATED_SETTLEMENT: "Wiederholungen",
    };
    const alle = [...names, "AUTOMATED_SETTLEMENT"];
    let gesamt = 0,
      fertig = 0;
    for (const [i, k] of alle.entries()) {
      const name = k.startsWith("REF_") ? k : "TBL_" + k;
      const phase = "Umfang ermitteln";
      progress(phase, { i, n: alle.length, info: name });
      try {
        const [[row]] = await m.query({
          sql: "SELECT COUNT(*) AS anzahl FROM " + name,
          timeout: 300000,
        });
        const n = Number(row.anzahl);
        gesamt += n;
        tabellen.push({ name, k, n });
      } catch (err) {
        if (
          k !== "AUTOMATED_SETTLEMENT" ||
          (err.code !== "ER_NO_SUCH_TABLE" && err.errno !== 1146)
        )
          throw err;
        src[k] = [];
      }
      progress(phase, { i: i + 1, n: alle.length });
    }
    if (!tabellen.some((t) => t.k === "AUTOMATED_SETTLEMENT"))
      progress("Wiederholungen · TBL_AUTOMATED_SETTLEMENT", {
        hinweis: "Optionale Tabelle fehlt",
      });
    for (const [idx, { name, k, n }] of tabellen.entries()) {
      const rows = (src[k] = []),
        phase = titel[k] + " · " + name;
      const melden = () =>
        progress(phase, {
          i: rows.length,
          n,
          fertig,
          gesamt,
          zeilen: fertig,
          tabellen: idx + Number(rows.length === n),
          anzahl: tabellen.length,
        });
      melden();
      const stream = m.connection
        .query({ sql: "SELECT * FROM " + name, timeout: 300000 })
        .stream({ highWaterMark: 256 });
      for await (const row of stream) {
        rows.push(row);
        fertig++;
        if (rows.length % 250 === 0) {
          melden();
          await new Promise(setImmediate);
        }
      }
      melden();
      check(rows.length === n, "Quellumfang geändert: " + name);
    }
    progress("MariaDB: Lesetransaktion abschließen", {
      fertig,
      gesamt,
      zeilen: fertig,
      tabellen: tabellen.length,
      anzahl: tabellen.length,
    });
    await m.query("ROLLBACK");
    return src;
  } finally {
    m.destroy();
  }
}
async function main() {
  if (process.argv[2] === "--hilfe") {
    console.log(
      "FreeFaktura-Erstimport · nur auf einer Offline-Kopie\n1. node lib/import.js > zuordnung.json\n2. Zuordnung fachlich prüfen und ergänzen.\n3. node lib/import.js zuordnung.json (Probelauf)\n4. node lib/import.js zuordnung.json --uebernehmen (nach Sicherung)\nVerbindungen: ORDERDESK_MARIA_URL und ORDERDESK_PG_URL",
    );
    return;
  }
  check(
    process.argv.length <= 4 &&
      (!process.argv[3] || process.argv[3] === "--uebernehmen") &&
      !process.argv[2]?.startsWith("-"),
    "Aufruf mit node lib/import.js --hilfe prüfen",
  );
  check(process.env.ORDERDESK_MARIA_URL, "ORDERDESK_MARIA_URL fehlt");
  let letzter = "",
    zeit = 0;
  const melden = (phase, p = {}) => {
    const jetzt = Date.now();
    if (phase === letzter && jetzt - zeit < 1000 && p.i !== p.n) return;
    letzter = phase;
    zeit = jetzt;
    console.error(
      new Date().toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" }),
      phase,
      p.n == null ? "" : p.i + " / " + p.n,
      p.gesamt ? "· Gesamt " + p.fertig + " / " + p.gesamt : "",
      p.hinweis || p.info || "",
    );
  };
  const src = await lesen({ uri: process.env.ORDERDESK_MARIA_URL }, melden);
  const file = process.argv[2];
  if (!file) {
    console.log(raw(plan(src)));
    return;
  }
  const map = JSON.parse(fs.readFileSync(file, "utf8"));
  const pg = new (require("pg").Client)(process.env.ORDERDESK_PG_URL);
  check(process.env.ORDERDESK_PG_URL, "ORDERDESK_PG_URL fehlt");
  await pg.connect();
  try {
    await pg.query("BEGIN");
    await pg.query("SET LOCAL search_path TO public");
    const count =
      map.mandant === "alle"
        ? await gemeinsam(pg, src, map, melden)
        : await load(store(pg, map.mandant), src, map, melden);
    const commit = process.argv[3] === "--uebernehmen";
    melden(commit ? "Zieltransaktion speichern" : "Probelauf zurückrollen");
    await pg.query(commit ? "COMMIT" : "ROLLBACK");
    console.log(commit ? "Importiert" : "Probelauf zurückgerollt", count);
  } catch (e) {
    await pg.query("ROLLBACK");
    throw e;
  } finally {
    await pg.end();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { load, names, plan, lesen, gemeinsam };
