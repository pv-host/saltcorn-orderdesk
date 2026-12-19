"use strict";
const { store } = require("./store"),
  { flow } = require("./workflow"),
  { today, plus, check } = require("./core");
async function seed(c) {
  const user = (
    await c.query("select id from users where email='demo@example.invalid'")
  ).rows[0];
  check(
    user &&
      !(await c.query("select id from orderdesk_debitor_firma limit 1"))
        .rowCount,
    "Nur leere Testinstanz mit demo@example.invalid",
  );
  const admin = { id: user.id, role_id: 1 };
  const demos = ["Albwerk Service GmbH", "Neckar Büroservice KG"];
  for (let j = 0; j < 2; j++) {
    const mid = j
      ? (
          await c.query(
            "INSERT INTO orderdesk_firma(intervalle) VALUES ('3,10,10,14,7') RETURNING id",
          )
        ).rows[0].id
      : (
          await c.query(
            "SELECT id FROM orderdesk_firma WHERE name IS NULL ORDER BY id LIMIT 1",
          )
        ).rows[0].id;
    const db = store(c, mid);
    await db.grant(user.id, "Buchhaltung", false);
    const run = (aktion, x) => flow(db, admin, { aktion, ...x });
    const act = async (id, aktion, x = {}) =>
      run(aktion, { id, version: (await db.get("beleg", id)).version, ...x });
    await run("profil", {
      name: demos[j],
      kuerzel: j ? "NECKAR" : "ALB",
      anschrift: "Musterstraße 10 · 72764 Reutlingen · TESTDATEN",
      steuer: "MUSTER · keine echte Rechnung",
      bank: "Testbetrieb · nicht überweisen",
      intervalle: "3,10,10,14,7",
    });
    const customers = [
      "Albquell Technik GmbH",
      "Lindenpark Technik KG",
      "Westhang Holzbau GmbH",
      "Mühlenbach Betrieb KG",
      "Büro am Markt GmbH",
    ];
    const products = [
      "Monatliche Anlagenbetreuung",
      "Wartung Datenserver",
      "Quartalsbericht",
      "Pflege der Dokumentation",
      "Jahresservice",
    ];
    for (let i = 0; i < (j ? 3 : 5); i++) {
      const k = +(
        await run("kunde", {
          nummer: "90" + (1547 + i),
          name: customers[i],
          anschrift:
            customers[i] + "\nTestweg " + (i + 1) + "\n72764 Reutlingen",
          ziel: 14,
        })
      ).split("=")[1];
      if (!i)
        for (const [name, anrede, position, funktion] of [
          ["Lena Muster", "Frau", "Geschäftsführerin", "Vertragsfragen"],
          ["Jan Beispiel", "Herr", "Buchhalter", "Rechnungseingang"],
        ]) {
          await run("kontakt", {
            kunde: k,
            name,
            anrede,
            position,
            funktion,
            briefanrede: "Guten Tag " + anrede + " " + name.split(" ")[1] + ",",
            email: name.split(" ")[0].toLowerCase() + "@example.invalid",
          });
        }
      const price = [450, 180, 725, 240, 1280][i] + j * 50;
      await run("artikel", {
        nummer: "S-" + (301 + i),
        name: products[i],
        einheit: "Pauschale",
        preis: price,
        steuer: 19,
      });
      async function make(art, age) {
        const id = +(
          await run("neu", {
            art,
            kunde: k,
            betreff: products[i],
            leistung: "Servicepauschale",
          })
        ).split("=")[1];
        const datum = plus(today(), -age);
        await act(id, "kopf", {
          datum,
          faellig: plus(datum, 14),
          betreff: products[i],
          leistung: "Servicepauschale",
          anschrift: (await db.get("kunde", k)).anschrift,
          hinweis: "Testdaten · kein Versand",
        });
        await act(id, "position", {
          sortierung: 1,
          menge: 1,
          einheit: "Pauschale",
          text: products[i],
          preis: price,
          steuer: 19,
        });
        await act(id, "fest");
        return id;
      }
      const id = await make("Auftrag", 50);
      await act(id, "serie", {
        starttag: plus(today(), [-7, -3, 0, 5, 10][i]),
        einheit: "Monate",
        rhythmus: [1, 1, 3, 1, 12][i],
      });
      if (i === 4) await act(id, "pause");
      if (i === 0 || i === 1) {
        const r = await make("Rechnung", i ? 22 : 36);
        if (!i)
          await act(r, "zahlung", {
            referenz: "DEMO-01",
            betrag: 100,
            datum: today(),
          });
        if (i) await act(r, "sperren", { sperre: "Rückfrage des Debitors" });
      }
    }
  }
}
if (require.main === module)
  (async () => {
    const pg = new (require("pg").Client)(process.env.ORDERDESK_DEMO_URL);
    check(
      process.env.ORDERDESK_DEMO_URL &&
        new URL(process.env.ORDERDESK_DEMO_URL).pathname === "/orderdesk_demo",
      "Nur Datenbank orderdesk_demo",
    );
    await pg.connect();
    try {
      await pg.query("BEGIN");
      await seed(pg);
      await pg.query("COMMIT");
      console.log("Demo bereit");
    } finally {
      await pg.end();
    }
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = seed;
