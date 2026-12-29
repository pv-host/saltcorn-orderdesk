"use strict";
// saltcorn-orderdesk: Einstieg, Saltcorn-Routen und Registrierung.
const { setup } = require("./lib/aufbau");
const alt = require("./lib/altbestand");
const { tabs, schema } = require("./lib/struktur");
const { tx, query } = require("./lib/daten");
const { right, flow, profile, num } = require("./lib/ablauf");
const { check, calc } = require("./lib/hilfen");
const db = require("@saltcorn/data/db");
const { getState } = require("@saltcorn/data/db/state");
const allowed = (role) => require("./lib/rechte").darf(role).lesen;
const ablage = require("./lib/ablage");
const smbKonfiguration = () => ({
  ...require("@saltcorn/data/models/config"),
  plugin_cfgs: getState().plugin_cfgs,
});
const smbZiel = () => ablage.status(smbKonfiguration(), smbModul()?.[0]);
function smbModul() {
  return Object.entries(getState().plugins || {}).find(
    ([k, v]) =>
      k === "saltcorn-smb-ablage" ||
      k === "smb-ablage" ||
      v?.plugin_name === "saltcorn-smb-ablage",
  );
}
function smb() {
  const api = smbModul()?.[1]?.api;
  return ["relPath", "put", "konfiguriert"].every(
    (k) => typeof api?.[k] === "function",
  )
    ? api
    : null;
}
function route(url, method, fn) {
  return {
    url: "/orderdesk/" + url,
    method,
    callback: async (req, res) => {
      res.setHeader("Cache-Control", "private, no-store");
      const weiter = (ziel) =>
        req.headers?.["x-orderdesk"] === "dialog"
          ? res.type("application/json").send(JSON.stringify({ weiter: ziel }))
          : res.redirect(303, ziel);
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
                "Formular neu laden",
              );
            return fn(store, role, req);
          },
          req.user,
          m,
        );
        if (out?.reset) {
          const rest = await require("./lib/reset").ablage(
            out,
            !out.loeschen || (await smbZiel()).fehler ? null : smb(),
          );
          if (rest.length)
            return res
              .type("text/plain")
              .send(
                "orderDesk wurde für alle Firmen zurückgesetzt. Diese SMB-Dateien wurden nicht gelöscht. Liste vor dem Schließen sichern:\n" +
                  rest.join("\n"),
              );
          return weiter("/view/orderdesk_einrichtung?m=" + m + "&reset=ok");
        }
        if (typeof out === "string")
          return weiter(
            require("./lib/namen").pfad(out) +
              (out.includes("m=")
                ? ""
                : (out.includes("?") ? "&" : "?") + "m=" + m),
          );
        if (out?.smbErfolg) {
          if (req.headers?.["x-orderdesk"] === "dialog")
            return res.type("application/json").send(
              JSON.stringify({
                text: "SMB-Schreib-/Lesetest erfolgreich.",
                hilfe: "Testdatei geschrieben, gelesen und entfernt.",
              }),
            );
          return res
            .type("text/plain")
            .send("SMB-Schreib-/Lesetest erfolgreich.");
        }
        if (out?.csv) {
          res.setHeader("Content-Type", "text/csv; charset=utf-8");
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="' + out.name + '"',
          );
          return res.send(out.csv);
        }
        if (out?.xml) {
          res.setHeader("Content-Type", "application/xml; charset=utf-8");
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="XRechnung-' + num(req.query.id) + '.xml"',
          );
          return res.send(out.xml);
        }
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          'inline; filename="orderDesk-' + num(req.query.id) + '.pdf"',
        );
        res.send(out);
      } catch (e) {
        if (e.revision && method === "post")
          return weiter(
            require("./lib/namen").pfad(
              "Rechnungen?b=" +
                num(e.revision) +
                "&m=" +
                num(req.body.m) +
                "&sperre=1",
            ),
          );
        return require("./lib/hinweise").antwort(
          req,
          res,
          e,
          method === "post" ? req.body?.m : req.query?.m,
        );
      }
    },
  };
}
let letzterFehler = "";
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
const statusRoute = (method) => ({
  url: "/orderdesk/status",
  method,
  callback: async (req, res) => {
    if (!req.user?.id || +req.user.role_id !== 1)
      return res.status(403).send("Nur für Saltcorn-Administratoren");
    if (db.isSQLite || db.getTenantSchema() !== "public")
      return res.status(409).send("Nur PostgreSQL-Schema public");
    res.setHeader("Cache-Control", "private, no-store");
    if (method === "post") {
      try {
        if (req.body?.aktion === "bereinigen") {
          const { types } = getState();
          if (!types?.String || !types.Integer)
            throw Error("Saltcorn-Basismodul nicht geladen. Keine Löschung.");
          await alt.entfernen(db, req.body);
        }
        await einrichtung(true);
      } catch (e) {
        return require("./lib/hinweise").antwort(req, res, e, 0, 409);
      }
      return res.redirect(303, "/orderdesk/status");
    }
    const esc = (s) =>
      String(s)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
    const { ansichten, tabelle } = require("./lib/namen");

    const View = require("@saltcorn/data/models/view"),
      Table = require("@saltcorn/data/models/table");
    const st = getState();
    await st.refresh_views(true);
    await st.refresh_tables(true);
    await st.refresh_config(true);
    const vorschau = await alt.plan(db);
    const menu =
      st
        .getConfigCopy("menu_items", [])
        .find(
          (x) =>
            x.label === "Auftragsverwaltung" &&
            x.subitems?.some((y) =>
              Object.values(ansichten).includes(y.viewname),
            ),
        )?.subitems || [];
    const fehlt = Object.keys(schema)
      .map(tabelle)
      .filter((name) => !Table.findOne({ name }));
    const fehlendeFelder = Object.entries(schema).flatMap(([key, fields]) => {
      const name = tabelle(key),
        table = Table.findOne({ name });
      if (!table) return [];
      const vorhanden = new Set(table.getFields().map((f) => f.name));
      return fields
        .split(" ")
        .map((f) => f.split(":")[0])
        .filter((f) => !vorhanden.has(f))
        .map((f) => name + "." + f);
    });
    const menueAnzahl = Object.values(ansichten).filter((name) =>
      menu.some((x) => x.viewname === name),
    ).length;
    const importOK = [
      "lib/import.js",
      "lib/importlauf.js",
      "lib/importseite.js",
      "lib/vendor/mysql2.js",
      "package.json",
      "package-lock.json",
    ].every((f) =>
      require("node:fs").existsSync(require("node:path").join(__dirname, f)),
    );
    let n = 0;
    const liste = Object.entries(ansichten)
      .map(([k, name]) => {
        const v = View.findOne({ name }),
          ok = v?.viewtemplate === "orderdesk_arbeitsbereich";
        if (ok) n++;
        return (
          "<li>" +
          (ok
            ? '<a href="/view/' + name + '">' + esc(tabs[k]) + "</a>"
            : esc(tabs[k])) +
          " · " +
          name +
          " · " +
          (ok ? "vorhanden" : v ? "Namenskonflikt" : "fehlt") +
          (menu.some((x) => x.viewname === name)
            ? ""
            : " · Menüeintrag fehlt") +
          "</li>"
        );
      })
      .join("");
    res
      .type("html")
      .send(
        '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>orderDesk | Installation</title><main style="font:16px/1.7 system-ui;width:96%;box-sizing:border-box;margin:3vh auto;padding:1em"><h1>orderDesk · Installation ' +
          esc(require("./package.json").version) +
          "</h1><p>" +
          n +
          " / 9 Ansichten · " +
          (Object.keys(schema).length - fehlt.length) +
          " / 15 Tabellen · " +
          menueAnzahl +
          " / 9 Menüeinträge</p>" +
          (fehlendeFelder.length
            ? "<p>Fehlende Felder: " + esc(fehlendeFelder.join(", ")) + "</p>"
            : fehlt.length
              ? ""
              : "<p>Alle vorgesehenen Tabellenfelder vorhanden.</p>") +
          "<p>FreeFaktura-Importwerkzeug: " +
          (importOK
            ? "im Modulordner enthalten"
            : "fehlt, vollständigen Pluginordner prüfen") +
          (importOK && !vorschau && !fehlt.length
            ? ' · <a href="/orderdesk/import">FreeFaktura-Import öffnen</a>'
            : "") +
          ".</p><ul>" +
          liste +
          "</ul>" +
          (fehlt.length
            ? "<p>Fehlende Tabellen: " + esc(fehlt.join(", ")) + "</p>"
            : "") +
          (letzterFehler
            ? '<p role="alert">Fehler: ' + esc(letzterFehler) + "</p>"
            : "") +
          '<form method="post" action="/orderdesk/status"><input type="hidden" name="_csrf" value="' +
          esc(req.csrfToken?.() || "") +
          '">' +
          (vorschau
            ? alt.formular(vorschau, esc)
            : '<button type="submit">Struktur und Ansichten ergänzen</button><p>Kein Datenreset. Vorhandene Ansichten werden nicht überschrieben.</p>') +
          "</form></main></html>",
      );
  },
});
const routes = [
  require("./lib/importlauf").route("get"),
  require("./lib/importlauf").route("post"),
  statusRoute("get"),
  statusRoute("post"),
  route("smbordner", "post", async (s, r, req) => {
    check(r === "Admin", "Nur Administration");
    check(typeof req.body.smbordner === "string", "SMB: Ordner prüfen.");
    await ablage.speichern(
      smbKonfiguration(),
      smbModul()?.[0],
      req.body.smbordner,
    );
    return "Einstellungen";
  }),
  route("smbtest", "post", async (s, r) => {
    check(r === "Admin", "Nur Administration");
    const api = smb();
    check(
      api?.konfiguriert() && typeof api.test === "function",
      "SMB-Modul und Konfiguration prüfen.",
    );
    const info = ablage.pruefen(await smbZiel());
    try {
      check(await ablage.test(api, info), "SMB-Lesetest");
    } catch {
      throw Error(
        "SMB-Schreib-/Lesetest fehlgeschlagen. Server, Freigabe, Basisverzeichnis und Rechte im Modul saltcorn-smb-ablage prüfen.",
      );
    }
    return { smbErfolg: true };
  }),
  route("papier", "get", async (s, r) => {
    check(r === "Admin", "Nur Administration");
    const p = await profile(s);
    const bg = await require("./lib/papier").laden(p);
    check(bg, "Blanko: kein Druckhintergrund hinterlegt");
    return bg.bytes;
  }),
  route("aktion", "post", (s, r, req) => flow(s, req.user, req.body)),
  route("dokument", "get", async (s, r, req) => {
    const d = await s.get("dokument", num(req.query.id));
    check(d && d.status !== "Ungültig", "Dokument nicht verfügbar");
    if (d.format === "XRechnung") return { xml: Buffer.from(d.pdf, "base64") };
    return Buffer.from(d.pdf, "base64");
  }),
  route("importpdf", "get", async (s, r, req) => {
    const b = await s.one(query + "WHERE b.id=$1", num(req.query.id));
    check(b?.quellid && b.alt, "Kein Importbeleg");
    const lines = await s.rows(
      "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
      b.id,
    );
    if (b.quelle) {
      const parent = await s.get("beleg", b.quelle);
      if (parent?.kunde === b.kunde) b.bezug = parent.nummer;
    }
    return require("./lib/pdf")({
      p: { name: (await profile(s)).name },
      b,
      archiv: lines,
      admin: r === "Admin",
      zahlungen: await s.rows(
        "SELECT datum,betrag,gutschrift,referenz FROM orderdesk_zahlung WHERE beleg=$1 ORDER BY datum,id",
        b.id,
      ),
    });
  }),
  route("vorschau", "get", async (s, r, req) => {
    const b = await s.one(query + "WHERE b.id=$1", num(req.query.id));
    check(b?.status === "Entwurf", "Kein Entwurf");
    if (!b.quellid) b.hinweis = require("./lib/hinweise").belegtext(b.hinweis);
    if (b.quelle) b.bezug = (await s.get("beleg", b.quelle))?.nummer;
    const totals = calc(
      await s.rows(
        "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
        b.id,
      ),
      1,
      b.nksatz,
      b.nkinfo,
    );
    check(!totals.nkOffen, "Nebenkostensatz bestätigen");
    if (b.art === "Rechnung") {
      const k = await s.get("kunde", b.kunde);
      if (k.format === "XRechnung")
        return {
          xml: require("./lib/erechnung").xml(
            {
              p: await profile(s),
              b: {
                ...b,
                nummer: "ENTWURF-" + b.id,
                hinweis: "ENTWURF, nicht versenden. " + (b.hinweis || ""),
              },
              totals,
            },
            require("./lib/stamm").rechnung(k),
            true,
          ),
        };
    }
    return require("./lib/pdf")(
      { p: await profile(s), b: { ...b, ...totals }, totals },
      null,
      true,
    );
  }),
  route("ablage", "post", async (s, r, req) => {
    check(["Admin", "Buchhaltung"].includes(r), "Keine Berechtigung");
    const firma = await s.write(
      "SELECT resetstand FROM orderdesk_firma WHERE id=$1 FOR SHARE",
      s.mandant,
    );
    check(
      req.body.standort === (firma.resetstand || ""),
      "Bestand zurückgesetzt. Seite neu laden.",
    );
    const d = await s.one(
      "SELECT * FROM orderdesk_beleg_dokument WHERE id=$1 FOR UPDATE",
      num(req.body.id),
    );
    check(
      d && !d.pfad && ["Fest", "Versandt"].includes(d.status),
      "Nicht ablegbar",
    );
    const b = await s.get("beleg", d.beleg),
      p = b.snapshot ? JSON.parse(b.snapshot).p : await profile(s);
    const api = smb();
    check(!b.testlauf, "Keine SMB-Ablage für Testbelege");
    check(api?.konfiguriert(), "SMB nicht konfiguriert");
    const path = api.relPath(
      p.kuerzel,
      "Ausgang",
      d.datum.slice(0, 4),
      d.datum.slice(5, 7),
      b.nummer +
        "_" +
        d.art +
        "_" +
        d.stufe +
        (d.format === "XRechnung" ? ".xml" : ".pdf"),
    );
    const out = await api.put(
      ablage.dokument(await smbZiel(), path),
      Buffer.from(d.pdf, "base64"),
    );
    check(out.pfad, "Kein Ablagepfad");
    await s.save("dokument", { pfad: out.pfad }, d.id);
    await s.save("journal", {
      beleg: b.id,
      benutzer: req.user.id,
      zeit: new Date().toISOString(),
      aktion: "SMB",
      details: out.pfad,
    });
    return require("./lib/ablauf").path(b);
  }),
];
const viewtemplates = [
  {
    name: "orderdesk_arbeitsbereich",
    tableless: true,
    description: "orderDesk-Arbeitsbereich",
    get_state_fields: () => [],
    configuration_workflow: () =>
      new (require("@saltcorn/data/models/workflow"))({ steps: [] }),
    run: async (t, v, c, state, { req, res }) => {
      if (!req?.user) return "Anmeldung erforderlich";
      res?.setHeader?.("Cache-Control", "private, no-store");
      return tx(
        db,
        async (s) => {
          const role = await right(s, req.user);
          if (role === "Admin") {
            s.papiere = require("./lib/papier").dateien;
            s.schriften = require("./lib/schrift").dateien;
            s.smbName = smbModul()?.[0];
            s.smbZiel = smbZiel;
            s.smbApi = !!smb();
            s.smbTest = typeof smb()?.test === "function";
          }
          if (!allowed(role))
            return "Keine orderDesk-Berechtigung. Bitte an die Administration wenden.";
          return require("./lib/maske")(
            s,
            role,
            c.bereich ||
              Object.keys(require("./lib/namen").ansichten).find(
                (k) => require("./lib/namen").ansichten[k] === v,
              ),
            req,
            !!smb()?.konfiguriert(),
          );
        },
        req.user,
        req.query.m,
        true,
      );
    },
  },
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
      },
    },
  },
};
