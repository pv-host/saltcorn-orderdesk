const test = require("node:test"),
  assert = require("node:assert/strict");
const { store, firms } = require("../store"),
  { today, plus } = require("../core"),
  { flow, right } = require("../workflow");
test(
  "Firmenrollen, befristete Vertretung, Sperre und Entzug",
  { skip: !process.env.ORDERDESK_TEST_URL },
  async () => {
    const c = new (require("pg").Client)(process.env.ORDERDESK_TEST_URL);
    await c.connect();
    await c.query("BEGIN");
    try {
      const admin = { id: 1, role_id: 1 };
      const person = async (email) =>
        (
          await c.query(
            "INSERT INTO users(email,role_id,disabled) VALUES($1,80,false) RETURNING id,role_id",
            [email + "@example.invalid"],
          )
        ).rows[0];
      const a = await person("orderdesk1"),
        b = await person("orderdesk2");
      const neu = async (name) =>
        store(
          c,
          (
            await c.query(
              "INSERT INTO orderdesk_firma(name,kuerzel) VALUES($1,$1) RETURNING id",
              [name],
            )
          ).rows[0].id,
        );
      const x = await neu("FR05A"),
        y = await neu("FR05B");
      const zu = (user, rolle, extra = {}) =>
        flow(x, admin, {
          aktion: "firmenrolle",
          benutzer: user.id,
          rolle,
          ...extra,
        });
      await zu(a, "Stammdaten", { alle: "ja" });
      await zu(a, "Erfassung");
      assert.equal(await right(x, a), "Bearbeitung");
      assert.equal(await right(y, a), "Stammdaten");
      await assert.rejects(
        flow(y, a, { aktion: "neu" }),
        /Schreibberechtigung/,
      );
      await zu(b, "Buchhaltung", { bis: plus(today(), -1) });
      assert.equal(await right(x, b), "");
      await zu(b, "Erfassung", {
        von: today(),
        bis: today(),
        vertreten: a.id,
        alle: "ja",
      });
      assert.equal(await right(x, b), "Erfassung");
      assert.equal(await right(y, b), "");
      await assert.rejects(
        flow(x, b, { aktion: "artikel" }),
        /Schreibberechtigung/,
      );
      await assert.rejects(
        flow(x, b, { aktion: "firmenrolle" }),
        /Administration/,
      );
      await zu(b, "Kein Zugriff");
      assert.equal((await firms(c, b)).length, 0);
      const entfernen = async (rolle) =>
        flow(x, admin, {
          aktion: "entziehen",
          id: (await x.zuordnungen()).find(
            (r) => r.rolle === rolle && r.benutzer === b.id,
          ).id,
        });
      await entfernen("Kein Zugriff");
      assert.equal(await right(x, b), "Erfassung");
      await entfernen("Erfassung");
      assert.equal(await right(x, b), "");
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
