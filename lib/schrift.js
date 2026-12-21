"use strict";
const fs = require("node:fs"),
  path = require("node:path");
function dateien(ordner = path.join(__dirname, "druck")) {
  const fonts = {};
  for (const familie of ["MetaOffice", "MetaOfficeCond"]) {
    for (const schnitt of ["Regular", "Bold"]) {
      const name = familie + "-" + schnitt;
      const datei = ["ttf", "otf"]
        .map((ext) => path.join(ordner, name + "." + ext))
        .find((f) => fs.existsSync(f));
      if (datei) fonts[name] = datei;
    }
  }
  for (const [name, datei] of Object.entries({
    "MetaOffice-Regular": "MetaOffc-Norm.ttf",
    "MetaOfficeCond-Regular": "MetaOffc-CondNormal.ttf",
    "MetaOffice-SC": "MetaScOffc-Norm.ttf",
  })) {
    const pfad = path.join(ordner, datei);
    if (!fonts[name] && fs.existsSync(pfad)) fonts[name] = pfad;
  }
  return Object.keys(fonts).length ? fonts : null;
}
module.exports = { dateien };
