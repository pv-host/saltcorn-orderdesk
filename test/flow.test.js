const test = require("node:test"),
  assert = require("node:assert/strict");
const { calc, plus, today, due, stages } = require("../core");
const { flow, right } = require("../workflow"),
  { store, query } = require("../store");
const p = { intervalle: "3,10,10,14,7" };
test("Dezimalrechnung und Rabatt", () => {
  const t = calc([
    { menge: 2, preis: "100", steuer: 19, rabatt: 10 },
    { menge: 1, preis: "9", steuer: 19 },
    { menge: 1, preis: "10", steuer: 7 },
  ]);
  assert.equal(t.brutto, "235.61");
  assert.throws(() => calc([{ menge: 1, preis: "NaN", steuer: 19 }]));
});
test("Alle Fristen, Sperre und Nachprüfung", () => {
  const b = {
    art: "Rechnung",
    status: "Fest",
    rest: "145.00",
    faellig: "2026-01-05",
    stufe: 0,
  };
  assert.equal(due(b, p, "2026-01-07"), "Frist läuft");
  assert.equal(due(b, p, "2026-01-08"), stages[0]);
  b.naechste = "2026-01-20";
  for (let i = 1; i <= 4; i++) {
    b.stufe = i;
    assert.equal(due(b, p, "2026-01-20"), "Frist läuft");
    assert.equal(due(b, p, "2026-01-21"), stages[i] || "Einzelfall prüfen");
  }
  b.sperre = "Klärung";
  assert.equal(due(b, p), "Gesperrt");
});
test(
  "Integration mit installierter leerer Saltcorn-Testdatenbank",
  { skip: !process.env.ORDERDESK_TEST_URL },
  async () => {
    const c = new (require("pg").Client)(process.env.ORDERDESK_TEST_URL);
    await c.connect();
    await c.query("BEGIN");
    try {
      const db = store(
          c,
          (await c.query("select min(id) as id from orderdesk_firma")).rows[0]
            .id,
        ),
        user = { id: 1, role_id: 1 },
        run = (f) => flow(db, user, f),
        datum = plus(today(), -40);
      assert.equal((await db.rows("select id from orderdesk_beleg")).length, 0);
      assert.equal(await right(db, { id: 999, role_id: 80 }), "");
      await run({
        aktion: "profil",
        ...p,
        name: "Demo GmbH",
        anschrift: "Weg 1",
        steuer: "Test",
        bank: "Test",
        kuerzel: "DEMO",
      });
      const k = (
        await run({
          aktion: "kunde",
          name: "Firma",
          nummer: "00100",
          debitor: "00100",
          anschrift: "Firma\nWeg 2",
          ziel: 14,
        })
      ).split("=")[1];
      const neu = async (art) => {
        const id = +(
          await run({
            aktion: "neu",
            kunde: k,
            art,
            betreff: "Test",
            leistung: "Dezember",
          })
        ).split("=")[1];
        await act(id, "position", {
          sortierung: 1,
          text: "Beratung",
          menge: "2",
          einheit: "h",
          preis: 100,
          steuer: 19,
        });
        return id;
      };
      const act = async (id, aktion, x = {}) =>
        run({ aktion, id, version: (await db.get("beleg", id)).version, ...x });
      const au = await neu("Auftrag");
      await act(au, "fest");
      const re = +(await act(au, "abrechnen")).split("=")[1];
      await assert.rejects(() => act(au, "abrechnen"));
      await act(re, "kopf", {
        datum,
        faellig: plus(datum, 14),
        betreff: "Test",
        leistung: "Juli",
        anschrift: "Test",
      });
      await act(re, "fest");
      await assert.rejects(() => act(re, "fest"));
      await assert.rejects(() => act(re, "position"));
      await act(re, "mahnen");
      await act(re, "zahlung", {
        betrag: "100",
        datum: today(),
        referenz: "U1",
      });
      await assert.rejects(() => act(re, "versandt", { weg: "Brief" }));
      await act(re, "sperren", { sperre: "Widerspruch" });
      await assert.rejects(() => act(re, "mahnen"));
      await act(re, "sperren", { sperre: "" });
      await act(re, "mahnen");
      await act(re, "versandt", { weg: "Brief" });
      await assert.rejects(() => act(re, "mahnen"));
      await act(re, "zahlung", {
        betrag: "138",
        datum: today(),
        referenz: "U2",
      });
      assert.equal(+(await db.one(query + "where b.id=$1", re)).rest, 0);
      await assert.rejects(() => act(re, "storno", { grund: "Test" }));
      const st = await neu("Rechnung");
      await act(st, "fest");
      await act(st, "zahlung", {
        betrag: "25",
        datum: today(),
        referenz: "falsch",
      });
      await act(st, "gegenbuchung", {
        zid: (
          await db.one("SELECT id FROM orderdesk_zahlung WHERE beleg=$1", st)
        ).id,
        grund: "Fehlzuordnung",
      });
      assert.ok((await db.get("beleg", st)).sperre);
      await act(st, "storno", { grund: "Fehler" });
      const au2 = await neu("Auftrag");
      await act(au2, "fest");
      await act(au2, "auftrag_storno", { grund: "Abgesagt" });
      await assert.rejects(() => act(au2, "abrechnen"));
      assert.equal(
        (await db.one("select brutto from orderdesk_beleg where art='Storno'"))
          .brutto,
        "-238.00",
      );
      for (const x of await db.rows("select pdf from orderdesk_beleg_dokument"))
        assert.equal(
          Buffer.from(x.pdf, "base64").subarray(0, 4).toString(),
          "%PDF",
        );
      for (const tab of Object.keys(require("../schema").tabs)) {
        const html = await require("../ui")(
          db,
          "Admin",
          tab,
          { query: {} },
          false,
        );
        assert.ok(
          html.includes("<h2>" + require("../schema").tabs[tab] + "</h2>"),
        );
        assert.ok(!html.includes('<div class="mb-3"><a'));
      }
      for (const id of [au, re, st])
        assert.ok(
          (
            await require("../ui")(
              db,
              "Admin",
              "Rechnungen",
              { query: { b: id } },
              false,
            )
          ).includes("Verlauf"),
        );
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
