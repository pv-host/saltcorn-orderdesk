"use strict";
// Kontakte und Belege werden über technische IDs verbunden, nie über ähnliche Namen.
const text = (x) => String(x ?? "").trim();
const norm = (x) => text(x).toLowerCase().replace(/\s+/g, " ");
const firmenNr = (x) => /^90\d{4}$/.test(text(x));
const person = (c) => !!(text(c.FIRSTNAME) || text(c.LASTNAME));
const privatname = (c) =>
  [text(c.FIRSTNAME), text(c.LASTNAME)].filter(Boolean).join(" ");
const aktiv = (c, kategorien) =>
  String(c.ISACTIVE) === "0" ||
  norm(kategorien?.get(c.FK_TBL_CONTACT_CATEGORY)) === "abgeschlossen"
    ? "nein"
    : "ja";
const konto = (v) => v?.art === "Firma" || v?.art === "Privatkunde";
const typ = (t) =>
  /^(ansprechpartner(in)?|mitarbeiter(in)?|angestellte[r]?|beschäftigt bei|arbeitet bei)$/.test(
    norm(t),
  );
const inc = (obj, k) => {
  obj[k] = (obj[k] || 0) + 1;
};
const typen = (s) =>
  new Map(s.REF_CONTACT_RELATION_TYPE.map((x) => [x.ID, x.TYPENAME]));
function regeln(s, manuell = {}) {
  const fest = require("./bestand").profil(s).length > 0;
  const r = {},
    nummern = new Map(),
    beziehungen = new Map(),
    t = typen(s);
  const kontakte = new Map(s.CONTACT.map((c) => [c.ID, c]));
  const kategorien = new Map(
    (s.CONTACT_CATEGORY || []).map((x) => [x.ID, norm(x.CATEGORYNAME)]),
  );
  const masterZiele = new Set(
    s.CONTACT.map((c) => c.FK_TBL_CONTACT_MASTER).filter(Boolean),
  );
  for (const o of s.ORDER) {
    const k = o.FK_TBL_CONTACT;
    nummern.set(k, (nummern.get(k) || 0) + 1);
  }
  for (const c of s.CONTACT) {
    const nummer = text(c.USER_ID),
      name = text(c.COMPANY);
    const kat = kategorien.get(c.FK_TBL_CONTACT_CATEGORY) || "";
    const firma = !!(
      name &&
      firmenNr(nummer) &&
      !c.FK_TBL_CONTACT_MASTER &&
      !/^(personen?|ansprechpartner|privatkunden?)$/.test(kat) &&
      (!person(c) ||
        masterZiele.has(c.ID) ||
        /^(firma|firmen|unternehmen|firmenkunden?)$/.test(kat))
    );
    r[c.ID] = {
      nummer,
      name,
      kunde: "",
      art: firma ? "Firma" : "",
      grund: firma ? "Firmenstamm" : "Nicht eindeutig",
      aktiv: aktiv(c, kategorien),
      belege: nummern.get(c.ID) || 0,
      hinweis: [],
      ...manuell[c.ID],
    };
  }
  const doppelt = new Map(),
    adressen = new Map();
  const adresse = (c) => [c.COMPANY, c.ADDRESS, c.ZIP, c.CITY].map(norm);
  for (const c of s.CONTACT) {
    const v = r[c.ID];
    if (v.art !== "Firma") continue;
    const key = adresse(c);
    if (key.every(Boolean)) {
      const a = JSON.stringify(key);
      if (!adressen.has(a)) adressen.set(a, []);
      adressen.get(a).push(c.ID);
    }
    if (!doppelt.has(v.nummer)) doppelt.set(v.nummer, []);
    doppelt.get(v.nummer).push(c.ID);
  }
  for (const gruppe of doppelt.values())
    if (gruppe.length > 1)
      for (const id of gruppe) r[id].konflikt = "Doppelte Firmennummer";
  for (const b of s.CONTACT_RELATION) {
    const a = b.FK_TBL_CONTACT_PARENT,
      z = b.FK_TBL_CONTACT_RELATED,
      art = t.get(b.FK_REF_CONTACT_RELATION_TYPE);
    for (const [von, nach] of [
      [a, z],
      [z, a],
    ]) {
      if (!r[von] || !r[nach] || von === nach) continue;
      r[von].hinweis.push(
        (art || "Beziehung") +
          ": " +
          (r[nach].name || "#" + nach) +
          " " +
          r[nach].nummer,
      );
      if (!typ(art)) continue;
      if (!beziehungen.has(von)) beziehungen.set(von, new Set());
      beziehungen.get(von).add(nach);
    }
  }
  // Auf dem unveränderten Ausgangsbestand entscheiden, unabhängig von der SELECT-Reihenfolge.
  const firmen = new Set(
    s.CONTACT.filter((c) => r[c.ID].art === "Firma").map((c) => c.ID),
  );
  for (const k of firmen) {
    if (
      !manuell[k] &&
      !r[k].konflikt &&
      [...(beziehungen.get(k) || [])].some((z) => firmen.has(z))
    ) {
      r[k].art = "";
      r[k].grund = "Firmenbezug trotz eigener Firmennummer";
    }
  }
  for (const c of s.CONTACT) {
    const v = r[c.ID];
    if (manuell[c.ID] || firmen.has(c.ID)) continue;
    const rel = [...(beziehungen.get(c.ID) || [])].filter((k) => firmen.has(k));
    const kandidaten = new Set(rel);
    let master = c.FK_TBL_CONTACT_MASTER;
    if (master) {
      const seen = new Set([c.ID]);
      while (
        master &&
        !seen.has(master) &&
        kontakte.has(master) &&
        r[master].art !== "Firma"
      ) {
        seen.add(master);
        master = kontakte.get(master).FK_TBL_CONTACT_MASTER;
      }
      if (!master || seen.has(master) || r[master]?.art !== "Firma") {
        v.grund = "Master fehlt, ist zyklisch oder keine bestätigte Firma";
        continue;
      }
      kandidaten.add(master);
    }
    const treffer = adressen.get(JSON.stringify(adresse(c))) || [];
    if (treffer.length === 1 && person(c)) kandidaten.add(treffer[0]);
    if (kandidaten.size > 1) {
      v.grund = "Widersprüchliche Firmenbezüge";
      continue;
    }
    if (!kandidaten.size) {
      const kat = kategorien.get(c.FK_TBL_CONTACT_CATEGORY) || "";
      if (
        fest &&
        v.name &&
        firmenNr(v.nummer) &&
        !v.hinweis.length &&
        !treffer.length
      ) {
        v.art = "Firma";
        v.grund = "Eigener Firmenname ohne übergeordnete Firma";
        continue;
      }
      if (
        fest &&
        !person(c) &&
        !v.name &&
        !v.belege &&
        !text(c.MATCHCODE) &&
        !masterZiele.has(c.ID)
      ) {
        v.art = "Archivkontakt";
        v.grund = "Unbenannter Kontakt ohne Belege · gesperrtes Archiv";
        continue;
      }
      if (
        person(c) &&
        (fest || v.belege || /^privatkunden?$/.test(kat)) &&
        !text(c.COMPANY) &&
        (!v.hinweis.length || (fest && v.belege && !beziehungen.has(c.ID))) &&
        !masterZiele.has(c.ID) &&
        !/^(ansprechpartner|mitarbeiter|firma|firmen|unternehmen|firmenkunden?)$/.test(
          kat,
        )
      ) {
        v.art = "Privatkunde";
        v.name = privatname(c);
        v.grund = "Person ohne Firmenbezug";
      }
      continue;
    }
    const [k] = kandidaten;
    if (
      (!person(c) && !(fest && master && text(c.MATCHCODE))) ||
      r[k].konflikt ||
      r[k].art !== "Firma"
    ) {
      v.grund = "Firmen- oder Personenstatus prüfen";
      continue;
    }
    v.art = "Person";
    v.kunde = k;
    v.grund = master
      ? "Master-Verknüpfung"
      : rel.length
        ? "Kontaktbeziehung"
        : "Firma und vollständige Anschrift";
  }
  const konten = new Map();
  for (const v of Object.values(r))
    if (konto(v) && v.nummer) {
      if (konten.has(v.nummer))
        v.konflikt = konten.get(v.nummer).konflikt = "Doppelte Kundennummer";
      konten.set(v.nummer, v);
    }
  for (const v of Object.values(r)) {
    if (
      v.art === "Person" &&
      (r[v.kunde]?.art !== "Firma" || r[v.kunde].konflikt)
    )
      v.konflikt = "Zielfirma prüfen";
    if (v.art && v.art !== "Auslassen" && !v.nummer)
      v.konflikt = "IT-Hau-Nummer fehlt";
    if (konto(v) && !v.name) v.konflikt = "Empfängername fehlt";
    if (v.art === "Firma" && !firmenNr(v.nummer))
      v.konflikt = "Firmennummer muss 90xxxx sein";
    v.hinweis = v.hinweis.join("; ");
  }
  return r;
}
function offen(v) {
  return !v.art || !!v.konflikt;
}
function analyse(s, r, ausnahmen = {}) {
  const h = require("./empfaenger").historie(s, r, ausnahmen);
  const kat = new Map(
    (s.CONTACT_CATEGORY || []).map((x) => [x.ID, x.CATEGORYNAME]),
  );
  const t = typen(s),
    gruppen = {},
    wege = {},
    bez = {},
    belege = {},
    felder = {};
  for (const c of s.CONTACT) {
    const k = c.FK_TBL_CONTACT_CATEGORY;
    const g = (gruppen[k] ??= {
      kategorie: kat.get(k) || "ohne",
      gesamt: 0,
      mitMaster: 0,
      mitFirma: 0,
      mitPersonenname: 0,
      nummer90: 0,
      offen: 0,
    });
    g.gesamt++;
    if (aktiv(c, kat) === "nein") g.inaktiv = (g.inaktiv || 0) + 1;
    if (r[c.ID].art === "Privatkunde") g.privat = (g.privat || 0) + 1;
    g.mitMaster += +!!c.FK_TBL_CONTACT_MASTER;
    g.mitFirma += +!!text(c.COMPANY);
    g.mitPersonenname += +person(c);
    g.nummer90 += +firmenNr(c.USER_ID);
    g.offen += +offen(r[c.ID]);
    inc(wege, r[c.ID].konflikt || r[c.ID].grund);
  }
  for (const b of s.CONTACT_RELATION) {
    const k = b.FK_REF_CONTACT_RELATION_TYPE;
    const g = (bez[k] ??= {
      typ: t.get(k) || "ohne",
      gesamt: 0,
      firmaLinks: 0,
      firmaRechts: 0,
    });
    g.gesamt++;
    g.firmaLinks += +(r[b.FK_TBL_CONTACT_PARENT]?.art === "Firma");
    g.firmaRechts += +(r[b.FK_TBL_CONTACT_RELATED]?.art === "Firma");
  }
  const arten = new Map(s.REF_ORDER_TYPE.map((x) => [x.ID, x.TYPENAME]));
  for (const o of s.ORDER) {
    const k = o.FK_REF_ORDER_TYPE,
      v = r[o.FK_TBL_CONTACT];
    const g = (belege[k] ??= {
      typ: arten.get(k) || "ohne",
      gesamt: 0,
      personen: 0,
      firmen: 0,
      offen: 0,
    });
    g.gesamt++;
    if (!v || offen(v) || v.art === "Auslassen") g.offen++;
    else if (v.art === "Person") g.personen++;
    else if (v.art === "Privatkunde") g.privat = (g.privat || 0) + 1;
    else g.firmen++;
  }
  for (const [tabelle, keys] of Object.entries({
    CONTACT: ["USER_ID", "ACCOUNT_NUMBER", "MATCHCODE", "IMPORT_CONTACT_KEY"],
    ORDER: ["USER_ID", "MATCHCODE"],
    PRODUCT: ["USER_ID", "MATCHCODE"],
  }))
    for (const k of keys) {
      const werte = s[tabelle].map((x) => text(x[k])).filter(Boolean);
      felder[tabelle + "." + k] = {
        belegt: werte.length,
        verschieden: new Set(werte).size,
        nummer90: werte.filter(firmenNr).length,
      };
    }
  return {
    kategorien: gruppen,
    historie: {
      sammel: h.sammel.length,
      standard: h.standard.length,
      abweichend: h.gewechselt,
      manuell: h.geklaert,
      offeneGruppen: h.gruppen.length,
      offeneBelege: h.gruppen.reduce((n, g) => n + g.ids.length, 0),
    },
    zuordnungen: wege,
    beziehungen: bez,
    belege,
    felder,
  };
}
module.exports = { regeln, offen, analyse, aktiv, konto, privatname };
