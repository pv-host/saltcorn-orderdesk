const test = require("node:test"),
  assert = require("node:assert/strict");
const { store, firms } = require("../store"),
  { flow, right } = require("../workflow"),
  { at, proposals } = require("../serie"),
  { today, plus } = require("../core");
test("Monatsende wird ohne Drift berechnet", () => {
  const a = { rhythmus: 1, starttag: "2028-01-31", einheit: "Monate" };
  assert.equal(at(a, 1), "2028-02-29");
  assert.equal(at(a, 2), "2028-03-31");
  assert.equal(at({ ...a, rhythmus: 3 }, 1), "2028-04-30");
});
test(
  "Ein Debitor, zwei Mandanten, getrennte Serien und Rechte",
  { skip: !process.env.ORDERDESK_TEST_URL },
  async () => {
    const c = new (require("pg").Client)(process.env.ORDERDESK_TEST_URL);
    await c.connect();
    await c.query("BEGIN");
    try {
      const uid = (await c.query("select min(id) as id from users")).rows[0].id;
      const admin = { id: uid, role_id: 1 },
        worker = { id: uid, role_id: 80 };
      const create = async (name) =>
        store(
          c,
          (
            await c.query(
              "insert into orderdesk_firma(name,kuerzel,intervalle) values($1,$1,'3,10,10,14,7') returning id",
              [name],
            )
          ).rows[0].id,
        );
      const a = await create("TestA"),
        b = await create("TestB");
      await a.grant(uid, "Buchhaltung", true);
      assert.equal(await right(b, worker), "Buchhaltung");
      await b.grant(uid, "Kein Zugriff", false);
      assert.equal(await right(b, worker), "Kein Zugriff");
      assert.ok(!(await firms(c, worker)).some((t) => t.id === b.mandant));
      const add = async (db, nr) =>
        +(
          await flow(db, admin, {
            aktion: "kunde",
            nummer: "IT003",
            debitor: nr,
            name: "Beispiel",
            anschrift: "Weg",
            ziel: 14,
          })
        ).split("=")[1];
      const k = await add(a, "00053"),
        l = await add(b, "");
      assert.equal((await b.get("kunde", l)).debitor, "00053");
      assert.equal(await b.get("kunde", k), undefined);
      await assert.rejects(() => add(b, "andere"), /zentralen/);
      const run = (aktion, id, x = {}) =>
        a
          .get("beleg", id)
          .then((r) =>
            flow(a, admin, { aktion, id, version: r.version, ...x }),
          );
      const id = +(
        await flow(a, admin, {
          aktion: "neu",
          kunde: k,
          art: "Auftrag",
          betreff: "Wartung",
          leistung: "monatlich",
        })
      ).split("=")[1];
      const art = await a.save("artikel", {
        nummer: "S09",
        name: "Service",
        preis: "100",
        steuer: "19",
        einheit: "Monat",
      });
      await run("position", id, {
        artikel: art.id,
        revision: art.version,
        menge: 1,
        sortierung: 1,
        text: "Service",
        einheit: "Monat",
        preis: 100,
        steuer: 19,
      });
      await run("fest", id);
      await a.save("artikel", { preis: "250", aktiv: "nein" }, art.id);
      const tag = plus(today(), -3);
      await run("serie", id, { rhythmus: 1, einheit: "Monate", starttag: tag });
      await run("pause", id);
      await assert.rejects(() => run("vorschlag", id, { periode: tag }));
      await run("fortsetzen", id);
      const draft = async () =>
        +(await run("vorschlag", id, { periode: tag })).split("=")[1];
      const d = await draft();
      const line = await a.one(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
        d,
      );
      assert.deepEqual(
        [line.artikelnummer, line.artikelversion, line.preis],
        ["S09", 1, "100"],
      );
      await assert.rejects(draft);
      await run("verwerfen", d);
      const e = await draft();
      await run("fest", e);
      assert.equal((await a.get("beleg", id)).folge, 1);
      assert.equal(await b.get("beleg", e), undefined);
      assert.equal((await proposals(b)).length, 0);
      assert.equal(
        (await proposals(a))[0].von,
        at(await a.get("beleg", id), 1),
      );
      await assert.rejects(draft);
      await run("storno", e, { grund: "Korrektur" });
      assert.equal((await a.get("beleg", id)).folge, 1);
      assert.equal(
        (await b.rows("SELECT * FROM orderdesk_beleg_dokument")).length,
        0,
      );
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
