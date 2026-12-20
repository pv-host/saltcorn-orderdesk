"use strict";
// Die Anschrift ist ein historischer Beleginhalt, kein Update des Kontaktstamms.
const { konto, offen } = require("./zuordnung");
const norm = (s) =>
  String(s ?? "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const kompakt = (s) => norm(s).replace(/[\s.,-]/g, "");
function historie(src, regeln, manuell = {}) {
  const fest = require("./bestand").profil(src).length > 0;
  const sammel = [],
    standard = [];
  const namen = new Map(),
    ausnahmen = {},
    gruppen = new Map();
  const kontakte = new Map(src.CONTACT.map((c) => [c.ID, c]));
  const adressen = new Map();
  const adresse = (k) =>
    k?.ADDRESS && k.ZIP && k.CITY
      ? [k.ADDRESS, k.ZIP, k.CITY].map(kompakt).join("|")
      : "";
  let gewechselt = 0,
    geklaert = 0;
  for (const [k, v] of Object.entries(regeln)) {
    if (!konto(v) || offen(v)) continue;
    const n = norm(v.name);
    const a = adresse(kontakte.get(+k));
    if (a && v.art === "Firma") adressen.set(a, (adressen.get(a) || 0) + 1);
    if (!namen.has(n)) namen.set(n, []);
    namen.get(n).push(+k);
  }
  for (const o of src.ORDER) {
    const v = regeln[o.FK_TBL_CONTACT];
    const heute = konto(v) ? o.FK_TBL_CONTACT : v?.kunde;
    const man = manuell[o.ID];
    if (
      man &&
      konto(regeln[man.kunde]) &&
      !offen(regeln[man.kunde]) &&
      norm(man.grund)
    ) {
      ausnahmen[o.ID] = man;
      geklaert++;
      continue;
    }
    const zeilen = String(o.BILL_TO || "")
      .split(/\r\n?|\n|<br\s*\/?>/i)
      .map(norm)
      .filter(Boolean);
    const firmen = new Set();
    for (const z of zeilen)
      for (const k of namen.get(z) || []) {
        if (regeln[k].art === "Firma") firmen.add(k);
      }
    let ziel = null;
    const erste = zeilen.find(
      (z) =>
        ![
          "firma",
          "an",
          "an die firma",
          "herr",
          "herrn",
          "frau",
          "familie",
        ].includes(z),
    );
    if (
      firmen.size === 1 &&
      namen.get(erste)?.length === 1 &&
      firmen.has(namen.get(erste)[0])
    )
      ziel = namen.get(erste)[0];
    else if (
      !firmen.size &&
      v?.art === "Privatkunde" &&
      namen.get(norm(v.name))?.length === 1 &&
      zeilen.find((z) => !["herr", "herrn", "frau", "familie"].includes(z)) ===
        norm(v.name)
    )
      ziel = heute;
    else if (!zeilen.length && konto(v) && !offen(v)) ziel = heute;
    // Namensgleiche Unternehmen nur durch vollständige, exakt passende Adresse trennen.
    const passt = (k) =>
      adresse(k) &&
      zeilen.some((z) => kompakt(z) === kompakt(k.ADDRESS)) &&
      zeilen.some((z) => kompakt(z) === kompakt(k.ZIP + k.CITY));
    if (
      !ziel &&
      firmen.size > 1 &&
      [...firmen].every((id) => norm(regeln[id].name) === erste)
    ) {
      const eindeutig = [...firmen].filter((id) => passt(kontakte.get(id)));
      if (eindeutig.length === 1) ziel = eindeutig[0];
    }
    if (!ziel && !firmen.size && heute && v?.art === "Person") {
      const p = kontakte.get(o.FK_TBL_CONTACT),
        firma = kontakte.get(+heute);
      const name = kompakt(
        [p?.FIRSTNAME, p?.LASTNAME].filter(Boolean).join(" "),
      );
      const kopf = zeilen.filter(
        (z) => !["herr", "herrn", "frau", "familie"].includes(z),
      );
      if (
        name &&
        p?.LASTNAME &&
        p.FK_TBL_CONTACT_MASTER === +heute &&
        adressen.get(adresse(firma)) === 1 &&
        passt(firma) &&
        kopf.length === 3 &&
        kompakt(kopf[0].replace(/^(herrn?|frau|familie)\s+/i, "")) === name &&
        kompakt(kopf[1]) === kompakt(firma.ADDRESS) &&
        kompakt(kopf[2]) === kompakt(firma.ZIP + firma.CITY)
      )
        ziel = heute;
    }
    if (!ziel && !firmen.size && heute && zeilen.length) {
      const k = kontakte.get(+heute),
        name = kompakt(regeln[heute]?.name),
        anschrift = kompakt(zeilen.join(" "));
      const kopf = kompakt(
        zeilen
          .slice(0, 2)
          .join(" ")
          .replace(/^(herrn?|frau|firma|familie)\s+/i, ""),
      );
      if (
        name &&
        namen.get(norm(regeln[heute].name))?.length === 1 &&
        k?.ADDRESS &&
        k.ZIP &&
        anschrift.includes(kompakt(k.ADDRESS)) &&
        anschrift.includes(kompakt(k.ZIP)) &&
        (kopf === name ||
          kompakt(zeilen[0].replace(/^(herrn?|frau|firma|familie)\s+/i, "")) ===
            name)
      )
        ziel = heute;
    }
    if (ziel && +ziel !== +heute) {
      const k = kontakte.get(+ziel),
        a = kompakt(zeilen.join(" "));
      if (
        (k?.ZIP && !a.includes(kompakt(k.ZIP))) ||
        (k?.ADDRESS && !a.includes(kompakt(k.ADDRESS)))
      )
        ziel = null;
    }
    if (fest && !man && !v && !kontakte.has(o.FK_TBL_CONTACT)) {
      sammel.push(o.ID);
      ausnahmen[o.ID] = {
        kunde: "archiv",
        grund: "Kein gültiger Kontaktverweis",
      };
      continue;
    }
    if (
      fest &&
      !ziel &&
      !man &&
      heute &&
      v &&
      !offen(v) &&
      !offen(regeln[heute])
    ) {
      ziel = heute;
      standard.push(o.ID);
    }
    if (ziel && !man && v && v.art !== "Auslassen" && !offen(v)) {
      if (+ziel !== +heute) {
        ausnahmen[o.ID] = {
          kunde: ziel,
          grund: "Historischer Empfänger laut BILL_TO",
        };
        gewechselt++;
      }
      continue;
    }
    // Leere Anschriften nie pauschal für verschiedene Zeitpunkte freigeben.
    const key = JSON.stringify([
      o.FK_TBL_CONTACT,
      zeilen.length && o.FK_TBL_CONTACT ? zeilen : o.ID,
    ]);
    if (!gruppen.has(key))
      gruppen.set(key, {
        id: o.ID,
        anschrift: o.BILL_TO || "Keine Anschrift",
        kontakt: o.FK_TBL_CONTACT,
        heute,
        ids: [],
        datum: o.ORDER_DATE,
        nummer: o.USER_ID,
      });
    gruppen.get(key).ids.push(o.ID);
  }
  return {
    gruppen: [...gruppen.values()],
    ausnahmen,
    gewechselt,
    geklaert,
    sammel,
    standard,
  };
}
function ausMap(src, map) {
  const r = {};
  for (const [k, v] of Object.entries(map.kunden))
    r[k] = { art: v.art || "Firma", name: v.name || "" };
  for (const c of src.CONTACT)
    if (r[c.ID] && !r[c.ID].name) r[c.ID].name = c.COMPANY;
  for (const [k, v] of Object.entries(map.kontakte))
    r[k] = { art: v.nurArchiv ? "Auslassen" : "Person", kunde: v.kunde };
  return historie(src, r, map.ausnahmen);
}
module.exports = { historie, ausMap };
