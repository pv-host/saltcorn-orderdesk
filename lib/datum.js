"use strict";
const { check, date, today } = require("./hilfen");
const zeit = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
function de(s) {
  if (!s || String(s).startsWith("0000-00-00")) return "";
  return String(s).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3.$2.$1");
}
function protokoll(s) {
  if (!s) return "";
  const d = new Date(s);
  return isNaN(d) ? de(s) : zeit.format(d);
}
function lesen(s) {
  const m = de(s)
    .trim()
    .match(/^(\d\d\.\d\d\.\d{4})(?:\s+(?:bis|–|-)\s+(\d\d\.\d\d\.\d{4}))?$/);
  if (!m) return null;
  const iso = (x) => date(x.split(".").reverse().join("-"));
  try {
    const von = iso(m[1]),
      bis = iso(m[2] || m[1]);
    return von <= bis ? { von, bis } : null;
  } catch {
    return null;
  }
}
function ausgabe(von, bis) {
  check(
    date(von) <= date(bis),
    "Leistungsende darf nicht vor dem Beginn liegen.",
  );
  return de(von) + (von === bis ? "" : " bis " + de(bis));
}
function leistung(f) {
  if (f.leistungvon !== undefined || f.leistungbis !== undefined)
    return ausgabe(f.leistungvon, f.leistungbis);
  const x = lesen(f.leistung || today());
  check(x, "Leistungsdatum im Kalender auswählen.");
  return ausgabe(x.von, x.bis);
}
function anzeige(s) {
  const x = lesen(s);
  return x ? ausgabe(x.von, x.bis) : de(s);
}
module.exports = { de, protokoll, lesen, ausgabe, leistung, anzeige };
