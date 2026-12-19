const test = require("node:test"),
  assert = require("node:assert/strict");
const { calc } = require("../core"),
  { flow } = require("../workflow"),
  { store, firms } = require("../store");
test("NK nach Rabatt, getrennte Steuergruppen und Storno", () => {
  const lines = [
    { preis: 11500, menge: 1, nk: "ja", steuer: 19 },
    { preis: 900, menge: 1, steuer: 19 },
  ];
  assert.equal(calc(lines).nkOffen, true);
  assert.equal(calc(lines, 1, 7).nk, "805.00");
  assert.equal(calc(lines, 1, 7).brutto, "15713.95");
  lines.push({ preis: 100, menge: 1, rabatt: 10, nk: "ja", steuer: 7 });
  assert.equal(calc(lines, 1, 7).nk, "811.30");
  assert.equal(calc(lines, -1, 7).brutto, "-15816.99");
});
test("PDF-Briefpapier auf erster und folgenden Seiten", async () => {
  const { PDFDocument } = require("pdf-lib"),
    { lesen, hinterlegen } = require("../papier");
  const make = async (n, w = 595) => {
    const d = await PDFDocument.create();
    for (let i = 0; i < n; i++) d.addPage([w, 842]).drawText("Blatt " + i);
    return d.save();
  };
  await assert.rejects(lesen(await make(1, 842)));
  await assert.rejects(lesen(await make(3)));
  const pdf = await PDFDocument.load(
    await hinterlegen(await make(2), await make(3)),
  );
  assert.equal(pdf.getPageCount(), 3);
  for (const p of pdf.getPages())
    assert.equal(
      p.node.Resources().lookup(require("pdf-lib").PDFName.of("XObject")).keys()
        .length,
      2,
    );
});
test(
  "Angebot, Auftrag, zwei Teilrechnungen, Storno, Mandantenbriefpapier",
  { skip: !process.env.ORDERDESK_TEST_URL },
  async () => {
    const c = new (require("pg").Client)(process.env.ORDERDESK_TEST_URL);
    await c.connect();
    await c.query("BEGIN");
    try {
      const user = { id: 1, role_id: 1 },
        m = (await firms(c, user))[0].id,
        db = store(c, m);
      const run = (aktion, f) => flow(db, user, { aktion, ...f }),
        act = async (id, a, f) =>
          run(a, { id, version: (await db.get("beleg", id)).version, ...f }),
        id = (s) => +s.split("=")[1];
      const adr = {
          name: "Büro GmbH",
          strasse: "Dorfweg 1",
          plz: "01234",
          ort: "Dresden",
          land: "Deutschland",
        },
        profil = {
          ...adr,
          kuerzel: "TEST05",
          steuer: "Test",
          bank: "Test",
          intervalle: "3,10,10,14,7",
        };
      await run("profil", profil);
      await run("firma_neu", { ...profil, kuerzel: "ZWEI05" });
      const papier = require("fs").readFileSync(
        require("path").join(__dirname, "../GEU-Briefpapier.pdf"),
        "base64",
      );
      await db.save("profil", { papier, briefkopf: "PDF" }, m);
      assert.ok(
        !(
          await c.query(
            "select papier from orderdesk_firma where kuerzel='ZWEI05'",
          )
        ).rows[0].papier,
      );
      const kunde = id(
        await run("kunde", { ...adr, nummer: "901547", ziel: 14 }),
      );
      await run("kontakt", { kunde, vorname: "Eva", nachname: "Beispiel" });
      assert.equal(
        (
          await db.one(
            "select name from orderdesk_ansprechpartner where kunde=$1",
            kunde,
          )
        ).name,
        "Eva Beispiel",
      );
      const an = id(
        await run("neu", {
          art: "Angebot",
          kunde,
          betreff: "Test",
          leistung: "ignorieren",
        }),
      );
      const artikel = await db.save("artikel", {
        nummer: "A05",
        name: "Arbeit",
        preis: "100",
        steuer: "19",
        einheit: "h",
        nk: "ja",
      });
      await act(an, "position", {
        artikel: artikel.id,
        revision: artikel.version,
        sortierung: 1,
        text: "Arbeit",
        menge: 5,
        einheit: "h",
        preis: 100,
        steuer: 19,
      });
      const geaendert = {
        id: artikel.id,
        version: 1,
        nummer: "A05-neu",
        name: "Beratung",
        preis: "180",
        steuer: "7",
        einheit: "Tag",
        nk: "nein",
        aktiv: "nein",
      };
      await run("artikel", geaendert);
      await assert.rejects(
        act(an, "position", { artikel: artikel.id, revision: 2 }),
        /inaktiv/,
      );
      await assert.rejects(run("artikel", geaendert), /geändert/);
      await run("artikel", { ...geaendert, version: 2, aktiv: "ja" });
      await run("artikel", { ...geaendert, version: 3, aktiv: "ja" });
      await assert.rejects(
        act(an, "position", { artikel: artikel.id, revision: 1 }),
        /geändert/,
      );
      const staende = await db.rows(
        "SELECT * FROM orderdesk_artikel_historie WHERE artikel=$1 ORDER BY version",
        artikel.id,
      );
      assert.deepEqual(
        staende.map((x) => x.aktiv),
        ["ja", "nein", "ja"],
      );
      assert.equal(staende[1].benutzer, user.id);
      assert.equal(staende[0].preis, "100");
      const ui = require("../ui");
      assert.match(
        await ui(db, "Admin", "Artikel", { query: {} }, false),
        /Vorher/,
      );
      const neu = id(
        await run("neu", { art: "Angebot", kunde, betreff: "Neuer Stand" }),
      );
      await act(neu, "position", {
        artikel: artikel.id,
        revision: 3,
        sortierung: 1,
        text: "Beratung",
        preis: 180,
        einheit: "Tag",
        menge: 1,
        steuer: 7,
      });
      const neuPos = await db.one(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
        neu,
      );
      assert.equal(neuPos.artikelversion, 3);
      assert.equal(neuPos.preis, "180");
      await assert.rejects(act(an, "fest"), /Nebenkosten/);
      await act(an, "nk", { nksatz: 7 });
      await act(an, "fest");
      const au = id(await act(an, "beauftragen"));
      assert.equal((await db.get("beleg", au)).leistung, null);
      await assert.rejects(act(au, "fest"), /Nebenkosten/);
      await act(au, "nk", { nksatz: 7 });
      await act(au, "fest");
      const zeile = (await require("../kette").rest(db, { id: au }))[0];
      assert.equal(zeile.nk, "ja");
      const teil = (n) =>
        act(au, "abrechnen", { leistung: "April", ["menge_" + zeile.id]: n });
      const r1 = id(await teil(2));
      for (const beleg of [an, au, r1]) {
        const x = await db.one(
          "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1",
          beleg,
        );
        assert.deepEqual(
          [
            x.artikelnummer,
            x.artikelversion,
            x.preis,
            x.einheit,
            x.text,
            x.nk,
            x.steuer,
          ],
          ["A05", 1, "100", "h", "Arbeit", "ja", "19"],
        );
      }
      await act(r1, "fest");
      assert.match((await db.get("beleg", r1)).nummer, /^OD-RE-\d{4}-\d{5}$/);
      assert.equal((await db.get("beleg", r1)).netto, "214.00");
      assert.equal((await db.get("beleg", au)).status, "Offen");
      assert.equal(
        (await require("../kette").rest(db, { id: au }))[0].frei.toString(),
        "3",
      );
      const r2 = id(await teil(3));
      await act(r2, "fest");
      assert.equal((await db.get("beleg", au)).status, "Abgerechnet");
      assert.equal(
        JSON.parse((await db.get("beleg", r2)).snapshot).p.papier,
        undefined,
      );
      await act(r1, "storno", { grund: "Test" });
      assert.equal((await db.get("beleg", au)).status, "Offen");
      assert.equal(
        (await require("../kette").rest(db, { id: au }))[0].frei.toString(),
        "2",
      );
      await assert.rejects(teil(3), /Teilmenge/);
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
