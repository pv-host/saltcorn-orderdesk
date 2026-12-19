"use strict";
const { tabelle, ansichten } = require("./namen");
const schema = {
  debitor: "nummer debitor",
  kunde: "nummer stamm:debitor name anschrift email ustid ziel:i sperre alt",
  kontakt:
    "kunde:kunde name email telefon alt " +
    require("./debitor").personenfelder.join(" "),
  artikel: "nummer name einheit preis steuer alt aktiv version:i",
  historie:
    "artikel:artikel version:i zeit benutzer:i nummer name einheit preis steuer nk aktiv",
  beleg:
    "kunde:kunde art nummer datum leistung faellig status betreff anschrift hinweis quelle:beleg netto steuer brutto sperre stufe:i naechste version:i snapshot alt debitorstand rhythmus:i einheit starttag endtag folge:i serienstatus periode bis",
  position:
    "beleg:beleg sortierung:i pos text menge einheit preis rabatt steuer alt",
  zahlung: "beleg:beleg datum betrag referenz alt",
  dokument: "beleg:beleg art stufe:i datum frist rest status pdf pfad",
  journal: "beleg:beleg benutzer:i zeit aktion details",
  profil:
    "name anschrift steuer bank kuerzel intervalle briefkopf testlauf resetstand",
  kreis: "kennung wert:i startwert:i",
  recht: "benutzer:users rolle",
  firmenrolle: "benutzer:users rolle alle von bis vertreten:users",
  altzuordnung: "kunde:kunde nummer kontaktid belegid grund",
};
schema.beleg += " testlauf projekt bearbeiter anrede einleitung nksatz";
schema.position +=
  " nk ursprung:i artikel:artikel artikelversion:i artikelnummer";
schema.artikel += " nk";
schema.kunde += " strasse plz ort land";
schema.kontakt += " vorname nachname";
schema.profil +=
  " strasse plz ort land ustid email besteuerung aktiv papier papierid:i";
for (const t of Object.keys(schema))
  if (!["profil", "debitor"].includes(t)) schema[t] += " mandant:profil";
const tabs = {
  Kunden: "Debitoren",
  Angebote: "Angebote",
  Auftraege: "Aufträge",
  Vorschlaege: "Rechnungsvorschläge",
  Rechnungen: "Rechnungen",
  Mahnen: "Mahnwesen",
  Artikel: "Artikel und Leistungen",
  Einstellungen: "Einrichtung",
};
const indexes = [
  "kunde(mandant,nummer)",
  "artikel(mandant,nummer)",
  "kreis(mandant,kennung)",
  "recht(mandant,benutzer)",
  "beleg(mandant,art,nummer)",
  "zahlung(beleg,referenz)",
  "dokument(beleg,art,stufe)",
];
async function setup() {
  const Table = require("@saltcorn/data/models/table"),
    Field = require("@saltcorn/data/models/field"),
    View = require("@saltcorn/data/models/view"),
    db = require("@saltcorn/data/db"),
    st = require("@saltcorn/data/db/state").getState();
  if (db.isSQLite || db.getTenantSchema() !== "public")
    throw Error("Eigene PostgreSQL-Instanz (public) erforderlich");
  if (
    Table.findOne({ name: "ff_beleg" }) ||
    Table.findOne({ name: "orderdesk_profil" })
  )
    throw Error("Vorhandenen Bestand zuerst mit umstieg.js umstellen");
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
  await require("./artikel").installieren(db);
  for (const ix of indexes)
    await db.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_m_" +
        ix.split("(")[0] +
        " ON " +
        tabelle(ix.split("(")[0]) +
        ix.slice(ix.indexOf("(")),
    );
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
  const menu = st.getConfigCopy("menu_items", []) || [];
  let m = menu.find((x) => x.label === "orderDesk");
  const logged = Math.max(
    ...(await require("@saltcorn/data/models/role").find({}))
      .map((r) => +r.id)
      .filter((id) => id < 100),
  );
  if (!m) {
    m = {
      type: "Header",
      label: "orderDesk",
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
    if (!View.findOne({ name }))
      await View.create({
        name,
        table_id: null,
        viewtemplate: "orderdesk_arbeitsbereich",
        configuration: { bereich: key },
        min_role,
        attributes: { page_title: label },
      });
    const old = m.subitems.find((x) => x.viewname === name);
    if (old?.label === "Kunden" && key === "Kunden") old.label = label;
    if (!old)
      m.subitems.push({ label, type: "View", viewname: name, min_role });
  }
  await require("@saltcorn/data/models/config").save_menu_items(menu);
  await st.setConfig("orderdesk_version", require("./package.json").version);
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
  for (const t of ["kunde", "artikel", "kreis", "recht", "beleg"])
    await q("DROP INDEX IF EXISTS orderdesk_u_" + t);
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
    "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_period ON orderdesk_beleg(mandant,quelle,periode) WHERE periode IS NOT NULL AND art='Rechnung' AND status IN ('Entwurf','Fest','Storniert')",
  );
}
module.exports = { schema, tabs, setup, indexes, migrate };
