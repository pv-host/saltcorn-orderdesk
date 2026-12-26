"use strict";
const { PDFDocument, PDFName } = require("./vendor/pdf-lib.min"),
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
async function seiten(out, src) {
  const bg = [];
  if (src)
    for (const page of src.getPages())
      bg.push(page.node.Contents() ? await out.embedPage(page) : null);
  return () => {
    const bild = bg[out.getPageCount() && bg.length === 2 ? 1 : 0];
    const page = out.addPage([595.28, 841.89]);
    if (bild) page.drawPage(bild, page.getSize());
    return page;
  };
}
function passend(name, code) {
  const marke = /^(gc|geu|ibv|ib|eu)[_. -]/i.exec(name)?.[1];
  const firma = (x) =>
    String(x).toUpperCase().replace(/^IB$/, "IBV").replace(/^EU$/, "GEU");
  return !marke || !code || firma(marke) === firma(code);
}
async function dateien() {
  const files = await require("@saltcorn/data/models/file").find({
    folder: "/orderdesk",
    ext: "pdf",
  });
  return files
    .filter((x) => !x.isDirectory && /\.pdf$/i.test(x.filename))
    .sort((a, b) =>
      a.filename.localeCompare(b.filename, "de", { numeric: true }),
    )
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
async function laden(p) {
  if (!p.briefkopf || p.briefkopf === "Blanko" || p.briefkopf === "Standard")
    return null;
  check(
    p.briefkopf === "PDF" && p.papierid,
    "Druckhintergrund der Firma neu wählen: PDF aus /orderdesk/ oder Blanko.",
  );
  const treffer = (await dateien()).filter((z) => z.id === p.papierid);
  check(
    treffer.length === 1,
    "Druckhintergrund in /orderdesk/ fehlt oder ist nicht eindeutig. PDF prüfen oder Blanko wählen.",
  );
  const { file, filename } = treffer[0];
  check(
    passend(filename, p.kuerzel),
    "Druckhintergrund gehört zu einer anderen Firma",
  );
  try {
    const bytes = Buffer.from(await file.get_contents());
    const pdf = await lesen(bytes);
    return { pdf, bytes };
  } catch (err) {
    throw Error(
      "Druckhintergrund in /orderdesk/ nicht verwendbar: " +
        (err.message || "PDF prüfen"),
    );
  }
}
async function auswahl(f, p) {
  if (f.briefkopf == null && p.briefkopf) return {};
  const w = f.briefkopf ?? "Blanko";
  if (w === "Blanko")
    return { briefkopf: "Blanko", papierid: null, papier: null };
  check(
    /^PDF:[1-9]\d*$/.test(w),
    "Druckhintergrund wählen: PDF aus /orderdesk/ oder Blanko.",
  );
  const daten = {
    briefkopf: "PDF",
    papierid: Number(w.slice(4)),
    papier: null,
  };
  await laden({ ...daten, kuerzel: f.kuerzel || p.kuerzel });
  return daten;
}
module.exports = { passend, lesen, seiten, laden, auswahl, dateien };
