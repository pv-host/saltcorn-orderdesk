const test = require("node:test"),
  assert = require("node:assert/strict");
const { nummer } = require("../debitor"),
  { store } = require("../store"),
  { flow } = require("../workflow"),
  ui = require("../ui");
test("Nur sechsstellige IT-Hau-Firmennummern mit 90 umstellen", () => {
  for (const [a, b] of [
    ["901547", "11547"],
    ["900001", "10001"],
    ["909999", "19999"],
    ["910001", null],
    ["90154", null],
    ["90A547", null],
  ])
    assert.equal(nummer(a), b);
  assert.throws(() => nummer("901547", "11546"), /11547/);
});
test(
  "Firmenakte, Suche, getrennte Kontakte und bestätigte Umstellung",
  { skip: !process.env.ORDERDESK_TEST_URL },
  async () => {
    const c = new (require("pg").Client)(process.env.ORDERDESK_TEST_URL);
    await c.connect();
    await c.query("BEGIN");
    try {
      const user = {
        id: (await c.query("SELECT min(id) id FROM users")).rows[0].id,
        role_id: 1,
      };
      const db = async () =>
        store(
          c,
          (
            await c.query(
              "insert into orderdesk_firma(name) values('Test') returning id",
            )
          ).rows[0].id,
        );
      const a = await db(),
        b = await db();
      const add = async (d) =>
        Number(
          (
            await flow(d, user, {
              aktion: "kunde",
              name: "Beispiel GmbH",
              nummer: "901548",
              anschrift: "Test",
              ziel: "14",
            })
          ).split("=")[1],
        );
      const k = await add(a),
        l = await add(b);
      assert.equal((await b.get("kunde", l)).debitor, "11548");
      assert.equal(
        (await a.get("kunde", k)).stamm,
        (await b.get("kunde", l)).stamm,
      );
      const person = {
        aktion: "kontakt",
        kunde: k,
        name: "Alex Test",
        funktion: "Disposition",
        position: "Leitung",
        abteilung: "Logistik",
        personennr: "P123",
        mobil: "0111",
      };
      await flow(a, user, person);
      await assert.rejects(() => flow(b, user, person), /Debitor fehlt/);
      const view = (d, query) => ui(d, "Admin", "Kunden", { query }, false);
      for (const s of ["Alex", "P123", "11548", "901548", "Disposition"])
        assert.match(await view(a, { s }), /Beispiel GmbH/);
      assert.doesNotMatch(await view(b, { s: "Alex" }), /Beispiel GmbH/);
      assert.doesNotMatch(await view(a, { filter: "ohne" }), /Beispiel GmbH/);
      assert.match(await view(a, { k }), /Logistik/);
      await c.query(
        "update orderdesk_debitor set debitor=nummer where nummer='901548'",
      );
      assert.match(await view(a, { filter: "offen" }), /Beispiel GmbH/);
      await flow(a, user, { aktion: "umstellen", id: k, zielnr: "11548" });
      assert.equal((await b.get("kunde", l)).debitor, "11548");
      assert.doesNotMatch(await view(a, { filter: "offen" }), /Beispiel GmbH/);
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
