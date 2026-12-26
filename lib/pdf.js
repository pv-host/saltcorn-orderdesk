"use strict";
const { check, Decimal, stages, eur } = require("./hilfen");
const { PDFDocument, StandardFonts, PageSizes, rgb } =
  require("./ressourcen").pdf;
const { hinterlegen, pruefeGEU } = require("./papier");
const de = (s) => require("./datum").de(s) || "offen";
const farbe = (hex) =>
  rgb(
    ...hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16) / 255),
  );
function dez(v, n = 2) {
  const [a, b] = new Decimal(v).toFixed(n).split(".");
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (b ? "," + b : "");
}
const kurz = (v) => new Decimal(v || 0).toFixed().replace(".", ",");

module.exports = async function pdf(
  { b, p, totals: t, archiv, admin = false, zahlungen = [], xml },
  m,
  preview = false,
) {
  const d = await PDFDocument.create();
  const texte = m ? m.texte || {} : require("./vorgaben").lesen(p, b.art);
  if (t)
    t = {
      ...t,
      lines: t.lines
        .filter((x) => x.typ !== "Text" || x.druck !== "nein")
        .map((x) =>
          x.langtext && b.art === "Angebot"
            ? { ...x, text: x.text + "\n" + x.langtext }
            : x,
        ),
    };
  const titel = m ? stages[m.stufe - 1] : b.art + " " + (b.nummer || "Entwurf");
  const datum = de(m ? m.datum : b.datum);
  d.setTitle((archiv ? "Import-Dokument · " : "") + titel);
  d.setAuthor(p.name || "orderDesk");
  d.setCreator("orderDesk");
  const post = !archiv && p.briefkopf === "Post";
  const asset = (n) =>
    require("fs").readFileSync(require("path").join(__dirname, "druck", n));
  const eigene = require("./schrift").dateien();
  if (post || xml || eigene) d.registerFontkit(require("./vendor/fontkit"));
  const font = async (name, standard) => {
    if (!eigene?.[name]) return d.embedFont(standard);
    try {
      return await d.embedFont(require("node:fs").readFileSync(eigene[name]), {
        subset: true,
        customName:
          Array.from({ length: 6 }, () =>
            String.fromCharCode(65 + Math.floor(Math.random() * 26)),
          ).join("") +
          "+" +
          require("node:path").parse(eigene[name]).name,
        features: { liga: false, clig: false },
      });
    } catch {
      throw Error("Schriftdatei prüfen: " + name);
    }
  };
  const normal = await font(
      "MetaOffice-Regular",
      post || xml ? asset("Regular.ttf") : StandardFonts.Helvetica,
    ),
    fett =
      eigene?.["MetaOffice-Regular"] && !eigene["MetaOffice-Bold"]
        ? normal
        : await font(
            "MetaOffice-Bold",
            post || xml ? asset("Bold.ttf") : StandardFonts.HelveticaBold,
          ),
    titelSchrift = eigene?.["MetaOffice-SC"]
      ? await font("MetaOffice-SC")
      : fett,
    eng = eigene?.["MetaOfficeCond-Regular"]
      ? await font("MetaOfficeCond-Regular")
      : normal,
    engFett = eigene?.["MetaOfficeCond-Bold"]
      ? await font("MetaOfficeCond-Bold")
      : eigene?.["MetaOfficeCond-Regular"]
        ? eng
        : fett;
  let tabelle = false;
  const schrift = (bold) =>
    bold === "titel"
      ? titelSchrift
      : tabelle
        ? bold
          ? engFett
          : eng
        : bold
          ? fett
          : normal;
  let page = d.addPage(PageSizes.A4);
  let postbild;
  if (post) {
    check(
      /^(IBV|IB|GEU|EU|GC)$/i.test(p.kuerzel),
      "Briefbogen nicht zugeordnet",
    );
    page.drawImage(
      (postbild = await d.embedPng(
        asset(/^GC$/i.test(p.kuerzel) ? "gc.png" : "geu.png"),
      )),
      { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() },
    );
  }
  const H = page.getHeight();
  let papier;
  if (p.briefkopf === "GEU") {
    pruefeGEU(p);
    papier = require("./ressourcen").geu();
  } else if (p.briefkopf === "PDF" && p.papier)
    papier = Buffer.from(p.papier, "base64");
  const L = 72,
    R = 541,
    W = R - L,
    ink = "#202122",
    teal = "#009036",
    muted = "#57585A",
    rule = "#cedcde",
    bg = "#e1efe1";

  const breite = (text, size, bold = false) =>
    schrift(bold).widthOfTextAtSize(text, size);
  const box = (x, y, width, height, fill) =>
    page.drawRectangle({
      x,
      y: H - y - height,
      width,
      height,
      color: farbe(fill),
    });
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
    if (align === "right" || s === titel)
      while (breite(s, size, bold) > w && size > 7) size -= 0.25;
    const width = breite(s, size, bold);
    check(width <= w + 0.4, "Druckfeld zu lang: " + s.slice(0, 35));
    page.drawText(s, {
      font: schrift(bold),
      size,
      color: farbe(color),
      x: align === "right" ? x + w - width : x,
      y: H - y - size * 0.72,
    });
  }
  function wrap(value, w, size, bold = false) {
    const width = (s) => breite(s, size, bold);
    const out = [];
    for (let s of String(value || "")
      .replace(/\r/g, "")
      .replace(/\t/g, " ")
      .split("\n")) {
      while (width(s) > w) {
        let n = 1;
        while (n < s.length && width(s.slice(0, n + 1)) <= w) n++;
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
    draft = archiv
      ? admin
        ? "IMPORT-DOKUMENT  |  FreeFaktura  |  Kein Original"
        : "IMPORT-DOKUMENT  |  Kein Original"
      : preview
        ? "ENTWURF"
        : b.testlauf
          ? "TESTBELEG"
          : "";
  if (post) {
    const data = [
      p.name,
      p.strasse,
      p.plz + " " + p.ort,
      p.email,
      p.kontakt,
      p.telefon,
      p.ustid ? "USt-IdNr. " + p.ustid : "St.-Nr. " + p.steuer,
    ].filter(Boolean);
    check(p.strasse && p.plz && p.ort, "Ausstelleranschrift einzeln erfassen");
    const right = data.flatMap((x) => wrap(x, 195, 9, true));
    check(right.length <= 10, "Ausstellerangaben kürzen");
    right.forEach((v, i) =>
      print(
        v,
        346,
        119 + i * 12,
        195,
        i ? 9 : 9.5,
        !i,
        i ? muted : teal,
        "right",
      ),
    );
  }
  if (!papier && !archiv && !post) {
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
  }
  if (!archiv && !papier) {
    const adresse = [
      p.strasse,
      [p.plz, p.ort].filter(Boolean).join(" "),
    ].filter(Boolean);
    const absender = (name) => [name, ...adresse].filter(Boolean).join(" · ");
    let abs = absender(p.name);
    if (breite(abs, 6.5) > 218) {
      let name = String(p.name || "").trim();
      while (name.length && breite(absender(name + "…"), 6.5) > 218)
        name = name.slice(0, -1).trimEnd();
      abs = absender(name.length > 5 ? name + "…" : p.kuerzel || name + "…");
    }
    const size = Math.min(7.2, 218 / breite(abs, 1));
    check(size >= 5, "Straße und Ort der Rücksendeadresse prüfen");
    print(abs, L, 135, 219, size, false, muted);
    box(L, 146, 219, 0.45, rule);
    for (const mm of [105, 210]) box(12, (mm * 72) / 25.4, 12, 0.5, muted);
  }
  const address = archiv
    ? []
    : wrap(
        String(b.anschrift || "").replace(/\nDeutschland\s*$/i, ""),
        218,
        10.5,
      ).filter((x) => x.trim());
  check(address.length <= 6, "Fensteranschrift auf sechs Zeilen begrenzen");
  address.forEach((x, i) => print(x, L, 165 + i * 13, 218, 10.5));
  let y = archiv ? 65 : 273;
  function next() {
    page = d.addPage(PageSizes.A4);
    if (postbild)
      page.drawImage(postbild, {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: H,
      });
    const top = post || papier ? 114 : 55;
    print(titel, L, top, 310, 14, "titel", teal);
    print(datum, 400, top + 3, 141, 10, false, muted, "right");
    line(top + 20);
    y = top + 30;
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

  print(titel, L, y, 346, 18, "titel", teal);
  print(datum, 420, y + 4, 121, 11, true, ink, "right");
  y += 27;
  box(L, y, W, 1.6, teal);
  y += 10;
  let laufnummer = 0;
  if (archiv) {
    const zeichen = new Set(normal.getCharacterSet());
    const sauber = (x) =>
      Array.from(
        String(x ?? "")
          .replace(/\r/g, "")
          .replace(/\t/g, " "),
      )
        .map((c) => (c === "\n" || zeichen.has(c.codePointAt(0)) ? c : "?"))
        .join("");
    para(
      "Mandant: " +
        sauber(p.name) +
        (admin ? "   |   IT-Hau-ID: " + b.quellid : ""),
      9,
      true,
    );
    para(
      "Auszug aus importierten Daten. Keine Neuausstellung oder Zahlungsaufforderung.",
      9,
      false,
      14,
      muted,
    );
    para(sauber(b.anschrift) || "Empfängeranschrift nicht hinterlegt");
    if (b.bezug) para("Vorgänger: " + sauber(b.bezug));
    para(sauber(b.betreff), 11, true, 12);
    const k = require("./kontrolle").kontrolle(b, archiv, zahlungen);
    function kopf() {
      box(L, y, W, 20, teal);
      for (const [txt, x, w] of [
        ["Artikelbeschreibung", 76, 166],
        ["Anzahl", 249, 58],
        ["EP netto", 310, 72],
        ["Netto", 385, 76],
        ["NK-Anteil", 464, 73],
      ])
        print(
          txt,
          x,
          y + 7,
          w,
          8.5,
          true,
          "#ffffff",
          x === 76 ? "left" : "right",
        );
      y += 25;
    }
    fits(50);
    tabelle = true;
    kopf();
    for (const r of k.lines) {
      if (["Überschrift", "Text"].includes(r.typ)) {
        fits(38);
        para(
          sauber([r.pos, r.text].filter(Boolean).join("  ")),
          r.typ === "Überschrift" ? 10 : 9,
          r.typ === "Überschrift",
        );
        continue;
      }
      laufnummer++;
      const text = wrap(
        sauber((r.pos || laufnummer) + ". " + (r.text || "Ohne Bezeichnung")),
        169,
        9,
      );
      const zusatz = [
        !r.wert ? "Nicht summiert" : "",
        r.einheit ? "Einheit: " + sauber(r.einheit) : "",
        +r.rabatt ? "Rabatt " + kurz(r.rabatt) + " %" : "",
        "USt " + kurz(r.steuer) + " %",
      ]
        .filter(Boolean)
        .join("  |  ");
      const sub = wrap(zusatz, 169, 8);
      if (y + Math.min(65, 12 * text.length + 11 * sub.length + 10) > 766) {
        next();
        kopf();
      }
      for (const [val, x, w] of [
        [kurz(r.menge), 249, 58],
        [
          dez(
            r.preis || 0,
            Math.min(6, Math.max(2, new Decimal(r.preis || 0).dp())),
          ),
          310,
          72,
        ],
        [r.wert ? dez(r.netto) : "-", 385, 76],
        [r.nk === "ja" ? dez(r.nkb) : "-", 464, 73],
      ])
        print(val, x, y, w, 9, false, ink, "right");
      for (const s of [...text, ...sub].entries()) {
        if (y + 13 > 765) {
          next();
          kopf();
        }
        const klein = s[0] >= text.length;
        print(s[1], 76, y, 169, klein ? 8 : 9, false, klein ? muted : ink);
        y += klein ? 11 : 12;
      }
      y += 2;
      line(y);
      y += 6;
    }
    tabelle = false;
    const betrag = (titel, value, bold = false) => {
      const rows = wrap(sauber(titel), 333, 9.5, bold);
      fits(13 * rows.length + 6);
      if (bold) box(L, y - 3, W, 13 * rows.length + 3, bg);
      print(eur(value), 413, y, 124, 9.5, bold, bold ? teal : ink, "right");
      for (const t of rows) {
        print(t, 76, y, 333, 9.5, bold);
        y += 13;
      }
      y += 5;
    };
    fits(110);
    para(
      "Beträge in EUR. NK-Anteile sind in der Positionssumme noch nicht enthalten.",
      8,
      false,
      7,
      muted,
    );
    betrag("Netto-Honorarsumme", k.sum, true);
    for (const z of k.teile)
      betrag(
        (z.nk ? "Nebenkosten" : z.name) +
          (z.satz == null
            ? ""
            : " · " + kurz(z.satz) + " % auf " + eur(z.basis)),
        z.betrag,
      );
    if (!k.differenz.eq(0)) {
      betrag("Rechensumme netto", k.gesamt);
      betrag("Prüfen: Differenz zum Originalnetto", k.differenz, true);
    }
    fits(62);
    betrag("Netto laut Beleg", b.netto, true);
    betrag("Umsatzsteuer laut Beleg", b.steuer);
    betrag("Brutto laut Beleg", b.brutto, true);
    if (b.art === "Rechnung" || zahlungen.length) {
      fits(80);
      y += 5;
      para("Zahlungen · " + sauber(b.status || "Import"), 10, true);
      if (!zahlungen.length) para("Keine Zahlung hinterlegt.", 9);
      for (const z of zahlungen)
        betrag(
          z.gutschrift
            ? z.referenz + " · verrechnet am " + de(z.datum)
            : z.datum && z.datum !== "0000-00-00"
              ? "Zahldatum: " + de(z.datum)
              : "Zahldatum nicht hinterlegt",
          z.betrag,
        );
      fits(39);
      betrag(
        zahlungen.some((z) => z.gutschrift)
          ? "Zahlungen und Verrechnungen"
          : "Zahlungen gesamt",
        k.bezahlt,
      );
      betrag(k.rest.lt(0) ? "Saldo / Guthaben" : "Restbetrag", k.rest, true);
    }
  } else if (m) {
    para(texte.vor);
    para(
      "Rechnung " +
        number +
        " vom " +
        de(b.datum) +
        " | Fällig am " +
        de(b.faellig),
      11,
      true,
    );
    para(
      "Kundennummer: " +
        b.kn +
        " | Debitor: " +
        (b.debitorstand || b.debitor || "offen"),
    );
    para(
      [
        "Wir möchten Sie freundlich an die noch offene Rechnung erinnern.",
        "Für diese Rechnung ist der folgende Betrag weiterhin offen.",
        "Auch nach unserer ersten Mahnung besteht noch ein offener Betrag.",
        "Wir bitten Sie letztmalig um Ausgleich der offenen Rechnung.",
      ][m.stufe - 1],
    );
    para("Rechnungsbetrag: " + eur(b.brutto));
    para("Bereits verbucht: " + eur(new Decimal(b.brutto).minus(m.rest)));
    para("Offen: " + eur(m.rest), 13, true);
    para(
      "Bitte überweisen Sie den offenen Betrag bis zum " +
        de(m.frist) +
        " unter Angabe der Rechnungsnummer. Sollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos.",
    );
    para(p.bank, 9);
    para(texte.nach);
  } else {
    const meta = [
      ["Debitor", b.debitorstand || b.debitor || "Offen"],
      [
        ["Storno", "Gutschrift"].includes(b.art)
          ? "Rechnung"
          : b.art === "Auftrag"
            ? "Angebot"
            : "Auftrag",
        b.bezug,
      ],
      ["Projekt / Zeichen", b.projekt],
      ["Facility-Nr.", b.facility],
      ["Bestellnummer", b.bestellnr],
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
    if (b.art === "Rechnung" && b.periode)
      para("Wiederkehrende Turnusabrechnung", 10, true, 3);
    para(b.betreff, 11, true, 3);
    if (["Rechnung", "Storno", "Gutschrift"].includes(b.art))
      para(
        (/^\d{2}\.\d{2}\.\d{4}$/.test(require("./datum").anzeige(b.leistung))
          ? "Leistungsdatum: "
          : "Leistungszeitraum: ") +
          (require("./datum").anzeige(b.leistung) || "offen"),
        9,
        false,
        10,
        muted,
      );
    para(b.anrede, 10, false, 3);
    para(b.textvor ?? texte.vor, 10, false, 6);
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
      ["Pos.", "Leistung", "Menge", "Einzelpreis", "Gesamtpreis"].forEach(
        (s, i) =>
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
      93 +
      17 * t.taxes.length +
      (b.art === "Rechnung" ? 32 + Math.min(bank.length, 4) * 12 : 0);
    tabelle = true;
    const druckzeilen = t.lines;
    for (const [i, row] of druckzeilen.entries()) {
      if (row.typ && !["Optional", "NK"].includes(row.typ)) {
        const title = row.typ === "Überschrift",
          size = title ? 10.5 : 9.3;
        if (y + 60 > 768) {
          next();
          header();
        } else if (!i) header();
        y += 4;
        for (const s of wrap(
          [row.pos, row.text].filter(Boolean).join("  "),
          433,
          size,
          title,
        )) {
          if (y + size + 4 > 768) {
            next();
            header();
          }
          print(s, 103, y, 433, size, title);
          y += size + 3;
        }
        y += 6;
        continue;
      }
      const info = ["Optional", "NK"].includes(row.typ);
      let desc = wrap(row.text, 181, 9.3);
      if (info)
        desc.unshift(
          row.typ === "Optional"
            ? "Bedarfsposition"
            : "Altposition · ohne Berechnung",
        );
      const ext = [
        +row.rabatt ? "Rabatt " + kurz(row.rabatt) + " %" : "",
        "NK: " + (row.nk === "ja" ? "Ja" : "Nein"),
        "USt " + kurz(row.steuer || 0) + " %",
      ]
        .filter(Boolean)
        .join(" · ");
      if (
        b.art === "Rechnung" &&
        b.periode &&
        !row.typ &&
        row.optionwert !== "ja"
      )
        desc.push("Turnusabrechnung");
      if (ext) desc.push(ext);
      const qty = wrap(kurz(row.menge) + " " + (row.einheit || ""), 65, 9);
      let len = Math.max(desc.length, qty.length);
      const extra = i === druckzeilen.length - 1 && len < 5 ? reserve : 0;
      if (y + Math.min(len, 2) * 12 + 12 + extra + (i === 0 ? 21 : 0) > 768) {
        next();
        header();
      } else if (!i) header();
      for (let j = 0; j < len; j++) {
        if (y + 24 > 768 || (j > 0 && len - j === 3 && y + 48 > 768)) {
          next();
          header();
          if (j > 0) {
            print(
              "Fortsetzung · Position " + (row.pos || laufnummer),
              103,
              y + 4,
              315,
              8,
              true,
              teal,
            );
            y += 14;
          }
        }
        if (j === 0) {
          laufnummer++;
          const pos = row.pos || String(laufnummer);
          print(
            pos,
            77,
            y + 6,
            23,
            Math.min(8.4, 23 / breite(pos, 1)),
            false,
            muted,
          );
          print(
            dez(
              b.art === "Gutschrift" ? new Decimal(row.preis).neg() : row.preis,
              Math.max(2, new Decimal(row.preis).dp()),
            ) + " EUR",
            360,
            y + 6,
            82,
            9,
            false,
            ink,
            "right",
          );
          print(
            dez(info ? 0 : (row.sum ?? 0)) + " EUR",
            447,
            y + 6,
            89,
            9.3,
            true,
            ink,
            "right",
          );
        }
        print(
          desc[j],
          103,
          y + 6,
          182,
          9.3,
          false,
          info && !j ? teal : ext && j === desc.length - 1 ? muted : ink,
        );
        print(qty[j], 289, y + 6, 66, 9, false, ink, "right");
        y += 12;
      }
      y += 10;
      line(y);
    }
    tabelle = false;
    fits(reserve);
    y += 9;
    function total(label, v, big = false) {
      fits(big ? 29 : 17);
      if (big) box(L, y, W, 26, "#e1efe1");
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
        dez(v) + " EUR",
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
    total("Netto-Honorarsumme", t.positionen ?? t.netto);
    total(
      "Nebenkosten " + kurz(t.nkinfo === "ja" ? 0 : t.nksatz || 0) + " %",
      t.nkinfo === "ja" ? 0 : t.nk || 0,
    );
    total("Nettobetrag", t.netto);
    for (const tax of t.taxes)
      total(
        kurz(tax.rate) + " % USt auf " + dez(tax.base) + " EUR",
        tax.amount,
      );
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
      para(
        xml ? "IBAN " + p.iban.match(/.{1,4}/g).join(" ") : p.bank,
        9,
        false,
        7,
      );
    }
    para(b.hinweis, 9, false, 5);
    para(b.textnach ?? texte.nach, 10, false, 5);
  }
  const fuss = archiv
    ? []
    : [
        [
          p.kontakt ? "Ansprechpartner: " + p.kontakt : "",
          p.telefon ? "Tel. " + p.telefon : "",
        ]
          .filter(Boolean)
          .join("   |   "),
        [
          p.sitz ? "Sitz: " + p.sitz : "",
          p.gericht,
          p.register,
          p.ustid || p.steuer,
        ]
          .filter(Boolean)
          .join("   |   "),
        p.vertretung,
      ]
        .filter(Boolean)
        .flatMap((x) => wrap(x, W, 8));
  check(
    fuss.length <= 7,
    "Registerangaben und Kontakt auf sieben Fußzeilen kürzen",
  );
  const count = d.getPageCount();
  for (let i = 0; i < count; i++) {
    page = d.getPage(i);
    if (draft)
      print(
        draft + (b.testlauf && preview ? " · TEST" : ""),
        L,
        post || papier ? 96 : 22,
        W,
        9,
        true,
        teal,
        post ? "left" : "right",
      );
    line(775);
    const footer = wrap(
      [
        p.name,
        papier ? p.strasse : "",
        papier ? [p.plz, p.ort].filter(Boolean).join(" ") : "",
      ]
        .filter(Boolean)
        .join(" · "),
      310,
      8,
    );
    check(footer.length + fuss.length <= 6, "Angaben für die Fußzeile kürzen");
    fuss.forEach((s, k) =>
      print(s, L, 781 + (footer.length + k) * 9, W, 8, false, muted),
    );
    footer.forEach((x, j) => print(x, L, 781 + j * 9, 310, 8, false, muted));
    print(
      number + "   |   Seite " + (i + 1) + " / " + count,
      385,
      781,
      156,
      8,
      false,
      muted,
      "right",
    );
  }

  if (xml) await require("./zugferd")(d, xml, asset("sRGB.icc"));
  const bytes = Buffer.from(await d.save());
  return papier ? hinterlegen(papier, bytes) : bytes;
};
