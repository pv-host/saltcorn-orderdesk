"use strict";
const PDF = require("pdfkit"),
  { check, Decimal } = require("./core");
const de = (s) => (s ? s.split("-").reverse().join(".") : "offen");
function pruefeGEU(p) {
  check(
    /\bGEU\b/i.test(p.name) &&
      /DE265395000(?!\d)/i.test(String(p.ustid || p.steuer).replace(/\s/g, "")),
    "GEU-Briefkopf nur für das zugehörige Ausstellerprofil mit passender USt-ID verwenden.",
  );
}
function dez(v, n = 2) {
  const [a, b] = new Decimal(v).toFixed(n).split(".");
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (b ? "," + b : "");
}
const kurz = (v) => new Decimal(v || 0).toFixed().replace(".", ",");
function render({ b, p, totals: t }, preview = false) {
  return new Promise((resolve, reject) => {
    const d = new PDF({
        size: "A4",
        margin: 0,
        bufferPages: true,
        info: {
          Title: b.art + " " + (b.nummer || "Entwurf"),
          Author: preview ? "Perplexity Computer" : p.name || "orderDesk",
          Creator: "orderDesk",
        },
      }),
      chunks = [];
    d.on("data", (x) => chunks.push(x))
      .on("error", reject)
      .on("end", () => resolve(Buffer.concat(chunks)));
    const L = 72,
      R = 541,
      W = R - L,
      ink = "#172f3b",
      teal = "#006b62",
      muted = "#445f68",
      rule = "#cedcde",
      bg = "#edf4f4";
    const font = (size, bold) =>
      d.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size);
    const box = (x, y, w, h, fill) => d.rect(x, y, w, h).fill(fill);
    const line = (y) => box(L, y, W, 0.65, rule);
    function print(
      value,
      x,
      y,
      w,
      size = 10,
      bold = false,
      color = ink,
      align = "left",
    ) {
      const s = String(value ?? "");
      if (!s) return;
      if (align === "right")
        while (font(size, bold).widthOfString(s) > w && size > 7) size -= 0.25;
      check(
        font(size, bold).widthOfString(s) <= w + 0.4,
        "Druckfeld zu lang: " + s.slice(0, 35),
      );
      d.fillColor(color).text(
        s,
        x + (align === "right" ? w - d.widthOfString(s) : 0),
        y,
        { lineBreak: false },
      );
    }
    function wrap(value, w, size, bold = false) {
      font(size, bold);
      const out = [];
      for (let s of String(value || "")
        .replace(/\r/g, "")
        .replace(/\t/g, " ")
        .split("\n")) {
        while (d.widthOfString(s) > w) {
          let n = 1;
          while (n < s.length && d.widthOfString(s.slice(0, n + 1)) <= w) n++;
          const space = s.lastIndexOf(" ", n);
          if (space > n * 0.45) n = space;
          out.push(s.slice(0, n));
          s = s.slice(n).trimStart();
        }
        out.push(s);
      }
      return out;
    }
    const number = b.nummer || "Entwurf",
      draft = preview ? "ENTWURF" : b.testlauf ? "TESTBELEG" : "";
    if (p.briefkopf !== "PDF") {
      const head = wrap(p.name, W, 14, true);
      check(head.length <= 2, "Ausstellername kürzen");
      head.forEach((s, i) => print(s, L, 46 + i * 16, W, 14, true, teal));
      line(85);
      const adr = wrap(
        [p.anschrift, p.steuer, p.ustid !== p.steuer ? p.ustid : null, p.email]
          .filter(Boolean)
          .join("\n"),
        172,
        8.5,
      );
      check(adr.length <= 13, "Ausstellerangaben für den Briefkopf kürzen");
      adr.forEach((s, i) =>
        print(s, 369, 99 + i * 10.8, 172, 8.5, false, ink, "right"),
      );
      const sender = wrap(p.name, 278, 8, true);
      check(sender.length <= 2, "Absender zu lang");
      sender.forEach((s, i) => print(s, L, 123 + i * 10, 278, 8, true, muted));
      box(L, 147, 278, 0.55, rule);
    }
    const address = wrap(b.anschrift, 278, 10.5);
    check(
      address.length <= 7,
      "Empfängeranschrift auf sieben Zeilen begrenzen",
    );
    address.forEach((x, i) => print(x, L, 156 + i * 13, 278, 10.5));
    let y = 261;
    function next() {
      d.addPage();
      print(b.art + " " + number, L, 55, 310, 14, true);
      print(de(b.datum), 400, 58, 141, 10, false, muted, "right");
      line(78);
      y = 93;
    }
    const fits = (h) => {
      if (y + h > 768) next();
    };
    function para(text, size = 10, strong = false, after = 6, color = ink) {
      if (!text) return;
      const lines = wrap(text, W, size, strong);
      fits(Math.min(lines.length, 2) * (size + 3));
      for (const s of lines) {
        fits(size + 3);
        print(s, L, y, W, size, strong, color);
        y += size + 3;
      }
      y += after;
    }
    print(b.art + " " + number, L, y, 346, 18, true, ink);
    print(de(b.datum), 420, y + 4, 121, 11, true, ink, "right");
    y += 27;
    box(L, y, W, 1.6, teal);
    y += 10;
    const meta = [
      ["Debitor", b.debitorstand || b.debitor || "Offen"],
      [b.art === "Auftrag" ? "Angebot" : "Auftrag", b.bezug],
      ["Projekt / Zeichen", b.projekt],
      ["Bearbeitet von", b.bearbeiter],
    ].filter((x) => x[1]);
    const col = W / meta.length;
    const data = meta.map(([, v]) => wrap(v, col - 8, 9.5, true));
    const height = Math.max(...data.map((x) => x.length));
    check(height <= 5, "Referenzen für den Rechnungskopf kürzen");
    meta.forEach(([k], i) => {
      print(k, L + i * col, y, col - 5, 8, false, muted);
      data[i].forEach((s, j) =>
        print(s, L + i * col, y + 12 + j * 11, col - 5, 9.5, true),
      );
    });
    y += 18 + height * 11;
    line(y);
    y += 12;
    para(b.betreff, 11, true, 3);
    if (b.art === "Rechnung")
      para(
        "Leistungszeitraum: " + (b.leistung || "offen"),
        9,
        false,
        10,
        muted,
      );
    para(b.anrede, 10, false, 3);
    para(b.einleitung, 10, false, 9);
    const cols = [
      [77, 23],
      [103, 182],
      [289, 66],
      [360, 82],
      [447, 89],
    ];
    function header() {
      box(L, y, W, 21, bg);
      ["Pos.", "Leistung", "Menge", "Einzelpreis", "Netto"].forEach((s, i) =>
        print(
          s,
          cols[i][0],
          y + 6,
          cols[i][1],
          8.5,
          true,
          ink,
          i > 1 ? "right" : "left",
        ),
      );
      y += 21;
    }
    const bank = wrap(p.bank, W, 9);
    const reserve =
      91 +
      17 * (t.taxes.length + (t.nkzeilen?.length || 0)) +
      Math.min(bank.length, 4) * 12;
    for (const [i, row] of t.lines.entries()) {
      let desc = wrap(row.text + (row.nk === "ja" ? "  [NK]" : ""), 181, 9.3);
      const ext = [
        +row.rabatt ? "Rabatt " + kurz(row.rabatt) + " %" : "",
        t.taxes.length > 1 ? "USt " + kurz(row.steuer) + " %" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      if (ext) desc.push(ext);
      const qty = wrap(kurz(row.menge) + " " + (row.einheit || ""), 65, 9);
      let len = Math.max(desc.length, qty.length);
      const extra = i === t.lines.length - 1 ? reserve : 0;
      if (
        y +
          Math.min(650, Math.min(len, 46) * 12 + 12 + extra) +
          (i === 0 ? 21 : 0) >
        768
      ) {
        next();
        header();
      } else if (!i) header();
      for (let j = 0; j < len; j++) {
        if (y + 24 > 768) {
          next();
          header();
        }
        if (j === 0) {
          const pos = row.pos || String(i + 1);
          print(
            pos,
            77,
            y + 6,
            23,
            Math.min(8.4, 23 / font(1, false).widthOfString(pos)),
            false,
            muted,
          );
          print(
            dez(row.preis, Math.max(2, new Decimal(row.preis).dp())) + " €",
            360,
            y + 6,
            82,
            9,
            false,
            ink,
            "right",
          );
          print(dez(row.sum) + " €", 447, y + 6, 89, 9.3, true, ink, "right");
        }
        print(
          desc[j],
          103,
          y + 6,
          182,
          9.3,
          false,
          ext && j === desc.length - 1 ? muted : ink,
        );
        print(qty[j], 289, y + 6, 66, 9, false, ink, "right");
        y += 12;
      }
      y += 10;
      line(y);
    }
    fits(reserve);
    y += 9;
    function total(label, v, big = false) {
      fits(big ? 29 : 17);
      if (big) box(L, y, W, 26, "#e3f2ef");
      print(
        label,
        big ? L + 7 : 213,
        y + (big ? 7 : 2),
        big ? 270 : 218,
        big ? 11 : 9.4,
        big,
        big ? teal : ink,
      );
      print(
        dez(v) + " €",
        big ? 355 : 436,
        y + (big ? 6 : 2),
        big ? 181 : 100,
        big ? 13 : 9.5,
        true,
        big ? teal : ink,
        "right",
      );
      y += big ? 30 : 17;
    }
    if (t.nkzeilen?.length) {
      total("Summe Positionen", t.positionen);
      for (const z of t.nkzeilen)
        total(
          "NK " +
            kurz(t.nksatz) +
            " % auf " +
            dez(z.base) +
            " € (" +
            kurz(z.rate) +
            " % USt)",
          z.amount,
        );
    }
    total("Nettobetrag", t.netto);
    for (const tax of t.taxes)
      total(kurz(tax.rate) + " % USt auf " + dez(tax.base) + " €", tax.amount);
    total(
      b.art === "Rechnung" ? "Rechnungsbetrag" : b.art + " gesamt inkl. USt",
      t.brutto,
      true,
    );
    y += 8;
    if (b.art === "Rechnung") {
      para(
        b.testlauf
          ? "Testbeleg · Nicht überweisen"
          : "Zahlbar bis " + de(b.faellig) + "  |  Verwendungszweck: " + number,
        10,
        true,
        4,
      );
      para(p.bank, 9, false, 7);
    }
    para(b.hinweis, 9, false, 5);
    const count = d.bufferedPageRange().count;
    for (let i = 0; i < count; i++) {
      d.switchToPage(i);
      if (draft)
        print(
          draft + (b.testlauf && preview ? " · TEST" : ""),
          L,
          22,
          W,
          9,
          true,
          teal,
          "right",
        );
      if (p.briefkopf === "PDF") {
        print(
          number + "   |   Seite " + (i + 1) + " / " + count,
          385,
          33,
          156,
          8,
          false,
          muted,
          "right",
        );
        continue;
      }
      line(785);
      const footer = wrap(p.name, 310, 8);
      footer
        .slice(0, 2)
        .forEach((x, j) => print(x, L, 794 + j * 10, 310, 8, false, muted));
      print(
        number + "   |   Seite " + (i + 1) + " / " + count,
        385,
        794,
        156,
        8,
        false,
        muted,
        "right",
      );
    }
    d.end();
  });
}
module.exports = { render, pruefeGEU };
