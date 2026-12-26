"use strict";
const { tabellen, tabelle } = require("./namen");
const { schema } = require("./struktur");
const { check } = require("./hilfen");
async function firms(c, user) {
  if (!user?.id) return [];
  if (+user.role_id === 1)
    return (
      await c.query(
        "SELECT id,name,kuerzel,besteuerung,aktiv,briefkopf,papierid FROM orderdesk_firma ORDER BY id",
      )
    ).rows;
  return (await require("./rechte").effektiv(c, user.id)).filter(
    (x) => require("./rechte").darf(x.rolle).lesen,
  );
}
function store(c, mandant, choices = []) {
  check(Number.isSafeInteger(mandant) && mandant > 0, "Mandant fehlt");
  // Fixed internal SELECTs only. Filtering each relation also covers subqueries, joins and locks.
  const ids = choices.length ? choices.map((x) => x.id) : [mandant];
  check(
    ids.every((x) => Number.isSafeInteger(x) && x > 0),
    "Firmenfreigabe prüfen",
  );
  function scoped(sql, alle = false) {
    const bedingung = alle ? " IN (" + ids.join(",") + ")" : "=" + mandant;
    if (!/^\s*SELECT\b/i.test(sql)) throw Error("Nur Leseabfragen");
    return sql.replace(
      /\b(FROM|JOIN) orderdesk_(\w+)\b( [bkza]\b)?/gi,
      (_, op, t, alias) => {
        check(Object.values(tabellen).includes(t), "Tabelle");
        if (t === tabellen.artikel || t === tabellen.historie) {
          const sichtbar =
            "string_to_array(s.firmen,',')::int[] && ARRAY[" +
            (alle ? ids.join(",") : mandant) +
            "]::int[]";
          return (
            op +
            " (SELECT s.* FROM public.orderdesk_" +
            t +
            " s WHERE " +
            sichtbar +
            ") AS " +
            (alias?.trim() || "orderdesk_" + t)
          );
        }
        if (t === tabellen.kunde)
          return (
            op +
            " (SELECT fk.*,fd.debitor,fd.format,fd.referenz FROM public.orderdesk_debitor_firma fk JOIN public.orderdesk_debitor fd ON fd.id=fk.stamm WHERE fk.mandant" +
            bedingung +
            ") AS " +
            (alias?.trim() || "orderdesk_debitor_firma")
          );
        return (
          op +
          " (SELECT * FROM public.orderdesk_" +
          t +
          " WHERE " +
          (t === tabellen.profil ? "id" : "mandant") +
          bedingung +
          ") AS " +
          (alias?.trim() || "orderdesk_" + t)
        );
      },
    );
  }
  const rows = async (q, ...args) => (await c.query(scoped(q), args)).rows;
  const one = async (...args) => (await rows(...args))[0];
  const write = async (q, ...args) => (await c.query(q, args)).rows[0];
  const grant = async (benutzer, rolle, all) => {
    const scope = all ? null : mandant;
    return write(
      "INSERT INTO orderdesk_berechtigung(benutzer,rolle,mandant) VALUES($1,$2,$3) ON CONFLICT " +
        (all ? "(benutzer) WHERE mandant IS NULL" : "(mandant,benutzer)") +
        " DO UPDATE SET rolle=EXCLUDED.rolle",
      benutzer,
      rolle,
      scope,
    );
  };
  const access = async (id) =>
    (await require("./rechte").effektiv(c, id)).find((x) => x.id === mandant)
      ?.rolle || "";
  const globalRoles = async () =>
    (
      await c.query(
        "SELECT benutzer,rolle FROM orderdesk_berechtigung WHERE mandant IS NULL",
      )
    ).rows;
  async function save(t, obj, id) {
    if (t === "kunde") {
      check(obj.nummer, "Gemeinsame Kundennummer fehlt");
      const ziel = require("./debitor").nummer(obj.nummer, obj.debitor);
      const master = await write(
        "INSERT INTO orderdesk_debitor(nummer,debitor) VALUES($1,$2) ON CONFLICT(nummer) DO UPDATE SET debitor=COALESCE(orderdesk_debitor.debitor,EXCLUDED.debitor) WHERE orderdesk_debitor.debitor IS NULL OR EXCLUDED.debitor IS NULL OR orderdesk_debitor.debitor=EXCLUDED.debitor RETURNING id",
        obj.nummer,
        ziel,
      );
      check(master, "Debitorennummer weicht vom zentralen Stamm ab");
      obj = { ...obj, stamm: master.id };
      delete obj.debitor;
    }
    if (t === "artikel" && !id && obj.firmen)
      obj = { ...obj, mandant: require("./artikel").ids(obj)[0] };
    else if (t === "artikel" && id) delete obj.mandant;
    else if (t !== "profil") obj = { ...obj, mandant };
    else if (id) check(id === mandant, "Profil nicht zulässig");
    const fields = Object.keys(obj);
    check(
      schema[t] &&
        fields.every((k) =>
          schema[t].split(" ").some((x) => x.split(":")[0] === k),
        ),
      "Feld nicht zulässig",
    );
    const params = fields.map((_, i) => "$" + (i + 1)),
      values = Object.values(obj);
    return id
      ? write(
          "UPDATE " +
            tabelle(t) +
            " SET " +
            fields.map((k, i) => k + "=" + params[i]).join(",") +
            " WHERE id=$" +
            (fields.length + 1) +
            (t === "profil"
              ? ""
              : t === "artikel"
                ? " AND " + mandant + "=ANY(string_to_array(firmen,',')::int[])"
                : " AND mandant=" + mandant) +
            " RETURNING *",
          ...values,
          id,
        )
      : write(
          "INSERT INTO " +
            tabelle(t) +
            " (" +
            fields.join(",") +
            ") VALUES (" +
            params.join(",") +
            ") RETURNING *",
          ...values,
        );
  }
  const get = (t, id) => {
    check(!!schema[t], "Tabelle");
    return one("SELECT * FROM " + tabelle(t) + " WHERE id=$1", id);
  };
  return {
    rows,
    liste: async (q, ...args) => (await c.query(scoped(q, true), args)).rows,
    one,
    save,
    get,
    mandant,
    choices,
    firmen: (user) => firms(c, user),
    write,
    grant,
    access,
    globalRoles,
    personen: () => require("./rechte").personen(c),
    vorlagen: () => require("./rechte").vorlagen(c),
    zuordnungen: () => require("./rechte").zuordnungen(c, mandant),
  };
}
async function tx(db, fn, user, wanted, selectFirst = false) {
  check(
    db.getTenantSchema() === "public" && !db.isSQLite,
    "Nur PostgreSQL public",
  );
  const c = await db.getClient();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL search_path TO public");
    const choices = await firms(c, user);
    if (!choices.length && selectFirst) {
      await c.query("ROLLBACK");
      return "Keine orderDesk-Berechtigung.";
    }
    const m = selectFirst && !wanted ? choices[0]?.id : Number(wanted);
    check(
      choices.some((x) => x.id === m),
      "Mandant nicht freigegeben",
    );
    const val = await fn(store(c, m, choices));
    await c.query("COMMIT");
    return val;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
const opBedingung =
  "b.art='Rechnung' AND (b.status='Fest' OR (b.quellid IS NOT NULL AND b.status IN ('Offen','Teilbezahlt')))";
const mitSaldo =
  ",k.name,k.nummer AS kn,EXISTS(SELECT 1 FROM orderdesk_zahlung z WHERE z.beleg=b.id AND z.mandant=b.mandant AND z.gutschrift IS NOT NULL) AS mitgs,k.debitor,k.sperre AS kundensperre,(COALESCE(NULLIF(b.brutto,''),'0')::numeric-COALESCE((SELECT SUM(z.betrag::numeric) FROM orderdesk_zahlung z WHERE z.beleg=b.id AND z.mandant=b.mandant),0))::text AS rest FROM orderdesk_beleg b JOIN orderdesk_debitor_firma k ON k.id=b.kunde AND k.mandant=b.mandant ";
const query = "SELECT b.*" + mitSaldo;
const aktenQuery =
  "SELECT b.id,b.kunde,b.mandant,b.art,b.datum,b.nummer,b.quellid,b.periode,b.turnusauftrag,b.serienstatus,b.hinweis,b.regelplan,b.status,b.betreff,b.projekt,b.facility,b.bestellnr,b.netto,(" +
  opBedingung +
  ") AS op" +
  mitSaldo;
module.exports = { store, tx, query, firms, aktenQuery, opBedingung };
