"use strict";
const { check } = require("./hilfen");
function nummer(alt, manuell) {
  const ziel = /^90[0-9]{4}$/.test(alt) ? "1" + alt.slice(2) : null;
  check(
    !ziel || !manuell || manuell === ziel,
    "Firmennummer " + alt + " ergibt Debitor " + ziel + ". Eingabe prüfen.",
  );
  return ziel || manuell || null;
}
const personenfelder = [
  "anrede",
  "titel",
  "briefanrede",
  "funktion",
  "position",
  "abteilung",
  "mobil",
];
const sperre = (db) => db.write("SELECT pg_advisory_xact_lock(192477,902)");
const pool =
  "SELECT nummer nr FROM orderdesk_debitor UNION ALL SELECT personennr FROM orderdesk_ansprechpartner UNION ALL SELECT nummer FROM orderdesk_import_zuordnung";
function folgende(max) {
  check(
    max < 909999,
    "Gemeinsamer Nummernkreis 90xxxx ist ausgeschöpft. Keine Nummer vergeben.",
  );
  return String(max + 1);
}
async function naechste(db) {
  await sperre(db);
  const { n } = await db.write(
    "SELECT coalesce(max(nr::int),900000) n FROM (" +
      pool +
      ") p WHERE nr ~ '^90[0-9]{4}$'",
  );
  return folgende(n);
}
// Die IT-Hau-ID identifiziert die Kopien derselben Person im Firmenverbund.
// Bereits vergebene personkeys haben Vorrang bei erneutem Abgleich.
async function abgleichen(db) {
  await sperre(db);
  const { kunden, personen, maxnr } = await db.write(
    "SELECT (SELECT json_agg(nummer) FROM orderdesk_debitor) kunden,(SELECT max(nr::int) FROM (" +
      pool +
      ") p WHERE nr ~ '^90[0-9]{4}$') maxnr,(SELECT json_agg(z ORDER BY z.bisher DESC,z.id) FROM (SELECT a.id,a.personennr nr,a.personkey IS NOT NULL bisher,coalesce(a.personkey,'i:'||k.stamm||':'||(nullif(a.alt,'')::json->>'id'),'p:'||a.id) ident FROM orderdesk_ansprechpartner a JOIN orderdesk_debitor_firma k ON k.id=a.kunde AND k.mandant=a.mandant) z) personen",
  );
  const belegt = new Set(kunden || []),
    ids = new Map(),
    updates = [];
  let max = maxnr || 900000;
  for (const x of personen || []) {
    if (!ids.has(x.ident)) {
      let nr = x.nr;
      if (!/^90\d{4}$/.test(nr) || belegt.has(nr)) {
        nr = folgende(max);
        max = +nr;
      }
      ids.set(x.ident, nr);
      belegt.add(nr);
    }
    const nr = ids.get(x.ident);
    if (!x.bisher || nr !== x.nr)
      updates.push({ id: x.id, nr, ident: x.ident });
  }
  if (updates.length)
    await db.write(
      "UPDATE orderdesk_ansprechpartner a SET altnummer=CASE WHEN a.personennr IS DISTINCT FROM x.nr THEN coalesce(a.altnummer,a.personennr) ELSE a.altnummer END,personennr=x.nr,personkey=x.ident FROM jsonb_to_recordset($1::jsonb) AS x(id int,nr text,ident text) WHERE a.id=x.id",
      JSON.stringify(updates),
    );
}
function mail(value, feld = "E-Mail") {
  const v = String(value ?? "").trim();
  const [lokal, domain] = v.split("@");
  check(
    !v ||
      (v.length <= 254 &&
        lokal.length <= 64 &&
        !lokal.startsWith(".") &&
        !lokal.endsWith(".") &&
        !v.includes("..") &&
        /^[^\s@<>,;:"]+@[^@\s]+$/.test(v) &&
        domain.includes(".") &&
        domain
          .split(".")
          .every((s) =>
            /^[\p{L}0-9](?:[\p{L}0-9-]{0,61}[\p{L}0-9])?$/u.test(s),
          )),
    feld + ": gültige Adresse angeben, z. B. name@firma.de",
  );
  return v;
}
function tel(value, feld = "Telefon") {
  const v = String(value ?? "").trim();
  check(
    !v ||
      (/^\+?[\d(][\d\s()./-]*\d$/.test(v) &&
        /^\d{4,20}$/.test(v.replace(/\D/g, "")) &&
        !/[()]/.test(v.replace(/\(\d+\)/g, ""))),
    feld + ": Nummer mit Vorwahl prüfen, z. B. +49 7121 12345-0",
  );
  return v;
}
function brief(x, art) {
  const nach = x.nachname || x.name || "",
    titel = [x.titel, nach].filter(Boolean).join(" ");
  if (art === "allgemein") return "Sehr geehrte Damen und Herren,";
  if (art === "du") return "Hallo " + (x.vorname || nach) + ",";
  if (art === "tag" || !["Herr", "Herrn", "Frau"].includes(x.anrede))
    return (
      "Guten Tag " + [x.titel, x.vorname, nach].filter(Boolean).join(" ") + ","
    );
  return (
    (x.anrede === "Frau" ? "Sehr geehrte Frau " : "Sehr geehrter Herr ") +
    titel +
    ","
  );
}
async function anrede(db, kunde, kontakt) {
  const p = kontakt
    ? await db.get("kontakt", Number(kontakt))
    : kontakt == null
      ? await db.one(
          "SELECT * FROM orderdesk_ansprechpartner WHERE kunde=$1 AND vorzug='ja' AND aktiv IS DISTINCT FROM 'nein' ORDER BY id LIMIT 1",
          kunde,
        )
      : null;
  check(
    !kontakt || (p?.kunde === kunde && p.aktiv !== "nein"),
    "Ansprechpartner gehört nicht zur Firma",
  );
  return p ? p.briefanrede || brief(p) : "";
}
module.exports = {
  nummer,
  personenfelder,
  sperre,
  naechste,
  abgleichen,
  mail,
  tel,
  brief,
  anrede,
};
