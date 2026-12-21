"use strict";
const { check, dec, calc, Decimal, typ } = require("./hilfen");

// Ausschließlich die Steuersätze der festgeschriebenen Rechnung zulassen.
async function basis(db, b) {
  check(
    b.nummer && b.anschrift?.trim() && b.datum && +b.rest > 0 && +b.brutto > 0,
    "Rechnungsdaten und offenen Betrag prüfen",
  );
  let t = JSON.parse(b.snapshot || "{}").totals;
  if (!t && b.quellid) {
    const rows = await db.rows(
      "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
      b.id,
    );
    const items = rows.filter((x) => !typ(x) && +x.menge !== 0);
    const rates = [
      ...new Set(items.map((x) => dec(x.steuer, 2, 0, 100).toFixed(2))),
    ];
    t =
      rates.length === 1
        ? calc([{ menge: 1, preis: b.netto, steuer: rates[0] }])
        : calc(items, 1, b.nksatz);
  }
  check(
    t?.taxes?.length &&
      new Decimal(t.netto).eq(b.netto) &&
      new Decimal(t.brutto).eq(b.brutto),
    "Steueraufteilung der Rechnung nicht eindeutig",
  );
  const gruppen = t.taxes.map(({ rate, base, amount }) => ({
    rate,
    netto: new Decimal(base),
    steuer: new Decimal(amount),
  }));
  for (const g of await db.rows(
    "SELECT snapshot FROM orderdesk_beleg WHERE quelle=$1 AND art='Gutschrift' AND status='Fest'",
    b.id,
  )) {
    for (const part of JSON.parse(g.snapshot).totals.taxes) {
      const z = gruppen.find((x) => x.rate === part.rate);
      check(z, "Steuerzuordnung prüfen");
      z.netto = z.netto.plus(part.base);
      z.steuer = z.steuer.plus(part.amount);
    }
  }
  return gruppen.filter((g) => g.netto.gt(0));
}

async function berechne(db, b, f, grund) {
  const gruppen = await basis(db, b);
  const lines = [];
  for (const [i, z] of gruppen.entries()) {
    const betrag = dec(f["netto_" + i] || "0");
    if (betrag.isZero()) continue;
    check(
      betrag.lte(z.netto) &&
        betrag.times(z.rate).div(100).toDP(2).lte(z.steuer),
      "Verbleibende Steuerbasis überschritten",
    );
    lines.push({
      sortierung: i + 1,
      text: grund,
      menge: "1",
      einheit: "Stk",
      preis: betrag.toFixed(2),
      rabatt: "0",
      steuer: z.rate,
      nk: "nein",
    });
  }
  check(lines.length, "Gutschriftbetrag eingeben");
  const totals = calc(lines, -1);
  check(
    new Decimal(totals.brutto).neg().lte(b.rest),
    "Gutschrift übersteigt den offenen Rechnungsbetrag",
  );
  return totals;
}
module.exports = { basis, berechne };
