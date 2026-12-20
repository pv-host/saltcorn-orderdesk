"use strict";
const { check } = require("./hilfen");
function nummer(alt, manuell) {
  const ziel = /^90[0-9]{4}$/.test(alt) ? "1" + alt.slice(2) : null;
  check(
    !ziel || !manuell || manuell === ziel,
    "IT-Hau-Firmennummer " +
      alt +
      " ergibt Debitor " +
      ziel +
      ". Eingabe prüfen.",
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
  "personennr",
];
module.exports = { nummer, personenfelder };
