const PDF = require("pdfkit");
const { eur, stages } = require("./core");
const de = (s) => (s ? s.split("-").reverse().join(".") : "");
module.exports = function pdf(s, m, preview = false) {
  if (!m && ["Angebot", "Auftrag", "Rechnung"].includes(s.b.art)) {
    if (s.p.briefkopf === "GEU") {
      require("./rechnung").pruefeGEU(s.p);
      s = {
        ...s,
        p: {
          ...s.p,
          briefkopf: "PDF",
          papier: require("fs").readFileSync(
            require("path").join(__dirname, "GEU-Briefpapier.pdf"),
            "base64",
          ),
        },
      };
    }
    const render = require("./rechnung").render(s, preview);
    if (s.p.briefkopf === "PDF")
      return render.then((data) =>
        require("./papier").hinterlegen(
          Buffer.from(s.p.papier, "base64"),
          data,
        ),
      );
    return render;
  }
  return new Promise((resolve, reject) => {
    const doc = new PDF({
        size: "A4",
        margin: 50,
        info: {
          Creator: "orderDesk",
          Title:
            (m ? stages[m.stufe - 1] : s.b.art) +
            " " +
            (s.b.nummer || "Entwurf"),
        },
      }),
      chunks = [];
    doc
      .on("data", (x) => chunks.push(x))
      .on("error", reject)
      .on("end", () => resolve(Buffer.concat(chunks)));
    const { b, p, totals } = s;
    const line = (txt, size = 10, bold = false) =>
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(size)
        .text(String(txt || ""), { lineGap: 2 });
    const gap = () => doc.moveDown();
    if (preview) line("VORSCHAU / ENTWURF", 14, true);
    if (b.testlauf) line("TESTBELEG · NICHT ZAHLEN", 14, true);
    line(p.name, 16, true);
    line(p.anschrift);
    gap();
    line(b.anschrift, 11);
    gap();
    line(
      m ? stages[m.stufe - 1] : b.art + " " + (b.nummer || "Entwurf"),
      17,
      true,
    );
    line("Datum: " + de(m ? m.datum : b.datum) + "    Kundennummer: " + b.kn);
    if (b.debitorstand || b.debitor)
      line("Debitorennummer: " + (b.debitorstand || b.debitor));
    if (m) {
      gap();
      line(
        "Rechnung " +
          b.nummer +
          " vom " +
          de(b.datum) +
          " | Fällig am " +
          de(b.faellig),
        11,
        true,
      );
      gap();
      line(
        [
          "Wir möchten Sie freundlich an die noch offene Rechnung erinnern.",
          "Für diese Rechnung ist der folgende Betrag weiterhin offen.",
          "Auch nach unserer ersten Mahnung besteht noch ein offener Betrag.",
          "Wir bitten Sie letztmalig um Ausgleich der offenen Rechnung.",
        ][m.stufe - 1],
      );
      gap();
      line("Rechnungsbetrag: " + eur(b.brutto));
      line(
        "Bereits verbucht: " +
          eur(require("./core").dec(b.brutto).minus(m.rest)),
      );
      line("Offen: " + eur(m.rest), 13, true);
      gap();
      line(
        "Bitte überweisen Sie den offenen Betrag bis zum " +
          de(m.frist) +
          " unter Angabe der Rechnungsnummer. Sollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos.",
      );
    } else {
      if (b.bezug) line("Bezug: " + b.bezug);
      line(b.betreff, 11, true);
      line("Leistung: " + b.leistung);
      gap();
      totals.lines.forEach((x, i) => {
        if (doc.y > 680) doc.addPage();
        line(i + 1 + ". " + x.text, 11, true);
        line(
          x.menge +
            " " +
            x.einheit +
            " × " +
            eurPrice(x.preis) +
            "   |   Rabatt " +
            x.rabatt +
            " %   |   USt " +
            x.steuer +
            " %   |   " +
            eur(x.sum),
        );
        doc.moveDown(0.6);
      });
      if (doc.y > 620) doc.addPage();
      for (const x of totals.nkzeilen || [])
        line(
          "Nebenkosten " +
            totals.nksatz +
            " % auf " +
            eur(x.base) +
            ": " +
            eur(x.amount),
        );
      line("Netto: " + eur(b.netto), 11, true);
      totals.taxes.forEach((t) =>
        line("USt " + t.rate + " % auf " + eur(t.base) + ": " + eur(t.amount)),
      );
      line("Gesamt: " + eur(b.brutto), 14, true);
      if (b.art === "Rechnung")
        line(
          "Zahlbar bis " + de(b.faellig) + " unter Angabe der Rechnungsnummer.",
        );
      gap();
      line(b.hinweis);
    }
    gap();
    line(p.name + " | " + p.steuer, 9);
    line(p.bank, 9);
    doc.end();
  });
};
function eurPrice(x) {
  return String(x).replace(".", ",") + " €";
}
