"use strict";
// Einmalige Offline-Migration der früheren lokalen Installation.
const { schema, tabs } = require("./schema"),
  { check } = require("./core");
const quote = (s) => '"' + s.replaceAll('"', '""') + '"';
async function vorgaenger(c, webtest = false) {
  const all = async (sql, ...args) => (await c.query(sql, args)).rows;
  const names = Object.keys(schema).map((x) => "ff_" + x);
  const alt = await all(
    "SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relname=ANY($1)",
    names,
  );
  if (!alt.length && webtest) return;
  check(alt.length >= 13, "Alte Tabellen unvollständig. Keine Umstellung.");
  check(
    !(await all("SELECT name FROM _sc_tables WHERE left(name,10)='orderdesk_'"))
      .length,
    "Zieltabellen vorhanden",
  );
  const scoped = alt.map((x) => x.relname);
  const tables = await all(
    "SELECT name,description FROM _sc_tables WHERE name=ANY($1)",
    scoped,
  );
  check(
    webtest || tables.length === scoped.length,
    "Saltcorn-Metadaten fehlen",
  );
  check(
    tables.every((t) =>
      ["saltcorn-faktura: ", "orderDesk: "].some(
        (s) => t.description === s + t.name.slice(3),
      ),
    ),
    "Fremde oder angepasste Tabellenbeschreibung",
  );
  const orig = await all(
    "SELECT id,source FROM _sc_plugins WHERE name IN ('saltcorn-faktura','orderDesk')",
  );
  check(
    orig.length === 1 && orig[0].source === "local",
    "Genau eine lokale Installation erforderlich",
  );
  const views = await all(
    "SELECT name,viewtemplate FROM _sc_views WHERE name=ANY($1)",
    Object.keys(tabs).map((k) => "FF_" + k),
  );
  check(
    views.length >= 7 &&
      views.every((x) => ["Faktura", "orderDesk"].includes(x.viewtemplate)),
    "Ansichten prüfen",
  );
  for (const old of scoped) {
    const neu = "orderdesk_" + old.slice(3);
    await all("ALTER TABLE " + quote(old) + " RENAME TO " + quote(neu));
    for (const { conname } of await all(
      "SELECT conname FROM pg_constraint WHERE conrelid=$1::regclass AND left(conname,3)='ff_'",
      neu,
    ))
      await all(
        "ALTER TABLE " +
          quote(neu) +
          " RENAME CONSTRAINT " +
          quote(conname) +
          " TO " +
          quote("orderdesk_" + conname.slice(3)),
      );
    for (const { indexname } of await all(
      "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename=$1 AND left(indexname,3)='ff_'",
      neu,
    ))
      await all(
        "ALTER INDEX " +
          quote(indexname) +
          " RENAME TO " +
          quote("orderdesk_" + indexname.slice(3)),
      );
    for (const { relname } of await all(
      "SELECT s.relname FROM pg_class s JOIN pg_depend d ON d.objid=s.oid WHERE d.classid='pg_class'::regclass AND s.relkind='S' AND d.refobjid=$1::regclass AND d.deptype IN ('a','i') AND left(s.relname,3)='ff_'",
      neu,
    ))
      await all(
        "ALTER SEQUENCE " +
          quote(relname) +
          " RENAME TO " +
          quote("orderdesk_" + relname.slice(3)),
      );
    await all(
      "UPDATE _sc_fields SET reftable_name=$2 WHERE reftable_name=$1",
      old,
      neu,
    );
    await all(
      "UPDATE _sc_tables SET name=$2,description=$3 WHERE name=$1",
      old,
      neu,
      "orderDesk: " + old.slice(3),
    );
  }
  const map = new Map(
    views.map((v) => [v.name, "orderDesk_" + v.name.slice(3)]),
  );
  for (const [old, neu] of map)
    await all(
      "UPDATE _sc_views SET name=$2,viewtemplate='orderDesk' WHERE name=$1",
      old,
      neu,
    );
  const menu = (
    await all("SELECT value FROM _sc_config WHERE key='menu_items' FOR UPDATE")
  )[0]?.value;
  function walk(x) {
    if (!x || typeof x !== "object") return;
    if (x.label === "Faktura" && x.subitems?.some((y) => map.has(y.viewname)))
      x.label = "orderDesk";
    if (map.has(x.viewname)) x.viewname = map.get(x.viewname);
    Object.values(x).forEach(walk);
  }
  if (menu) {
    walk(menu);
    await all(
      "UPDATE _sc_config SET value=$1 WHERE key='menu_items'",
      JSON.stringify(menu),
    );
  }
  await all(
    "DELETE FROM _sc_config WHERE key IN ('faktura_version','orderdesk_version')",
  );
  await all(
    "UPDATE _sc_plugins SET name='orderDesk',location=$1,version=$2 WHERE id=$3",
    __dirname,
    require("./package.json").version,
    orig[0].id,
  );
  return {
    tabellen: scoped.length,
    ansichten: views.length,
    belege: (await all("SELECT count(*) FROM orderdesk_beleg"))[0].count,
  };
}
async function umstieg(c, webtest = false) {
  const { tabelle, ansichten } = require("./namen");
  const all = async (sql, ...args) => (await c.query(sql, args)).rows;
  const [status] = await all(
    "SELECT to_regclass('public.ff_beleg') AS alt,to_regclass('public.orderdesk_profil') AS profil,to_regclass('public.orderdesk_firma') AS ziel",
  );
  if (webtest && status.ziel && !status.profil && !status.alt) return;
  check(!status.ziel, "Ziel vorhanden. Keine erneute Migration.");
  if (status.alt) await vorgaenger(c, webtest);
  else check(status.profil, "Kein unterstützter Altbestand");
  const plugins = await all(
    "SELECT id,name,source FROM _sc_plugins WHERE name IN ('orderDesk','saltcorn-orderdesk')",
  );
  check(
    plugins.length === 1 &&
      plugins[0].name === "orderDesk" &&
      plugins[0].source === "local",
    "Lokales orderDesk erwartet",
  );
  const keys = Object.keys(schema);
  const tables = await all(
    "SELECT name,description FROM _sc_tables WHERE name=ANY($1)",
    keys.map((k) => "orderdesk_" + k),
  );
  check(
    tables.length >= 13 &&
      tables.every((x) => x.description === "orderDesk: " + x.name.slice(10)),
    "Fremde oder angepasste Metadaten",
  );
  const views = await all(
    "SELECT name,viewtemplate FROM _sc_views WHERE name=ANY($1)",
    Object.keys(ansichten).map((k) => "orderDesk_" + k),
  );
  check(
    views.length >= 7 && views.every((x) => x.viewtemplate === "orderDesk"),
    "Ansichten prüfen",
  );
  for (const { name: old } of tables) {
    const neu = tabelle(old.slice(10));
    if (old !== neu) {
      await all("ALTER TABLE " + quote(old) + " RENAME TO " + quote(neu));
      for (const { conname } of await all(
        "SELECT conname FROM pg_constraint WHERE conrelid=$1::regclass",
        neu,
      )) {
        if (conname.startsWith(old + "_"))
          await all(
            "ALTER TABLE " +
              quote(neu) +
              " RENAME CONSTRAINT " +
              quote(conname) +
              " TO " +
              quote(neu + conname.slice(old.length)),
          );
      }
      for (const { relname } of await all(
        "SELECT s.relname FROM pg_class s JOIN pg_depend d ON d.objid=s.oid WHERE d.classid='pg_class'::regclass AND s.relkind='S' AND d.refobjid=$1::regclass AND d.deptype IN ('a','i')",
        neu,
      )) {
        if (relname.startsWith(old + "_"))
          await all(
            "ALTER SEQUENCE " +
              quote(relname) +
              " RENAME TO " +
              quote(neu + relname.slice(old.length)),
          );
      }
      await all(
        "UPDATE _sc_fields SET reftable_name=$2 WHERE reftable_name=$1",
        old,
        neu,
      );
    }
    await all(
      "UPDATE _sc_tables SET name=$2,description=$3 WHERE name=$1",
      old,
      neu,
      "saltcorn-orderdesk: " + neu.slice(10),
    );
  }
  const map = new Map(views.map((x) => [x.name, ansichten[x.name.slice(10)]]));
  for (const [old, neu] of map)
    await all(
      "UPDATE _sc_views SET name=$2,viewtemplate='orderdesk_arbeitsbereich' WHERE name=$1",
      old,
      neu,
    );
  const menu = (
    await all("SELECT value FROM _sc_config WHERE key='menu_items' FOR UPDATE")
  )[0]?.value;
  function walk(x) {
    if (!x || typeof x !== "object") return;
    if (map.has(x.viewname)) x.viewname = map.get(x.viewname);
    Object.values(x).forEach(walk);
  }
  if (menu) {
    walk(menu);
    await all(
      "UPDATE _sc_config SET value=$1 WHERE key='menu_items'",
      JSON.stringify(menu),
    );
  }
  await all("DELETE FROM _sc_config WHERE key='orderdesk_version'");
  await all(
    "UPDATE _sc_plugins SET name='saltcorn-orderdesk',location=$1,version=$2 WHERE id=$3",
    __dirname,
    require("./package.json").version,
    plugins[0].id,
  );
  return {
    tabellen: tables.length,
    ansichten: views.length,
    belege: (await all("SELECT count(*) FROM orderdesk_beleg"))[0].count,
  };
}
module.exports = umstieg;
if (require.main === module)
  (async () => {
    check(process.env.ORDERDESK_PG_URL, "ORDERDESK_PG_URL setzen");
    const c = new (require("pg").Client)(process.env.ORDERDESK_PG_URL);
    await c.connect();
    try {
      await c.query(
        "BEGIN; SET LOCAL search_path TO public; SET LOCAL lock_timeout='5s'",
      );
      const result = await umstieg(c);
      const apply = process.argv[2] === "--anwenden";
      await c.query(apply ? "COMMIT" : "ROLLBACK");
      console.log(apply ? "Umgestellt" : "Probelauf zurückgerollt", result);
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      await c.end();
    }
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
