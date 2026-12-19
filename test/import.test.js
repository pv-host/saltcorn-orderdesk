const test = require("node:test"),
  assert = require("node:assert/strict");
const { load, names } = require("../import"),
  { store } = require("../store");
test(
  "Zwei Personen, eine Firma und geschützte Historie",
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
        src = Object.fromEntries(names.map((k) => [k, []]));
      src.CONTACT = [
        { ID: 1, COMPANY: "Muster" },
        {
          ID: 2,
          FIRSTNAME: "Erika",
          TITLE: "Dr.",
          SALUTATION: "Guten Tag Erika,",
          GENDER: "Frau",
        },
        { ID: 3, FIRSTNAME: "Peter" },
      ];
      src.CONTACT_PHONE = [
        { FK_TBL_CONTACT: 2, NUMBER_TYPE: "Mobil", PHONE_NUMER: "0170-000" },
        {
          FK_TBL_CONTACT: 2,
          NUMBER_TYPE: "E-Mail",
          PHONE_NUMER: "erika@example.invalid",
        },
      ];
      src.ORDER = [2, 3].map((n) => ({
        ID: n,
        FK_TBL_CONTACT: n,
        FK_REF_ORDER_TYPE: 9,
        USER_ID: "R-" + n,
        TOTAL_PRICE: 100,
        TOTAL_PRICE_INCL_TAX: 119,
        BILL_TO: "Historisch " + n,
      }));
      src.ORDER_ITEM = [{ ID: 5, FK_TBL_ORDER: 2, PRODUCT_PRICE: 100 }];
      src.ORDER_ITEM_PROPERTY = [{ ID: 1, FK_TBL_ORDER_ITEM: 5, PRICE: 10 }];
      src.PAYMENT = [{ ID: 1, FK_TBL_ORDER: 2, PAID_AMOUNT: 34 }];
      const map = {
        mandant: db.mandant,
        debitorAusKundennummer: true,
        kunden: { 1: { nummer: "901547" } },
        kontakte: {
          2: {
            kunde: 1,
            nummer: "P02",
            position: "Leitung",
            funktion: "Rechnungseingang",
          },
          3: { kunde: 1, nummer: "P03" },
        },
        typen: { 9: { ziel: "Rechnung" } },
        ausnahmen: {},
        nummernfeld: "USER_ID",
        artikelnummernfeld: "ID",
      };
      const result = await load(db, src, map);
      assert.equal(result.kunden, 1);
      assert.equal(result.belege, 2);
      assert.equal(
        (await db.rows("SELECT DISTINCT kunde FROM orderdesk_beleg")).length,
        1,
      );
      assert.equal(
        (await db.rows("SELECT * FROM orderdesk_import_zuordnung")).length,
        2,
      );
      assert.equal(
        (await db.one("SELECT status FROM orderdesk_beleg LIMIT 1")).status,
        "Archiv",
      );
      assert.equal(
        (await db.one("SELECT nummer FROM orderdesk_debitor_firma")).nummer,
        "901547",
      );
      assert.equal(
        (await db.one("SELECT debitor FROM orderdesk_debitor_firma")).debitor,
        "11547",
      );
      const person = await db.one(
        "SELECT * FROM orderdesk_ansprechpartner WHERE personennr='P02'",
      );
      assert.deepEqual(
        [
          person.titel,
          person.anrede,
          person.briefanrede,
          person.mobil,
          person.email,
          person.position,
          person.funktion,
        ],
        [
          "Dr.",
          "Frau",
          "Guten Tag Erika,",
          "0170-000",
          "erika@example.invalid",
          "Leitung",
          "Rechnungseingang",
        ],
      );
      assert.equal(
        (
          await db.one(
            "SELECT anschrift FROM orderdesk_beleg WHERE nummer='R-2'",
          )
        ).anschrift,
        "Historisch 2",
      );
      await assert.rejects(() => load(db, src, map), /leeren Erstbestand/);
    } finally {
      await c.query("ROLLBACK");
      await c.end();
    }
  },
);
