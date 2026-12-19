const test = require("node:test"),
  assert = require("node:assert/strict");
const { store } = require("../store"),
  { flow, profile } = require("../workflow"),
  { vorschau } = require("../reset");
test(
  "Globaler Reset: alle Firmen, Archiv, Einrichtung, Rechte und veraltete Vorschau",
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
      const create = async (k) =>
        store(
          c,
          (
            await c.query(
              "insert into orderdesk_firma(name,kuerzel,steuer,bank,anschrift,intervalle) values($1,$1,'TEST','TEST','Testweg','3,10,10,14,7') returning id",
              [k],
            )
          ).rows[0].id,
        );
      const a = await create("RESET04"),
        b = await create("OTHER04");
      const firma = async (db) =>
        Number(
          (
            await flow(db, user, {
              aktion: "kunde",
              nummer: "909975",
              name: "Beispiel GmbH",
              anschrift: "Testweg",
              ziel: 14,
            })
          ).split("=")[1],
        );
      const k = await firma(a),
        l = await firma(b);
      const call = (aktion, data = {}) => flow(a, user, { aktion, ...data });
      const neu = async () =>
        Number(
          (
            await call("neu", {
              kunde: k,
              art: "Rechnung",
              betreff: "Test",
              leistung: "April",
            })
          ).split("=")[1],
        );
      const act = async (id, aktion, args = {}) =>
        call(aktion, {
          id,
          version: (await a.get("beleg", id)).version,
          ...args,
        });
      const live = await neu();
      await a.save("kontakt", { kunde: k, name: "Kontakt" });
      await a.save("kreis", { kennung: "RE-2026", wert: 123 });
      const hist = await a.save("beleg", {
        kunde: k,
        art: "Rechnung",
        status: "Archiv",
        alt: "{}",
      });
      await a.grant(user.id, "Buchhaltung", false);
      const reset = require("../reset");
      await b.save(
        "profil",
        { aktiv: "nein", papier: "Briefpapier", testlauf: "ALT" },
        b.mandant,
      );
      await b.save("artikel", { nummer: "EX08", name: "Artikel" });
      await b.save("beleg", { kunde: l, art: "Auftrag", rhythmus: 2 });
      await a.save("dokument", {
        beleg: live.id,
        art: "Mahnung",
        pdf: "YWJj",
        pfad: "beispiel.pdf",
      });
      await a.save("zahlung", { beleg: live.id, betrag: "5" });
      await a.save("position", { beleg: live.id, text: "Position" });
      await a.save("altzuordnung", { kunde: k, nummer: "A" });
      await a.save("firmenrolle", { benutzer: user.id, rolle: "Lesen" });
      await a.save("kreis", { kennung: "AU-2099", wert: 45, startwert: 20 });
      const f = {
        aktion: "testreset",
        sicherung: "ja",
        bestaetigung: reset.code,
        smb: "ja",
        stand: (await vorschau(a)).hash,
      };
      await assert.rejects(flow(a, { ...user, role_id: 80 }, f));
      await assert.rejects(flow(a, user, { ...f, sicherung: "" }));
      await assert.rejects(flow(a, user, { ...f, bestaetigung: "RESET" }));
      await b.save(
        "beleg",
        { betreff: "Geändert" },
        (await b.one("SELECT id FROM orderdesk_beleg WHERE kunde=$1", l)).id,
      );
      await assert.rejects(flow(a, user, f), /geändert/);
      assert.ok(await a.get("beleg", hist.id));
      const einrichtung = async () =>
        (
          await c.query(
            "SELECT id,name,aktiv,papier,intervalle FROM orderdesk_firma ORDER BY id",
          )
        ).rows.concat(
          ...(await Promise.all(
            ["orderdesk_firmenrolle", "orderdesk_berechtigung", "users"].map(
              async (t) =>
                (await c.query("SELECT * FROM " + t + " ORDER BY id")).rows,
            ),
          )),
        );
      const vorher = await einrichtung();
      f.stand = (await vorschau(a)).hash;
      const r = await flow(a, user, f);
      assert.ok(r.reset);
      assert.ok(r.dateien.some((d) => d.pfad === "beispiel.pdf"));
      assert.deepEqual(await einrichtung(), vorher);
      assert.equal((await profile(b)).testlauf, null);
      for (const t of reset.tabellen)
        assert.equal(
          (
            await c.query(
              "SELECT * FROM " +
                t +
                (t === "orderdesk_nummernkreis"
                  ? " WHERE startwert IS NULL OR wert<>startwert"
                  : ""),
            )
          ).rowCount,
          0,
          t,
        );
      assert.equal(
        (
          await a.one(
            "SELECT wert FROM orderdesk_nummernkreis WHERE kennung='AU-2099'",
          )
        ).wert,
        20,
      );
      await assert.rejects(call("kunde", { standort: "" }), /zurückgesetzt/);
      await assert.rejects(flow(a, user, f), /geändert/);
      await flow(a, user, { ...f, stand: (await vorschau(a)).hash });
      assert.deepEqual(await einrichtung(), vorher);
      assert.ok(await firma(a));
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
test("SMB: Abweichung und nicht erreichbare Dateien melden", async () => {
  const { ablage } = require("../reset");
  const r = {
    dateien: ["ok", "anders", "fehler"].map((pfad) => ({ pfad, hash: "abc" })),
    loeschen: true,
  };
  const api = {
    konfiguriert: () => true,
    remove: async (p, h) => {
      if (p === "fehler") throw Error();
      return { geloescht: p === "ok" && h === "abc" };
    },
  };
  assert.deepEqual(await ablage(r, api), ["anders", "fehler"]);
  assert.equal((await ablage({ ...r, loeschen: false }, api)).length, 3);
});
