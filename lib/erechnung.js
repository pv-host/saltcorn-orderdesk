"use strict";
const { check, Decimal } = require("./hilfen");
const esc = (x) =>
  String(x ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const el = (k, x, a = "") => "<" + k + a + ">" + x + "</" + k + ">";
const r = (k, x, a) => el("ram:" + k, x, a);
const v = (k, x, a) => r(k, esc(x), a);
const dt = (x) =>
  el("udt:DateTimeString", x.replaceAll("-", ""), ' format="102"');
const unit = {
  h: "HUR",
  std: "HUR",
  stunde: "HUR",
  stunden: "HUR",
  min: "MIN",
  tag: "DAY",
  tage: "DAY",
  monat: "MON",
  monate: "MON",
  jahr: "ANN",
  km: "KMT",
  kg: "KGM",
  m: "MTR",
  stk: "C62",
  stück: "C62",
  pauschale: "C62",
  pauschal: "C62",
  psch: "C62",
  leistung: "C62",
  einheit: "C62",
};
function party(p, seller, xr) {
  const land =
    { deutschland: "DE", germany: "DE", österreich: "AT", schweiz: "CH" }[
      String(p.land || "").toLowerCase()
    ] || String(p.land || "DE").toUpperCase();
  check(
    p.name && p.strasse && p.ort && p.plz && /^[A-Z]{2}$/.test(land),
    "E-Rechnung: Name, Straße, PLZ, Ort und Ländercode prüfen",
  );
  check(
    !xr || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email || ""),
    "XRechnung: E-Mail beider Parteien erforderlich",
  );
  if (seller) check(p.ustid || p.steuer, "Steuernummer fehlt");
  if (seller && xr)
    check(
      p.kontakt && p.telefon,
      "XRechnung: Ansprechpartner und Telefon des Ausstellers fehlen",
    );
  return r(
    seller ? "SellerTradeParty" : "BuyerTradeParty",
    v("Name", p.name) +
      (seller && p.kontakt && p.telefon && p.email
        ? r(
            "DefinedTradeContact",
            v("PersonName", p.kontakt) +
              r(
                "TelephoneUniversalCommunication",
                v("CompleteNumber", p.telefon),
              ) +
              r("EmailURIUniversalCommunication", v("URIID", p.email)),
          )
        : "") +
      r(
        "PostalTradeAddress",
        v("PostcodeCode", p.plz) +
          v("LineOne", p.strasse) +
          v("CityName", p.ort) +
          v("CountryID", land),
      ) +
      (p.email
        ? r("URIUniversalCommunication", v("URIID", p.email, ' schemeID="EM"'))
        : "") +
      (p.ustid || seller
        ? r(
            "SpecifiedTaxRegistration",
            v(
              "ID",
              p.ustid || p.steuer,
              p.ustid ? ' schemeID="VA"' : ' schemeID="FC"',
            ),
          )
        : ""),
  );
}
function tax(rate, base, sum) {
  const category = Number(rate) ? "S" : "Z";
  return r(
    "ApplicableTradeTax",
    (sum != null ? v("CalculatedAmount", sum) : "") +
      v("TypeCode", "VAT") +
      (base != null ? v("BasisAmount", base) : "") +
      v("CategoryCode", category) +
      v("RateApplicablePercent", rate),
  );
}
function xml({ p, b, totals: t }, k, xr) {
  const texte = require("./vorgaben").lesen(p, b.art);
  const storno = ["Storno", "Gutschrift"].includes(b.art);
  if (storno) t = require("./hilfen").calc(t.lines, 1, b.nksatz, b.nkinfo);
  check(!xr || k.referenz?.trim(), "Käuferreferenz / Leitweg-ID fehlt");
  check(
    b.anschrift.trim() === k.anschrift?.trim(),
    "Rechnungsanschrift und Debitor müssen übereinstimmen",
  );
  check(/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(p.iban || ""), "IBAN prüfen");
  const digits = (p.iban.slice(4) + p.iban.slice(0, 4)).replace(/[A-Z]/g, (c) =>
    String(c.charCodeAt(0) - 55),
  );
  check(BigInt(digits) % 97n === 1n, "IBAN-Prüfziffer stimmt nicht");
  check(
    !t.taxes.some((z) => !Number(z.rate)),
    "Steuerfreie oder besondere Steuerfälle vor E-Ausgabe gesondert prüfen",
  );
  const gruppen = require("./positionen").gruppen(t.lines);
  const lines = [
    ...gruppen
      .filter(([x]) => !x.typ)
      .map(([x, ...texte]) => ({
        textOriginal: x.text,
        ...x,
        text: x.text,
        notiz: texte
          .filter((y) => y.druck !== "nein")
          .map((y) => [y.pos, y.text].filter(Boolean).join(" "))
          .join("\n"),
      })),
    ...t.nkzeilen
      .filter((x) => t.nkinfo !== "ja" && +x.amount)
      .map((x, i) => ({
        pos: "NK-" + (i + 1),
        text: "Nebenkosten " + t.nksatz + " % auf " + x.base + " EUR",
        menge: 1,
        preis: x.amount,
        steuer: x.rate,
        sum: x.amount,
        einheit: "Stk",
      })),
  ];
  const detail = lines
    .map((z, i) => {
      const u = unit[String(z.einheit).replace(/\./g, "").trim().toLowerCase()];
      check(
        typeof u === "string",
        "Mengeneinheit für E-Rechnung nicht zugeordnet: " + z.einheit,
      );
      const price = new Decimal(z.preis)
        .times(new Decimal(100).minus(z.rabatt || 0))
        .div(100)
        .toFixed();
      return r(
        "IncludedSupplyChainTradeLineItem",
        r(
          "AssociatedDocumentLineDocument",
          v("LineID", z.pos || i + 1) +
            (z.notiz ? r("IncludedNote", v("Content", z.notiz)) : ""),
        ) +
          r(
            "SpecifiedTradeProduct",
            v("Name", (z.textOriginal || z.text).slice(0, 120)) +
              (z.text.length > 120 ||
              (z.textOriginal && z.text !== z.textOriginal)
                ? v("Description", z.text)
                : ""),
          ) +
          r(
            "SpecifiedLineTradeAgreement",
            r("NetPriceProductTradePrice", v("ChargeAmount", price)),
          ) +
          r(
            "SpecifiedLineTradeDelivery",
            v("BilledQuantity", z.menge, ' unitCode="' + u + '"'),
          ) +
          r(
            "SpecifiedLineTradeSettlement",
            tax(z.steuer) +
              r(
                "SpecifiedTradeSettlementLineMonetarySummation",
                v("LineTotalAmount", z.sum),
              ),
          ),
      );
    })
    .join("");
  const context = el(
    "rsm:ExchangedDocumentContext",
    (xr
      ? r(
          "BusinessProcessSpecifiedDocumentContextParameter",
          v("ID", "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0"),
        )
      : "") +
      r(
        "GuidelineSpecifiedDocumentContextParameter",
        v(
          "ID",
          "urn:cen.eu:en16931:2017" +
            (xr ? "#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0" : ""),
        ),
      ),
  );
  const doc = el(
    "rsm:ExchangedDocument",
    v("ID", b.nummer) +
      v("TypeCode", storno ? "381" : "380") +
      r("IssueDateTime", dt(b.datum)) +
      r(
        "IncludedNote",
        v(
          "Content",
          [
            b.betreff,
            "Leistungszeitraum: " + require("./datum").anzeige(b.leistung),
            b.textvor ?? texte.vor,
            b.einleitung,
            ...[
              p.sitz ? "Sitz: " + p.sitz : "",
              p.gericht,
              p.register,
              p.vertretung,
            ].filter(Boolean),
            ...(t.nkinfo === "ja"
              ? t.nkzeilen.map(
                  (z) => "NK · nicht summiert: " + z.amount + " EUR",
                )
              : []),
            ...gruppen
              .filter(([x]) => x.druck !== "nein")
              .flatMap(([x, ...anhang]) =>
                ["Optional", "NK"].includes(x.typ) && x.anzeige != null
                  ? [
                      (x.typ === "Optional" ? "Bedarfsposition" : x.typ) +
                        " · nicht summiert: " +
                        x.text +
                        " · " +
                        x.menge +
                        " " +
                        x.einheit +
                        " × " +
                        x.preis +
                        " EUR · " +
                        x.anzeige +
                        " EUR",
                      ...anhang
                        .filter((t) => t.druck !== "nein")
                        .map((t) => t.text),
                    ]
                  : x.typ && x.typ !== "Optional"
                    ? [(x.pos ? x.pos + " · " : "") + x.typ + ": " + x.text]
                    : [],
              ),
            b.hinweis,
            b.textnach ?? texte.nach,
            b.bezug ? (storno ? "Rechnung: " : "Auftrag: ") + b.bezug : "",
          ]
            .filter(Boolean)
            .join("\n"),
        ),
      ),
  );
  const payment = r(
    "SpecifiedTradeSettlementPaymentMeans",
    v("TypeCode", "58") +
      r("PayeePartyCreditorFinancialAccount", v("IBANID", p.iban)),
  );
  const sum = r(
    "SpecifiedTradeSettlementHeaderMonetarySummation",
    v("LineTotalAmount", t.netto) +
      v("TaxBasisTotalAmount", t.netto) +
      v("TaxTotalAmount", t.steuer, ' currencyID="EUR"') +
      v("GrandTotalAmount", t.brutto) +
      v("DuePayableAmount", t.brutto),
  );
  const daten = (b.leistung || "")
    .match(/\b\d{2}\.\d{2}\.\d{4}\b/g)
    ?.map((x) => require("./hilfen").date(x.split(".").reverse().join("-")));
  const von = b.periode || daten?.[0],
    bis = b.bis || daten?.at(-1);
  check(!von || von <= bis, "Leistungszeitraum prüfen");
  const period =
    von && bis
      ? r(
          "BillingSpecifiedPeriod",
          r("StartDateTime", dt(von)) + r("EndDateTime", dt(bis)),
        )
      : "";
  const trans = el(
    "rsm:SupplyChainTradeTransaction",
    detail +
      r(
        "ApplicableHeaderTradeAgreement",
        (k.referenz ? v("BuyerReference", k.referenz) : "") +
          party(p, true, xr) +
          party(k, false, xr) +
          (b.bestellnr
            ? r(
                "BuyerOrderReferencedDocument",
                v("IssuerAssignedID", b.bestellnr),
              )
            : ""),
      ) +
      r("ApplicableHeaderTradeDelivery", "") +
      r(
        "ApplicableHeaderTradeSettlement",
        v("PaymentReference", b.nummer) +
          v("InvoiceCurrencyCode", "EUR") +
          payment +
          t.taxes.map((x) => tax(x.rate, x.base, x.amount)).join("") +
          period +
          r("SpecifiedTradePaymentTerms", r("DueDateDateTime", dt(b.faellig))) +
          sum +
          (storno
            ? r("InvoiceReferencedDocument", v("IssuerAssignedID", b.bezug))
            : ""),
      ),
  );
  const data =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    el(
      "rsm:CrossIndustryInvoice",
      context + doc + trans,
      ' xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"',
    );
  check(
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(data),
    "Unzulässiges Steuerzeichen in Rechnungsdaten",
  );
  return Buffer.from(data);
}
module.exports = { xml, esc };
