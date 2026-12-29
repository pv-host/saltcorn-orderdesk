"use strict";
// Saltcorn-Tabellen, Felder, Ansichten und Menü ergänzen.
const { schema, tabs, indexes } = require("./struktur");
const { tabelle, ansichten } = require("./namen");
const { plan } = require("./altbestand");
async function pruefeZiele(db, Table) {
  const ziele = Object.keys(schema).map(tabelle);
  const { rows } = await db.query(
    "SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relname = ANY($1::text[])",
    [ziele],
  );
  const physisch = new Set(rows.map((r) => r.relname));
  const konflikt = ziele.filter((name) => {
    const table = Table.findOne({ name });
    if (!!table !== physisch.has(name)) return true;
    return (
      table && table.description !== "saltcorn-orderdesk: " + name.slice(10)
    );
  });
  if (konflikt.length)
    throw Error(
      "Tabellenzuordnung vor der Einrichtung prüfen: " +
        konflikt.join(", ") +
        ". Keine Tabellen gelöscht. Saltcorn-Registrierung und vorhandene Daten prüfen.",
    );
}
const importkopf = `WITH original AS (SELECT id,trim(alt::json->'kopf'->>'MATCHCODE') code,alt::json->'kopf'->>'NETDAYS' tage FROM orderdesk_beleg WHERE quellid IS NOT NULL AND alt IS NOT NULL),
 daten AS (SELECT *,code ~* '^((19|20)[0-9]{2}|[A-Z]{2}[0-9]{2})-[0-9]+$' projektcode,code ~ '^[0-9]{4}-[0-9]{2}$' nummer FROM original)
 UPDATE orderdesk_beleg b SET
 facility=CASE WHEN d.projektcode AND d.nummer AND b.facility='['||left(d.code,4)||']' THEN NULL WHEN d.nummer AND NOT d.projektcode THEN coalesce(nullif(b.facility,''),'['||left(d.code,4)||']') ELSE b.facility END,
 projekt=CASE WHEN d.projektcode THEN coalesce(nullif(b.projekt,''),d.code) ELSE b.projekt END,
 faellig=CASE WHEN b.art='Rechnung' AND b.faellig IS NULL AND d.tage ~ '^[0-9]{1,3}$' AND b.datum ~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' THEN to_char(b.datum::date+d.tage::int,'YYYY-MM-DD') ELSE b.faellig END
 FROM daten d WHERE b.id=d.id AND ((b.faellig IS NULL AND b.art='Rechnung') OR (d.nummer AND CASE WHEN d.projektcode THEN b.facility='['||left(d.code,4)||']' ELSE coalesce(b.facility,'')='' END) OR (d.projektcode AND coalesce(b.projekt,'')=''))`;
async function struktur() {
  const Table = require("@saltcorn/data/models/table"),
    Field = require("@saltcorn/data/models/field"),
    db = require("@saltcorn/data/db"),
    st = require("@saltcorn/data/db/state").getState();
  if (db.isSQLite || db.getTenantSchema() !== "public")
    throw Error("Eigene PostgreSQL-Instanz (public) erforderlich");
  await pruefeZiele(db, Table);
  for (const key of Object.keys(schema)) {
    const name = tabelle(key);
    if (!Table.findOne({ name }))
      await Table.create(name, {
        min_role_read: 1,
        min_role_write: 1,
        description: "saltcorn-orderdesk: " + name.slice(10),
      });
  }
  await st.refresh_tables(true);
  for (const [key, fields] of Object.entries(schema)) {
    const table = Table.findOne({ name: tabelle(key) });
    if (+table.min_role_read !== 1 || +table.min_role_write !== 1)
      throw Error("Tabellenzugriff auf Admin begrenzen: " + table.name);
    for (const token of fields.split(" ")) {
      const [name, t] = token.split(":");
      if (!table.getFields().some((f) => f.name === name))
        await Field.create({
          table,
          name,
          label: name[0].toUpperCase() + name.slice(1),
          type: !t
            ? "String"
            : t === "i"
              ? "Integer"
              : "Key to " + (t === "users" ? t : tabelle(t)),
          required: false,
          attributes: {},
        });
    }
    await st.refresh_tables(true);
  }
  await migrate(db);
  await db.query(importkopf);
  await db.query(
    "UPDATE orderdesk_beleg b SET status=CASE WHEN b.art IN ('Angebot','Altangebot') AND EXISTS(SELECT 1 FROM orderdesk_beleg a WHERE a.mandant=b.mandant AND a.quelle=b.id AND a.art='Auftrag' AND a.status NOT IN ('Verworfen','Entwurf')) THEN 'Beauftragt' ELSE 'Offen' END,art=CASE WHEN art='Altangebot' THEN 'Angebot' ELSE art END WHERE b.status='Archiv' AND b.art IN ('Angebot','Altangebot','Auftrag') AND b.abschlussdatum IS NULL",
  );
  await db.query(
    "UPDATE orderdesk_beleg b SET status='Offen',version=version+1 WHERE b.art='Angebot' AND b.status='Beauftragt' AND EXISTS(SELECT 1 FROM orderdesk_beleg a WHERE a.mandant=b.mandant AND a.kunde=b.kunde AND a.quelle=b.id AND a.art='Auftrag' AND a.status='Storniert') AND NOT EXISTS(SELECT 1 FROM orderdesk_beleg a WHERE a.mandant=b.mandant AND a.quelle=b.id AND a.art='Auftrag' AND a.status NOT IN ('Storniert','Verworfen'))",
  );
  await db.query(
    "UPDATE orderdesk_beleg SET nkinfo='nein',nksatz='0',version=version+1 WHERE status='Entwurf' AND nkinfo='ja' AND periode IS NULL",
  );
  await db.query(require("./stamm").abgleich);
  await require("./stamm").verteilen({
    write: (sql, ...args) => db.query(sql, args),
  });
  await db.query("UPDATE orderdesk_debitor SET aktiv='ja' WHERE aktiv IS NULL");
  await db.query(
    "UPDATE orderdesk_debitor SET aktiv='nein' WHERE NOT EXISTS (SELECT 1 FROM orderdesk_debitor_firma f WHERE f.stamm=orderdesk_debitor.id AND f.aktiv IS DISTINCT FROM 'nein')",
  );
  await db.query(`DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='orderdesk_archiv_sperre' AND conrelid='orderdesk_debitor_firma'::regclass) THEN
    ALTER TABLE orderdesk_debitor_firma ADD CONSTRAINT orderdesk_archiv_sperre CHECK (
      (nummer IS DISTINCT FROM 'ARCHIV-IT-HAU' AND kundenart IS DISTINCT FROM 'Archiv') OR
      (nummer IS NOT DISTINCT FROM 'ARCHIV-IT-HAU' AND kundenart IS NOT DISTINCT FROM 'Archiv'
      AND aktiv IS NOT DISTINCT FROM 'nein' AND NULLIF(trim(sperre),'') IS NOT NULL)
    );
  END IF;
  END $$`);
  await require("./artikel").installieren(db);
  await firmenbezug(db);
  for (const ix of indexes)
    await db.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_m_" +
        (ix.includes("dublettenid") ? "quelle_" : "") +
        ix.split("(")[0] +
        " ON " +
        tabelle(ix.split("(")[0]) +
        ix.slice(ix.indexOf("(")),
    );
  for (const t of ["beleg", "artikel"]) {
    await db.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_import_id_" +
        t +
        " ON " +
        tabelle(t) +
        "(mandant,quellid) WHERE quellid IS NOT NULL",
    );
    await db.query("DROP INDEX IF EXISTS public.orderdesk_m_" + t);
  }
  for (const [k, f] of Object.entries({
    position: "beleg",
    beleg: "kunde",
    kontakt: "kunde",
    journal: "beleg",
    altzuordnung: "nummer",
  }))
    await db.query(
      "CREATE INDEX IF NOT EXISTS orderdesk_s_" +
        k +
        " ON " +
        tabelle(k) +
        "(" +
        f +
        ")",
    );
}
async function ansichtenErgaenzen(st) {
  const View = require("@saltcorn/data/models/view");
  await st.refresh_views(true);
  await st.refresh_config(true);
  const menu = st.getConfigCopy("menu_items", []) || [];
  const bisher = JSON.stringify(menu);
  const titel = "Auftragsverwaltung";
  let m =
    menu.find(
      (x) =>
        x.type === "Header" &&
        x.label === titel &&
        x.subitems?.some((y) => Object.values(ansichten).includes(y.viewname)),
    ) ||
    menu.find(
      (x) =>
        x.type === "Header" &&
        x.label === "orderDesk" &&
        (!x.subitems?.length ||
          x.subitems.some((y) =>
            Object.values(ansichten).includes(y.viewname),
          )),
    );
  if (m) m.label = titel;
  const logged = Math.max(
    ...(await require("@saltcorn/data/models/role").find({}))
      .map((r) => +r.id)
      .filter((id) => id < 100),
  );
  if (!m) {
    m = {
      type: "Header",
      label: titel,
      min_role: logged,
      location: "Standard",
      subitems: [],
    };
    menu.push(m);
  }
  m.subitems = m.subitems || [];
  for (const [key, label] of Object.entries(tabs)) {
    const name = ansichten[key],
      min_role = key === "Einstellungen" ? 1 : logged;
    const vorhanden = View.findOne({ name });
    if (vorhanden && vorhanden.viewtemplate !== "orderdesk_arbeitsbereich")
      throw Error(
        "Namenskonflikt bei Ansicht " +
          name +
          " – vorhandene Ansicht nicht überschrieben",
      );
    if (!vorhanden)
      await View.create({
        name,
        table_id: null,
        viewtemplate: "orderdesk_arbeitsbereich",
        configuration: { bereich: key },
        min_role,
        attributes: { page_title: label },
        description: "orderDesk: " + label,
      });
    const old = m.subitems.find((x) => x.viewname === name);
    if (old?.label === "Kunden" && key === "Kunden") old.label = label;
    if (!old)
      m.subitems.push({ label, type: "View", viewname: name, min_role });
  }
  const op = m.subitems.find((x) => x.viewname === ansichten.Posten);
  if (op) {
    m.subitems.splice(m.subitems.indexOf(op), 1);
    m.subitems.splice(
      m.subitems.findIndex((x) => x.viewname === ansichten.Rechnungen) + 1,
      0,
      op,
    );
  }
  if (JSON.stringify(menu) !== bisher)
    await require("@saltcorn/data/models/config").save_menu_items(menu);
  await st.refresh_views(true);
  for (const name of Object.values(ansichten))
    if (!View.findOne({ name }))
      throw Error("Ansicht fehlt nach Einrichtung: " + name);
}
let laufend;
async function setup(force = true) {
  if (laufend) return laufend;
  laufend = einrichten(force);
  try {
    return await laufend;
  } finally {
    laufend = null;
  }
}
async function einrichten(force) {
  const db = require("@saltcorn/data/db"),
    st = require("@saltcorn/data/db/state").getState();
  if (db.isSQLite || db.getTenantSchema() !== "public")
    throw Error("PostgreSQL-Schema public erforderlich");
  const c = await db.getClient();
  try {
    await c.query("SELECT pg_advisory_lock(192477,901)");
    if (await plan(c)) {
      if (force)
        throw Error("Altbestand zuerst unter /orderdesk/status prüfen.");
      console.warn(
        "orderDesk: Neuinstallation unter /orderdesk/status abschließen.",
      );
      return;
    }
    await st.refresh_config(true);
    await st.refresh_tables(true);
    const Table = require("@saltcorn/data/models/table");
    const version = require("../package.json").version;
    const voll =
      force ||
      st.getConfig("orderdesk_version", null) !== version ||
      Object.entries(schema).some(([k, felder]) => {
        const table = Table.findOne({ name: tabelle(k) });
        return (
          !table ||
          felder
            .split(" ")
            .some(
              (f) => !table.getFields().some((x) => x.name === f.split(":")[0]),
            )
        );
      });
    if (voll) {
      await struktur();
      // Der Saltcorn-Cache lädt nicht in jeder Version eigene Konfigurationsschlüssel.
      const erledigt = await c.query(
        "SELECT 1 FROM _sc_config WHERE key='orderdesk_it_artikel_inaktiv' AND value->>'v'='true'",
      );
      if (!erledigt.rowCount) {
        await c.query(
          "UPDATE orderdesk_artikel SET aktiv='nein' WHERE quellid IS NOT NULL AND aktiv IS DISTINCT FROM 'nein'",
        );
        await st.setConfig("orderdesk_it_artikel_inaktiv", true);
      }
      await c.query("BEGIN");
      try {
        await require("./debitor").abgleichen(require("./daten").store(c, 1));
        await c.query("COMMIT");
      } catch (err) {
        await c.query("ROLLBACK");
        throw err;
      }
      for (const { id } of (await c.query("SELECT id FROM orderdesk_firma"))
        .rows)
        await require("./turnus").kennzeichnen(require("./daten").store(c, id));
    }
    await ansichtenErgaenzen(st);
    if (voll) await st.setConfig("orderdesk_version", version);
  } finally {
    try {
      await c.query("SELECT pg_advisory_unlock(192477,901)");
    } finally {
      c.release();
    }
  }
}
async function migrate(db) {
  const q = (sql) => db.query(sql);
  await q(
    "INSERT INTO orderdesk_firma (intervalle) SELECT '3,10,10,14,7' WHERE NOT EXISTS(SELECT 1 FROM orderdesk_firma)",
  );
  for (const t of Object.keys(schema)) {
    if (t === "profil" || t === "debitor") continue;
    await q(
      "UPDATE " +
        tabelle(t) +
        " SET mandant=(SELECT min(id) FROM orderdesk_firma) WHERE mandant IS NULL AND (SELECT count(*) FROM orderdesk_firma)=1" +
        (t === "recht"
          ? " AND NOT EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='orderdesk_global_role')"
          : ""),
    );
    if (t !== "recht")
      await q(
        "ALTER TABLE " + tabelle(t) + " ALTER COLUMN mandant SET NOT NULL",
      );
  }
  for (const t of ["kunde", "artikel", "kreis", "recht", "beleg"]) {
    const index = "orderdesk_u_" + t;
    const { rows } = await db.query(
      "SELECT 1 FROM pg_index WHERE indexrelid=to_regclass($1) AND indrelid=to_regclass($2)",
      ["public." + index, "public." + tabelle(t)],
    );
    if (rows.length) await q("DROP INDEX IF EXISTS public." + index);
  }
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_global_role ON orderdesk_berechtigung(benutzer) WHERE mandant IS NULL",
  );
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_deb_key ON orderdesk_debitor(nummer)",
  );
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_deb_nr ON orderdesk_debitor(debitor)",
  );
  await q(
    "INSERT INTO orderdesk_debitor(nummer) SELECT DISTINCT nummer FROM orderdesk_debitor_firma WHERE stamm IS NULL ON CONFLICT(nummer) DO NOTHING",
  );
  await q(
    "UPDATE orderdesk_debitor_firma k SET stamm=d.id FROM orderdesk_debitor d WHERE k.nummer=d.nummer AND k.stamm IS NULL",
  );
  await q(
    "ALTER TABLE orderdesk_debitor_firma ALTER COLUMN stamm SET NOT NULL",
  );
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_deb_local ON orderdesk_debitor_firma(mandant,stamm)",
  );
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_kuerzel ON orderdesk_firma(lower(kuerzel))",
  );
  await q(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_period_regel ON orderdesk_beleg(mandant,quelle,periode,coalesce(regelids,'')) WHERE periode IS NOT NULL AND art='Rechnung' AND status IN ('Entwurf','Fest','Storniert')",
  );
  await q("DROP INDEX IF EXISTS public.orderdesk_period");
}
async function firmenbezug(db) {
  await db.query(
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_einmal_gutschrift ON orderdesk_zahlung(gutschrift) WHERE gutschrift IS NOT NULL",
  );
  for (const t of ["beleg", "kunde", "artikel"])
    await db.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_firmenkey_" +
        t +
        " ON " +
        tabelle(t) +
        "(mandant,id)",
    );
  for (const [t, feld, ziel] of [
    ["beleg", "quelle", "beleg"],
    ["beleg", "turnusauftrag", "beleg"],
    ["beleg", "revisionvon", "beleg"],
    ["beleg", "kunde", "kunde"],
    ["position", "beleg", "beleg"],
    ["dokument", "beleg", "beleg"],
    ["zahlung", "beleg", "beleg"],
    ["zahlung", "gutschrift", "beleg"],
  ]) {
    const name = "orderdesk_firmenbezug_" + t + "_" + feld;
    await db.query(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='${name}' AND conrelid='${tabelle(t)}'::regclass) THEN
    ALTER TABLE ${tabelle(t)} ADD CONSTRAINT ${name} FOREIGN KEY (mandant,${feld}) REFERENCES ${tabelle(ziel)}(mandant,id) NOT VALID;
    END IF; END $$`);
  }
}
module.exports = { importkopf, setup, pruefeZiele, firmenbezug };
