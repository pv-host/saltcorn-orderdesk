"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// namen.js
var require_namen = __commonJS({
  "namen.js"(exports2, module2) {
    "use strict";
    var tabellen = {
      debitor: "debitor",
      kunde: "debitor_firma",
      kontakt: "ansprechpartner",
      artikel: "artikel",
      historie: "artikel_historie",
      beleg: "beleg",
      position: "beleg_position",
      zahlung: "zahlung",
      dokument: "beleg_dokument",
      journal: "beleg_protokoll",
      profil: "firma",
      kreis: "nummernkreis",
      recht: "berechtigung",
      firmenrolle: "firmenrolle",
      altzuordnung: "import_zuordnung"
    };
    var ansichten = {
      Kunden: "orderdesk_debitor_liste",
      Angebote: "orderdesk_angebot_liste",
      Auftraege: "orderdesk_auftrag_liste",
      Vorschlaege: "orderdesk_rechnung_vorschlag_liste",
      Rechnungen: "orderdesk_rechnung_liste",
      Mahnen: "orderdesk_mahnwesen",
      Artikel: "orderdesk_artikel_liste",
      Einstellungen: "orderdesk_einrichtung"
    };
    function tabelle(k) {
      if (!Object.hasOwn(tabellen, k)) throw Error("Unbekannte Tabelle");
      return "orderdesk_" + tabellen[k];
    }
    function pfad(s) {
      return s.replace(/^[^?]+/, (k) => {
        if (!Object.hasOwn(ansichten, k)) throw Error("Unbekannter Bereich: " + k);
        return "/view/" + ansichten[k];
      });
    }
    module2.exports = { tabellen, ansichten, tabelle, pfad };
  }
});

// core.js
var require_core = __commonJS({
  "core.js"(exports2, module2) {
    "use strict";
    var Decimal = require("./ressourcen").Decimal.clone({ precision: 40 });
    var check2 = (x, msg) => {
      if (!x) throw Error(msg);
    };
    function dec(x, places = 2, min = 0, max = 9999999999) {
      const s = String(x ?? "").replace(",", ".").trim();
      check2(/^-?\d{1,12}(\.\d+)?$/.test(s), "Ungültige Zahl: " + s.slice(0, 25));
      const v = new Decimal(s);
      check2(
        v.dp() <= places && v.gte(min) && v.lte(max),
        "Wert oder Nachkommastellen prüfen: " + s
      );
      return v;
    }
    var eur = (x) => new Decimal(x).toFixed(2).replace(".", ",") + " €";
    function calc2(items, sign = 1, nksatz = null) {
      check2(items.length, "Mindestens eine Position erforderlich");
      const groups = /* @__PURE__ */ new Map(), bases = /* @__PURE__ */ new Map();
      const lines = items.map((p) => {
        const rate = dec(p.steuer, 2, 0, 100).toFixed(2);
        const sum = dec(p.menge, 6, 1e-6).times(dec(p.preis, 6)).times(new Decimal(100).minus(dec(p.rabatt || 0, 2, 0, 100))).div(100).times(sign).toDP(2);
        groups.set(rate, (groups.get(rate) || new Decimal(0)).plus(sum));
        if (p.nk === "ja")
          bases.set(rate, (bases.get(rate) || new Decimal(0)).plus(sum));
        return { ...p, sum: sum.toFixed(2) };
      });
      const offen = bases.size > 0 && !String(nksatz ?? "").trim();
      const pct = bases.size && !offen ? dec(nksatz, 4, 0, 100) : new Decimal(0);
      const nkzeilen = [];
      let nk = new Decimal(0);
      for (const [rate, base] of bases) {
        const teil = base.times(pct).div(100).toDP(2);
        groups.set(rate, groups.get(rate).plus(teil));
        nk = nk.plus(teil);
        if (!pct.isZero())
          nkzeilen.push({ rate, base: base.toFixed(2), amount: teil.toFixed(2) });
      }
      let net = new Decimal(0), tax = new Decimal(0);
      const taxes = [...groups].map(([rate, value]) => {
        const part = value.times(rate).div(100).toDP(2);
        net = net.plus(value);
        tax = tax.plus(part);
        return { rate, base: value.toFixed(2), amount: part.toFixed(2) };
      });
      return {
        nkOffen: offen,
        nksatz: pct.toString(),
        nkzeilen,
        nk: nk.toFixed(2),
        positionen: net.minus(nk).toFixed(2),
        lines,
        taxes,
        netto: net.toFixed(2),
        steuer: tax.toFixed(2),
        brutto: net.plus(tax).toFixed(2)
      };
    }
    function date(s) {
      check2(
        /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s,
        "Ungültiges Datum"
      );
      return s;
    }
    var today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
      /* @__PURE__ */ new Date()
    );
    var plus = (s, n) => new Date(Date.parse(date(s)) + 864e5 * Number(n)).toISOString().slice(0, 10);
    var stages = [
      "Zahlungserinnerung",
      "1. Mahnung",
      "2. Mahnung",
      "Letzte Mahnung"
    ];
    function intervals(p) {
      const a = String(p.intervalle || "3,10,10,14,7").split(",").map(Number);
      check2(
        a.length === 5 && a.every((n) => Number.isInteger(n) && n > 0 && n <= 365),
        "Fünf Fristen von 1 bis 365 Tagen angeben"
      );
      return a;
    }
    function due(b, p, now = today()) {
      if (b.art !== "Rechnung" || b.status !== "Fest" || !b.faellig || !new Decimal(b.rest).gt(0))
        return "Nicht offen";
      if (b.sperre || b.kundensperre) return "Gesperrt";
      if (b.stufe >= 4)
        return now > b.naechste ? "Einzelfall prüfen" : "Frist läuft";
      if (b.stufe > 0 ? !b.naechste || now <= b.naechste : now < plus(b.faellig, intervals(p)[0]))
        return "Frist läuft";
      return stages[b.stufe || 0];
    }
    module2.exports = {
      check: check2,
      dec,
      eur,
      calc: calc2,
      today,
      date,
      plus,
      due,
      stages,
      intervals,
      Decimal
    };
  }
});

// debitor.js
var require_debitor = __commonJS({
  "debitor.js"(exports2, module2) {
    "use strict";
    var { check: check2 } = require_core();
    function nummer(alt, manuell) {
      const ziel = /^90[0-9]{4}$/.test(alt) ? "1" + alt.slice(2) : null;
      check2(
        !ziel || !manuell || manuell === ziel,
        "IT-Hau-Firmennummer " + alt + " ergibt Debitor " + ziel + ". Eingabe prüfen."
      );
      return ziel || manuell || null;
    }
    var personenfelder = [
      "anrede",
      "titel",
      "briefanrede",
      "funktion",
      "position",
      "abteilung",
      "mobil",
      "personennr"
    ];
    module2.exports = { nummer, personenfelder };
  }
});

// artikel.js
var require_artikel = __commonJS({
  "artikel.js"(exports2, module2) {
    "use strict";
    async function installieren(db2) {
      await db2.query(`
CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_artikel_revision ON orderdesk_artikel_historie(artikel,version);
CREATE OR REPLACE FUNCTION orderdesk_artikel_stand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.aktiv := coalesce(NEW.aktiv,'ja');
 NEW.nk := coalesce(NEW.nk,'nein');
 IF NEW.aktiv NOT IN ('ja','nein') THEN RAISE EXCEPTION 'Aktiv: ja oder nein'; END IF;
 IF TG_OP='INSERT' THEN NEW.version:=1;
 ELSE
 IF OLD.mandant IS DISTINCT FROM NEW.mandant THEN RAISE EXCEPTION 'Artikel gehört zu anderer Firma'; END IF;
 NEW.version:=coalesce(OLD.version,0)+1;
 IF OLD.version IS NOT NULL AND ROW(NEW.nummer,NEW.name,NEW.einheit,NEW.preis,NEW.steuer,NEW.nk,NEW.aktiv)
 IS NOT DISTINCT FROM ROW(OLD.nummer,OLD.name,OLD.einheit,OLD.preis,OLD.steuer,OLD.nk,OLD.aktiv)
 THEN NEW.version:=OLD.version; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION orderdesk_artikel_protokoll() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.version IS NOT DISTINCT FROM OLD.version THEN RETURN NEW; END IF;
 INSERT INTO orderdesk_artikel_historie(mandant,artikel,version,zeit,benutzer,nummer,name,einheit,preis,steuer,nk,aktiv)
 VALUES(NEW.mandant,NEW.id,NEW.version,to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 nullif(current_setting('orderdesk.benutzer',true),'')::int,NEW.nummer,NEW.name,NEW.einheit,NEW.preis,NEW.steuer,NEW.nk,NEW.aktiv);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orderdesk_artikel_stand ON orderdesk_artikel;
CREATE TRIGGER orderdesk_artikel_stand BEFORE INSERT OR UPDATE ON orderdesk_artikel FOR EACH ROW EXECUTE FUNCTION orderdesk_artikel_stand();
DROP TRIGGER IF EXISTS orderdesk_artikel_protokoll ON orderdesk_artikel;
CREATE TRIGGER orderdesk_artikel_protokoll AFTER INSERT OR UPDATE ON orderdesk_artikel FOR EACH ROW EXECUTE FUNCTION orderdesk_artikel_protokoll();
UPDATE orderdesk_artikel SET aktiv=coalesce(aktiv,'ja') WHERE version IS NULL;
`);
    }
    module2.exports = { installieren };
  }
});

// schema.js
var require_schema = __commonJS({
  "schema.js"(exports2, module2) {
    "use strict";
    var { tabelle, ansichten } = require_namen();
    var schema = {
      debitor: "nummer debitor",
      kunde: "nummer stamm:debitor name anschrift email ustid ziel:i sperre alt",
      kontakt: "kunde:kunde name email telefon alt " + require_debitor().personenfelder.join(" "),
      artikel: "nummer name einheit preis steuer alt aktiv version:i",
      historie: "artikel:artikel version:i zeit benutzer:i nummer name einheit preis steuer nk aktiv",
      beleg: "kunde:kunde art nummer datum leistung faellig status betreff anschrift hinweis quelle:beleg netto steuer brutto sperre stufe:i naechste version:i snapshot alt debitorstand rhythmus:i einheit starttag endtag folge:i serienstatus periode bis",
      position: "beleg:beleg sortierung:i pos text menge einheit preis rabatt steuer alt",
      zahlung: "beleg:beleg datum betrag referenz alt",
      dokument: "beleg:beleg art stufe:i datum frist rest status pdf pfad",
      journal: "beleg:beleg benutzer:i zeit aktion details",
      profil: "name anschrift steuer bank kuerzel intervalle briefkopf testlauf resetstand",
      kreis: "kennung wert:i startwert:i",
      recht: "benutzer:users rolle",
      firmenrolle: "benutzer:users rolle alle von bis vertreten:users",
      altzuordnung: "kunde:kunde nummer kontaktid belegid grund"
    };
    schema.beleg += " testlauf projekt bearbeiter anrede einleitung nksatz";
    schema.position += " nk ursprung:i artikel:artikel artikelversion:i artikelnummer";
    schema.artikel += " nk";
    schema.kunde += " strasse plz ort land";
    schema.kontakt += " vorname nachname";
    schema.profil += " strasse plz ort land ustid email besteuerung aktiv papier papierid:i";
    for (const t of Object.keys(schema))
      if (!["profil", "debitor"].includes(t)) schema[t] += " mandant:profil";
    var tabs2 = {
      Kunden: "Debitoren",
      Angebote: "Angebote",
      Auftraege: "Aufträge",
      Vorschlaege: "Rechnungsvorschläge",
      Rechnungen: "Rechnungen",
      Mahnen: "Mahnwesen",
      Artikel: "Artikel und Leistungen",
      Einstellungen: "Einrichtung"
    };
    var indexes = [
      "kunde(mandant,nummer)",
      "artikel(mandant,nummer)",
      "kreis(mandant,kennung)",
      "recht(mandant,benutzer)",
      "beleg(mandant,art,nummer)",
      "zahlung(beleg,referenz)",
      "dokument(beleg,art,stufe)"
    ];
    async function struktur() {
      const Table = require("@saltcorn/data/models/table"), Field = require("@saltcorn/data/models/field"), db2 = require("@saltcorn/data/db"), st = require("@saltcorn/data/db/state").getState();
      if (db2.isSQLite || db2.getTenantSchema() !== "public")
        throw Error("Eigene PostgreSQL-Instanz (public) erforderlich");
      if (Table.findOne({ name: "ff_beleg" }) || Table.findOne({ name: "orderdesk_profil" }))
        throw Error("Abweichendes Vorgängerschema erkannt. Keine parallele Installation.");
      for (const key of Object.keys(schema)) {
        const name = tabelle(key);
        if (!Table.findOne({ name }))
          await Table.create(name, {
            min_role_read: 1,
            min_role_write: 1,
            description: "saltcorn-orderdesk: " + name.slice(10)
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
              type: !t ? "String" : t === "i" ? "Integer" : "Key to " + (t === "users" ? t : tabelle(t)),
              required: false,
              attributes: {}
            });
        }
        await st.refresh_tables(true);
      }
      await migrate(db2);
      await require_artikel().installieren(db2);
      for (const ix of indexes)
        await db2.query(
          "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_m_" + ix.split("(")[0] + " ON " + tabelle(ix.split("(")[0]) + ix.slice(ix.indexOf("("))
        );
      for (const [k, f] of Object.entries({
        position: "beleg",
        beleg: "kunde",
        kontakt: "kunde",
        journal: "beleg",
        altzuordnung: "nummer"
      }))
        await db2.query(
          "CREATE INDEX IF NOT EXISTS orderdesk_s_" + k + " ON " + tabelle(k) + "(" + f + ")"
        );
    }
    async function ansichtenErgaenzen(st) {
      const View = require("@saltcorn/data/models/view");
      await st.refresh_views(true);
      await st.refresh_config(true);
      const menu = st.getConfigCopy("menu_items", []) || [];
      const bisher = JSON.stringify(menu);
      let m = menu.find((x) => x.label === "orderDesk");
      const logged = Math.max(
        ...(await require("@saltcorn/data/models/role").find({})).map((r) => +r.id).filter((id) => id < 100)
      );
      if (!m) {
        m = {
          type: "Header",
          label: "orderDesk",
          min_role: logged,
          location: "Standard",
          subitems: []
        };
        menu.push(m);
      }
      m.subitems = m.subitems || [];
      for (const [key, label] of Object.entries(tabs2)) {
        const name = ansichten[key], min_role = key === "Einstellungen" ? 1 : logged;
        const vorhanden = View.findOne({ name });
        if (vorhanden && vorhanden.viewtemplate !== "orderdesk_arbeitsbereich")
          throw Error(
            "Namenskonflikt bei Ansicht " + name + " – vorhandene Ansicht nicht überschrieben"
          );
        if (!vorhanden)
          await View.create({
            name,
            table_id: null,
            viewtemplate: "orderdesk_arbeitsbereich",
            configuration: { bereich: key },
            min_role,
            attributes: { page_title: label },
            description: "orderDesk: " + label
          });
        const old = m.subitems.find((x) => x.viewname === name);
        if (old?.label === "Kunden" && key === "Kunden") old.label = label;
        if (!old)
          m.subitems.push({ label, type: "View", viewname: name, min_role });
      }
      if (JSON.stringify(menu) !== bisher)
        await require("@saltcorn/data/models/config").save_menu_items(menu);
      await st.refresh_views(true);
      for (const name of Object.values(ansichten))
        if (!View.findOne({ name }))
          throw Error("Ansicht fehlt nach Einrichtung: " + name);
    }
    var laufend;
    async function setup2(force = true) {
      if (laufend) return laufend;
      laufend = einrichten(force);
      try {
        return await laufend;
      } finally {
        laufend = null;
      }
    }
    async function einrichten(force) {
      const db2 = require("@saltcorn/data/db"), st = require("@saltcorn/data/db/state").getState();
      if (db2.isSQLite || db2.getTenantSchema() !== "public")
        throw Error("PostgreSQL-Schema public erforderlich");
      const c = await db2.getClient();
      try {
        await c.query("SELECT pg_advisory_lock(192477,901)");
        await st.refresh_config(true);
        await st.refresh_tables(true);
        const Table = require("@saltcorn/data/models/table");
        const version = require("./package.json").version;
        const voll = force || st.getConfig("orderdesk_version", null) !== version || Object.entries(schema).some(([k, felder]) => {
          const table = Table.findOne({ name: tabelle(k) });
          return !table || felder.split(" ").some(
            (f) => !table.getFields().some((x) => x.name === f.split(":")[0])
          );
        });
        if (voll) await struktur();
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
    async function migrate(db2) {
      const q = (sql) => db2.query(sql);
      await q(
        "INSERT INTO orderdesk_firma (intervalle) SELECT '3,10,10,14,7' WHERE NOT EXISTS(SELECT 1 FROM orderdesk_firma)"
      );
      for (const t of Object.keys(schema)) {
        if (t === "profil" || t === "debitor") continue;
        await q(
          "UPDATE " + tabelle(t) + " SET mandant=(SELECT min(id) FROM orderdesk_firma) WHERE mandant IS NULL AND (SELECT count(*) FROM orderdesk_firma)=1" + (t === "recht" ? " AND NOT EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='orderdesk_global_role')" : "")
        );
        if (t !== "recht")
          await q(
            "ALTER TABLE " + tabelle(t) + " ALTER COLUMN mandant SET NOT NULL"
          );
      }
      for (const t of ["kunde", "artikel", "kreis", "recht", "beleg"])
        await q("DROP INDEX IF EXISTS orderdesk_u_" + t);
      await q(
        "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_global_role ON orderdesk_berechtigung(benutzer) WHERE mandant IS NULL"
      );
      await q(
        "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_deb_key ON orderdesk_debitor(nummer)"
      );
      await q(
        "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_deb_nr ON orderdesk_debitor(debitor)"
      );
      await q(
        "INSERT INTO orderdesk_debitor(nummer) SELECT DISTINCT nummer FROM orderdesk_debitor_firma WHERE stamm IS NULL ON CONFLICT(nummer) DO NOTHING"
      );
      await q(
        "UPDATE orderdesk_debitor_firma k SET stamm=d.id FROM orderdesk_debitor d WHERE k.nummer=d.nummer AND k.stamm IS NULL"
      );
      await q(
        "ALTER TABLE orderdesk_debitor_firma ALTER COLUMN stamm SET NOT NULL"
      );
      await q(
        "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_deb_local ON orderdesk_debitor_firma(mandant,stamm)"
      );
      await q(
        "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_kuerzel ON orderdesk_firma(lower(kuerzel))"
      );
      await q(
        "CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_period ON orderdesk_beleg(mandant,quelle,periode) WHERE periode IS NOT NULL AND art='Rechnung' AND status IN ('Entwurf','Fest','Storniert')"
      );
    }
    module2.exports = { schema, tabs: tabs2, setup: setup2, indexes, migrate };
  }
});

// rollen.js
var require_rollen = __commonJS({
  "rollen.js"(exports2, module2) {
    "use strict";
    var { check: check2, date, today } = require_core();
    var namen = [
      "Lesen",
      "Stammdaten",
      "Erfassung",
      "Bearbeitung",
      "Buchhaltung"
    ];
    var darf = (role) => ({
      lesen: role === "Admin" || namen.includes(role),
      stamm: ["Admin", "Stammdaten", "Bearbeitung", "Buchhaltung"].includes(role),
      edit: ["Admin", "Erfassung", "Bearbeitung", "Buchhaltung"].includes(role),
      finance: ["Admin", "Buchhaltung"].includes(role)
    });
    async function personen(c) {
      return (await c.query(
        "SELECT u.id,u.email,u.disabled,to_jsonb(u)->>'anzeigevorname' AS vorname,to_jsonb(u)->>'anzeigename' AS name,to_jsonb(u)->>'sign' AS sign FROM users u ORDER BY 5,4,2"
      )).rows;
    }
    async function vorlagen(c) {
      const names = [
        "id",
        "name",
        "kuerzel",
        "eigene_firma",
        "aktiv",
        "anschrift",
        "steuernummer",
        "ust_id",
        "besteuerung",
        "email_rechnung"
      ];
      const ok = await c.query(
        "select column_name from information_schema.columns where table_schema='public' and table_name='firma' and column_name=any($1)",
        [names]
      );
      if (ok.rowCount !== names.length) return [];
      return (await c.query(
        "SELECT name,kuerzel,anschrift,steuernummer AS steuer,ust_id AS ustid,email_rechnung AS email,besteuerung FROM firma WHERE eigene_firma AND aktiv IS DISTINCT FROM false AND upper(kuerzel)<>'ZENTRAL' AND NOT EXISTS (SELECT 1 FROM orderdesk_firma WHERE lower(orderdesk_firma.kuerzel)=lower(firma.kuerzel)) ORDER BY kuerzel"
      )).rows;
    }
    async function zuordnungen(c, m) {
      return (await c.query(
        "SELECT id,benutzer,rolle,alle,von,bis,vertreten,mandant,false AS alt FROM orderdesk_firmenrolle WHERE mandant=$1 OR alle='ja' UNION ALL SELECT id,benutzer,rolle,CASE WHEN mandant IS NULL THEN 'ja' ELSE 'nein' END,NULL,NULL,NULL,mandant,true FROM orderdesk_berechtigung WHERE mandant=$1 OR mandant IS NULL ORDER BY benutzer,rolle",
        [m]
      )).rows;
    }
    async function effektiv(c, id) {
      const tag = today();
      const rows = (await c.query(
        `WITH basis AS (
 SELECT p.id,r.benutzer,r.rolle FROM orderdesk_firma p JOIN orderdesk_berechtigung r ON (r.mandant=p.id OR (r.mandant IS NULL AND NOT EXISTS(SELECT 1 FROM orderdesk_berechtigung l WHERE l.mandant=p.id AND l.benutzer=r.benutzer)))
 UNION ALL
 SELECT p.id,r.benutzer,r.rolle FROM orderdesk_firma p JOIN orderdesk_firmenrolle r ON r.mandant=p.id OR r.alle='ja'
 WHERE r.vertreten IS NULL AND (r.von IS NULL OR r.von<=$2) AND (r.bis IS NULL OR r.bis>=$2)
 ), rechte AS (
 SELECT id,rolle FROM basis WHERE benutzer=$1
 UNION ALL
 SELECT b.id,b.rolle FROM orderdesk_firmenrolle a JOIN basis b ON a.vertreten=b.benutzer AND (a.alle='ja' OR a.mandant=b.id)
 JOIN users u ON u.id=a.vertreten AND u.disabled IS NOT TRUE
 WHERE a.benutzer=$1 AND a.von<=$2 AND a.bis>=$2 AND (a.rolle='Alle Rollen' OR a.rolle=b.rolle) AND b.rolle<>'Kein Zugriff'
 AND NOT EXISTS(SELECT 1 FROM basis x WHERE x.id=b.id AND x.benutzer=b.benutzer AND x.rolle='Kein Zugriff'))
 SELECT p.id,p.name,p.kuerzel,array_agg(DISTINCT r.rolle) rollen FROM orderdesk_firma p JOIN rechte r ON p.id=r.id JOIN users u ON u.id=$1 WHERE p.aktiv IS DISTINCT FROM 'nein' AND u.disabled IS NOT TRUE GROUP BY p.id ORDER BY p.id`,
        [id, tag]
      )).rows;
      return rows.map(({ rollen, ...p }) => {
        const hat = (r) => rollen.includes(r);
        const rolle = hat("Kein Zugriff") ? "Kein Zugriff" : hat("Buchhaltung") ? "Buchhaltung" : hat("Bearbeitung") || hat("Erfassung") && hat("Stammdaten") ? "Bearbeitung" : namen.findLast(hat) || "";
        return { ...p, rolle };
      });
    }
    async function aendern(db2, f, log) {
      if (f.aktion === "entziehen") {
        const x2 = (await db2.zuordnungen()).find(
          (x3) => x3.id === +f.id && x3.alt === (f.alt === "ja")
        );
        check2(x2, "Zuordnung nicht gefunden");
        const alt = x2.alt ? "orderdesk_berechtigung" : "orderdesk_firmenrolle";
        const deleted = await db2.write(
          "DELETE FROM " + alt + " WHERE id=$1 AND benutzer=$2 AND rolle=$3 RETURNING id",
          x2.id,
          x2.benutzer,
          x2.rolle
        );
        check2(deleted, "Zuordnung geändert");
        await log(null, "Rolle entzogen", JSON.stringify(x2));
        return "Einstellungen";
      }
      const benutzer = Number(f.benutzer), vertreten = f.vertreten ? Number(f.vertreten) : null, alle = f.alle === "ja" ? "ja" : "nein";
      const users = await db2.personen(), aktiv = (id) => users.some((x2) => x2.id === id && !x2.disabled);
      check2(
        aktiv(benutzer) && (!f.vertreten || aktiv(vertreten) && benutzer !== vertreten),
        "Aktive, verschiedene Personen wählen"
      );
      check2(
        [...namen, vertreten ? "Alle Rollen" : "Kein Zugriff"].includes(f.rolle),
        "Ungültige Rolle"
      );
      const von = f.von ? date(f.von) : null, bis = f.bis ? date(f.bis) : null;
      check2(
        (!vertreten || von && bis) && (!von || !bis || von <= bis),
        "Vertretungszeitraum prüfen"
      );
      const x = { benutzer, vertreten, rolle: f.rolle, alle, von, bis };
      check2(
        !(await db2.zuordnungen()).some(
          (z) => Object.keys(x).every((k) => x[k] === z[k])
        ),
        "Zuordnung besteht bereits"
      );
      await db2.save("firmenrolle", x);
      await log(null, vertreten ? "Vertretung" : "Firmenrolle", JSON.stringify(x));
      return "Einstellungen";
    }
    module2.exports = {
      namen,
      darf,
      personen,
      vorlagen,
      zuordnungen,
      effektiv,
      aendern
    };
  }
});

// store.js
var require_store = __commonJS({
  "store.js"(exports2, module2) {
    "use strict";
    var { tabellen, tabelle } = require_namen();
    var { schema } = require_schema();
    var { check: check2 } = require_core();
    async function firms(c, user) {
      if (!user?.id) return [];
      if (+user.role_id === 1)
        return (await c.query(
          "SELECT id,name,kuerzel,besteuerung,aktiv,briefkopf FROM orderdesk_firma ORDER BY id"
        )).rows;
      return (await require_rollen().effektiv(c, user.id)).filter(
        (x) => require_rollen().darf(x.rolle).lesen
      );
    }
    function store(c, mandant, choices = []) {
      check2(Number.isSafeInteger(mandant) && mandant > 0, "Mandant fehlt");
      function scoped(sql) {
        if (!/^\s*SELECT\b/i.test(sql)) throw Error("Nur Leseabfragen");
        return sql.replace(
          /\b(FROM|JOIN) orderdesk_(\w+)\b( [bkza]\b)?/gi,
          (_, op, t, alias) => {
            check2(Object.values(tabellen).includes(t), "Tabelle");
            if (t === tabellen.kunde)
              return op + " (SELECT fk.*,fd.debitor FROM public.orderdesk_debitor_firma fk JOIN public.orderdesk_debitor fd ON fd.id=fk.stamm WHERE fk.mandant=" + mandant + ") AS " + (alias?.trim() || "orderdesk_debitor_firma");
            return op + " (SELECT * FROM public.orderdesk_" + t + " WHERE " + (t === tabellen.profil ? "id" : "mandant") + "=" + mandant + ") AS " + (alias?.trim() || "orderdesk_" + t);
          }
        );
      }
      const rows = async (q, ...args) => (await c.query(scoped(q), args)).rows;
      const one = async (...args) => (await rows(...args))[0];
      const write = async (q, ...args) => (await c.query(q, args)).rows[0];
      const grant = async (benutzer, rolle, all) => {
        const scope = all ? null : mandant;
        return write(
          "INSERT INTO orderdesk_berechtigung(benutzer,rolle,mandant) VALUES($1,$2,$3) ON CONFLICT " + (all ? "(benutzer) WHERE mandant IS NULL" : "(mandant,benutzer)") + " DO UPDATE SET rolle=EXCLUDED.rolle",
          benutzer,
          rolle,
          scope
        );
      };
      const access = async (id) => (await require_rollen().effektiv(c, id)).find((x) => x.id === mandant)?.rolle || "";
      const globalRoles = async () => (await c.query(
        "SELECT benutzer,rolle FROM orderdesk_berechtigung WHERE mandant IS NULL"
      )).rows;
      async function save(t, obj, id) {
        if (t === "kunde") {
          check2(obj.nummer, "Gemeinsame Kundennummer fehlt");
          const ziel = require_debitor().nummer(obj.nummer, obj.debitor);
          const master = await write(
            "INSERT INTO orderdesk_debitor(nummer,debitor) VALUES($1,$2) ON CONFLICT(nummer) DO UPDATE SET debitor=COALESCE(orderdesk_debitor.debitor,EXCLUDED.debitor) WHERE orderdesk_debitor.debitor IS NULL OR EXCLUDED.debitor IS NULL OR orderdesk_debitor.debitor=EXCLUDED.debitor RETURNING id",
            obj.nummer,
            ziel
          );
          check2(master, "Debitorennummer weicht vom zentralen Stamm ab");
          obj = { ...obj, stamm: master.id };
          delete obj.debitor;
        }
        if (t !== "profil") obj = { ...obj, mandant };
        else if (id) check2(id === mandant, "Profil nicht zulässig");
        const fields = Object.keys(obj);
        check2(
          schema[t] && fields.every(
            (k) => schema[t].split(" ").some((x) => x.split(":")[0] === k)
          ),
          "Feld nicht zulässig"
        );
        const params = fields.map((_, i) => "$" + (i + 1)), values = Object.values(obj);
        return id ? write(
          "UPDATE " + tabelle(t) + " SET " + fields.map((k, i) => k + "=" + params[i]).join(",") + " WHERE id=$" + (fields.length + 1) + (t === "profil" ? "" : " AND mandant=" + mandant) + " RETURNING *",
          ...values,
          id
        ) : write(
          "INSERT INTO " + tabelle(t) + " (" + fields.join(",") + ") VALUES (" + params.join(",") + ") RETURNING *",
          ...values
        );
      }
      const get = (t, id) => {
        check2(!!schema[t], "Tabelle");
        return one("SELECT * FROM " + tabelle(t) + " WHERE id=$1", id);
      };
      return {
        rows,
        one,
        save,
        get,
        mandant,
        choices,
        write,
        grant,
        access,
        globalRoles,
        personen: () => require_rollen().personen(c),
        vorlagen: () => require_rollen().vorlagen(c),
        zuordnungen: () => require_rollen().zuordnungen(c, mandant)
      };
    }
    async function tx2(db2, fn, user, wanted, selectFirst = false) {
      check2(
        db2.getTenantSchema() === "public" && !db2.isSQLite,
        "Nur PostgreSQL public"
      );
      const c = await db2.getClient();
      try {
        await c.query("BEGIN");
        await c.query("SET LOCAL search_path TO public");
        const choices = await firms(c, user);
        if (!choices.length && selectFirst) {
          await c.query("ROLLBACK");
          return "Keine orderDesk-Berechtigung.";
        }
        const m = selectFirst && !wanted ? choices[0]?.id : Number(wanted);
        check2(
          choices.some((x) => x.id === m),
          "Mandant nicht freigegeben"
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
    var query2 = "SELECT b.*,k.name,k.nummer AS kn,k.debitor,k.sperre AS kundensperre,(COALESCE(NULLIF(b.brutto,''),'0')::numeric-COALESCE((SELECT SUM(z.betrag::numeric) FROM orderdesk_zahlung z WHERE z.beleg=b.id),0))::text AS rest FROM orderdesk_beleg b JOIN orderdesk_debitor_firma k ON k.id=b.kunde ";
    module2.exports = { store, tx: tx2, query: query2, firms };
  }
});

// papier.js
var require_papier = __commonJS({
  "papier.js"(exports2, module2) {
    "use strict";
    var { PDFDocument, PDFName } = require("./ressourcen").pdf;
    var { check: check2 } = require_core();
    async function lesen(buf) {
      check2(
        buf?.length > 0 && buf.length <= 5 * 1024 * 1024,
        "PDF-Briefpapier: maximal 5 MiB"
      );
      const pdf = await PDFDocument.load(buf, { updateMetadata: false });
      for (const key of ["OpenAction", "AA", "AcroForm"])
        check2(
          !pdf.catalog.has(PDFName.of(key)),
          "Bitte statisches PDF ohne Aktionen oder Formulare verwenden"
        );
      const names = pdf.catalog.lookup(PDFName.of("Names"));
      check2(
        !names || names.keys().every((k) => k.toString() === "/Dests"),
        "PDF ohne Anhänge oder Skripte verwenden"
      );
      check2(
        [1, 2].includes(pdf.getPageCount()),
        "Eine A4-Seite, optional eine zweite für Folgeseiten"
      );
      for (const page of pdf.getPages()) {
        check2(
          !page.node.Annots()?.size() && !page.node.has(PDFName.of("AA")),
          "Bitte PDF ohne Links, Kommentare oder Aktionen verwenden"
        );
        const { width, height } = page.getSize();
        check2(
          Math.abs(width - 595) < 4 && Math.abs(height - 842) < 4 && page.getRotation().angle === 0,
          "Unrotiertes PDF in A4 hoch erforderlich"
        );
      }
      return pdf;
    }
    async function hinterlegen(buf, inhalt) {
      const src = await lesen(buf), out = await PDFDocument.load(inhalt, { updateMetadata: false });
      const originals = out.getPages(), seiten = src.getPages();
      for (let i = 0; i < originals.length; i++) {
        const papier = seiten[i ? 1 : 0];
        if (!papier || !papier.node.Contents()) continue;
        const alt = originals[i], { width, height } = alt.getSize();
        const [background, front] = await out.embedPages([papier]).then(async ([bg]) => [bg, await out.embedPage(alt)]);
        const replacement = out.insertPage(i, [width, height]);
        replacement.drawPage(background, { width, height });
        replacement.drawPage(front, { width, height });
        out.removePage(i + 1);
      }
      return Buffer.from(await out.save());
    }
    async function dateien() {
      const files = await require("@saltcorn/data/models/file").find({
        folder: "/Briefpapier",
        ext: "pdf"
      });
      return files.filter((x) => !x.isDirectory && /\.pdf$/i.test(x.filename)).map((file) => ({
        file,
        filename: file.filename,
        id: require("crypto").createHash("sha256").update(file.filename).digest().readUInt32BE(0) % 2147483646 + 1
      }));
    }
    async function auswahl(f, p) {
      if (!f.briefkopf) return {};
      if (f.briefkopf === "GEU") {
        pruefeGEU({ ...f, steuer: f.ustid || f.steuer });
        return { briefkopf: "GEU", papier: null, papierid: null };
      }
      if (f.briefkopf !== "PDF")
        return { briefkopf: "Standard", papier: null, papierid: null };
      if (!f.papierid && p.papier) return { briefkopf: "PDF" };
      check2(
        /^[1-9][0-9]*$/.test(String(f.papierid)),
        "PDF in Saltcorn-Dateien hochladen und Datei auswählen"
      );
      const treffer = (await dateien()).filter((z) => z.id === Number(f.papierid));
      const file = treffer.length === 1 && treffer[0].file;
      check2(file && /\.pdf$/i.test(file.filename), "PDF-Datei fehlt");
      const buf = Buffer.from(await file.get_contents());
      await lesen(buf);
      return {
        briefkopf: "PDF",
        papier: buf.toString("base64"),
        papierid: Number(f.papierid)
      };
    }
    function pruefeGEU(p) {
      check2(
        /\bGEU\b/i.test(p.name) && /DE265395000(?!\d)/i.test(String(p.ustid || p.steuer).replace(/\s/g, "")),
        "GEU-Briefkopf nur für das zugehörige Ausstellerprofil mit passender USt-ID verwenden."
      );
    }
    module2.exports = { pruefeGEU, lesen, hinterlegen, auswahl, dateien };
  }
});

// pdf.js
var require_pdf = __commonJS({
  "pdf.js"(exports2, module2) {
    "use strict";
    var { check: check2, Decimal, stages, eur } = require_core();
    var { PDFDocument, StandardFonts, PageSizes, rgb } = require("./ressourcen").pdf;
    var { hinterlegen, pruefeGEU } = require_papier();
    var de = (s) => s ? s.split("-").reverse().join(".") : "offen";
    var farbe = (hex) => rgb(
      ...hex.slice(1).match(/../g).map((s) => parseInt(s, 16) / 255)
    );
    function dez(v, n = 2) {
      const [a, b] = new Decimal(v).toFixed(n).split(".");
      return a.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (b ? "," + b : "");
    }
    var kurz = (v) => new Decimal(v || 0).toFixed().replace(".", ",");
    module2.exports = async function pdf({ b, p, totals: t }, m, preview = false) {
      const d = await PDFDocument.create();
      const titel = m ? stages[m.stufe - 1] : b.art + " " + (b.nummer || "Entwurf");
      const datum = de(m ? m.datum : b.datum);
      d.setTitle(titel);
      d.setAuthor(p.name || "orderDesk");
      d.setCreator("orderDesk");
      const normal = await d.embedFont(StandardFonts.Helvetica), fett = await d.embedFont(StandardFonts.HelveticaBold);
      let page = d.addPage(PageSizes.A4);
      const H = page.getHeight();
      let papier;
      if (p.briefkopf === "GEU") {
        pruefeGEU(p);
        papier = require("./ressourcen").geu();
      } else if (p.briefkopf === "PDF" && p.papier)
        papier = Buffer.from(p.papier, "base64");
      const L = 72, R = 541, W = R - L, ink = "#172f3b", teal = "#006b62", muted = "#445f68", rule = "#cedcde", bg = "#edf4f4";
      const breite = (text, size, bold = false) => (bold ? fett : normal).widthOfTextAtSize(text, size);
      const box = (x, y2, width, height, fill) => page.drawRectangle({
        x,
        y: H - y2 - height,
        width,
        height,
        color: farbe(fill)
      });
      const line = (y2) => box(L, y2, W, 0.65, rule);
      function print(value, x, y2, w, size = 10, bold = false, color = ink, align = "left") {
        const s = String(value ?? "");
        if (!s) return;
        if (align === "right")
          while (breite(s, size, bold) > w && size > 7) size -= 0.25;
        const width = breite(s, size, bold);
        check2(width <= w + 0.4, "Druckfeld zu lang: " + s.slice(0, 35));
        page.drawText(s, {
          font: bold ? fett : normal,
          size,
          color: farbe(color),
          x: align === "right" ? x + w - width : x,
          y: H - y2 - size * 0.72
        });
      }
      function wrap(value, w, size, bold = false) {
        const width = (s) => breite(s, size, bold);
        const out = [];
        for (let s of String(value || "").replace(/\r/g, "").replace(/\t/g, " ").split("\n")) {
          while (width(s) > w) {
            let n = 1;
            while (n < s.length && width(s.slice(0, n + 1)) <= w) n++;
            const space = s.lastIndexOf(" ", n);
            if (space > n * 0.45) n = space;
            out.push(s.slice(0, n));
            s = s.slice(n).trimStart();
          }
          out.push(s);
        }
        return out;
      }
      const number = b.nummer || "Entwurf", draft = preview ? "ENTWURF" : b.testlauf ? "TESTBELEG" : "";
      if (!papier) {
        const head = wrap(p.name, W, 14, true);
        check2(head.length <= 2, "Ausstellername kürzen");
        head.forEach((s, i) => print(s, L, 46 + i * 16, W, 14, true, teal));
        line(85);
        const adr = wrap(
          [p.anschrift, p.steuer, p.ustid !== p.steuer ? p.ustid : null, p.email].filter(Boolean).join("\n"),
          172,
          8.5
        );
        check2(adr.length <= 13, "Ausstellerangaben für den Briefkopf kürzen");
        adr.forEach(
          (s, i) => print(s, 369, 99 + i * 10.8, 172, 8.5, false, ink, "right")
        );
        const sender = wrap(p.name, 278, 8, true);
        check2(sender.length <= 2, "Absender zu lang");
        sender.forEach((s, i) => print(s, L, 123 + i * 10, 278, 8, true, muted));
        box(L, 147, 278, 0.55, rule);
      }
      const address = wrap(b.anschrift, 278, 10.5);
      check2(address.length <= 7, "Empfängeranschrift auf sieben Zeilen begrenzen");
      address.forEach((x, i) => print(x, L, 156 + i * 13, 278, 10.5));
      let y = 261;
      function next() {
        page = d.addPage(PageSizes.A4);
        print(titel, L, 55, 310, 14, true);
        print(datum, 400, 58, 141, 10, false, muted, "right");
        line(78);
        y = 93;
      }
      const fits = (h) => {
        if (y + h > 768) next();
      };
      function para(text, size = 10, strong = false, after = 6, color = ink) {
        if (!text) return;
        const lines = wrap(text, W, size, strong);
        fits(Math.min(lines.length, 2) * (size + 3));
        for (const s of lines) {
          fits(size + 3);
          print(s, L, y, W, size, strong, color);
          y += size + 3;
        }
        y += after;
      }
      print(titel, L, y, 346, 18, true, ink);
      print(datum, 420, y + 4, 121, 11, true, ink, "right");
      y += 27;
      box(L, y, W, 1.6, teal);
      y += 10;
      if (m) {
        para(
          "Rechnung " + number + " vom " + de(b.datum) + " | Fällig am " + de(b.faellig),
          11,
          true
        );
        para(
          "Kundennummer: " + b.kn + " | Debitor: " + (b.debitorstand || b.debitor || "offen")
        );
        para(
          [
            "Wir möchten Sie freundlich an die noch offene Rechnung erinnern.",
            "Für diese Rechnung ist der folgende Betrag weiterhin offen.",
            "Auch nach unserer ersten Mahnung besteht noch ein offener Betrag.",
            "Wir bitten Sie letztmalig um Ausgleich der offenen Rechnung."
          ][m.stufe - 1]
        );
        para("Rechnungsbetrag: " + eur(b.brutto));
        para("Bereits verbucht: " + eur(new Decimal(b.brutto).minus(m.rest)));
        para("Offen: " + eur(m.rest), 13, true);
        para(
          "Bitte überweisen Sie den offenen Betrag bis zum " + de(m.frist) + " unter Angabe der Rechnungsnummer. Sollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos."
        );
        para(p.bank, 9);
      } else {
        let header = function() {
          box(L, y, W, 21, bg);
          ["Pos.", "Leistung", "Menge", "Einzelpreis", "Netto"].forEach(
            (s, i) => print(
              s,
              cols[i][0],
              y + 6,
              cols[i][1],
              8.5,
              true,
              ink,
              i > 1 ? "right" : "left"
            )
          );
          y += 21;
        }, total = function(label, v, big = false) {
          fits(big ? 29 : 17);
          if (big) box(L, y, W, 26, "#e3f2ef");
          print(
            label,
            big ? L + 7 : 213,
            y + (big ? 7 : 2),
            big ? 270 : 218,
            big ? 11 : 9.4,
            big,
            big ? teal : ink
          );
          print(
            dez(v) + " €",
            big ? 355 : 436,
            y + (big ? 6 : 2),
            big ? 181 : 100,
            big ? 13 : 9.5,
            true,
            big ? teal : ink,
            "right"
          );
          y += big ? 30 : 17;
        };
        const meta = [
          ["Debitor", b.debitorstand || b.debitor || "Offen"],
          [
            b.art === "Storno" ? "Rechnung" : b.art === "Auftrag" ? "Angebot" : "Auftrag",
            b.bezug
          ],
          ["Projekt / Zeichen", b.projekt],
          ["Bearbeitet von", b.bearbeiter]
        ].filter((x) => x[1]);
        const col = W / meta.length;
        const data = meta.map(([, v]) => wrap(v, col - 8, 9.5, true));
        const height = Math.max(...data.map((x) => x.length));
        check2(height <= 5, "Referenzen für den Rechnungskopf kürzen");
        meta.forEach(([k], i) => {
          print(k, L + i * col, y, col - 5, 8, false, muted);
          data[i].forEach(
            (s, j) => print(s, L + i * col, y + 12 + j * 11, col - 5, 9.5, true)
          );
        });
        y += 18 + height * 11;
        line(y);
        y += 12;
        para(b.betreff, 11, true, 3);
        if (["Rechnung", "Storno"].includes(b.art))
          para(
            "Leistungszeitraum: " + (b.leistung || "offen"),
            9,
            false,
            10,
            muted
          );
        para(b.anrede, 10, false, 3);
        para(b.einleitung, 10, false, 9);
        const cols = [
          [77, 23],
          [103, 182],
          [289, 66],
          [360, 82],
          [447, 89]
        ];
        const bank = wrap(p.bank, W, 9);
        const reserve = 91 + 17 * (t.taxes.length + (t.nkzeilen?.length || 0)) + Math.min(bank.length, 4) * 12;
        for (const [i, row] of t.lines.entries()) {
          let desc = wrap(row.text + (row.nk === "ja" ? "  [NK]" : ""), 181, 9.3);
          const ext = [
            +row.rabatt ? "Rabatt " + kurz(row.rabatt) + " %" : "",
            t.taxes.length > 1 ? "USt " + kurz(row.steuer) + " %" : ""
          ].filter(Boolean).join(" · ");
          if (ext) desc.push(ext);
          const qty = wrap(kurz(row.menge) + " " + (row.einheit || ""), 65, 9);
          let len = Math.max(desc.length, qty.length);
          const extra = i === t.lines.length - 1 ? reserve : 0;
          if (y + Math.min(650, Math.min(len, 46) * 12 + 12 + extra) + (i === 0 ? 21 : 0) > 768) {
            next();
            header();
          } else if (!i) header();
          for (let j = 0; j < len; j++) {
            if (y + 24 > 768) {
              next();
              header();
            }
            if (j === 0) {
              const pos = row.pos || String(i + 1);
              print(
                pos,
                77,
                y + 6,
                23,
                Math.min(8.4, 23 / breite(pos, 1)),
                false,
                muted
              );
              print(
                dez(row.preis, Math.max(2, new Decimal(row.preis).dp())) + " €",
                360,
                y + 6,
                82,
                9,
                false,
                ink,
                "right"
              );
              print(dez(row.sum) + " €", 447, y + 6, 89, 9.3, true, ink, "right");
            }
            print(
              desc[j],
              103,
              y + 6,
              182,
              9.3,
              false,
              ext && j === desc.length - 1 ? muted : ink
            );
            print(qty[j], 289, y + 6, 66, 9, false, ink, "right");
            y += 12;
          }
          y += 10;
          line(y);
        }
        fits(reserve);
        y += 9;
        if (t.nkzeilen?.length) {
          total("Summe Positionen", t.positionen);
          for (const z of t.nkzeilen)
            total(
              "NK " + kurz(t.nksatz) + " % auf " + dez(z.base) + " € (" + kurz(z.rate) + " % USt)",
              z.amount
            );
        }
        total("Nettobetrag", t.netto);
        for (const tax of t.taxes)
          total(kurz(tax.rate) + " % USt auf " + dez(tax.base) + " €", tax.amount);
        total(
          b.art === "Rechnung" ? "Rechnungsbetrag" : b.art + " gesamt inkl. USt",
          t.brutto,
          true
        );
        y += 8;
        if (b.art === "Rechnung") {
          para(
            b.testlauf ? "Testbeleg · Nicht überweisen" : "Zahlbar bis " + de(b.faellig) + "  |  Verwendungszweck: " + number,
            10,
            true,
            4
          );
          para(p.bank, 9, false, 7);
        }
        para(b.hinweis, 9, false, 5);
      }
      const count = d.getPageCount();
      for (let i = 0; i < count; i++) {
        page = d.getPage(i);
        if (draft)
          print(
            draft + (b.testlauf && preview ? " · TEST" : ""),
            L,
            22,
            W,
            9,
            true,
            teal,
            "right"
          );
        if (papier) {
          print(
            number + "   |   Seite " + (i + 1) + " / " + count,
            385,
            33,
            156,
            8,
            false,
            muted,
            "right"
          );
          continue;
        }
        line(785);
        const footer = wrap(p.name, 310, 8);
        footer.slice(0, 2).forEach((x, j) => print(x, L, 794 + j * 10, 310, 8, false, muted));
        print(
          number + "   |   Seite " + (i + 1) + " / " + count,
          385,
          794,
          156,
          8,
          false,
          muted,
          "right"
        );
      }
      const bytes = Buffer.from(await d.save());
      return papier ? hinterlegen(papier, bytes) : bytes;
    };
  }
});

// reset.js
var require_reset = __commonJS({
  "reset.js"(exports2, module2) {
    "use strict";
    var { check: check2 } = require_core();
    var { tabelle } = require_namen();
    var { createHash, randomUUID } = require("node:crypto");
    var daten = {
      beleg: "Belege inkl. Serien und Archiv",
      position: "Belegpositionen",
      zahlung: "Zahlungen",
      dokument: "PDFs und Mahnungen",
      journal: "Protokolle",
      altzuordnung: "Importzuordnungen",
      kontakt: "Ansprechpartner",
      kunde: "Debitoren-Firmenzuordnungen",
      debitor: "Zentrale Debitoren",
      artikel: "Artikel und Leistungen",
      historie: "Artikelversionen",
      kreis: "Nummernstände"
    };
    var tabellen = Object.keys(daten).map(tabelle);
    var code = "ORDERDESK ALLE FIRMEN ZURÜCKSETZEN";
    async function vorschau(db2) {
      const counts = {}, stand = [];
      for (const [key, label] of Object.entries({ ...daten, profil: "Firmen" })) {
        const r = await db2.write(
          "SELECT count(*)::int AS n,md5(string_agg(id::text||':'||xmin::text||':'||ctid::text,',' ORDER BY id)) AS version FROM " + tabelle(key)
        );
        if (key !== "profil") counts[label] = r.n;
        stand.push([key, r.n, r.version]);
      }
      const { firmen } = await db2.write(
        "SELECT json_agg(coalesce(kuerzel,name,id::text) ORDER BY id) AS firmen FROM orderdesk_firma"
      );
      const { smb: smb2 } = await db2.write(
        "SELECT count(DISTINCT pfad)::int AS smb FROM orderdesk_beleg_dokument WHERE coalesce(pfad,'')<>''"
      );
      const { vorgaben } = await db2.write(
        "SELECT count(*)::int AS vorgaben FROM orderdesk_nummernkreis WHERE startwert IS NOT NULL"
      );
      return {
        counts,
        firmen,
        smb: smb2,
        vorgaben,
        hash: createHash("sha256").update(JSON.stringify(stand)).digest("hex")
      };
    }
    async function change(db2, user, f) {
      check2(+user?.role_id === 1 && user.id, "Nur Administratoren");
      check2(
        f.aktion === "testreset" && f.bestaetigung === code && f.sicherung === "ja",
        "Sicherung und Bestätigung für alle Firmen erforderlich"
      );
      await db2.write(
        "LOCK TABLE orderdesk_firma," + tabellen.join(",") + " IN ACCESS EXCLUSIVE MODE NOWAIT"
      );
      const stand = await vorschau(db2);
      check2(stand.hash === f.stand, "Daten geändert. Vorschau erneut laden.");
      const dateien = [];
      if (stand.smb) {
        check2(["ja", "nein"].includes(f.smb), "SMB-Auswahl erforderlich");
        let last = 0;
        while (true) {
          const d = await db2.write(
            "SELECT id,pfad,pdf FROM orderdesk_beleg_dokument WHERE id>$1 AND coalesce(pfad,'')<>'' ORDER BY id LIMIT 1",
            last
          );
          if (!d) break;
          last = d.id;
          dateien.push({
            pfad: d.pfad,
            hash: d.pdf ? createHash("sha256").update(Buffer.from(d.pdf, "base64")).digest("hex") : null
          });
        }
      }
      const { vorgaben } = await db2.write(
        "SELECT json_agg(json_build_object('mandant',mandant,'kennung',kennung,'startwert',startwert)) AS vorgaben FROM orderdesk_nummernkreis WHERE startwert IS NOT NULL"
      );
      await db2.write(
        "TRUNCATE TABLE " + tabellen.join(",") + " RESTART IDENTITY RESTRICT"
      );
      for (const v of vorgaben || [])
        await db2.write(
          "INSERT INTO orderdesk_nummernkreis(mandant,kennung,wert,startwert) VALUES($1,$2,$3,$3)",
          v.mandant,
          v.kennung,
          v.startwert
        );
      await db2.write(
        "UPDATE orderdesk_firma SET testlauf=NULL,resetstand=$1",
        randomUUID()
      );
      return { reset: true, dateien, loeschen: f.smb === "ja" };
    }
    async function ablage(result, api) {
      const rest = [], gesehen = /* @__PURE__ */ new Set();
      for (const d of result.dateien) {
        if (gesehen.has(d.pfad)) continue;
        gesehen.add(d.pfad);
        try {
          if (result.loeschen && d.hash && api?.konfiguriert() && typeof api.remove === "function") {
            const r = await api.remove(d.pfad, d.hash);
            if (r?.geloescht || r?.fehlt) continue;
          }
        } catch {
        }
        rest.push(d.pfad);
      }
      return rest;
    }
    module2.exports = { vorschau, change, ablage, code, tabellen };
  }
});

// serie.js
var require_serie = __commonJS({
  "serie.js"(exports2, module2) {
    "use strict";
    var { date, plus, today, check: check2 } = require_core();
    function at(b, n = b.folge) {
      const start = date(b.starttag), count = n * b.rhythmus;
      if (b.einheit !== "Monate")
        return plus(start, count * (b.einheit === "Wochen" ? 7 : 1));
      const [y, m, d] = start.split("-").map(Number);
      const last = new Date(Date.UTC(y, m + count, 0)).getUTCDate();
      return new Date(Date.UTC(y, m - 1 + count, Math.min(d, last))).toISOString().slice(0, 10);
    }
    function period(b) {
      const von = at(b), bis = plus(at(b, b.folge + 1), -1);
      return { von, bis, ok: !b.endtag || von <= b.endtag };
    }
    var de = (x) => x.split("-").reverse().join(".");
    var service = (t) => de(t.von) + " bis " + de(t.bis);
    async function proposals(db2) {
      const data = await db2.rows(
        require_store().query + "WHERE b.art='Auftrag' AND b.status='Offen' AND b.serienstatus IN ('Aktiv','Pausiert')"
      );
      const pending = await db2.rows(
        "SELECT id,quelle FROM orderdesk_beleg WHERE periode IS NOT NULL AND status='Entwurf'"
      );
      const map = new Map(pending.map((r) => [r.quelle, r.id]));
      return data.map((b) => ({ ...b, ...period(b), entwurf: map.get(b.id) })).sort((a, b) => a.von.localeCompare(b.von) || a.id - b.id);
    }
    async function action(db2, b, f, log, now) {
      const { one, save, write, get, mandant } = db2, id = b.id;
      check2(
        b.art === "Auftrag" && b.status === "Offen",
        "Offener Auftrag erforderlich"
      );
      check2(
        !await one(
          "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
          id
        ),
        "Zuerst vorhandenen Entwurf bearbeiten"
      );
      const update = (x) => save("beleg", { ...x, version: b.version + 1 }, id);
      const a = f.aktion;
      if (a === "serie") {
        check2(
          !b.serienstatus && ["Monate", "Wochen", "Tage"].includes(f.einheit),
          "Serienregel prüfen"
        );
        const rhythmus = +f.rhythmus;
        check2(
          Number.isInteger(rhythmus) && rhythmus >= 1 && rhythmus <= 365,
          "Intervall 1–365"
        );
        const starttag = date(f.starttag), endtag = f.endtag ? date(f.endtag) : null;
        check2(
          starttag >= "1900-01-01" && starttag <= "2200-12-31" && (!endtag || endtag >= starttag),
          "Ersten und letzten Abrechnungstermin prüfen"
        );
        await update({
          starttag,
          endtag,
          einheit: f.einheit,
          rhythmus,
          folge: 0,
          serienstatus: "Aktiv"
        });
        await log(
          id,
          "Regelauftrag",
          starttag + " / alle " + rhythmus + " " + f.einheit
        );
      } else if (a === "vorschlag") {
        const t = period(b);
        check2(
          b.serienstatus === "Aktiv" && t.ok && t.von <= now && t.von === f.periode,
          "Noch nicht fällig oder Vorschlag veraltet"
        );
        const k = await get("kunde", b.kunde);
        check2(k.debitor, "Debitorennummer fehlt");
        require_debitor().nummer(k.nummer, k.debitor);
        const r = await save("beleg", {
          projekt: b.projekt,
          bearbeiter: b.bearbeiter,
          anrede: b.anrede,
          einleitung: b.einleitung,
          kunde: b.kunde,
          art: "Rechnung",
          nksatz: b.nksatz,
          status: "Entwurf",
          quelle: id,
          betreff: b.betreff,
          leistung: service(t),
          anschrift: k.anschrift,
          hinweis: b.hinweis,
          datum: now,
          faellig: plus(now, k.ziel ?? 14),
          version: 1,
          stufe: 0,
          periode: t.von,
          bis: t.bis
        });
        await write(
          "INSERT INTO orderdesk_beleg_position(beleg,sortierung,pos,text,menge,einheit,preis,rabatt,steuer,nk,mandant,artikel,artikelnummer,artikelversion) SELECT $1,sortierung,pos,text,menge,einheit,preis,rabatt,steuer,nk,mandant,artikel,artikelnummer,artikelversion FROM orderdesk_beleg_position WHERE beleg=$2 AND mandant=$3 ORDER BY sortierung,id",
          r.id,
          id,
          mandant
        );
        await update({});
        await log(id, "Serienentwurf", service(t));
        await log(r.id, "Regelauftrag", b.nummer);
        return "Rechnungen?b=" + r.id;
      } else {
        const s = { pause: "Pausiert", fortsetzen: "Aktiv", beenden: "Beendet" }[a];
        check2(
          s && ["Aktiv", "Pausiert"].includes(b.serienstatus) && s !== b.serienstatus,
          "Serienstatus prüfen"
        );
        await update({
          serienstatus: s,
          status: s === "Beendet" ? "Beendet" : "Offen"
        });
        await log(id, "Regelauftrag", s);
      }
      return "Auftraege?b=" + id;
    }
    async function finish(db2, b) {
      const a = await db2.one(
        "SELECT * FROM orderdesk_beleg WHERE id=$1 FOR UPDATE",
        b.quelle
      );
      check2(
        a?.serienstatus === "Aktiv" && a.status === "Offen" && a.kunde === b.kunde,
        "Serie nicht aktiv"
      );
      const t = period(a);
      check2(
        t.ok && t.von === b.periode && t.bis === b.bis && service(t) === b.leistung && b.datum >= t.von,
        "Zeitraum stimmt nicht mit Regelauftrag überein"
      );
      const done = a.endtag && at(a, a.folge + 1) > a.endtag;
      return db2.save(
        "beleg",
        {
          folge: a.folge + 1,
          version: a.version + 1,
          status: done ? "Beendet" : "Offen",
          serienstatus: done ? "Beendet" : "Aktiv"
        },
        a.id
      );
    }
    module2.exports = { action, finish, proposals, at, period, service };
  }
});

// kette.js
var require_kette = __commonJS({
  "kette.js"(exports2, module2) {
    "use strict";
    var { Decimal, check: check2, dec } = require_core();
    async function rest(db2, b) {
      const original = await db2.rows(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
        b.id
      );
      const erledigt = await db2.rows(
        "SELECT a.ursprung,a.menge FROM orderdesk_beleg_position a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE b.quelle=$1 AND b.art='Rechnung' AND b.status='Fest' AND b.periode IS NULL",
        b.id
      );
      const map = new Map(
        original.map((x) => [x.id, { ...x, frei: new Decimal(x.menge) }])
      );
      for (const x of erledigt) {
        const o = map.get(x.ursprung);
        check2(o, "Altposition ohne eindeutigen Auftragsbezug prüfen");
        o.frei = o.frei.minus(x.menge);
        check2(o.frei.gte(0), "Auftragsmenge bereits überschritten");
      }
      return [...map.values()];
    }
    async function kontrolliere(db2, auftrag, lines) {
      const offenen = await rest(db2, auftrag);
      const used = /* @__PURE__ */ new Set();
      for (const x of lines) {
        const o = offenen.find((z) => z.id === x.ursprung);
        check2(o && !used.has(o.id), "Auftragsposition fehlt oder doppelt");
        check2(
          ["preis", "steuer", "rabatt"].every(
            (k) => new Decimal(o[k] || 0).eq(x[k] || 0)
          ) && o.einheit === x.einheit,
          "Preis, Einheit, Steuer und Rabatt müssen dem Auftrag entsprechen"
        );
        used.add(o.id);
        o.frei = o.frei.minus(dec(x.menge, 6, 1e-6));
        check2(o.frei.gte(0), "Mehr als die offene Menge der Auftragsposition");
      }
      return offenen.every((o) => o.frei.eq(0));
    }
    async function kopie(db2, b, ziel, f, teil) {
      const rows = await rest(db2, b);
      let anzahl = 0;
      for (const x of rows) {
        const menge = teil ? dec(f["menge_" + x.id] ?? x.frei.toString(), 6) : new Decimal(x.menge);
        check2(
          menge.lte(x.frei),
          "Teilmenge überschreitet die offene Auftragsmenge"
        );
        if (menge.isZero()) continue;
        const { text, sortierung, pos, preis, steuer, rabatt, einheit, nk } = x;
        await db2.save("position", {
          beleg: ziel,
          artikel: x.artikel,
          artikelnummer: x.artikelnummer,
          artikelversion: x.artikelversion,
          ursprung: teil ? x.id : null,
          menge: menge.toString(),
          text,
          sortierung,
          pos,
          preis,
          steuer,
          rabatt,
          einheit,
          nk
        });
        anzahl++;
      }
      check2(anzahl, "Mindestens eine positive Menge auswählen");
    }
    module2.exports = { rest, kontrolliere, kopie };
  }
});

// workflow.js
var require_workflow = __commonJS({
  "workflow.js"(exports2, module2) {
    "use strict";
    var {
      check: check2,
      calc: calc2,
      dec,
      Decimal,
      date,
      today,
      plus,
      due,
      intervals,
      stages
    } = require_core();
    var { query: query2 } = require_store();
    var pdf = require_pdf();
    var str = (v, max = 2e3) => {
      const t = String(v ?? "").trim();
      check2(t.length <= max, "Text zu lang");
      return t;
    };
    var need = (v, max) => {
      const t = str(v, max);
      check2(t, "Pflichtfeld fehlt");
      return t;
    };
    var num2 = (v, max = 2147483647) => {
      check2(/^\d+$/.test(String(v)) && +v <= max, "Ungültige Ganzzahl");
      return +v;
    };
    var profile2 = async (db2) => await db2.one("SELECT * FROM orderdesk_firma ORDER BY id LIMIT 1") || {};
    async function right2(db2, user) {
      if (!user?.id) return "";
      if (+user.role_id === 1) return "Admin";
      return db2.access(user.id);
    }
    function adresse(f, kunde = false) {
      if (!f.strasse && !f.plz && !f.ort) return { anschrift: need(f.anschrift) };
      const strasse = need(f.strasse, 200), plz = need(f.plz, 20), ort = need(f.ort, 160), land = need(f.land || "Deutschland", 100);
      return {
        strasse,
        plz,
        ort,
        land,
        anschrift: [kunde ? need(f.name) : "", strasse, plz + " " + ort, land].filter(Boolean).join("\n")
      };
    }
    async function oneAktiv(db2, m) {
      return db2.write(
        "SELECT id FROM orderdesk_firma WHERE id<>$1 AND name IS NOT NULL AND aktiv IS DISTINCT FROM 'nein' LIMIT 1",
        m
      );
    }
    async function flow2(db2, user, f) {
      const { get, one, rows, save, write, mandant } = db2, role = await right2(db2, user);
      const a = f.aktion, id = num2(f.id || 0), now = today();
      check2(
        ["kunde", "kontakt", "artikel"].includes(a) ? require_rollen().darf(role).stamm : require_rollen().darf(role).edit,
        "Keine Schreibberechtigung"
      );
      const admin = role === "Admin", finance = admin || role === "Buchhaltung";
      const log = (beleg, aktion, details2 = "") => save("journal", {
        beleg,
        zeit: (/* @__PURE__ */ new Date()).toISOString(),
        benutzer: user.id,
        aktion,
        details: details2
      });
      if (a === "testreset") return require_reset().change(db2, user, f);
      const p = await write(
        "SELECT * FROM orderdesk_firma WHERE id=$1 FOR UPDATE",
        mandant
      );
      check2(
        f.standort === void 0 || f.standort === (p.resetstand || ""),
        "Bestand zurückgesetzt. Seite neu laden."
      );
      check2(
        !p.testlauf,
        "Alten Testbestand vor der produktiven Nutzung prüfen. Nur Lesemodus."
      );
      if (["firmenrolle", "entziehen"].includes(a)) {
        check2(admin, "Administration erforderlich");
        return require_rollen().aendern(db2, f, log);
      }
      check2(p.aktiv !== "nein" || a === "profil", "Mandant deaktiviert");
      if (a === "umstellen") {
        check2(admin, "Nur Administratoren dürfen zentrale Nummern umstellen");
        const k = await get("kunde", id);
        check2(
          k && (!k.debitor || k.debitor === k.nummer),
          "Bereits vergebenes Konto prüfen"
        );
        const neu = require_debitor().nummer(k.nummer, null);
        check2(neu && neu === f.zielnr, "Umstellung prüfen");
        const r = await write(
          "UPDATE orderdesk_debitor SET debitor=$1 WHERE id=$2 AND nummer=$3 AND (debitor IS NULL OR debitor=nummer) RETURNING id",
          neu,
          k.stamm,
          k.nummer
        );
        check2(r, "Stamm geändert, bitte neu laden");
        await log(null, a, k.nummer + " → " + neu);
        return "Kunden?k=" + id;
      }
      if (["profil", "firma_neu", "recht", "kreis"].includes(a)) {
        check2(admin, "Administration erforderlich");
        if (a === "profil" || a === "firma_neu") {
          intervals(f);
          const kuerzel = need(f.kuerzel, 24);
          const papier = await require_papier().auswahl(
            f,
            a === "profil" ? p : {}
          );
          if (f.aktiv === "nein")
            check2(
              a === "profil" && await oneAktiv(db2, mandant),
              "Mindestens ein aktiver Mandant muss bleiben."
            );
          check2(/^[A-Za-z0-9_-]+$/.test(kuerzel), "Kürzel prüfen");
          check2(
            a === "firma_neu" || !p.kuerzel || kuerzel === p.kuerzel,
            "Ablagekürzel ist fest"
          );
          const created = await save(
            "profil",
            {
              name: need(f.name),
              ...adresse(f),
              email: str(f.email),
              ustid: str(f.ustid),
              besteuerung: f.besteuerung === "Ist" ? "Ist" : "Bilanz",
              aktiv: f.aktiv === "nein" ? "nein" : "ja",
              steuer: need(f.steuer),
              bank: need(f.bank),
              ...papier,
              kuerzel,
              intervalle: f.intervalle
            },
            a === "profil" ? p.id : void 0
          );
          if (a === "firma_neu") {
            await log(null, a, kuerzel);
            return "Einstellungen?m=" + created.id;
          }
        } else if (a === "recht") {
          const benutzer = num2(f.benutzer);
          check2(
            ["Lesen", "Bearbeitung", "Buchhaltung", "Kein Zugriff"].includes(
              f.rolle
            ),
            "Rolle"
          );
          await db2.grant(benutzer, f.rolle, f.alle === "ja");
        } else {
          check2(/^(AN|AU|RE|ST)-\d{4}$/.test(f.kennung), "Kreis z. B. RE-2026");
          await write(
            "INSERT INTO orderdesk_nummernkreis(kennung,wert,mandant,startwert) VALUES ($1,$2,$3,$2) ON CONFLICT(mandant,kennung) DO UPDATE SET wert=EXCLUDED.wert,startwert=EXCLUDED.wert WHERE orderdesk_nummernkreis.wert<EXCLUDED.wert",
            f.kennung,
            num2(f.wert),
            mandant
          );
        }
        await log(null, a, f.kennung || f.rolle || p.name);
        return "Einstellungen";
      }
      if (["kunde", "kontakt", "artikel"].includes(a)) {
        const old = id ? await get(a, id) : null;
        check2(!id || old, "Datensatz fehlt");
        let data = {
          name: a === "kontakt" && f.nachname ? [str(f.vorname, 100), need(f.nachname, 160)].filter(Boolean).join(" ") : need(f.name, 200)
        };
        if (a === "kunde") {
          check2(!id || old.nummer === f.nummer, "Kundennummer ist fest");
          const debitor = str(f.debitor, 80) || null;
          check2(
            !old?.debitor || old.debitor === debitor,
            "Debitorennummer ist fest"
          );
          Object.assign(data, {
            debitor,
            nummer: need(f.nummer, 80),
            ...adresse(f, true),
            email: str(f.email),
            ustid: str(f.ustid),
            ziel: num2(f.ziel, 365),
            sperre: str(f.sperre)
          });
        } else if (a === "kontakt") {
          check2(await get("kunde", num2(f.kunde)), "Debitor fehlt");
          check2(!id || old.kunde === +f.kunde, "Zuordnung gesperrt");
          Object.assign(data, {
            kunde: num2(f.kunde),
            email: str(f.email),
            telefon: str(f.telefon),
            vorname: str(f.vorname, 100),
            nachname: str(f.nachname, 160),
            ...Object.fromEntries(
              require_debitor().personenfelder.map((key) => [
                key,
                str(f[key], 255)
              ])
            )
          });
        } else
          Object.assign(data, {
            nummer: need(f.nummer, 80),
            nk: f.nk === "ja" ? "ja" : "nein",
            preis: dec(f.preis, 6).toString(),
            steuer: dec(f.steuer, 2, 0, 100).toString(),
            einheit: need(f.einheit, 40)
          });
        if (a === "artikel") {
          if (id) {
            const aktuell = await write(
              "SELECT version FROM orderdesk_artikel WHERE id=$1 AND mandant=$2 FOR UPDATE",
              id,
              mandant
            );
            check2(
              aktuell && aktuell.version === +f.version,
              "Artikel wurde geändert. Bitte neu laden."
            );
          }
          data.aktiv = f.aktiv ?? old?.aktiv ?? "ja";
          check2(["ja", "nein"].includes(data.aktiv), "Aktiv auswählen");
          await write(
            "SELECT set_config('orderdesk.benutzer',$1,true)",
            String(user.id)
          );
        }
        const r = await save(a, data, id);
        await log(null, a, String(r.id));
        return a === "artikel" ? "Artikel" : "Kunden?k=" + (r.kunde || r.id);
      }
      if (a === "neu") {
        const k = await get("kunde", num2(f.kunde));
        check2(
          k && ["Angebot", "Auftrag", "Rechnung"].includes(f.art),
          "Kunde oder Art fehlt"
        );
        const b2 = await save("beleg", {
          art: f.art,
          kunde: k.id,
          anschrift: k.anschrift,
          status: "Entwurf",
          betreff: need(f.betreff),
          datum: now,
          leistung: f.art === "Rechnung" ? str(f.leistung) : null,
          faellig: f.art === "Rechnung" ? plus(now, k.ziel ?? 14) : null,
          version: 1,
          stufe: 0
        });
        await log(b2.id, "Angelegt");
        return path(b2);
      }
      await one("SELECT id FROM orderdesk_beleg WHERE id=$1 FOR UPDATE", id);
      const b = await one(query2 + "WHERE b.id=$1", id);
      check2(b && b.version === +f.version, "Daten geändert. Bitte neu laden.");
      check2(!b.alt, "Altbeleg schreibgeschützt");
      check2(!b.testlauf, "Testbeleg ist schreibgeschützt");
      const upd = async (data) => save("beleg", { ...data, version: b.version + 1 }, id);
      const items = () => rows(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
        id
      );
      const doc = async (s, art, level = 0, m = null) => save("dokument", {
        beleg: s.b.id,
        datum: m ? m.datum : s.b.datum,
        art,
        stufe: level,
        status: m ? "Erstellt" : "Fest",
        rest: m?.rest,
        frist: m?.frist,
        pdf: (await pdf(s, m)).toString("base64")
      });
      const number = async (art, d) => {
        const key = { Angebot: "AN", Auftrag: "AU", Rechnung: "RE", Storno: "ST" }[art] + "-" + d.slice(0, 4);
        const v = await write(
          "INSERT INTO orderdesk_nummernkreis(kennung,wert,mandant) VALUES($1,1,$2) ON CONFLICT(mandant,kennung) DO UPDATE SET wert=orderdesk_nummernkreis.wert+1 RETURNING wert",
          key,
          mandant
        );
        return "OD-" + key + "-" + String(v.wert).padStart(5, "0");
      };
      let details = "";
      if (["kopf", "position", "entfernen", "fest", "verwerfen", "nk"].includes(a)) {
        check2(b.status === "Entwurf", "Kein Entwurf");
        if (a === "verwerfen") {
          await upd({ status: "Verworfen" });
        }
        if (a === "nk") {
          check2(
            (await items()).some((x) => x.nk === "ja"),
            "Keine NK-Position"
          );
          await upd({ nksatz: dec(f.nksatz, 4, 0, 100).toString() });
        }
        if (a === "kopf") {
          const kontakt = f.kontakt ? await get("kontakt", num2(f.kontakt)) : null;
          check2(
            !f.kontakt || kontakt?.kunde === b.kunde,
            "Ansprechpartner gehört nicht zur Firma"
          );
          await upd({
            projekt: str(f.projekt, 80),
            bearbeiter: str(f.bearbeiter, 100),
            anrede: kontakt ? need(kontakt.briefanrede, 255) : str(f.anrede, 255),
            einleitung: str(f.einleitung),
            betreff: need(f.betreff),
            leistung: b.art === "Rechnung" ? need(f.leistung) : null,
            anschrift: need(f.anschrift),
            datum: date(f.datum),
            faellig: b.art === "Rechnung" ? date(f.faellig) : null,
            hinweis: str(f.hinweis, 5e3)
          });
        }
        if (a === "position" || a === "entfernen") {
          const pid = num2(f.pid || 0);
          if (pid)
            check2((await get("position", pid))?.beleg === id, "Fremde Position");
          if (a === "entfernen")
            await write(
              "DELETE FROM orderdesk_beleg_position WHERE id=$1 AND beleg=$2 AND mandant=$3",
              pid,
              id,
              mandant
            );
          else {
            check2(
              pid || !b.quelle || b.art !== "Rechnung",
              "Nur vorhandene Auftragspositionen sind abrechenbar"
            );
            check2(!pid || !f.artikel, "Bestehende Artikelzuordnung ist fest");
            const artikel = f.artikel ? await write(
              "SELECT * FROM orderdesk_artikel WHERE id=$1 AND mandant=$2 FOR SHARE",
              num2(f.artikel),
              mandant
            ) : null;
            if (f.artikel) {
              check2(
                artikel?.aktiv === "ja",
                "Artikel ist inaktiv oder nicht verfügbar"
              );
              check2(
                artikel.version === +f.revision,
                "Artikel wurde geändert. Bitte neu laden und erneut auswählen."
              );
            }
            const data = {
              ...artikel ? {
                artikel: artikel.id,
                artikelversion: artikel.version,
                artikelnummer: artikel.nummer
              } : {},
              beleg: id,
              nk: (f.nk ?? artikel?.nk) === "ja" ? "ja" : "nein",
              text: need(f.text),
              sortierung: num2(f.sortierung),
              pos: str(f.pos, 5),
              menge: dec(f.menge, 6, 1e-6).toString(),
              einheit: need(f.einheit, 40),
              preis: dec(f.preis, 6).toString(),
              rabatt: dec(f.rabatt || 0, 2, 0, 100).toString(),
              steuer: dec(f.steuer, 2, 0, 100).toString()
            };
            await save("position", data, pid);
          }
          await upd({});
        }
        if (a === "fest") {
          if (b.art === "Rechnung") require_debitor().nummer(b.kn, b.debitor);
          check2(
            b.art !== "Rechnung" || b.debitor,
            "Vor Rechnungsabschluss Debitorennummer ergänzen"
          );
          check2(
            p.name && (b.art !== "Rechnung" || b.leistung) && b.anschrift && b.datum <= now && (b.art !== "Rechnung" || b.faellig >= b.datum),
            "Profil, Leistungsangabe und Daten prüfen"
          );
          const totals = calc2(await items(), 1, b.nksatz);
          check2(!totals.nkOffen, "Nebenkostensatz bestätigen, ggf. 0 %");
          check2(+totals.brutto > 0, "Betrag muss positiv sein");
          check2(
            !totals.taxes.some((x2) => +x2.rate === 0) || b.hinweis,
            "Steuerhinweis ergänzen"
          );
          const x = {
            ...b,
            debitorstand: b.debitor,
            nummer: await number(b.art, b.datum),
            status: b.art === "Rechnung" ? "Fest" : "Offen",
            netto: totals.netto,
            steuer: totals.steuer,
            brutto: totals.brutto,
            bezug: b.quelle ? (await get("beleg", b.quelle)).nummer : ""
          };
          if (b.quelle) {
            const original = await get("beleg", b.quelle);
            check2(
              original && original.kunde === b.kunde && original.status === "Offen" && !original.testlauf,
              "Quelle nicht offen oder nicht zugeordnet"
            );
            if (b.art === "Auftrag") {
              check2(original.art === "Angebot", "Angebotsbezug prüfen");
              await save(
                "beleg",
                { status: "Beauftragt", version: original.version + 1 },
                original.id
              );
            } else {
              check2(original.art === "Auftrag", "Auftragsbezug prüfen");
              if (b.periode) {
                const src = JSON.parse(original.snapshot).totals.lines;
                check2(
                  src.length === totals.lines.length && src.every(
                    (z, i) => [
                      "text",
                      "menge",
                      "einheit",
                      "preis",
                      "rabatt",
                      "steuer",
                      "nk",
                      "pos"
                    ].every((k) => (z[k] || "") === (totals.lines[i][k] || ""))
                  ) && b.nksatz === original.nksatz,
                  "Regelauftrag vollständig übernehmen"
                );
                check2(
                  await require_serie().finish(db2, b),
                  "Regelauftrag bereits abgerechnet"
                );
              } else {
                check2(
                  !original.serienstatus,
                  "Regelauftrag über Vorschläge abrechnen"
                );
                const fertig = await require_kette().kontrolliere(
                  db2,
                  original,
                  totals.lines
                );
                await save(
                  "beleg",
                  {
                    status: fertig ? "Abgerechnet" : "Offen",
                    version: original.version + 1
                  },
                  original.id
                );
              }
            }
          }
          const s = { p, b: x, totals };
          await upd({
            debitorstand: b.debitor,
            nummer: x.nummer,
            status: x.status,
            netto: x.netto,
            steuer: x.steuer,
            brutto: x.brutto,
            snapshot: JSON.stringify({ ...s, p: { ...p, papier: void 0 } })
          });
          await doc(s, b.art);
          details = x.nummer;
        }
      } else if (["serie", "pause", "fortsetzen", "beenden", "vorschlag"].includes(a)) {
        if (a === "serie")
          check2(
            !await one(
              "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Fest'",
              id
            ),
            "Bereits teilweise abgerechnet"
          );
        return require_serie().action(db2, b, f, log, now);
      } else if (a === "auftrag_storno") {
        check2(!b.serienstatus, "Serienauftrag stattdessen beenden");
        check2(b.art === "Auftrag" && b.status === "Offen", "Kein offener Auftrag");
        check2(
          !await one(
            "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
            id
          ),
          "Zuerst Rechnungsentwurf verwerfen"
        );
        check2(
          !await one(
            "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Fest'",
            id
          ),
          "Zuerst Teilrechnungen stornieren"
        );
        details = need(f.grund);
        await upd({ status: "Storniert" });
      } else if (a === "abrechnen" || a === "beauftragen") {
        const angebot = a === "beauftragen";
        check2(!b.serienstatus, "Rechnungsvorschläge verwenden");
        check2(
          b.art === (angebot ? "Angebot" : "Auftrag") && b.status === "Offen",
          "Quelle nicht offen"
        );
        check2(
          !await one(
            "SELECT id FROM orderdesk_beleg WHERE quelle=$1 AND status='Entwurf'",
            id
          ),
          "Rechnungsentwurf bereits vorhanden"
        );
        const k = await get("kunde", b.kunde);
        const r = await save("beleg", {
          projekt: b.projekt,
          bearbeiter: b.bearbeiter,
          anrede: b.anrede,
          einleitung: b.einleitung,
          kunde: b.kunde,
          art: angebot ? "Auftrag" : "Rechnung",
          nksatz: angebot ? null : b.nksatz,
          status: "Entwurf",
          quelle: id,
          betreff: b.betreff,
          leistung: angebot ? null : str(f.leistung),
          anschrift: k.anschrift,
          hinweis: b.hinweis,
          datum: now,
          faellig: angebot ? null : plus(now, k.ziel ?? 14),
          version: 1,
          stufe: 0
        });
        await require_kette().kopie(db2, b, r.id, f, !angebot);
        await upd({});
        await log(
          id,
          angebot ? "Auftragsentwurf" : "Rechnungsentwurf",
          String(r.id)
        );
        await log(r.id, angebot ? "Aus Angebot" : "Aus Auftrag", b.nummer);
        return path(r);
      } else {
        check2(
          finance && b.art === "Rechnung" && b.status === "Fest",
          "Buchhaltung und festgeschriebene Rechnung erforderlich"
        );
        const pending = await one(
          "SELECT * FROM orderdesk_beleg_dokument WHERE beleg=$1 AND status='Erstellt'",
          id
        );
        if (a === "gegenbuchung") {
          const z = await get("zahlung", num2(f.zid));
          check2(z?.beleg === id && new Decimal(z.betrag).gt(0), "Zahlung prüfen");
          const referenz = "KORREKTUR:" + z.id;
          await save("zahlung", {
            beleg: id,
            datum: now,
            referenz,
            betrag: new Decimal(z.betrag).neg().toFixed(2)
          });
          details = referenz + " " + need(f.grund);
          await upd({ sperre: "Gegenbuchung prüfen: " + details });
        } else if (a === "zahlung") {
          check2(
            !String(f.referenz).trim().startsWith("KORREKTUR:"),
            "Reservierte Referenz"
          );
          const amount = dec(f.betrag);
          check2(
            amount.gt(0) && amount.lte(b.rest) && date(f.datum) <= now,
            "Zahlung oder Datum prüfen"
          );
          const z = await save("zahlung", {
            beleg: id,
            betrag: amount.toFixed(2),
            datum: f.datum,
            referenz: need(f.referenz, 160)
          });
          details = z.referenz + " / " + z.betrag;
          await upd({});
        } else if (a === "sperren") {
          details = str(f.sperre);
          await upd({ sperre: details });
        } else if (a === "storno") {
          check2(new Decimal(b.rest).eq(b.brutto), "Zahlungen zuerst klären");
          const old = JSON.parse(b.snapshot), totals = calc2(old.totals.lines, -1, old.b.nksatz);
          const r = await save("beleg", {
            projekt: b.projekt,
            bearbeiter: b.bearbeiter,
            debitorstand: b.debitorstand,
            kunde: b.kunde,
            art: "Storno",
            status: "Fest",
            quelle: id,
            betreff: need(f.grund),
            datum: now,
            leistung: b.leistung,
            anschrift: b.anschrift,
            nummer: await number("Storno", now),
            version: 1,
            netto: totals.netto,
            steuer: totals.steuer,
            brutto: totals.brutto
          });
          const s = { p: old.p, totals, b: { ...r, kn: b.kn, bezug: b.nummer } };
          await save("beleg", { snapshot: JSON.stringify(s) }, r.id);
          await doc(s, "Storno");
          await upd({ status: "Storniert" });
          details = r.nummer;
          await log(r.id, "Storno", f.grund);
          if (b.quelle && !b.periode)
            await write(
              "UPDATE orderdesk_beleg SET status='Offen',version=version+1 WHERE id=$1 AND status='Abgerechnet' AND mandant=$2",
              b.quelle,
              mandant
            );
        } else if (a === "verwerfen_mahnung") {
          check2(pending, "Kein Schreiben");
          await upd({});
        } else if (a === "mahnen" || a === "versandt") {
          const stage = (b.stufe || 0) + 1;
          check2(stages.includes(due(b, p, now)), "Nicht mahnfähig");
          if (a === "mahnen") {
            check2(!pending, "Schreiben bereits erstellt");
            const m = {
              stufe: stage,
              datum: now,
              frist: plus(now, intervals(p)[stage]),
              rest: b.rest
            };
            await doc(JSON.parse(b.snapshot), "Mahnung", stage, m);
            await upd({});
            details = stages[stage - 1];
          } else {
            check2(
              pending && pending.datum === now && pending.stufe === stage && new Decimal(pending.rest).eq(b.rest),
              "Schreiben veraltet. Verwerfen und neu erstellen."
            );
            await save("dokument", { status: "Versandt" }, pending.id);
            await upd({ stufe: stage, naechste: pending.frist });
            details = stages[stage - 1] + " / " + need(f.weg);
          }
        } else throw Error("Unbekannte Aktion");
        if (pending && [
          "zahlung",
          "gegenbuchung",
          "sperren",
          "storno",
          "verwerfen_mahnung"
        ].includes(a))
          await save(
            "dokument",
            { status: "Ungültig", stufe: -pending.id },
            pending.id
          );
      }
      await log(id, a, details);
      return path(b);
    }
    var path = (b) => (b.art === "Angebot" ? "Angebote" : b.art === "Auftrag" ? "Auftraege" : "Rechnungen") + "?b=" + b.id;
    module2.exports = { flow: flow2, right: right2, profile: profile2, path, num: num2 };
  }
});

// ui.js
var require_ui = __commonJS({
  "ui.js"(exports2, module2) {
    var { eur, calc: calc2, due, stages, Decimal, today } = require_core();
    var series = require_serie();
    var { tabs: tabs2 } = require_schema();
    var { path, profile: profile2, num: num2 } = require_workflow();
    var { query: query2 } = require_store();
    var e = (x) => String(x ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
    var link = (s, l) => `<a href="${e(require_namen().pfad(s))}">${e(l)}</a>`;
    var button = (s, l) => `<a class="btn btn-sm btn-outline-primary m-1" href="${e(require_namen().pfad(s))}">${e(l)}</a>`;
    var grid = (heads, rows) => `<div class="table-responsive"><table class="table table-hover align-middle"><thead><tr>${heads.split("|").map((x) => "<th>" + x + "</th>").join(
      ""
    )}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("") || '<tr><td colspan="12">Keine Einträge</td></tr>'}</tbody></table></div>`;
    var input = (name, title, val = "", type = "text", req = true) => `<label class="d-block mb-2">${e(title)}${type === "area" ? `<textarea class="form-control" name="${name}" ${req ? "required" : ""}>${e(val)}</textarea>` : `<input class="form-control" type="${type}" name="${name}" value="${e(val)}" ${req ? "required" : ""}>`}</label>`;
    var opt = (n, t, v) => input(n, t, v, "text", false);
    var hidden = (n, v) => `<input type="hidden" name="${n}" value="${e(v)}">`;
    var select = (n, list) => `<select required name="${n}" class="form-select mb-2">${list.map((x) => `<option value="${e(x[0])}">${e(x[1])}</option>`).join("")}</select>`;
    var popup = (title, content) => `<button type="button" class="btn btn-sm btn-outline-primary m-1" onclick="this.nextElementSibling.showModal()">${e(title)}</button><dialog style="width:min(94vw,660px);max-height:90vh;border:1px solid #abbaca;border-radius:12px;padding:24px;color:#183145"><button type="button" style="float:right" class="btn btn-light" onclick="this.closest('dialog').close()">Schließen</button><h4>${e(title)}</h4><hr>${content}</dialog>`;
    module2.exports = async function ui(db2, role, tab, req, smb2) {
      const admin = role === "Admin", { finance, edit, stamm } = require_rollen().darf(role);
      if (tab === "Einstellungen" && !admin) return "Administration erforderlich";
      const { rows, one, get } = db2, q = req.query || {}, p = await profile2(db2), token = req.csrfToken?.() || "";
      function form(a, label, fields = "", b = {}, action = "aktion") {
        return `<form style="display:inline-block;vertical-align:top;${fields ? "width:100%" : ""}" method="post" action="/orderdesk/${action}">${hidden("_csrf", token) + hidden("aktion", a) + hidden("id", b.id || 0) + hidden("version", b.version || 0) + fields}<button class="btn btn-sm btn-primary m-1" type="submit">${e(label)}</button></form>`;
      }
      const pop = (a, title, fields, b, submit = "Speichern") => popup(title, form(a, submit, fields, b));
      const wahl = (name, label, options, value) => '<label class="d-block mb-2">' + e(label) + '<select name="' + e(name) + '" class="form-select form-control">' + options.map(
        ([v, t]) => '<option value="' + e(v) + '" ' + (String(value ?? "") === String(v) ? "selected" : "") + ">" + e(t) + "</option>"
      ).join("") + "</select></label>";
      const nkfeld = (x) => wahl(
        "nk",
        "Nebenkosten anwenden",
        [
          ["nein", "Nein"],
          ["ja", "Ja"]
        ],
        x.nk || "nein"
      );
      const adresse = (x) => {
        const legacy = x.anschrift && !x.strasse;
        return input("strasse", "Straße und Hausnummer", x.strasse, "text", !legacy) + input("plz", "PLZ", x.plz, "text", !legacy) + input("ort", "Ort", x.ort, "text", !legacy) + input("land", "Land", x.land || "Deutschland") + (legacy ? input(
          "anschrift",
          "Bisherige Anschrift · bleibt bis zur Eingabe der Einzelangaben erhalten",
          x.anschrift,
          "area",
          false
        ) : "");
      };
      let h = '<div class="orderdesk-mandant"><b>' + e(p.name || "Ersteinrichtung") + "</b> " + (db2.choices.length > 1 ? '<form data-wechsel method="get" style="display:inline-flex;gap:.5rem;align-items:center">' + wahl(
        "m",
        "Mandant",
        db2.choices.map((x) => [x.id, x.kuerzel || x.name || x.id]),
        db2.mandant
      ) + '<button class="btn btn-sm btn-outline-primary">Wechseln</button></form>' : "") + '</div><div style="max-width:1280px;margin:auto;padding:12px"><h2>' + e(tabs2[tab]) + "</h2>";
      h += "<style>body:not(.ft-site) .orderdesk-mandant+div:not(.wrap) .orderdesk-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:1rem;margin:1rem 0}body:not(.ft-site) .orderdesk-mandant+div:not(.wrap) .orderdesk-metrics>div{border:1px solid var(--bs-border-color,#ced8df);border-radius:6px;padding:1rem}body:not(.ft-site) .orderdesk-mandant+div:not(.wrap) .orderdesk-metrics strong{display:block;font-size:1.5rem}.orderdesk-mandant+div dialog .form-control{max-width:100%}</style>";
      if (p.testlauf)
        h += '<div class="alert alert-warning"><b>Alter Testmodus aktiv</b> · Der neue Reset löscht sämtliche Daten aller Firmen außer der Einrichtung.</div>';
      if (!p.name)
        h += '<div class="alert alert-warning">Vor dem Abschluss bitte das Ausstellerprofil einrichten.</div>';
      const search = String(q.s || "").slice(0, 100), term = "%" + search + "%", page = Math.min(1e4, num2(q.seite || 0)), limit = " LIMIT 51 OFFSET " + page * 50;
      const finder = `<form method="get" class="input-group mb-3 mt-2"><input name="s" class="form-control" placeholder="Nummer, Name oder Suchbegriff" value="${e(search)}"><button class="btn btn-secondary">Suchen</button></form>`;
      const pages = (arr) => [page > 0 ? -1 : 0, arr.length > 50 ? 1 : 0].filter(Boolean).map(
        (x) => button(
          tab + "?s=" + encodeURIComponent(search) + "&seite=" + (page + x) + (tab === "Kunden" ? "&filter=" + encodeURIComponent(q.filter || "") : ""),
          x < 0 ? "Zurück" : "Weiter"
        )
      ).join("");
      const list = (arr) => grid(
        "Beleg|Datum|Debitor|Betreff|Status|Netto",
        arr.map((b) => [
          link(path(b), b.nummer || b.art + " #" + b.id),
          e(b.datum),
          link("Kunden?k=" + b.kunde, (b.debitor || b.kn) + " · " + b.name),
          e(b.betreff),
          e(b.status),
          b.netto != null ? eur(b.netto) : ""
        ])
      );
      const customer = (x) => pop(
        "kunde",
        x.id ? "Debitor bearbeiten" : "Debitor anlegen",
        input(
          "nummer",
          "Kundennummer (Kimai / Facility / IT-Hau)",
          x.nummer
        ).replace("<input ", x.id ? "<input readonly " : "<input ") + opt(
          "debitor",
          "Debitorennummer · bei 90xxxx leer lassen: automatisch 1xxxx",
          x.debitor
        ).replace("<input ", x.debitor ? "<input readonly " : "<input ") + input("name", "Firma", x.name) + adresse(x) + opt("email", "E-Mail", x.email) + opt("ustid", "USt-ID", x.ustid) + input("ziel", "Zahlungsziel in Tagen", x.ziel ?? 14) + opt("sperre", "Mahnsperre: Grund, leer hebt auf", x.sperre),
        x
      );
      const create = (x, art) => pop(
        "neu",
        art + " anlegen",
        hidden("kunde", x.id) + hidden("art", art) + input("betreff", "Betreff") + (art === "Rechnung" ? opt("leistung", "Leistungszeitraum") : ""),
        {},
        "Entwurf anlegen"
      );
      if (tab === "Einstellungen" && admin) {
        const vorlagen = await db2.papiere?.() || [];
        const profilfelder = (x) => input("name", "Firma", x.name) + input("kuerzel", "Kürzel", x.kuerzel).replace(
          "<input ",
          x.kuerzel ? "<input readonly " : "<input "
        ) + adresse(x) + opt("email", "Rechnungs-E-Mail", x.email) + opt("ustid", "USt-ID", x.ustid) + input("steuer", "Steuernummer oder USt-ID", x.steuer) + input("bank", "Bankverbindung", x.bank) + wahl(
          "besteuerung",
          "Buchhaltung",
          [
            ["Bilanz", "Bilanz"],
            ["Ist", "Ist"]
          ],
          x.besteuerung
        ) + (x.id ? wahl(
          "aktiv",
          "Aktiv",
          [
            ["ja", "Ja"],
            ["nein", "Nein"]
          ],
          x.aktiv
        ) : "") + wahl(
          "briefkopf",
          "Briefpapier",
          [
            ["Standard", "Standard aus Profil"],
            ["PDF", "PDF-Vorlage"],
            ["GEU", "GEU · mitgeliefertes PDF"]
          ],
          x.briefkopf
        ) + "<p>Leeres PDF unter Dateien → Briefpapier hochladen (A4 hoch, 1–2 Seiten, max. 5 MiB). Anschließend PDF-Vorlage wählen.</p>" + wahl(
          "papierid",
          "PDF-Datei",
          [
            [
              "",
              x.papierid ? "Gespeicherte Kopie behalten (#" + x.papierid + ")" : "Datei wählen"
            ],
            ...vorlagen.map((z) => [z.id, z.filename + " · #" + z.id])
          ],
          ""
        ) + input(
          "intervalle",
          "Karenztage und vier Zahlungsfristen",
          x.intervalle || "3,10,10,14,7"
        );
        h += "<h4>Firmen (Mandanten)</h4>" + grid(
          "Kürzel|Firma|Buchhaltung|Aktiv|Briefpapier|Aktion",
          db2.choices.map((x) => [
            e(x.kuerzel),
            e(x.name),
            e(x.besteuerung || "Bilanz"),
            x.aktiv === "nein" ? "Nein" : "Ja",
            e(x.briefkopf || "Standard"),
            x.id === p.id ? pop(
              "profil",
              p.name ? "Bearbeiten" : "Einrichten",
              profilfelder(p)
            ) : button("Einstellungen?m=" + x.id, "Öffnen")
          ])
        );
        if (p.name) h += pop("firma_neu", "Mandant anlegen", profilfelder({}));
        for (const v of await db2.vorlagen())
          h += pop(
            p.name ? "firma_neu" : "profil",
            "Aus InvoiceDesk übernehmen: " + v.kuerzel,
            "<p>Einmalige Kopie der Firmendaten. Bitte Adresse, Steuerangaben und Bankverbindung prüfen. Keine Rechteübernahme.</p>" + profilfelder(v)
          );
        if (p.papier || p.briefkopf === "GEU")
          h += '<a class="btn btn-sm btn-outline-primary" target="_blank" href="/orderdesk/papier?id=' + p.id + '">Briefpapier prüfen</a>';
        h += "<h4>" + e(p.kuerzel || "Ersteinrichtung") + " · Rechte und Nummernkreise</h4>";
        h += "<hr>" + pop(
          "kreis",
          "Nummernkreis anheben",
          input("kennung", "Kreis, z. B. RE-2026") + input("wert", "Letzte vergebene Zahl")
        );
        h += grid(
          "Kreis|Zuletzt|Vorgabe nach Reset",
          (await rows("SELECT * FROM orderdesk_nummernkreis")).map((x) => [
            e(x.kennung),
            x.wert,
            x.startwert ?? 0
          ])
        );
        const personen = await db2.personen(), rollen = await db2.zuordnungen(), namen = require_rollen().namen;
        const label = (x) => [x.vorname, x.name].filter(Boolean).join(" ") || x.email;
        const auswahl = personen.filter((x) => !x.disabled).map((x) => [
          x.id,
          label(x) + (x.sign ? " (" + x.sign + ")" : "") + (label(x) !== x.email ? " · " + x.email : "")
        ]);
        const person = (id) => {
          const x = personen.find((x2) => x2.id === id);
          return x ? label(x) : "Nicht verfügbar";
        };
        const scope = wahl(
          "alle",
          "Geltung",
          [
            ["nein", "Nur " + (p.name || "aktuelle Firma")],
            ["ja", "Alle Firmen einschließlich künftiger"]
          ],
          "nein"
        );
        const felder = (vertretung = false, id = "") => wahl(
          "benutzer",
          vertretung ? "Vertretung durch" : "Person",
          [["", "Bitte wählen"], ...auswahl],
          id
        ) + (vertretung ? wahl(
          "vertreten",
          "Vertretung für",
          [["", "Bitte wählen"], ...auswahl],
          ""
        ) : "") + scope + wahl(
          "rolle",
          "Rolle",
          [...namen, vertretung ? "Alle Rollen" : "Kein Zugriff"].map((x) => [
            x,
            x
          ]),
          "Lesen"
        ) + input("von", "Gültig ab", "", "date", vertretung) + input("bis", "Gültig bis einschließlich", "", "date", vertretung);
        h += "<h4>Personen</h4><p>Personen werden in der Saltcorn-Benutzerverwaltung gepflegt. Firmenrollen gelten ausschließlich für orderDesk.</p>" + grid(
          "Vorname|Name|Kürzel|E-Mail|Rolle für " + e(p.kuerzel || "diese Firma"),
          personen.map((x) => [
            e(x.vorname),
            e(x.name),
            e(x.sign),
            e(x.email),
            x.disabled ? "Inaktiv" : pop("firmenrolle", "Rolle zuweisen", felder(false, x.id))
          ])
        );
        h += "<h4>Firmenrollen und Vertretungen</h4><p>Mehrere Rollen ergänzen sich. Kein Zugriff sperrt die Firma. Die Vertretung erhält nur direkt zugewiesene Rollen der vertretenen Person.</p>" + pop("firmenrolle", "Firmenrolle hinzufügen", felder()) + pop("firmenrolle", "Vertretung einrichten", felder(true)) + grid(
          "Person|Firma|Rolle|Vertretung für|Von|Bis|Aktion",
          rollen.map((x) => [
            e(person(x.benutzer)),
            x.alle === "ja" ? "Alle Firmen" : e(p.kuerzel),
            e(x.rolle) + (x.alt ? " (Bestand)" : ""),
            x.vertreten ? e(person(x.vertreten)) : "",
            e(x.von),
            e(x.bis),
            pop(
              "entziehen",
              "Entfernen",
              hidden("alt", x.alt ? "ja" : "nein") + "<p>" + e(person(x.benutzer)) + " · " + e(x.rolle) + " · " + (x.alle === "ja" ? "alle Firmen" : e(p.kuerzel)) + " entfernen? Weitere Rechte oder Sperren können wirksam werden.</p>",
              x,
              "Zuordnung entfernen"
            )
          ])
        );
        h += "SMB: " + (smb2 ? "konfiguriert" : "nicht aktiv");
        const reset = require_reset(), stand = await reset.vorschau(db2);
        if (q.reset === "ok")
          h += '<p class="alert alert-success">Alle Firmen wurden zurückgesetzt. Die Einrichtung ist erhalten.</p>';
        const warnung = "<p><b>Alle Firmen, auch inaktive:</b> " + e(stand.firmen.join(", ")) + ". Die aktuelle Firmenauswahl schränkt den Reset nicht ein.</p><p>Alle Belege einschließlich Archiv, Debitoren, Ansprechpartner, Artikel, Zahlungen, PDFs, Protokolle und Importzuordnungen werden unwiderruflich gelöscht. Auch unmarkierte und echte Daten sind betroffen.</p><p>Erhalten bleiben nur die Einrichtung mit Firmen, Briefpapier, Personen, Rollen, Vertretungen und " + stand.vorgaben + " hinterlegten Nummernvorgaben. Laufende Zähler werden zurückgesetzt. InvoiceDesk und andere Plugins bleiben unverändert.</p>";
        const liste = grid(
          "Daten aller Firmen|Anzahl",
          Object.entries(stand.counts).map(([k, v]) => [e(k), v])
        );
        h += "<hr><h4>Ende der Testphase</h4>" + warnung + liste + pop(
          "testreset",
          "Alle Bewegungsdaten zurücksetzen",
          warnung + liste + (stand.smb ? wahl(
            "smb",
            "Externe SMB-Dateien: " + stand.smb,
            [
              ["", "Bitte wählen"],
              ["nein", "Dateien behalten und Pfade anzeigen"],
              ["ja", "Zugehörige Dateien mit passender Prüfsumme löschen"]
            ],
            ""
          ) : "") + hidden("stand", stand.hash) + '<label style="display:block"><input type="checkbox" name="sicherung" value="ja" required style="width:auto"> Ich habe die Daten aller Firmen gesichert und die Folgen geprüft.</label>' + input("bestaetigung", "Zur Bestätigung eingeben: " + reset.code),
          {},
          "Daten aller Firmen endgültig löschen"
        );
      } else if (tab === "Vorschlaege") {
        const list2 = await series.proposals(db2), now = today();
        const ready = (x) => x.serienstatus === "Aktiv" && x.ok && x.von <= now && !x.entwurf;
        const due2 = list2.filter(ready), later = list2.filter((x) => !ready(x));
        h += "<p>Stand " + e(now) + " · Pro Auftrag wird die nächste offene Periode angezeigt. Erst nach Prüfung festschreiben.</p>";
        h += '<div class="orderdesk-metrics"><div>Fällige Perioden<strong>' + due2.length + "</strong></div><div>Netto der Vorschläge<strong>" + eur(due2.reduce((n, x) => n.plus(x.netto), new Decimal(0))) + "</strong></div><div>In Bearbeitung<strong>" + list2.filter((x) => x.entwurf).length + "</strong></div></div>";
        for (const [title, arr] of [
          ["Jetzt abrechnen", due2],
          ["Entwürfe, kommende Termine und Pausen", later]
        ]) {
          h += "<h4>" + title + "</h4>" + grid(
            "Auftrag|Debitor|Leistung|Zeitraum|Netto|Aktion",
            arr.map((x) => [
              link(path(x), x.nummer),
              link(
                "Kunden?k=" + x.kunde,
                (x.debitor || "Nr. fehlt") + " · " + x.name
              ),
              e(x.betreff),
              e(series.service(x)),
              eur(x.netto),
              x.entwurf ? button("Rechnungen?b=" + x.entwurf, "Entwurf öffnen") : x.serienstatus === "Pausiert" ? "Pausiert" : !ready(x) ? "Geplant" : !x.debitor ? "Nummer fehlt" : edit ? form(
                "vorschlag",
                "Entwurf erstellen",
                hidden("periode", x.von),
                x
              ) : "Fällig"
            ])
          );
        }
      } else if (tab === "Kunden" && !q.k) {
        const filter = String(q.filter || "");
        const offen = "(k.debitor IS NULL OR (k.nummer ~ '^90[0-9]{4}$' AND k.debitor <> '1'||right(k.nummer,4)))";
        const fehlt = "NOT EXISTS(SELECT 1 FROM orderdesk_ansprechpartner a WHERE a.kunde=k.id)";
        const stats = await one(
          "SELECT count(*) gesamt,count(*) FILTER(WHERE " + offen + ") pruefen,count(*) FILTER(WHERE " + fehlt + ") ohne FROM orderdesk_debitor_firma k"
        );
        const suchregel = "(k.name ILIKE $1 OR k.email ILIKE $1 OR k.nummer ILIKE $1 OR k.debitor ILIKE $1 OR EXISTS(SELECT 1 FROM orderdesk_import_zuordnung a WHERE a.kunde=k.id AND a.nummer ILIKE $1) OR EXISTS(SELECT 1 FROM orderdesk_ansprechpartner a WHERE a.kunde=k.id AND concat_ws(' ',a.name,a.email,a.telefon,a.mobil,a.funktion,a.position,a.abteilung,a.personennr) ILIKE $1))";
        const arr = await rows(
          "SELECT k.*,(SELECT count(*) FROM orderdesk_ansprechpartner a WHERE a.kunde=k.id) personen," + offen + " pruefen FROM orderdesk_debitor_firma k WHERE " + suchregel + (filter === "offen" ? " AND " + offen : filter === "ohne" ? " AND " + fehlt : "") + " ORDER BY k.name,k.id" + limit,
          term
        );
        h += '<div class="orderdesk-metrics"><div>' + link("Kunden", "Firmen") + "<strong>" + stats.gesamt + "</strong></div><div>" + link("Kunden?filter=offen", "Nummer prüfen") + "<strong>" + stats.pruefen + "</strong></div><div>" + link("Kunden?filter=ohne", "Ohne Ansprechpartner") + "<strong>" + stats.ohne + '</strong></div></div><div style="margin:1rem 0">' + (stamm ? customer({}) : "") + (filter || search ? button("Kunden", "Alle Firmen") : "") + "</div>" + (filter === "offen" ? "<h4>Nummer prüfen</h4>" : filter === "ohne" ? "<h4>Ohne Ansprechpartner</h4>" : "") + finder.replace(
          "Nummer, Name oder Suchbegriff",
          "Firma, Debitor, Kundennummer, Person, Funktion oder E-Mail"
        ).replace("</form>", hidden("filter", filter) + "</form>") + grid(
          "Debitor|Firma|Kundennr.|Ansprechpartner|E-Mail|Mahnsperre",
          arr.slice(0, 50).map((k) => [
            link("Kunden?k=" + k.id, k.debitor || "Offen") + (k.pruefen ? ' <span class="badge text-bg-warning">Prüfen</span>' : ""),
            link("Kunden?k=" + k.id, k.name),
            e(k.nummer),
            link("Kunden?k=" + k.id, k.personen),
            e(k.email),
            e(k.sperre)
          ])
        ) + pages(arr);
      } else if (tab === "Kunden") {
        const k = await get("kunde", num2(q.k));
        if (!k) return "Kunde fehlt";
        h += button("Kunden", "Alle Firmen") + "<h4>" + e(
          k.name + " · Debitor " + (k.debitor || "noch offen") + " · Kundennr. " + k.nummer
        ) + '</h4><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:1rem;padding:1.2rem;border:1px solid #ccd8dd;border-radius:10px;margin:1rem 0"><div><b>Rechnungsanschrift</b><div style="white-space:pre-line">' + e(k.anschrift) + "</div></div><div><b>Firma</b><br>" + e(k.email || "Keine E-Mail hinterlegt") + "<br>USt-ID: " + e(k.ustid || "Nicht hinterlegt") + "</div><div><b>Zahlungsziel</b><br>" + e(k.ziel) + " Tage<br>" + (k.sperre ? "Mahnsperre: " + e(k.sperre) : "Keine Mahnsperre") + "</div></div>";
        const zielnr = require_debitor().nummer(k.nummer, null);
        if (zielnr && k.debitor !== zielnr) {
          h += '<div class="alert alert-warning">Vorgesehene Debitorennummer: ' + e(zielnr) + ". " + (admin && (!k.debitor || k.debitor === k.nummer) ? pop(
            "umstellen",
            "Nummer umstellen",
            "<p>Für alle Mandanten auf " + e(zielnr) + " umstellen? Bestehende Dokumente bleiben unverändert.</p>" + hidden("zielnr", zielnr),
            k,
            "Für alle Mandanten bestätigen"
          ) : "Bitte durch die Administration prüfen lassen.") + "</div>";
        }
        const contact = (x) => pop(
          "kontakt",
          x.id ? "Bearbeiten" : "Ansprechpartner hinzufügen",
          hidden("kunde", k.id) + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));column-gap:1rem">' + opt("anrede", "Anrede", x.anrede) + opt("titel", "Titel", x.titel) + opt("vorname", "Vorname", x.vorname) + input(
            "nachname",
            "Name (Nachname)",
            x.nachname || (!x.vorname ? x.name : "")
          ) + opt("briefanrede", "Briefanrede", x.briefanrede) + opt("abteilung", "Abteilung", x.abteilung) + opt("position", "Position", x.position) + opt("funktion", "Funktion / Zuständigkeit", x.funktion) + opt("email", "E-Mail", x.email) + opt("telefon", "Telefon", x.telefon) + opt("mobil", "Mobil", x.mobil) + opt(
            "personennr",
            "IT-Hau-Personennummer (nur Referenz)",
            x.personennr
          ) + "</div>",
          x
        );
        if (stamm) h += customer(k) + contact({});
        if (edit)
          h += create(k, "Angebot") + create(k, "Auftrag") + create(k, "Rechnung");
        h += "<h4>Ansprechpartner</h4>" + grid(
          "Person und Briefanrede|Abteilung / Position|Funktion|Kontaktdaten|IT-Hau Person|",
          (await rows(
            "SELECT * FROM orderdesk_ansprechpartner WHERE kunde=$1 ORDER BY name,id",
            k.id
          )).map((x) => [
            "<b>" + e([x.anrede, x.titel, x.name].filter(Boolean).join(" ")) + "</b><br>" + e(x.briefanrede),
            [x.abteilung, x.position].filter(Boolean).map(e).join("<br>"),
            e(x.funktion),
            [x.email, x.telefon, x.mobil].filter(Boolean).map(e).join("<br>"),
            e(x.personennr),
            stamm ? contact(x) : ""
          ])
        );
        h += "<h4>Beleggeschichte</h4>" + list(
          await rows(
            query2 + "WHERE b.kunde=$1 ORDER BY b.datum DESC,b.id DESC",
            k.id
          )
        );
      } else if (tab === "Artikel") {
        const article = (x) => pop(
          "artikel",
          x.id ? "Bearbeiten" : "Artikel anlegen",
          input("nummer", "Artikelnummer", x.nummer) + input("name", "Leistung", x.name) + input("einheit", "Einheit", x.einheit) + input("preis", "Einzelpreis netto", x.preis) + input("steuer", "USt %", x.steuer ?? 19) + nkfeld(x) + wahl(
            "aktiv",
            "Aktiv",
            [
              ["ja", "Ja"],
              ["nein", "Nein"]
            ],
            x.aktiv ?? "ja"
          ),
          x
        );
        const arr = await rows(
          "SELECT * FROM orderdesk_artikel WHERE name ILIKE $1 OR nummer ILIKE $1 ORDER BY nummer" + limit,
          term
        );
        const staende = await rows(
          "SELECT * FROM orderdesk_artikel_historie WHERE artikel=ANY($1::int[]) ORDER BY version DESC",
          arr.slice(0, 50).map((x) => x.id)
        );
        const historie = (x) => {
          const versionen = staende.filter((r) => r.artikel === x.id);
          const felder = {
            nummer: "Nummer",
            name: "Leistung",
            einheit: "Einheit",
            preis: "Preis netto",
            steuer: "USt %",
            nk: "Nebenkosten",
            aktiv: "Aktiv"
          };
          return popup(
            "Historie",
            "<h5>" + e(x.nummer + " · " + x.name) + "</h5>" + versionen.map((r, i) => {
              const alt = versionen[i + 1];
              return "<hr><b>Version " + r.version + (i === 0 ? " · aktuell" : "") + "</b> · " + e(
                new Date(r.zeit).toLocaleString("de-DE", {
                  timeZone: "Europe/Berlin"
                })
              ) + " · " + (r.benutzer ? "Benutzer #" + e(r.benutzer) : "System / Übernahme") + grid(
                alt ? "Feld|Vorher|Danach" : "Feld|Ausgangsstand",
                Object.entries(felder).filter(([k]) => !alt || alt[k] !== r[k]).map(([k, label]) => [
                  label,
                  ...alt ? [e(alt[k])] : [],
                  e(r[k])
                ])
              );
            }).join("")
          );
        };
        h += "<p>Nur aktive Artikel stehen für neue Positionen zur Auswahl. Bestehende Belege behalten ihre Version.</p>" + (stamm ? article({}) : "") + finder + grid(
          "Nr.|Artikel|Einheit|Preis netto|USt %|NK|Status|Version|",
          arr.slice(0, 50).map((x) => [
            e(x.nummer),
            e(x.name),
            e(x.einheit),
            e(x.preis),
            e(x.steuer),
            x.nk === "ja" ? "Ja" : "Nein",
            x.aktiv === "ja" ? "Aktiv" : "Inaktiv",
            x.version,
            (stamm ? article(x) : "") + historie(x)
          ])
        ) + pages(arr);
      } else if (tab === "Mahnen") {
        const arr = await rows(
          query2 + "WHERE b.art='Rechnung' AND b.status='Fest' ORDER BY b.faellig,b.id"
        );
        const open = arr.filter((x) => new Decimal(x.rest).gt(0));
        const ready = open.filter((x) => stages.includes(due(x, p)));
        h += `<p>${open.length} offen · Rest brutto ${eur(open.reduce((sum, x) => sum.plus(x.rest), new Decimal(0)))} · <strong>${ready.length} fällig für Schreiben</strong></p><p>Erst Zahlungseingänge prüfen. Versand erfolgt manuell. Importierte Archivbelege sind ausgeschlossen.</p>`;
        for (const [label, a] of [
          ["Vorschläge", ready],
          [
            "Fristen, Sperren und Nachprüfung",
            open.filter((x) => !stages.includes(due(x, p)))
          ]
        ])
          h += "<h4>" + label + "</h4>" + grid(
            "Rechnung|Kunde|Fällig|Rest brutto|Stufe|Letzte Frist|Nächster Schritt",
            a.map((b) => [
              link(path(b), b.nummer),
              e(b.name),
              e(b.faellig),
              eur(b.rest),
              b.stufe,
              e(b.naechste),
              e(due(b, p))
            ])
          );
      } else if (!q.b) {
        const arr = await rows(
          query2 + "WHERE b.art" + (tab === "Auftraege" ? "='Auftrag'" : tab === "Angebote" ? "='Angebot'" : " NOT IN ('Angebot','Auftrag')") + " AND (k.name ILIKE $1 OR k.nummer ILIKE $1 OR k.debitor ILIKE $1 OR b.nummer ILIKE $1 OR b.betreff ILIKE $1 OR b.status ILIKE $1) ORDER BY b.id DESC" + limit,
          term
        );
        h += button("Kunden", "Neu aus Kundenakte") + finder + list(arr.slice(0, 50)) + pages(arr);
      } else {
        const b = await one(query2 + "WHERE b.id=$1", num2(q.b));
        if (!b) return "Beleg fehlt";
        const draft = b.status === "Entwurf" && edit;
        h += "<h4>" + e(b.art + " " + (b.nummer || "#" + b.id) + " · " + b.status) + "</h4>" + link("Kunden?k=" + b.kunde, (b.debitor || b.kn) + " " + b.name) + "<p>" + e(
          b.datum + " | " + b.betreff + (b.art === "Rechnung" ? " | " + (b.leistung || "Leistungszeitraum fehlt") : "")
        ) + "</p><pre>" + e(b.anschrift) + "</pre><p>" + e(b.hinweis) + "</p>";
        if (b.quelle) {
          const x = await get("beleg", b.quelle);
          if (x) h += link(path(x), "Bezug: " + (x.nummer || x.id));
        }
        const lines = await rows(
          "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
          b.id
        );
        const positionsfelder = (x) => hidden("pid", x.id || 0) + input("sortierung", "Reihenfolge", x.sortierung ?? lines.length + 1) + opt("pos", "Druckposition, z. B. 2.1.1 oder NK", x.pos) + input("text", "Leistung", x.text, "area") + input("menge", "Menge", x.menge ?? 1) + input("einheit", "Einheit", x.einheit || "Stk") + input("preis", "Preis netto", x.preis) + input("rabatt", "Rabatt %", x.rabatt || 0) + input("steuer", "USt %", x.steuer ?? 19) + nkfeld(x);
        const pos = (x) => pop(
          "position",
          x.id ? "Ändern" : "Position erfassen",
          positionsfelder(x),
          b
        );
        if (draft) {
          const personen = await rows(
            "SELECT id,name,briefanrede FROM orderdesk_ansprechpartner WHERE kunde=$1 AND COALESCE(briefanrede,'')<>'' ORDER BY name",
            b.kunde
          );
          h += pop(
            "kopf",
            "Kopf bearbeiten",
            input("betreff", "Betreff", b.betreff) + opt("projekt", "Projektnummer / Zeichen", b.projekt) + opt("bearbeiter", "Bearbeitet von / Durchwahl", b.bearbeiter) + opt("anrede", "Briefanrede", b.anrede) + (personen.length ? "Anrede aus Firmenkontakt übernehmen" + select("kontakt", [
              ["", "Eingabe beibehalten"],
              ...personen.map((x) => [
                x.id,
                x.name + " · " + x.briefanrede
              ])
            ]).replace("select required", "select") : "") + input("einleitung", "Einleitung", b.einleitung, "area", false) + input("anschrift", "Empfänger", b.anschrift, "area") + (b.art === "Rechnung" ? input("leistung", "Leistungszeitraum", b.leistung) : "") + input("datum", "Datum", b.datum, "date") + (b.art === "Rechnung" ? input("faellig", "Fällig am", b.faellig, "date") : "") + input("hinweis", "Hinweis", b.hinweis, "area", false),
            b
          ) + (b.quelle && b.art === "Rechnung" ? "" : pos({}));
          const arts = b.quelle && b.art === "Rechnung" ? [] : await rows(
            "SELECT * FROM orderdesk_artikel WHERE aktiv='ja' ORDER BY nummer"
          );
          if (arts.length)
            h += popup(
              "Aus Artikelstamm",
              `<select class="form-select" onchange="const f=this.nextElementSibling;const o=this.selectedOptions[0];for(const k of ['text','preis','steuer','einheit','nk','artikel','revision']) f.elements[k].value=o.dataset[k]||''"><option>Leistung wählen</option>${arts.map((x) => `<option data-revision="${x.version}" data-artikel="${x.id}" data-nk="${e(x.nk || "nein")}" data-text="${e(x.name)}" data-preis="${e(x.preis)}" data-steuer="${e(x.steuer)}" data-einheit="${e(x.einheit)}">${e(x.nummer + " · " + x.name)}</option>`).join("")}</select>` + form(
                "position",
                "Übernehmen",
                positionsfelder({}) + hidden("artikel", "") + hidden("revision", ""),
                b
              )
            );
        }
        h += grid(
          "Pos.|Text|Menge|Preis netto|Rabatt %|USt %|NK|",
          lines.map((x) => [
            e(x.pos || x.sortierung),
            e(x.text) + (x.artikelversion ? "<br><small>Artikel " + e(x.artikelnummer) + " · Version " + e(x.artikelversion) + "</small>" : ""),
            e(x.menge + " " + x.einheit),
            e(x.preis),
            e(x.rabatt),
            e(x.steuer),
            x.nk === "ja" ? "Ja" : "Nein",
            draft ? pos(x) + form("entfernen", "Entfernen", hidden("pid", x.id), b) : ""
          ])
        );
        const t = b.status === "Entwurf" && lines.length ? calc2(lines, 1, b.nksatz) : b;
        if (lines.some((z2) => z2.nk === "ja")) {
          h += "<p>Nebenkosten: " + (b.nksatz == null ? "Satz noch festlegen" : e(b.nksatz) + " %") + (t.nk ? " · " + eur(t.nk) + " netto" : "") + "</p>";
          if (draft && !b.periode)
            h += pop(
              "nk",
              "Nebenkosten festlegen",
              input(
                "nksatz",
                "Satz in % auf markierte Nettopositionen nach Rabatt · 0 für Verzicht",
                b.nksatz ?? ""
              ),
              b
            );
        }
        if (t.brutto)
          h += "<h5>Netto " + eur(t.netto) + " · Steuer " + eur(t.steuer) + " · Brutto " + eur(t.brutto) + "</h5>";
        if (draft) {
          if (lines.length && !t.nkOffen)
            h += `<a class="btn btn-outline-primary" target="_blank" href="/orderdesk/vorschau?id=${b.id}">PDF-Vorschau</a>` + pop(
              "fest",
              "Festschreiben",
              "<p>Endgültige Nummer vergeben und Inhalt sperren?</p>",
              b,
              "Verbindlich festschreiben"
            );
          h += pop(
            "verwerfen",
            "Entwurf verwerfen",
            "<p>Entwurf schließen?</p>",
            b,
            "Verwerfen"
          );
        }
        if (b.serienstatus)
          h += "<p>Regelauftrag · " + e(b.serienstatus) + " · alle " + b.rhythmus + " " + e(b.einheit) + " · ab " + e(b.starttag) + (b.endtag ? " · letzter Termin " + e(b.endtag) : "") + " · " + b.folge + " abgerechnet</p>";
        if (edit && b.status === "Offen" && b.serienstatus)
          h += button("Vorschlaege", "Rechnungsvorschläge") + form(
            b.serienstatus === "Aktiv" ? "pause" : "fortsetzen",
            b.serienstatus === "Aktiv" ? "Pausieren" : "Fortsetzen",
            "",
            b
          ) + pop(
            "beenden",
            "Serie beenden",
            "Weitere Termine dauerhaft beenden?",
            b,
            "Beenden"
          );
        if (edit && b.status === "Offen" && b.art === "Angebot")
          h += form("beauftragen", "Auftrag aus Angebot erstellen", "", b);
        if (edit && b.status === "Offen" && b.art === "Auftrag" && !b.serienstatus) {
          const offen = await require_kette().rest(db2, b);
          h += pop(
            "serie",
            "Regelauftrag einrichten",
            input(
              "starttag",
              "Erste Abrechnung und Periodenbeginn",
              today(),
              "date"
            ) + input("rhythmus", "Alle (Anzahl)", 1, "number") + select("einheit", [
              ["Monate", "Monate"],
              ["Wochen", "Wochen"],
              ["Tage", "Tage"]
            ]) + input(
              "endtag",
              "Letzter zulässiger Abrechnungstermin",
              "",
              "date",
              false
            ) + "<p>Quartal = 3 Monate, Jahr = 12 Monate. Preis gilt je voller Periode.</p>",
            b,
            "Aktivieren"
          ) + pop(
            "abrechnen",
            "Teil- oder Gesamtrechnung",
            input("leistung", "Leistungszeitraum der Rechnung") + "<p>Offene Mengen sind vorbelegt. Für später abzurechnende Positionen 0 eingeben.</p>" + offen.map(
              (z2) => input(
                "menge_" + z2.id,
                z2.text + " · offen: " + z2.frei.toString() + " " + z2.einheit,
                z2.frei.toString()
              )
            ).join(""),
            b,
            "Rechnungsentwurf erzeugen"
          ) + pop(
            "auftrag_storno",
            "Auftrag stornieren",
            input("grund", "Begründung"),
            b,
            "Stornieren"
          );
        }
        const folge = await rows(
          "SELECT id,nummer,art,status FROM orderdesk_beleg WHERE quelle=$1 ORDER BY id",
          b.id
        );
        if (folge.length)
          h += "<p>Folgebelege: " + folge.map(
            (x) => link(path(x), (x.nummer || x.art + " #" + x.id) + " · " + x.status)
          ).join(" | ") + "</p>";
        const docs = await rows(
          "SELECT id,art,stufe,status,datum,frist,pfad FROM orderdesk_beleg_dokument WHERE beleg=$1 ORDER BY id",
          b.id
        );
        h += grid(
          "Dokument|Datum|Status|Ablage",
          docs.map((d) => [
            d.status === "Ungültig" ? "Verworfen" : `<a target="_blank" href="/orderdesk/dokument?id=${d.id}">${e(d.art === "Mahnung" ? stages[d.stufe - 1] : d.art)} · PDF</a>`,
            e(d.datum),
            e(d.status),
            e(d.pfad) || (smb2 && !b.testlauf && finance && ["Fest", "Versandt"].includes(d.status) ? form("ablage", "SMB-Ablage", "", d, "ablage") : "")
          ])
        );
        const z = await rows(
          "SELECT * FROM orderdesk_zahlung WHERE beleg=$1 ORDER BY datum",
          b.id
        );
        if (z.length)
          h += grid(
            "Zahlung|Betrag brutto|Referenz|",
            z.map((x) => [
              e(x.datum),
              eur(x.betrag),
              e(x.referenz),
              finance && b.status === "Fest" && +x.betrag > 0 && !z.some((y) => y.referenz === "KORREKTUR:" + x.id) ? pop(
                "gegenbuchung",
                "Gegenbuchung",
                hidden("zid", x.id) + input("grund", "Grund der Korrektur"),
                b,
                "Zahlung ausgleichen"
              ) : ""
            ])
          );
        if (b.art === "Rechnung" && b.status === "Fest") {
          const step = due(b, p), pending = docs.find((x) => x.status === "Erstellt");
          h += "<h4>Offen brutto: " + eur(b.rest) + " · fällig " + e(b.faellig) + "</h4><p>" + e(
            [step, b.sperre, b.kundensperre, b.naechste].filter(Boolean).join(" · ")
          ) + "</p>";
          if (finance) {
            if (+b.rest > 0)
              h += pop(
                "zahlung",
                "Zahlung erfassen",
                input("betrag", "Betrag", b.rest) + input(
                  "datum",
                  "Zahlungsdatum",
                  require_core().today(),
                  "date"
                ) + input("referenz", "Eindeutige Referenz"),
                b
              );
            h += pop(
              "sperren",
              "Mahnsperre",
              opt("sperre", "Grund, leer zum Aufheben", b.sperre),
              b
            );
            if (pending)
              h += pop(
                "versandt",
                "Versand bestätigen",
                input("weg", "Tatsächlicher Versandweg und Nachweis") + "<p>Nur nach manuellem Versand bestätigen. Frist: " + e(pending.frist) + "</p>",
                b,
                "Als versandt verbuchen"
              ) + form("verwerfen_mahnung", "Schreiben verwerfen", "", b);
            else if (stages.includes(step))
              h += form("mahnen", step + " erstellen", "", b);
            if (new Decimal(b.rest).eq(b.brutto))
              h += pop(
                "storno",
                "Stornieren",
                input("grund", "Begründung"),
                b,
                "Gegenbeleg erstellen"
              );
          }
        }
        if (b.alt)
          h += popup(
            "Importdaten",
            "<pre style='white-space:pre-wrap'>" + e(JSON.stringify(JSON.parse(b.alt), null, 2)) + "</pre>"
          );
        h += popup(
          "Verlauf",
          grid(
            "Zeit|Benutzer|Aktion|Details",
            (await rows(
              "SELECT * FROM orderdesk_beleg_protokoll WHERE beleg=$1 ORDER BY id DESC",
              b.id
            )).map((j) => [e(j.zeit), j.benutzer, e(j.aktion), e(j.details)])
          )
        );
      }
      return (h + "</div>").replace(
        /(<form [^>]*>)/g,
        (tag) => tag + (tag.includes("data-wechsel") ? "" : hidden("m", db2.mandant)) + (tag.includes('method="post"') ? hidden("standort", p.resetstand || "") : "")
      ).replace(
        /href="(\/(?:view\/orderdesk_|orderdesk\/)[^"]*)"/g,
        (all, url) => /[?&]m=/.test(url) ? all : 'href="' + url + (url.includes("?") ? "&amp;" : "?") + "m=" + db2.mandant + '"'
      );
    };
  }
});

// index.js
var { tabs, setup } = require_schema();
var { tx, query } = require_store();
var { right, flow, profile, num } = require_workflow();
var { check, calc } = require_core();
var db = require("@saltcorn/data/db");
var { getState } = require("@saltcorn/data/db/state");
var allowed = (role) => require_rollen().darf(role).lesen;
function smb() {
  return Object.entries(getState().plugins || {}).find(
    ([k, v]) => k === "saltcorn-smb-ablage" || k === "smb-ablage" || v?.plugin_name === "saltcorn-smb-ablage"
  )?.[1]?.api;
}
function route(url, method, fn) {
  return {
    url: "/orderdesk/" + url,
    method,
    callback: async (req, res) => {
      res.setHeader("Cache-Control", "private, no-store");
      try {
        const m = num(method === "post" ? req.body.m : req.query.m);
        const out = await tx(
          db,
          async (store) => {
            const role = await right(store, req.user);
            check(allowed(role), "Kein Zugriff");
            if (method === "post")
              check(
                typeof req.body.standort === "string",
                "Formular neu laden"
              );
            return fn(store, role, req);
          },
          req.user,
          m
        );
        if (out?.reset) {
          const rest = await require_reset().ablage(out, smb());
          if (rest.length)
            return res.type("text/plain").send(
              "orderDesk wurde für alle Firmen zurückgesetzt. Diese SMB-Dateien wurden nicht gelöscht. Liste vor dem Schließen sichern:\n" + rest.join("\n")
            );
          return res.redirect(
            303,
            "/view/orderdesk_einrichtung?m=" + m + "&reset=ok"
          );
        }
        if (typeof out === "string")
          return res.redirect(
            303,
            require_namen().pfad(out) + (out.includes("m=") ? "" : (out.includes("?") ? "&" : "?") + "m=" + m)
          );
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          'inline; filename="orderDesk-' + num(req.query.id) + '.pdf"'
        );
        res.send(out);
      } catch (e) {
        res.status(400).type("text/plain").send(
          (e.code ? "Datenbankprüfung fehlgeschlagen (" + e.code + "). Nummer und Referenz prüfen." : e.message) + " Zurück zur vorherigen Seite und neu laden."
        );
      }
    }
  };
}
var letzterFehler = "";
async function einrichtung(force) {
  try {
    await setup(force);
    letzterFehler = "";
  } catch (e) {
    letzterFehler = e.message;
    console.error("orderDesk Einrichtung:", e.stack || e);
    throw e;
  }
}
var statusRoute = (method) => ({
  url: "/orderdesk/status",
  method,
  callback: async (req, res) => {
    if (!req.user?.id || +req.user.role_id !== 1)
      return res.status(403).send("Nur für Saltcorn-Administratoren");
    res.setHeader("Cache-Control", "private, no-store");
    if (method === "post") {
      try {
        await einrichtung(true);
      } catch {
      }
      return res.redirect(303, "/orderdesk/status");
    }
    const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
    const { ansichten, tabelle } = require_namen();
    const { schema } = require_schema();
    const View = require("@saltcorn/data/models/view"), Table = require("@saltcorn/data/models/table");
    const st = getState();
    await st.refresh_views(true);
    await st.refresh_tables(true);
    const menu = st.getConfigCopy("menu_items", []).find((x) => x.label === "orderDesk")?.subitems || [];
    const fehlt = Object.keys(schema).map(tabelle).filter((name) => !Table.findOne({ name }));
    let n = 0;
    const liste = Object.entries(ansichten).map(([k, name]) => {
      const v = View.findOne({ name }), ok = v?.viewtemplate === "orderdesk_arbeitsbereich";
      if (ok) n++;
      return "<li>" + (ok ? '<a href="/view/' + name + '">' + esc(tabs[k]) + "</a>" : esc(tabs[k])) + " · " + name + " · " + (ok ? "vorhanden" : v ? "Namenskonflikt" : "fehlt") + (menu.some((x) => x.viewname === name) ? "" : " · Menüeintrag fehlt") + "</li>";
    }).join("");
    res.type("html").send(
      '<!doctype html><html lang="de"><meta charset="utf-8"><title>orderDesk | Installation</title><main style="font:16px/1.7 system-ui;max-width:850px;margin:5vh auto;padding:1em"><h1>orderDesk · Installation ' + esc(require("./package.json").version) + "</h1><p>" + n + " / 8 Ansichten · " + (Object.keys(schema).length - fehlt.length) + " / 15 Tabellen</p><ul>" + liste + "</ul>" + (fehlt.length ? "<p>Fehlende Tabellen: " + esc(fehlt.join(", ")) + "</p>" : "") + (letzterFehler ? '<p role="alert">Fehler: ' + esc(letzterFehler) + "</p>" : "") + '<form method="post" action="/orderdesk/status"><input type="hidden" name="_csrf" value="' + esc(req.csrfToken?.() || "") + '"><button type="submit">Struktur und Ansichten ergänzen</button></form><p>Kein Datenreset. Vorhandene Ansichten werden nicht überschrieben.</p></main></html>'
    );
  }
});
var routes = [
  statusRoute("get"),
  statusRoute("post"),
  route("papier", "get", async (s, r) => {
    check(r === "Admin", "Nur Administration");
    const p = await profile(s);
    if (p.briefkopf === "GEU") return require("./ressourcen").geu();
    check(p.papier, "Kein Briefpapier");
    return Buffer.from(p.papier, "base64");
  }),
  route("aktion", "post", (s, r, req) => flow(s, req.user, req.body)),
  route("dokument", "get", async (s, r, req) => {
    const d = await s.get("dokument", num(req.query.id));
    check(d && d.status !== "Ungültig", "Dokument nicht verfügbar");
    return Buffer.from(d.pdf, "base64");
  }),
  route("vorschau", "get", async (s, r, req) => {
    const b = await s.one(query + "WHERE b.id=$1", num(req.query.id));
    check(b?.status === "Entwurf", "Kein Entwurf");
    if (b.quelle) b.bezug = (await s.get("beleg", b.quelle))?.nummer;
    const totals = calc(
      await s.rows(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
        b.id
      ),
      1,
      b.nksatz
    );
    check(!totals.nkOffen, "Nebenkostensatz bestätigen");
    return require_pdf()(
      { p: await profile(s), b: { ...b, ...totals }, totals },
      null,
      true
    );
  }),
  route("ablage", "post", async (s, r, req) => {
    check(["Admin", "Buchhaltung"].includes(r), "Keine Berechtigung");
    const firma = await s.write(
      "SELECT resetstand FROM orderdesk_firma WHERE id=$1 FOR SHARE",
      s.mandant
    );
    check(
      req.body.standort === (firma.resetstand || ""),
      "Bestand zurückgesetzt. Seite neu laden."
    );
    const d = await s.one(
      "SELECT * FROM orderdesk_beleg_dokument WHERE id=$1 FOR UPDATE",
      num(req.body.id)
    );
    check(
      d && !d.pfad && ["Fest", "Versandt"].includes(d.status),
      "Nicht ablegbar"
    );
    const b = await s.get("beleg", d.beleg), p = JSON.parse(b.snapshot).p;
    const api = smb();
    check(!b.testlauf, "Keine SMB-Ablage für Testbelege");
    check(api?.konfiguriert(), "SMB nicht konfiguriert");
    const path = api.relPath(
      p.kuerzel,
      "Ausgang",
      d.datum.slice(0, 4),
      d.datum.slice(5, 7),
      b.nummer + "_" + d.art + "_" + d.stufe + ".pdf"
    );
    const out = await api.put(path, Buffer.from(d.pdf, "base64"));
    check(out.pfad, "Kein Ablagepfad");
    await s.save("dokument", { pfad: out.pfad }, d.id);
    await s.save("journal", {
      beleg: b.id,
      benutzer: req.user.id,
      zeit: (/* @__PURE__ */ new Date()).toISOString(),
      aktion: "SMB",
      details: out.pfad
    });
    return require_workflow().path(b);
  })
];
var viewtemplates = [
  {
    name: "orderdesk_arbeitsbereich",
    tableless: true,
    description: "orderDesk-Arbeitsbereich",
    get_state_fields: () => [],
    configuration_workflow: () => new (require("@saltcorn/data/models/workflow"))({ steps: [] }),
    run: async (t, v, c, state, { req, res }) => {
      if (!req?.user) return "Anmeldung erforderlich";
      res?.setHeader?.("Cache-Control", "private, no-store");
      return tx(
        db,
        async (s) => {
          const role = await right(s, req.user);
          if (role === "Admin") s.papiere = require_papier().dateien;
          if (req.session) req.session.orderDeskMandant = s.mandant;
          if (!allowed(role))
            return "Keine orderDesk-Berechtigung. Bitte an die Administration wenden.";
          return require_ui()(
            s,
            role,
            c.bereich || Object.keys(require_namen().ansichten).find(
              (k) => require_namen().ansichten[k] === v
            ),
            req,
            !!smb()?.konfiguriert()
          );
        },
        req.user,
        req.query.m || req.session?.orderDeskMandant,
        true
      );
    }
  }
];
module.exports = {
  sc_plugin_api_version: 1,
  plugin_name: "saltcorn-orderdesk",
  viewtemplates,
  routes,
  onLoad: async () => {
    await einrichtung(false);
  },
  actions: {
    orderdesk_einrichten: {
      description: "orderDesk-Struktur ergänzen",
      configFields: [],
      run: async ({ user }) => {
        if (user?.role_id !== 1) return { error: "Nur Admin" };
        await einrichtung(true);
        return { notify: "orderDesk eingerichtet" };
      }
    }
  }
};
