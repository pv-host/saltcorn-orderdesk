"use strict";
const { randomUUID } = require("node:crypto");
const { isIP } = require("node:net");
const { lesen, load, gemeinsam } = require("./import");
const { profil, zielkreis } = require("./bestand");
const { store } = require("./daten");
const { regeln, offen, analyse, konto, privatname } = require("./zuordnung");
const { historie } = require("./empfaenger");
const db = require("@saltcorn/data/db");
const zielarten = [
  "Auftrag",
  "Rechnung",
  "Angebot",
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
  delete j.manuell;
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
  if (quelle) {
    const code =
      typeof e.code === "string" && /^[A-Z][A-Z0-9_]{1,59}$/.test(e.code)
        ? e.code
        : "OHNE_FEHLERCODE";
    const meldungen = {
      HANDSHAKE_NO_SSL_SUPPORT:
        "Der MariaDB-Server ist erreichbar, bietet aber kein TLS an. Zurück zur Verbindung: Nur bei einer Offline-Kopie im isolierten, geschützten Netz die MariaDB-TLS-Option abwählen. Saltcorn weiterhin per HTTPS öffnen.",
      HANDSHAKE_SSL_ERROR:
        "TLS-Aushandlung fehlgeschlagen. Zertifikatskette, Gültigkeit und die im Zertifikat hinterlegte IP-Adresse prüfen.",
      ERR_TLS_CERT_ALTNAME_INVALID:
        "Das Zertifikat ist nicht für die angegebene MariaDB-IP ausgestellt.",
      CERT_HAS_EXPIRED:
        "Das Zertifikat der Datenbankverbindung ist abgelaufen.",
      DEPTH_ZERO_SELF_SIGNED_CERT:
        "Das selbstsignierte MariaDB-Zertifikat wird nicht als vertrauenswürdig erkannt.",
      SELF_SIGNED_CERT_IN_CHAIN:
        "Die Zertifikatskette der Datenbank ist nicht vertrauenswürdig.",
      UNABLE_TO_VERIFY_LEAF_SIGNATURE:
        "Die MariaDB-Zertifikatskette ist unvollständig oder nicht vertrauenswürdig.",
      ER_DBACCESS_DENIED_ERROR:
        "Die Anmeldung ist möglich, das Lesekonto darf aber nicht auf diese Datenbank zugreifen.",
      ER_HOST_NOT_PRIVILEGED:
        "Der MariaDB-Server erlaubt diesem Saltcorn-Host keine Anmeldung.",
      ER_NOT_SUPPORTED_AUTH_MODE:
        "Das Anmeldeverfahren des Lesekontos wird vom Treiber nicht unterstützt.",
      ER_SECURE_TRANSPORT_REQUIRED:
        "Der MariaDB-Server verlangt TLS. TLS mit einem gültigen Zertifikat verwenden.",
      ECONNRESET:
        "Der Verbindungsaufbau wurde von der Gegenstelle zurückgesetzt. MariaDB-Port und Serverprotokoll prüfen.",
      EHOSTUNREACH:
        "Der Datenbankhost ist aus dem Saltcorn-Prozess nicht erreichbar.",
      ENETUNREACH:
        "Vom Saltcorn-Prozess besteht keine Route ins Datenbanknetz.",
      PROTOCOL_CONNECTION_LOST:
        "Die MariaDB-Verbindung wurde während des Vorgangs beendet.",
      PROTOCOL_SEQUENCE_TIMEOUT:
        "Die Abfrage wurde nicht innerhalb des Zeitlimits abgeschlossen.",
      MODULE_NOT_FOUND:
        "Der mitgelieferte MariaDB-Treiber fehlt. Pluginordner vollständig entpacken.",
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
    };
    const nr = Number.isInteger(e.errno) ? " · Nr. " + e.errno : "";
    const state =
      typeof e.sqlState === "string" && /^[0-9A-Z]{5}$/.test(e.sqlState)
        ? " · SQLSTATE " + e.sqlState
        : "";
    return (
      (meldungen[code] ||
        "MariaDB-Vorgang fehlgeschlagen. Fehlercode und Phase zur Prüfung weitergeben.") +
      " [" +
      code +
      nr +
      state +
      "]"
    );
  }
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
function stand(j, phase, daten = {}) {
  const zeit = Date.now();
  if (j.phase !== phase) {
    const alt = j.verlauf.at(-1);
    if (alt) alt.ende = zeit;
    j.verlauf.push({ phase, zeit });
  }
  j.phase = phase;
  const { fertig, gesamt, zeilen, tabellen, anzahl } = j.stand || {};
  j.stand = { fertig, gesamt, zeilen, tabellen, anzahl, ...daten, zeit };
  const x = j.verlauf.at(-1);
  x.i = daten.i;
  x.n = daten.n;
  x.hinweis = daten.hinweis;
  x.info = daten.info;
}
function start(j, typ, fn) {
  j.phase = null;
  j.stand = null;
  j.transaktion = "";
  j.fehlerphase = null;
  j.gespeichert = null;
  j.verlauf = [];
  j.laeuft = true;
  j.typ = typ;
  j.beginn = Date.now();
  j.ende = null;
  stand(j, "Auftrag angenommen");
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
      j.fehlerphase ??= j.phase;
    } finally {
      j.ende = Date.now();
      j.verlauf.at(-1).ende = j.ende;
      (j.protokolle ??= []).push({
        typ,
        verlauf: j.verlauf,
        fehlerphase: j.fehlerphase,
        beginn: j.beginn,
        ende: j.ende,
        transaktion: j.transaktion,
      });
      j.laeuft = false;
      j.token = randomUUID();
      frist(j);
    }
  });
}
function vorschlag(j) {
  const s = j.src;
  const keys = profil(s);
  ok(
    !j.alle || keys.length === 3,
    "Für den gemeinsamen Import müssen IB, GC und EU vorhanden sein.",
  );
  let fest;
  try {
    fest = j.alle ? "*" : zielkreis(s, j.mandant);
    if (j.alle) zielkreis(s, 1);
  } catch {
    throw new Hinweis(
      "Belegkreise oder Zielmandant prüfen: IB → 1, GC → 2, EU → 3.",
    );
  }
  j.manuell = {};
  stand(j, "Kontaktregeln ermitteln");
  j.regeln = regeln(s);
  stand(j, "Nummernfelder und Belegarten zuordnen");
  j.map = {
    fest,
    belegkreis: fest,
    nummernfeld: fest ? "USER_ID" : "",
    artikelnummernfeld: fest ? "USER_ID" : "",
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
    const art = wert(typen.get(k))
      .replace(/^[A-Za-z0-9]+-/, "")
      .toLowerCase();
    if (!j.map.typen[k])
      j.map.typen[k] = {
        alt: typen.get(k) || "Unbekannt",
        ziel: zielarten.find((x) => x.toLowerCase() === art) || "",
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
  const unklar = Object.values(j.regeln).filter(offen).length;
  ok(
    !unklar,
    unklar +
      " Kontakte sind noch ungeklärt. Bitte die Ausnahmeliste bearbeiten.",
  );
  for (const [k, r] of Object.entries(j.regeln)) {
    ok(
      r.art && (r.art === "Auslassen" || r.nummer),
      "Kontakt " + k + ": Art oder Nummer fehlt.",
    );
    if (konto(r)) {
      ok(r.name, "Empfängername fehlt: " + k);
      map.kunden[k] = { nummer: r.nummer, name: r.name, art: r.art };
    } else if (r.art === "Person") {
      ok(
        j.regeln[r.kunde]?.art === "Firma",
        "Kontakt " + k + ": Firmen-ID prüfen.",
      );
      map.kontakte[k] = { kunde: +r.kunde, nummer: r.nummer, grund: r.grund };
    } else
      map.kontakte[k] =
        r.art === "Archivkontakt"
          ? { archivkontakt: true, nummer: r.nummer }
          : { nurArchiv: true };
  }
  ok(Object.keys(map.kunden).length, "Mindestens einen Debitor zuordnen.");
  ok(
    Object.keys(require("./bestand").bestand(j.src).kreise).length < 2 ||
      map.belegkreis,
    "Belegkreis für den Zielmandanten wählen.",
  );
  const daten = require("./bestand").teil(j.src, map.belegkreis);
  const h = historie(daten, j.regeln, map.ausnahmen);
  ok(
    !h.gruppen.length,
    "Historische Empfänger prüfen: " +
      h.gruppen.length +
      " offene Zuordnungen.",
  );
  return map;
}
async function ausfuehren(j, commit, nurPlan = false) {
  stand(
    j,
    nurPlan ? "Wiederholungen vorbereiten" : "Gespeicherte Zuordnungen prüfen",
  );
  await new Promise(setImmediate);
  const map = nurPlan ? null : zuordnung(j);
  stand(j, "Saltcorn-Datenbank und Zielmandanten prüfen");
  const c = await db.getClient();
  try {
    stand(j, "Zieltransaktion öffnen");
    await c.query("BEGIN");
    j.transaktion = "Offen · noch nicht gespeichert";
    await c.query("SET LOCAL search_path TO public");
    await c.query("SET LOCAL lock_timeout='10s'");
    ok(
      (await c.query("SELECT pg_try_advisory_xact_lock(192477,902) AS frei"))
        .rows[0].frei,
      "Ein anderer Import läuft.",
    );
    stand(j, "Aktive Zielmandanten prüfen");
    for (const ziel of j.ziele)
      ok(
        (
          await c.query(
            "SELECT id FROM orderdesk_firma WHERE id=$1 AND name=$2 AND aktiv IS DISTINCT FROM 'nein' FOR SHARE",
            [ziel.id, ziel.name],
          )
        ).rowCount,
        "Zielmandant wurde geändert.",
      );
    const melden = (phase, p) => stand(j, phase, p);
    let ergebnis;
    if (nurPlan) {
      ergebnis = { "Ergänzte Aufträge": 0 };
      for (const [idx, ziel] of j.ziele.entries()) {
        const prefix = "Mandant " + ziel.id + " · ";
        const n = await require("./turnus").abgleich(
          store(c, ziel.id),
          j.src,
          (phase, p = {}) =>
            stand(j, prefix + phase, {
              ...p,
              gesamt: j.ziele.length,
              fertig: idx,
            }),
        );
        ergebnis["Ergänzte Aufträge"] += n;
        stand(j, prefix + "Abgleich beendet", {
          fertig: idx + 1,
          gesamt: j.ziele.length,
          info: n + " ergänzt",
        });
      }
    } else
      ergebnis = j.alle
        ? await gemeinsam(c, j.src, map, melden)
        : await load(store(c, j.mandant), j.src, map, melden);
    stand(j, commit ? "Zieltransaktion speichern" : "Probelauf zurückrollen");
    if (commit) j.transaktion = "Speicherung wird bestätigt";
    await c.query(commit ? "COMMIT" : "ROLLBACK");
    j.transaktion = commit
      ? "Speicherung bestätigt"
      : "Rücknahme bestätigt · keine Geschäftsdaten gespeichert";
    stand(j, j.transaktion);
    j.ergebnis = ergebnis;
    if (commit) {
      j.fertig = true;
      delete j.src;
      delete j.map;
      delete j.regeln;
      delete j.manuell;
    } else j.probe = true;
  } catch (e) {
    j.fehlerphase = j.phase;
    const unsicher = j.transaktion === "Speicherung wird bestätigt";
    stand(j, "Zieltransaktion nach Fehler beenden");
    try {
      await c.query("ROLLBACK");
      j.transaktion = unsicher
        ? "Speicherstatus unklar · Ziel vor Wiederholung prüfen"
        : "Rücknahme bestätigt · keine Geschäftsdaten gespeichert";
    } catch {
      j.transaktion =
        "Transaktionsstatus unklar · Ziel vor Wiederholung prüfen";
    }
    throw e;
  } finally {
    c.release();
  }
}
function speichern(j, b) {
  const m = j.map;
  if (b.aktion === "felder") {
    const w = wert(b.belegkreis);
    ok(
      !w ||
        w === "*" ||
        Object.hasOwn(require("./bestand").bestand(j.src).kreise, w),
      "Unbekannter Belegkreis.",
    );
    m.belegkreis = m.fest || w;
    m.nummernfeld = felder.includes(b.beleg) ? b.beleg : "";
    m.artikelnummernfeld = felder.includes(b.artikel) ? b.artikel : "";
    for (const [k, t] of Object.entries(m.typen))
      t.ziel = zielarten.includes(b["typ" + k]) ? b["typ" + k] : "";
  } else if (b.aktion === "kontakte") {
    const aenderung = { ...j.manuell };
    const firmen = Object.entries(j.regeln).filter(
      ([, v]) => v.art === "Firma" && !v.konflikt,
    );
    for (const k of Object.keys(j.regeln)) {
      if (!Object.hasOwn(b, "art" + k)) continue;
      const r = j.regeln[k],
        art = b["art" + k];
      const name = wert(b["name" + k]),
        nummer = wert(b["nr" + k]),
        wahl = wert(b["firma" + k]);
      const kunde = wahl ? firmen.find(([, v]) => v.nummer === wahl)?.[0] : "";
      if (
        art === r.art &&
        name === r.name &&
        nummer === r.nummer &&
        wahl === (j.regeln[r.kunde]?.nummer || "")
      )
        continue;
      if (!art && !wahl) {
        delete aenderung[k];
        continue;
      }
      const ziel = art || "Person";
      ok(
        ["Firma", "Privatkunde", "Person", "Auslassen"].includes(ziel),
        "Art prüfen.",
      );
      if (ziel === "Person")
        ok(
          kunde && kunde !== k,
          "Kontakt " + k + ": eine gültige Firmen-Kundennummer wählen.",
        );
      aenderung[k] = {
        art: ziel,
        name:
          ziel === "Privatkunde" && !name
            ? privatname(j.src.CONTACT.find((c) => c.ID === +k))
            : name,
        nummer,
        kunde: ziel === "Person" ? +kunde : "",
        grund: "Manuell bestätigt",
      };
    }
    j.regeln = regeln(j.src, aenderung);
    j.manuell = aenderung;
  } else if (b.aktion === "historie") {
    ok(
      Object.keys(require("./bestand").bestand(j.src).kreise).length < 2 ||
        m.belegkreis,
      "Zuerst einen Belegkreis auswählen und speichern.",
    );
    const h = historie(
      require("./bestand").teil(j.src, m.belegkreis),
      j.regeln,
      m.ausnahmen,
    );
    const konten = new Map(
      Object.entries(j.regeln)
        .filter(([, v]) => konto(v) && !offen(v))
        .map(([id, v]) => [v.nummer, +id]),
    );
    const a = {};
    for (const g of h.gruppen) {
      const nr = wert(b["ziel" + g.id]);
      if (!nr) continue;
      ok(konten.has(nr), "Debitor für Beleg " + g.id + " nicht eindeutig.");
      for (const id of g.ids)
        a[id] = {
          kunde: konten.get(nr),
          grund: "Historischer Empfänger manuell bestätigt",
        };
    }
    ok(Object.keys(a).length, "Mindestens einen Empfänger auswählen.");
    Object.assign(m.ausnahmen, a);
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
        konto(j.regeln[b.kunde]) && !offen(j.regeln[b.kunde]) && wert(b.grund),
        "Debitor und Begründung prüfen.",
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
  j.ende = null;
  j.gespeichert = {
    zeit: Date.now(),
    name: {
      felder: "Nummern und Belegarten",
      kontakte: "Kontaktzuordnungen",
      historie: "Historische Empfänger",
      korrektur: "Einzelkorrektur",
    }[b.aktion],
  };
  j.protokolle.push({
    typ: "zuordnung",
    beginn: j.gespeichert.zeit,
    ende: j.gespeichert.zeit,
    verlauf: [
      {
        phase: j.gespeichert.name,
        zeit: j.gespeichert.zeit,
        ende: j.gespeichert.zeit,
      },
    ],
  });
  j.stand = null;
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
  const alle = b.mandant === "alle";
  const ziele = firmen
    .filter((f) => (alle ? [1, 2, 3].includes(f.id) : f.id === +b.mandant))
    .sort((a, b) => a.id - b.id);
  ok(!alle || ziele.length === 3, "Aktive Mandanten 1, 2 und 3 einrichten.");
  const firma = ziele[0];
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
  const j = (job = {
    lauf: randomUUID(),
    owner,
    alle,
    ziele,
    mandant: firma.id,
    firma: alle
      ? ziele
          .map(
            (f) => ["IB", "GC", "EU"][f.id - 1] + " → " + f.id + " · " + f.name,
          )
          .join(" / ")
      : firma.name,
  });
  start(j, "lesen", async () => {
    try {
      const src = await lesen(config, (phase, p) => stand(j, phase, p));
      stand(j, "Kontakt- und Belegzuordnung vorbereiten");
      await new Promise(setImmediate);
      j.src = src;
      try {
        vorschlag(j);
        stand(j, "Vorschau vorbereitet · Quelle geschlossen");
      } catch (e) {
        delete j.src;
        throw e;
      }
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
  for (const key of [
    "m",
    "seite",
    "offen",
    "suche",
    "analyse",
    "lauf",
    "stand",
  ])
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
      const nonce = randomUUID();
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Referrer-Policy", "same-origin");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'nonce-" +
          nonce +
          "'; connect-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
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
        ok(
          !job || job.owner === owner,
          "Ein Import ist bereits in einer anderen Sitzung geöffnet.",
        );
        if (method === "get" && req.query?.stand === "1") {
          if (!job || req.query.lauf !== job.lauf)
            return res
              .status(409)
              .type("application/json")
              .send(JSON.stringify({ status: "nicht_verfügbar" }));
          return res.type("application/json").send(
            JSON.stringify({
              aktiv: job.laeuft,
              html: require("./importseite").anzeige(job),
            }),
          );
        }
        if (
          method === "get" &&
          req.query?.lauf &&
          req.query.lauf !== job?.lauf
        ) {
          return res
            .status(409)
            .type("html")
            .send(
              require("./importseite").hinweis(
                "Der angeforderte Lauf ist in diesem Worker nicht verfügbar. Die Vorschau kann abgelaufen sein, der Container wurde neu gestartet oder ein anderer Worker hat geantwortet. Vor einem neuen Import zuerst den Zielbestand prüfen.",
              ),
            );
        }
        const f =
          !job && (method === "get" || b.aktion === "lesen")
            ? await firmen()
            : [];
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
              if (b.aktion === "plaene") {
                ok(
                  j.src.AUTOMATED_SETTLEMENT?.length &&
                    b.sicherung === "ja" &&
                    b.freigabe === "ERGÄNZEN",
                  "Sicherung und Freigabe erforderlich.",
                );
                start(j, "plaene", () => ausfuehren(j, true, true));
              } else if (b.aktion === "probe")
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
              (job ? "?lauf=" + job.lauf : "") +
              (b.aktion === "kontakte"
                ? "&seite=" +
                  (+b.seite || 1) +
                  "&suche=" +
                  encodeURIComponent(wert(b.suche)) +
                  "&offen=" +
                  (b.offen === "alle" ? "alle" : "ja") +
                  "#kontakte"
                : b.aktion === "historie"
                  ? "#historie"
                  : ""),
          );
        }
        if (job) frist(job);
        if (
          req.query?.protokoll === "1" &&
          job &&
          !job.laeuft &&
          req.query.lauf === job.lauf
        ) {
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="orderdesk-importprotokoll.txt"',
          );
          return res
            .type("text/plain")
            .send(require("./importseite").protokoll(job));
        }
        if (req.query?.analyse === "1" && job?.src && !job.laeuft) {
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="orderdesk-zuordnungsanalyse.json"',
          );
          return res
            .type("application/json")
            .send(
              JSON.stringify(
                analyse(job.src, job.regeln, job.map.ausnahmen),
                null,
                2,
              ),
            );
        }
        return res.type("html").send(
          require("./importseite")({
            j: job,
            nonce,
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
          .type("html")
          .send(
            require("./importseite").hinweis(
              e instanceof Hinweis
                ? e.message
                : "Import nicht verfügbar. Installation und Einrichtung prüfen.",
            ),
          );
      } finally {
        delete b.passwort;
      }
    },
  };
}
module.exports = { route, transport };
