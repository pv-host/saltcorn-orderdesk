"use strict";
const { tabs, setup } = require("./schema");
const { tx, query } = require("./store");
const { right, flow, profile, num } = require("./workflow");
const { check, calc } = require("./core");
const db = require("@saltcorn/data/db");
const { getState } = require("@saltcorn/data/db/state");
const allowed = (role) => require("./rollen").darf(role).lesen;
function smb() {
  return Object.entries(getState().plugins || {}).find(
    ([k, v]) =>
      k === "saltcorn-smb-ablage" ||
      k === "smb-ablage" ||
      v?.plugin_name === "saltcorn-smb-ablage",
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
                "Formular neu laden",
              );
            return fn(store, role, req);
          },
          req.user,
          m,
        );
        if (out?.reset) {
          const rest = await require("./reset").ablage(out, smb());
          if (rest.length)
            return res
              .type("text/plain")
              .send(
                "orderDesk wurde für alle Firmen zurückgesetzt. Diese SMB-Dateien wurden nicht gelöscht. Liste vor dem Schließen sichern:\n" +
                  rest.join("\n"),
              );
          return res.redirect(
            303,
            "/view/orderdesk_einrichtung?m=" + m + "&reset=ok",
          );
        }
        if (typeof out === "string")
          return res.redirect(
            303,
            require("./namen").pfad(out) +
              (out.includes("m=")
                ? ""
                : (out.includes("?") ? "&" : "?") + "m=" + m),
          );
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          'inline; filename="orderDesk-' + num(req.query.id) + '.pdf"',
        );
        res.send(out);
      } catch (e) {
        res
          .status(400)
          .type("text/plain")
          .send(
            (e.code
              ? "Datenbankprüfung fehlgeschlagen (" +
                e.code +
                "). Nummer und Referenz prüfen."
              : e.message) + " Zurück zur vorherigen Seite und neu laden.",
          );
      }
    },
  };
}
const routes = [
  route("papier", "get", async (s, r) => {
    check(r === "Admin", "Nur Administration");
    const p = await profile(s);
    if (p.briefkopf === "GEU")
      return require("fs").readFileSync(
        require("path").join(__dirname, "GEU-Briefpapier.pdf"),
      );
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
        b.id,
      ),
      1,
      b.nksatz,
    );
    check(!totals.nkOffen, "Nebenkostensatz bestätigen");
    return require("./pdf")(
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
      p = JSON.parse(b.snapshot).p;
    const api = smb();
    check(!b.testlauf, "Keine SMB-Ablage für Testbelege");
    check(api?.konfiguriert(), "SMB nicht konfiguriert");
    const path = api.relPath(
      p.kuerzel,
      "Ausgang",
      d.datum.slice(0, 4),
      d.datum.slice(5, 7),
      b.nummer + "_" + d.art + "_" + d.stufe + ".pdf",
    );
    const out = await api.put(path, Buffer.from(d.pdf, "base64"));
    check(out.pfad, "Kein Ablagepfad");
    await s.save("dokument", { pfad: out.pfad }, d.id);
    await s.save("journal", {
      beleg: b.id,
      benutzer: req.user.id,
      zeit: new Date().toISOString(),
      aktion: "SMB",
      details: out.pfad,
    });
    return require("./workflow").path(b);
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
          if (role === "Admin") s.papiere = require("./papier").dateien;
          if (req.session) req.session.orderDeskMandant = s.mandant;
          if (!allowed(role))
            return "Keine orderDesk-Berechtigung. Bitte an die Administration wenden.";
          return require("./ui")(
            s,
            role,
            c.bereich ||
              Object.keys(require("./namen").ansichten).find(
                (k) => require("./namen").ansichten[k] === v,
              ),
            req,
            !!smb()?.konfiguriert(),
          );
        },
        req.user,
        req.query.m || req.session?.orderDeskMandant,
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
    try {
      if (
        getState().getConfig("orderdesk_version", null) !==
        require("./package.json").version
      )
        await setup();
    } catch (e) {
      console.error("orderDesk Einrichtung:", e.message);
    }
  },
  actions: {
    orderdesk_einrichten: {
      description: "orderDesk-Struktur ergänzen",
      configFields: [],
      run: async ({ user }) => {
        if (user?.role_id !== 1) return { error: "Nur Admin" };
        await setup();
        return { notify: "orderDesk eingerichtet" };
      },
    },
  },
};
