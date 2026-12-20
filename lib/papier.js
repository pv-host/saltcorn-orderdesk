"use strict";
const { PDFDocument, PDFName } = require("./ressourcen").pdf,
  { check } = require("./hilfen");
async function lesen(buf) {
  check(
    buf?.length > 0 && buf.length <= 5 * 1024 * 1024,
    "PDF-Briefpapier: maximal 5 MiB",
  );
  const pdf = await PDFDocument.load(buf, { updateMetadata: false });

  for (const key of ["OpenAction", "AA", "AcroForm"])
    check(
      !pdf.catalog.has(PDFName.of(key)),
      "Bitte statisches PDF ohne Aktionen oder Formulare verwenden",
    );
  const names = pdf.catalog.lookup(PDFName.of("Names"));
  check(
    !names || names.keys().every((k) => k.toString() === "/Dests"),
    "PDF ohne Anhänge oder Skripte verwenden",
  );
  check(
    [1, 2].includes(pdf.getPageCount()),
    "Eine A4-Seite, optional eine zweite für Folgeseiten",
  );
  for (const page of pdf.getPages()) {
    check(
      !page.node.Annots()?.size() && !page.node.has(PDFName.of("AA")),
      "Bitte PDF ohne Links, Kommentare oder Aktionen verwenden",
    );
    const { width, height } = page.getSize();
    check(
      Math.abs(width - 595) < 4 &&
        Math.abs(height - 842) < 4 &&
        page.getRotation().angle === 0,
      "Unrotiertes PDF in A4 hoch erforderlich",
    );
  }
  return pdf;
}
async function hinterlegen(buf, inhalt) {
  const src = await lesen(buf),
    out = await PDFDocument.load(inhalt, { updateMetadata: false });
  const originals = out.getPages(),
    seiten = src.getPages();
  for (let i = 0; i < originals.length; i++) {
    // Einseitiges Briefpapier nur auf Blatt 1. Bei zwei Blättern Seite 2 auf allen Folgeseiten.
    const papier = seiten[i ? 1 : 0];
    if (!papier || !papier.node.Contents()) continue;
    const alt = originals[i],
      { width, height } = alt.getSize();
    const [background, front] = await out
      .embedPages([papier])
      .then(async ([bg]) => [bg, await out.embedPage(alt)]);
    const replacement = out.insertPage(i, [width, height]);
    replacement.drawPage(background, { width, height });
    replacement.drawPage(front, { width, height });
    out.removePage(i + 1);
  }
  return Buffer.from(await out.save());
}
async function dateien() {
  const files = await require("@saltcorn/data/models/file").find({
    folder: "/Briefpapier",
    ext: "pdf",
  });
  return files
    .filter((x) => !x.isDirectory && /\.pdf$/i.test(x.filename))
    .map((file) => ({
      file,
      filename: file.filename,
      id:
        (require("crypto")
          .createHash("sha256")
          .update(file.filename)
          .digest()
          .readUInt32BE(0) %
          2147483646) +
        1,
    }));
}
async function auswahl(f, p) {
  if (!f.briefkopf) return {};
  if (f.briefkopf === "Post") {
    check(
      /^(GC|GEU|IBV|IB|EU)$/i.test(f.kuerzel),
      "Briefbogen benötigt GC, GEU oder IBV als Kürzel",
    );
    return { briefkopf: "Post", papier: null, papierid: null };
  }
  if (f.briefkopf === "GEU") {
    pruefeGEU({ ...f, steuer: f.ustid || f.steuer });
    return { briefkopf: "GEU", papier: null, papierid: null };
  }
  if (f.briefkopf !== "PDF")
    return { briefkopf: "Standard", papier: null, papierid: null };
  if (!f.papierid && p.papier) return { briefkopf: "PDF" };
  check(
    /^[1-9][0-9]*$/.test(String(f.papierid)),
    "PDF in Saltcorn-Dateien hochladen und Datei auswählen",
  );
  const treffer = (await dateien()).filter((z) => z.id === Number(f.papierid));
  const file = treffer.length === 1 && treffer[0].file;
  check(file && /\.pdf$/i.test(file.filename), "PDF-Datei fehlt");
  const buf = Buffer.from(await file.get_contents());
  await lesen(buf);
  return {
    briefkopf: "PDF",
    papier: buf.toString("base64"),
    papierid: Number(f.papierid),
  };
}
function pruefeGEU(p) {
  check(
    /\bGEU\b/i.test(p.name) &&
      /DE265395000(?!\d)/i.test(String(p.ustid || p.steuer).replace(/\s/g, "")),
    "GEU-Briefkopf nur für das zugehörige Ausstellerprofil mit passender USt-ID verwenden.",
  );
}
module.exports = { pruefeGEU, lesen, hinterlegen, auswahl, dateien };
