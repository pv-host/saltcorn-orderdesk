"use strict";
const { stern } = require("./hilfen");
// Nur die beiden früher ausgelieferten Schemata, keine Präfixlöschung.
const { tabs } = require("./struktur");
const { createHash } = require("node:crypto");
const merkmale = {
  debitor: "nummer debitor",
  kunde: "nummer name",
  kontakt: "kunde name",
  artikel: "nummer preis",
  beleg: "art nummer",
  position: "beleg menge",
  zahlung: "beleg betrag",
  dokument: "beleg pdf",
  journal: "beleg aktion",
  profil: "name intervalle",
  kreis: "kennung wert",
  recht: "benutzer rolle",
  firmenrolle: "benutzer rolle",
  altzuordnung: "nummer belegid",
};
const namen = ["ff_", "orderdesk_"].flatMap((p) =>
  Object.keys(merkmale).map((k) => p + k),
);
const views = ["FF_", "orderDesk_"].flatMap((p) =>
  Object.keys(tabs).map((k) => p + k),
);
const text = "ALTBESTAND LÖSCHEN";
function menu(items, entfernt) {
  return items.flatMap((x) => {
    if (x.type === "View" && entfernt.includes(x.viewname)) return [];
    if (!Array.isArray(x.subitems)) return [x];
    const subitems = menu(x.subitems, entfernt);
    if (
      !subitems.length &&
      x.type === "Header" &&
      ["Faktura", "orderDesk"].includes(x.label) &&
      x.subitems.length
    )
      return [];
    return [{ ...x, subitems }];
  });
}
async function plan(c, sperren = false) {
  const q = async (sql, args) => (await c.query(sql, args)).rows;
  const block = [],
    tabellen = [],
    menus = [];
  const plugins = await q(
    "SELECT name FROM _sc_plugins WHERE name IN ('orderDesk','saltcorn-faktura')",
  );
  for (const p of plugins)
    block.push("Altes Modul zuerst in Saltcorn entfernen: " + p.name);
  const bestand = await q(
    `SELECT n.name,t.id,t.description,r.relkind,
    ARRAY(SELECT f.name FROM _sc_fields f WHERE f.table_id=t.id) AS felder
    FROM unnest($1::text[]) n(name) LEFT JOIN _sc_tables t ON t.name=n.name
    LEFT JOIN pg_class r ON r.relname=n.name AND r.relnamespace='public'::regnamespace
    WHERE t.id IS NOT NULL OR r.oid IS NOT NULL ORDER BY n.name`,
    [namen],
  );
  const vorher = bestand.some((t) => t.name === "orderdesk_profil");
  for (const t of bestand) {
    const ff = t.name.startsWith("ff_"),
      k = t.name.slice(ff ? 3 : 10);
    const markiert = ["orderDesk: " + k, "saltcorn-faktura: " + k].includes(
      t.description,
    );
    if (
      !ff &&
      !markiert &&
      (!vorher || t.description === "saltcorn-orderdesk: " + k)
    )
      continue;
    const eindeutig =
      ff &&
      !t.description &&
      merkmale[k].split(" ").every((f) => t.felder.includes(f)) &&
      bestand.some(
        (x) =>
          x.name === "ff_beleg" &&
          x.felder.includes("art") &&
          x.felder.includes("nummer"),
      ) &&
      bestand.some(
        (x) => x.name === "ff_profil" && x.felder.includes("intervalle"),
      );
    if (
      (!markiert && !eindeutig) ||
      !t.id ||
      (t.relkind && t.relkind !== "r")
    ) {
      block.push("Herkunft nicht eindeutig: " + t.name);
      continue;
    }
    const name = t.name;
    if (sperren && t.relkind)
      await q("LOCK TABLE public." + name + " IN ACCESS EXCLUSIVE MODE");
    const [stand] = t.relkind
      ? await q(
          "SELECT count(*) AS anzahl, sum(xmin::text::bigint)::text AS stand FROM public." +
            name,
        )
      : [{}];
    tabellen.push({ name, id: t.id, ...stand });
  }
  const ids = tabellen.map((t) => t.id);
  const fremd = await q(
    `SELECT t.name,f.name AS feld FROM _sc_fields f JOIN _sc_tables t ON t.id=f.table_id
    WHERE f.reftable_name=ANY($1) AND NOT (t.id=ANY($2::int[]))`,
    [tabellen.map((t) => t.name), ids],
  );
  for (const f of fremd)
    block.push("Externer Verweis: " + f.name + "." + f.feld);
  const ansichten = [],
    behalten = [];
  for (const v of await q(
    "SELECT id,name,viewtemplate,table_id FROM _sc_views WHERE name=ANY($1) OR table_id=ANY($2::int[]) ORDER BY id",
    [views, ids],
  )) {
    if (
      views.includes(v.name) &&
      ["Faktura", "orderDesk"].includes(v.viewtemplate) &&
      !v.table_id
    )
      ansichten.push(v);
    else {
      behalten.push(v.name);
      if (ids.includes(v.table_id)) block.push("Abhängige Ansicht: " + v.name);
    }
  }
  const keys = [];
  for (const r of await q(
    "SELECT key,value FROM _sc_config WHERE key IN ('menu_items','unrolled_menu_items','faktura_version','orderdesk_version') ORDER BY key",
  )) {
    if (
      r.key === "faktura_version" ||
      (r.key === "orderdesk_version" && /^0\.[0-6]\./.test(r.value?.v))
    ) {
      keys.push(r.key);
      continue;
    }
    if (!Array.isArray(r.value?.v)) continue;
    const v = menu(
      r.value.v,
      views.filter((n) => !behalten.includes(n)),
    );
    if (JSON.stringify(v) !== JSON.stringify(r.value.v))
      menus.push({ key: r.key, value: { ...r.value, v } });
  }
  if (!(
    block.length ||
    tabellen.length ||
    ansichten.length ||
    menus.length ||
    keys.length
  ))
    return null;
  const p = { block, tabellen, ansichten, menus, keys };
  p.token = createHash("sha256").update(JSON.stringify(p)).digest("hex");
  return p;
}
async function entfernen(db, body) {
  if (body?.sicherung !== "ja" || body.bestaetigung !== text)
    throw Error("Sicherung und Löschtext bestätigen.");
  const c = await db.getClient();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL search_path = public");
    await c.query("SET LOCAL lock_timeout = '5s'");
    await c.query("SELECT pg_advisory_xact_lock(192477,901)");
    await c.query(
      "LOCK TABLE _sc_plugins,_sc_tables,_sc_fields,_sc_views,_sc_config IN SHARE ROW EXCLUSIVE MODE",
    );
    const p = await plan(c, true);
    if (!p || p.block.length || p.token !== body.vorschau)
      throw Error(
        "Bereinigung gesperrt oder Vorschau veraltet. Status neu laden.",
      );
    const ids = p.tabellen.map((t) => t.id);
    for (const m of p.menus)
      await c.query("UPDATE _sc_config SET value=$1 WHERE key=$2", [
        JSON.stringify(m.value),
        m.key,
      ]);
    await c.query("DELETE FROM _sc_config WHERE key=ANY($1)", [p.keys]);
    await c.query("DELETE FROM _sc_views WHERE id=ANY($1::int[])", [
      p.ansichten.map((v) => v.id),
    ]);
    await c.query("DELETE FROM _sc_fields WHERE table_id=ANY($1::int[])", [
      ids,
    ]);
    await c.query("DELETE FROM _sc_tables WHERE id=ANY($1::int[])", [ids]);
    const real = p.tabellen
      .filter((t) => t.anzahl != null)
      .map((t) => "public." + t.name);
    if (real.length)
      await c.query("DROP TABLE " + real.join(",") + " RESTRICT");
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
function formular(p, esc) {
  const liste = p.tabellen.map(
    (t) => t.name + " (" + (t.anzahl ?? "nur Registrierung") + ")",
  );
  return (
    "<h2>Neuinstallation: Altbestand entfernen</h2><p>Tabellen (Datensätze): " +
    esc(liste.join(", ") || "keine") +
    "</p><p>Ansichten: " +
    esc(p.ansichten.map((v) => v.name).join(", ") || "keine") +
    "</p><p>Menü und Einstellungen: " +
    esc([...p.keys, ...p.menus.map((m) => m.key)].join(", ") || "keine") +
    "</p>" +
    (p.block.length
      ? '<p role="alert">' + esc(p.block.join(" · ")) + "</p>"
      : "<p>Alle aufgeführten Alttabellen einschließlich Belegen, PDFs, Stammdaten und alter Einrichtung werden endgültig gelöscht. Keine Übernahme. Aktuelle orderDesk-Tabellen und externe Dateien bleiben bestehen.</p>" +
        '<input type="hidden" name="vorschau" value="' +
        p.token +
        '"><label><input type="checkbox" name="sicherung" value="ja" required>' +
        stern +
        " Datenbanksicherung erstellt und geprüft</label>" +
        "<p><label>Zur Bestätigung " +
        text +
        " eingeben:" +
        stern +
        ' <input name="bestaetigung" autocomplete="off" required></label></p>' +
        '<button type="submit" name="aktion" value="bereinigen">Altbestand löschen und orderDesk einrichten</button>')
  );
}
module.exports = { plan, entfernen, formular };
