"use strict";
const { randomUUID } = require("node:crypto");
const { isIP } = require("node:net");
const { lesen, load } = require("./import");
const { store } = require("./daten");
const db = require("@saltcorn/data/db");
const zielarten = [
  "Auftrag",
  "Rechnung",
  "Altangebot",
  "Gutschrift",
  "Storno",
  "Mahnung",
  "Sonstiges",
];
const felder = ["USER_ID", "MATCHCODE", "ID"];
const pfad = "/orderdesk/import";
let job;
class Hinweis extends Error {}
function ok(test, text) {
  if (!test) throw new Hinweis(text);
}
function wert(s) {
  return typeof s === "string" ? s.trim() : "";
}
const id = (n) => Number.isSafeInteger(+n) && +n > 0;
function freigeben(j) {
  clearTimeout(j.timer);
  delete j.src;
  delete j.regeln;
  delete j.map;
  if (job === j) job = null;
}
function frist(j) {
  clearTimeout(j.timer);
  if (!j.laeuft)
    j.timer = setTimeout(() => freigeben(j), 60 * 60 * 1000).unref();
}
function fehler(e, quelle) {
  if (e instanceof Hinweis) return e.message;
  if (quelle)
    return (
      {
        ER_ACCESS_DENIED_ERROR:
          "Anmeldung abgelehnt. Lesekonto und Zugriffsrecht vom Saltcorn-Server prüfen.",
        ER_BAD_DB_ERROR: "Datenbank nicht gefunden. Namen prüfen.",
        ER_NO_SUCH_TABLE:
          "FreeFaktura-Tabelle fehlt. Datenbank und Großschreibung prüfen.",
        ER_TABLEACCESS_DENIED_ERROR:
          "Dem Lesekonto fehlt SELECT auf einer Quelltabelle.",
        ECONNREFUSED: "Verbindung abgelehnt. IP-Adresse und Port prüfen.",
        ETIMEDOUT:
          "Zeitüberschreitung. Erreichbarkeit vom Saltcorn-Server prüfen.",
      }[e.code] ||
      "Verbindung oder Lesevorgang fehlgeschlagen. Netzwerk, TLS und Leserechte prüfen."
    );
  if (e.code === "23505")
    return "Doppelte Nummer im Ziel. Kunden-, Artikel- und Belegnummern prüfen.";
  if (e.code === "55P03")
    return "Ziel gesperrt. Andere Bearbeitung beenden und erneut prüfen.";
  if (
    !e.code &&
    e.constructor === Error &&
    e.stack?.includes("lib/import.js") &&
    e.stack.split("\n")[1]?.includes("hilfen.js")
  )
    return e.message.slice(0, 180);
  return "Import nicht abgeschlossen. Zielbestand und Zuordnung prüfen.";
}
function start(j, typ, fn) {
  j.laeuft = true;
  j.typ = typ;
  j.phase = "Wird gestartet";
  j.fehler = "";
  j.token = randomUUID();
  j.probe = false;
  j.ergebnis = null;
  frist(j);
  setImmediate(async () => {
    try {
      await fn();
    } catch (e) {
      j.fehler = fehler(e, typ === "lesen");
    } finally {
      j.laeuft = false;
      j.token = randomUUID();
      frist(j);
    }
  });
}
function vorschlag(j) {
  const s = j.src;
  const ids = new Set(s.CONTACT.map((c) => c.ID));
  const regeln = {};
  const hinweise = new Map();
  for (const r of s.CONTACT_RELATION) {
    const a = r.FK_TBL_CONTACT_RELATED,
      b = r.FK_TBL_CONTACT_PARENT;
    if (!hinweise.has(a)) hinweise.set(a, []);
    hinweise.get(a).push(b);
  }
  for (const c of s.CONTACT) {
    const master = c.FK_TBL_CONTACT_MASTER;
    const kunde = master && master !== c.ID && ids.has(master) ? master : "";
    regeln[c.ID] = {
      art: kunde ? "Person" : !master && wert(c.COMPANY) ? "Firma" : "",
      kunde,
      nummer: String(c.USER_ID ?? "").trim(),
      name: wert(c.COMPANY),
      hinweis: hinweise.get(c.ID)?.join(", "),
    };
  }
  j.regeln = regeln;
  j.map = {
    mandant: j.mandant,
    debitorAusKundennummer: true,
    typen: {},
    ausnahmen: {},
    belegnummern: {},
    artikelnummern: {},
    artikelsteuer: {},
  };
  const typen = new Map(s.REF_ORDER_TYPE.map((x) => [x.ID, x.TYPENAME]));
  for (const o of s.ORDER) {
    const k = o.FK_REF_ORDER_TYPE;
    if (!j.map.typen[k])
      j.map.typen[k] = {
        alt: typen.get(k) || "Unbekannt",
        ziel: "",
        anzahl: 0,
      };
    j.map.typen[k].anzahl++;
  }
}
function zuordnung(j) {
  const map = { ...j.map, kunden: {}, kontakte: {} };
  ok(
    felder.includes(map.nummernfeld) && felder.includes(map.artikelnummernfeld),
    "Nummernfelder auswählen und speichern.",
  );
  for (const t of Object.values(map.typen))
    ok(t.ziel, "Belegarten vollständig zuordnen.");
  for (const [k, r] of Object.entries(j.regeln)) {
    ok(
      r.art && (r.art === "Auslassen" || r.nummer),
      "Kontakt " + k + ": Art oder Nummer fehlt.",
    );
    if (r.art === "Firma") {
      ok(r.name, "Firmenname fehlt: " + k);
      map.kunden[k] = { nummer: r.nummer, name: r.name };
    } else if (r.art === "Person") {
      ok(
        j.regeln[r.kunde]?.art === "Firma",
        "Kontakt " + k + ": Firmen-ID prüfen.",
      );
      map.kontakte[k] = { kunde: +r.kunde, nummer: r.nummer };
    } else map.kontakte[k] = { nurArchiv: true };
  }
  ok(Object.keys(map.kunden).length, "Mindestens eine Firma zuordnen.");
  return map;
}
async function ausfuehren(j, commit) {
  const map = zuordnung(j);
  const c = await db.getClient();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL search_path TO public");
    await c.query("SET LOCAL lock_timeout='10s'");
    ok(
      (await c.query("SELECT pg_try_advisory_xact_lock(192477,902) AS frei"))
        .rows[0].frei,
      "Ein anderer Import läuft.",
    );
    ok(
      (
        await c.query(
          "SELECT id FROM orderdesk_firma WHERE id=$1 AND name=$2 AND aktiv IS DISTINCT FROM 'nein' FOR SHARE",
          [j.mandant, j.firma],
        )
      ).rowCount,
      "Zielmandant wurde geändert.",
    );
    const ergebnis = await load(
      store(c, j.mandant),
      j.src,
      map,
      (x) => (j.phase = x),
    );
    j.phase = commit ? "Speichern" : "Probelauf zurückrollen";
    await c.query(commit ? "COMMIT" : "ROLLBACK");
    j.ergebnis = ergebnis;
    if (commit) {
      j.fertig = true;
      delete j.src;
      delete j.map;
      delete j.regeln;
    } else j.probe = true;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
function speichern(j, b) {
  const m = j.map;
  if (b.aktion === "felder") {
    m.nummernfeld = felder.includes(b.beleg) ? b.beleg : "";
    m.artikelnummernfeld = felder.includes(b.artikel) ? b.artikel : "";
    for (const [k, t] of Object.entries(m.typen))
      t.ziel = zielarten.includes(b["typ" + k]) ? b["typ" + k] : "";
  } else if (b.aktion === "kontakte") {
    for (const k of Object.keys(j.regeln)) {
      if (!Object.hasOwn(b, "art" + k)) continue;
      const r = j.regeln[k],
        art = b["art" + k];
      r.art = ["Firma", "Person", "Auslassen"].includes(art) ? art : "";
      r.name = wert(b["name" + k]);
      r.nummer = wert(b["nr" + k]);
      r.kunde = wert(b["firma" + k]);
    }
  } else if (b.aktion === "korrektur") {
    const k = wert(b.quellid),
      artikel = b.objekt === "Artikel";
    ok(
      id(k) &&
        (artikel ? j.src.PRODUCT : j.src.ORDER).some((x) => String(x.ID) === k),
      "Quell-ID nicht gefunden.",
    );
    const nr = wert(b.nummer),
      steuer = wert(b.steuer).replace(",", ".");
    if (!artikel && b.kunde)
      ok(
        j.regeln[b.kunde]?.art === "Firma" && wert(b.grund),
        "Firma und Begründung prüfen.",
      );
    if (artikel && steuer)
      ok(/^\d{1,2}(\.\d{1,2})?$/.test(steuer), "Steuersatz prüfen.");
    const ns = artikel ? m.artikelnummern : m.belegnummern;
    if (nr) ns[k] = nr;
    else delete ns[k];
    if (artikel) {
      if (steuer) m.artikelsteuer[k] = +steuer;
      else delete m.artikelsteuer[k];
    } else if (b.kunde)
      m.ausnahmen[k] = { kunde: +b.kunde, grund: wert(b.grund) };
    else delete m.ausnahmen[k];
  } else throw new Hinweis("Aktion unbekannt.");
  j.probe = false;
  j.ergebnis = null;
  j.fehler = "";
  j.token = randomUUID();
}
async function firmen() {
  return (
    await db.query(
      "SELECT id,name FROM orderdesk_firma WHERE NULLIF(trim(name),'') IS NOT NULL AND aktiv IS DISTINCT FROM 'nein' ORDER BY name",
    )
  ).rows;
}
function beginnen(owner, b, firmen) {
  const firma = firmen.find((f) => f.id === +b.mandant);
  ok(firma, "Aktiven Zielmandanten wählen.");
  const host = wert(b.host),
    port = Number(b.port),
    database = wert(b.datenbank),
    user = wert(b.benutzer);
  ok(
    isIP(host) && Number.isInteger(port) && port > 0 && port <= 65535,
    "Gültige IP-Adresse und Port angeben.",
  );
  ok(
    database &&
      user &&
      typeof b.passwort === "string" &&
      b.passwort.length &&
      b.kopie === "ja",
    "Lesekonto, Datenbank und Bestätigung der Offline-Kopie erforderlich.",
  );
  const config = {
    host,
    port,
    database,
    user,
    password: b.passwort,
    ...(b.tls === "ja"
      ? { ssl: { rejectUnauthorized: true, verifyIdentity: true } }
      : {}),
  };
  delete b.passwort;
  const j = (job = { owner, mandant: firma.id, firma: firma.name });
  start(j, "lesen", async () => {
    try {
      const src = await lesen(
        config,
        (name, i, n) =>
          (j.phase = "Tabelle " + (i + 1) + " von " + n + " · " + name),
      );
      j.src = src;
      vorschlag(j);
    } finally {
      for (const k of Object.keys(config)) delete config[k];
    }
  });
}
// Browserprüfung für HTTPS mit TLS-Terminierung vor Saltcorn. Keine Proxy-IP
// oder Forwarded-Header als Nachweis verwenden. Saltcorn prüft Login und CSRF.
const marker = "__Host-orderdesk-import";
function transport(req, res, method) {
  const h = req.headers || {};
  const lokal =
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket?.remoteAddress,
    ) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(h.host || "") &&
    !h["x-forwarded-for"] &&
    !h.forwarded &&
    !h["x-forwarded-host"] &&
    !h["x-forwarded-proto"];
  if (req.socket?.encrypted || lokal) return true;
  const session = req.session;
  const gueltig =
    session?.odImportProbe && session.odImportProbe === req.cookies?.[marker];
  if (gueltig) {
    if (
      method === "post" &&
      (!/^https:\/\//i.test(h.origin || "") ||
        (h["sec-fetch-site"] && h["sec-fetch-site"] !== "same-origin"))
    )
      return false;
    return true;
  }
  if (method !== "get" || !session || req.query?.pruefung === "1") return false;
  // Ein einziger relativer Redirect. Ein HTTP-Browser erhält kein Kennwortfeld.
  session.odImportProbe = randomUUID();
  res.cookie(marker, session.odImportProbe, {
    secure: true,
    httpOnly: true,
    sameSite: "strict",
    path: "/",
  });
  const q = new URLSearchParams({ pruefung: "1" });
  for (const key of ["m", "seite", "offen", "suche"])
    if (typeof req.query?.[key] === "string") q.set(key, req.query[key]);
  res.redirect(303, pfad + "?" + q);
  return null;
}
function diagnose() {
  return (
    '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>orderDesk · Import</title><main style="max-width:700px;margin:5vh auto;padding:20px;font:16px/1.6 system-ui;color:#183748">' +
    "<h1>FreeFaktura-Import</h1><p>Bitte die Importseite über HTTPS in einem eigenen Tab öffnen und Cookies für diese Saltcorn-Instanz zulassen. Die aktuelle Anfrage hat keinen Import gestartet.</p>" +
    '<p><a href="/orderdesk/import">Erneut öffnen</a> · <a href="/orderdesk/status">Zur Installation</a></p></main></html>'
  );
}
function route(method) {
  return {
    url: pfad,
    method,
    callback: async (req, res) => {
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Referrer-Policy", "same-origin");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      );
      if (!req.user?.id || +req.user.role_id !== 1)
        return res.status(403).send("Nur für Saltcorn-Administratoren");
      if (db.isSQLite || db.getTenantSchema() !== "public")
        return res.status(409).send("PostgreSQL public erforderlich");
      const zugang = transport(req, res, method);
      if (zugang === null) return;
      if (!zugang) {
        if (req.body) delete req.body.passwort;
        return res.status(403).type("html").send(diagnose());
      }
      const owner = req.user.id + ":" + (req.sessionID || "");
      const b = req.body || {};
      try {
        const f = await firmen();
        ok(
          !job || job.owner === owner,
          "Ein Import ist bereits in einer anderen Sitzung geöffnet.",
        );
        if (method === "post") {
          if (b.aktion === "lesen") {
            ok(!job, "Vorherigen Import zuerst schließen.");
            beginnen(owner, b, f);
          } else {
            const j = job;
            ok(
              j && !j.laeuft && b.token === j.token,
              "Vorschau abgelaufen, geändert oder Lauf aktiv. Importseite neu öffnen.",
            );
            if (b.aktion === "schliessen") freigeben(j);
            else {
              ok(j.src && !j.fertig, "Kein Datenbestand eingelesen.");
              if (b.aktion === "probe")
                start(j, "probe", () => ausfuehren(j, false));
              else if (b.aktion === "import") {
                ok(
                  j.probe &&
                    b.sicherung === "ja" &&
                    b.freigabe === "IMPORTIEREN",
                  "Probelauf, Sicherung und Freigabe erforderlich.",
                );
                start(j, "import", () => ausfuehren(j, true));
              } else {
                speichern(j, b);
                frist(j);
              }
            }
          }
          return res.redirect(
            303,
            pfad +
              (b.aktion === "kontakte"
                ? "?seite=" +
                  (+b.seite || 1) +
                  "&suche=" +
                  encodeURIComponent(wert(b.suche)) +
                  "&offen=" +
                  (b.offen === "ja" ? "ja" : "") +
                  "#kontakte"
                : ""),
          );
        }
        if (job) frist(job);
        return res.type("html").send(
          require("./importseite")({
            j: job,
            f,
            q: req.query || {},
            csrf: req.csrfToken?.() || "",
            zielarten,
            felder,
          }),
        );
      } catch (e) {
        return res
          .status(409)
          .type("text/plain")
          .send(
            (e instanceof Hinweis
              ? e.message
              : "Import nicht verfügbar. Installation und Einrichtung prüfen.") +
              " Zurück zu " +
              pfad,
          );
      } finally {
        delete b.passwort;
      }
    },
  };
}
module.exports = { route, transport };
