"use strict";
const { check } = require("./hilfen");
const rollen = {
  "MetaOffice-Regular": "Grundschrift",
  "MetaOffice-Bold": "Hervorhebung",
  "MetaOfficeCond-Regular": "Positionen",
  "MetaOfficeCond-Bold": "Positionen hervorgehoben",
  "MetaOffice-SC": "Belegtitel",
};
async function dateien() {
  const files = [];
  for (const folder of ["/orderdesk", "/orderdesk/fonts"]) {
    for (const file of await require("@saltcorn/data/models/file").find({
      folder,
    })) {
      const name = file.filename.split("/").pop();
      if (!file.isDirectory && /^[^/\\\x00-\x1f]+\.(ttf|otf)$/i.test(name))
        files.push({ file, name: folder + "/" + name });
    }
  }
  return files.sort((a, b) => a.name.localeCompare(b.name, "de"));
}
async function laden(p, finden = dateien) {
  const w = JSON.parse(p.schriften || "{}"),
    out = {};
  if (!Object.keys(w).length) return null;
  const files = await finden(),
    cache = new Map();
  for (const [id, label] of Object.entries(rollen)) {
    const name = w[id];
    if (!name) continue;
    if (!cache.has(name)) {
      const matches = files.filter((x) => x.name === name);
      check(
        matches.length === 1,
        "Schriftdatei für " +
          label +
          " fehlt oder ist nicht eindeutig. Dateien → orderdesk/fonts prüfen oder Blankoschrift wählen.",
      );
      try {
        const bytes = Buffer.from(await matches[0].file.get_contents());
        check(bytes.length > 0 && bytes.length <= 5 * 1024 * 1024, "Größe");
        const face = require("./vendor/fontkit").create(bytes);
        check(
          face.glyphForCodePoint(65).id && face.glyphForCodePoint(48).id,
          "Zeichensatz",
        );
        cache.set(name, {
          bytes,
          name:
            face.postscriptName?.replace(/[^A-Za-z0-9_-]/g, "") ||
            "Druckschrift",
        });
      } catch {
        throw Error(
          "Schriftdatei für " +
            label +
            " nicht verwendbar. TTF oder OTF bis 5 MiB auswählen.",
        );
      }
    }
    out[id] = cache.get(name);
  }
  return out;
}
async function auswahl(f) {
  const w = {};
  let gesetzt = false;
  for (const id of Object.keys(rollen)) {
    const val = f["font_" + id];
    if (val == null) continue;
    gesetzt = true;
    if (val !== "Blanko") w[id] = val;
  }
  if (!gesetzt) return {};
  const p = { schriften: JSON.stringify(w) };
  await laden(p);
  return p;
}
module.exports = { rollen, dateien, laden, auswahl };
