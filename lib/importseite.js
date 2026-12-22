"use strict";
const { stern } = require("./hilfen");
const e = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const input = (n, v = "", type = "text", extra = "") =>
  '<input type="' +
  type +
  '" name="' +
  n +
  '" value="' +
  e(v) +
  '" ' +
  extra +
  ">";
const hidden = (n, v) => input(n, v, "hidden");
const select = (n, values, v, placeholder = "Bitte wählen") =>
  (["mandant", "objekt"].includes(n)
    ? '<select required name="'
    : '<select name="') +
  n +
  '"><option value="">' +
  placeholder +
  "</option>" +
  values
    .map((x) => {
      const [k, l] = Array.isArray(x) ? x : [x, x];
      return (
        '<option value="' +
        e(k) +
        '" ' +
        (String(k) === String(v) ? "selected" : "") +
        ">" +
        e(l) +
        "</option>"
      );
    })
    .join("") +
  "</select>";
const label = (t, h) =>
  "<label>" +
  e(t) +
  (/^[^>]*\srequired[\s>]/.test(h) ? stern : "") +
  h +
  "</label>";
const action = (t) => '<button type="submit">' + t + "</button></form>";
const link = "/orderdesk/import";
const styles = `
*{box-sizing:border-box}body{background:#f3f6f9;color:#1d3343;font:15px/1.5 system-ui;margin:0}
main{width:96%;margin:clamp(10px,2vw,32px) auto}nav,.row,.steps{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
nav b{margin-right:auto}a{color:#07676a}h1{font-size:28px;margin:18px 0}h2{font-size:19px;margin:0 0 15px}
section,details{border:1px solid #dbe4ea;background:white;padding:22px;border-radius:10px;margin:16px 0}
.steps{gap:4px}.steps span{background:#dfE8ed;flex:1;min-width:130px;padding:10px 14px;border-radius:5px}
.steps .now,button{color:white;background:#066863}label,summary{font-weight:600}summary,button{cursor:pointer}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:15px;margin:16px 0}
input,select,button{padding:10px;border:1px solid #c4d2db;border-radius:6px;font:inherit;max-width:100%}
input:not([type=checkbox]),select{width:100%;background:#fff;color:inherit}label input,label select{margin-top:5px}button{border:0;font-weight:600;padding:11px 18px;margin:10px 0}
.danger{background:#903d20}small,.muted{color:#506677}small{display:block}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}
td,th{padding:9px 6px;border-bottom:1px solid #e0e8ed}td input,td select{min-width:110px;padding:7px}th{background:#f2f6fa}
.ok,.err{padding:14px;border-left:4px solid #16836e;background:#e3f5ed}.err{background:#fdf0e8;border-color:#ac5021}
.lauf h2{margin:0}.lauf .row{justify-content:space-between}.lauf strong{font-size:22px;color:#07676a}
.livebar{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.livebar span{flex:1;min-width:180px}.livebar button{margin:0}.livebar button:disabled{opacity:.6}
.schritt{border-left:5px solid #08756e}.schritt>.row a{display:inline-block;padding:8px 12px;background:#066863;color:white;border-radius:6px;text-decoration:none}
.lauf .verlauf{margin:16px 0 0;padding:0;list-style:none}.verlauf li{display:flex;gap:18px;padding:6px 0;border-top:1px solid #edf1f5;font-size:14px}.verlauf time{color:#506677;font-variant-numeric:tabular-nums}.verlauf li:first-child{font-weight:600}
#live.alt .lauf{opacity:.65}.checkliste a{display:block;padding:10px 12px;border-bottom:1px solid #dbe4ea;text-decoration:none}.checkliste a:hover{background:#eef7f6}.checkliste a b{display:inline-block;min-width:100px}.checkliste .offen{color:#944717}.lauf .teil{height:10px;accent-color:#4075a0;margin:6px 0 12px}.journal{font-variant-numeric:tabular-nums}.journal td:first-child,.journal td:last-child{white-space:nowrap}.journal tr:first-child td{font-weight:600}.journal .fehler{color:#972d19}.lauf details{padding:10px}.lauf .zeit{gap:8px}section[id]{scroll-margin-top:15px}details[id]{scroll-margin-top:15px}.lauf .aktiv{background:#edf7f7}.lauf p{margin:8px 0}html{scroll-padding-top:10px}
.steps .done{background:#dbeee7;color:#175946}.steps .failed{background:#f7e1db;color:#89391d}
.lauf progress{height:20px;display:block;margin:15px 0 8px}.lauf .zeit{font-variant-numeric:tabular-nums;border-top:1px solid #dbe4ea;margin-top:15px;padding-top:12px}.lauf .warn{background:#fff4dc;color:#724b08;padding:10px}
.stat{font-size:23px;font-weight:600}.stat small{font-size:14px;font-weight:400}progress{width:100%;accent-color:#08756e}form{margin:0}pre{white-space:pre-wrap}
`;
// Nur die Statusanzeige abrufen. Kein Formular absenden, kein Neuladen im Intervall.
function formschutz() {
  const offen = new Set();
  let senden = false;
  document.addEventListener("input", (ev) => {
    const f = ev.target.form;
    if (
      f &&
      ["felder", "kontakte", "historie", "korrektur"].includes(
        f.elements.aktion?.value,
      )
    )
      offen.add(f);
  });
  window.addEventListener("beforeunload", (ev) => {
    if (offen.size && !senden) {
      ev.preventDefault();
      ev.returnValue = "";
    }
  });
  document.addEventListener("submit", (ev) => {
    const f = ev.target;
    if (senden) {
      ev.preventDefault();
      return;
    }
    if ([...offen].some((x) => x !== f)) {
      if (
        !offen.has(f) ||
        !confirm(
          "Änderungen in anderen Abschnitten verwerfen und nur diesen Abschnitt speichern?",
        )
      ) {
        ev.preventDefault();
        const ziel = [...offen].find((x) => x !== f);
        ziel.scrollIntoView({ block: "center" });
        if (!ziel.querySelector(".ungespeichert")) {
          const msg = document.createElement("p");
          msg.className = "err ungespeichert";
          msg.textContent =
            "Ungespeicherte Angaben. Diesen Abschnitt zuerst speichern oder Änderungen durch Neuladen verwerfen.";
          ziel.prepend(msg);
        }
        return;
      }
    }
    senden = true;
    const btn = ev.submitter;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Bitte warten …";
    }
  });
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href="#plaene"]');
    if (a) document.getElementById("plaene").open = true;
  });
  window.addEventListener("pageshow", (ev) => {
    if (ev.persisted && senden) location.reload();
  });
}
function liveAnzeige() {
  const el = (id) => document.getElementById(id);
  const live = el("live"),
    knopf = el("aktualisieren"),
    info = el("verbindung");
  const url = el("neuLaden").href;
  let timer,
    aktiv = false,
    beendet = false;
  let ausfall = 0;
  async function abrufen() {
    if (aktiv || beendet) return;
    aktiv = true;
    clearTimeout(timer);
    knopf.disabled = true;
    const ctl = new AbortController(),
      limit = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(url + "&stand=1", {
        cache: "no-store",
        redirect: "error",
        credentials: "same-origin",
        signal: ctl.signal,
      });
      if (r.status === 409 || r.status === 403) {
        if (r.status === 409 && ausfall++ < 3) throw Error();
        info.className = "err";
        info.textContent =
          "Importstatus nicht verfügbar. Sitzung und zuständigen Saltcorn-Worker prüfen. Keinen zweiten Import starten. Status manuell erneut abrufen.";
        live.classList.add("alt");
        return;
      }
      if (!r.ok || !r.headers.get("content-type")?.includes("application/json"))
        throw Error();
      const s = await r.json();
      if (s.aktiv === false) {
        beendet = true;
        if (s.html) live.innerHTML = s.html;
        info.textContent = "Vorgang beendet. Ergebnis wird geladen.";
        location.replace(url);
        return;
      }
      if (s.aktiv !== true || !s.html) throw Error();
      const offen = live.querySelector?.("details")?.open;
      live.innerHTML = s.html;
      if (offen && live.querySelector?.("details"))
        live.querySelector("details").open = true;
      ausfall = 0;
      live.classList.remove("alt");
      info.className = "muted";
      info.textContent = "Verbunden · Aktualisierung jede Sekunde";
    } catch {
      ausfall++;
      live.classList.add("alt");
      info.className = "err";
      info.textContent =
        "Status nicht erreichbar. Letzter bekannter Stand, kein bestätigter Abbruch. Die Abfrage wird wiederholt. Nicht erneut importieren.";
    } finally {
      clearTimeout(limit);
      aktiv = false;
      knopf.disabled = false;
    }
    timer = setTimeout(
      abrufen,
      Math.min(8000, 1000 * 2 ** Math.min(3, ausfall)),
    );
  }
  knopf.onclick = abrufen;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) abrufen();
  });
  abrufen();
}
const titel = {
  zuordnung: "Zuordnung gespeichert",
  lesen: "Einlesen",
  probe: "Probelauf",
  import: "Übernahme",
  plaene: "Positionspläne ergänzen",
};
const de = (n) => Number(n).toLocaleString("de-DE");
const uhr = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  timeStyle: "medium",
});
const zeit = (t) => uhr.format(t);
function dauer(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
const menge = (x) => (Number.isFinite(x.n) ? de(x.i) + " von " + de(x.n) : "");
function zeilen(j) {
  return (j.verlauf || []).map((x, i) => [
    zeit(x.zeit),
    x.phase,
    [menge(x), x.info].filter(Boolean).join(" · "),
    dauer((x.ende || j.ende || Date.now()) - x.zeit),
    j.fehlerphase === x.phase
      ? "Fehler"
      : x.hinweis ||
        (!x.ende && j.laeuft && i === j.verlauf.length - 1
          ? "Läuft"
          : x.n === 0
            ? "Leer"
            : "Fertig"),
  ]);
}
function tabelle(rows) {
  return (
    '<div class="scroll"><table class="journal"><thead><tr><th>Start</th><th>Schritt</th><th>Fortschritt</th><th>Dauer</th><th>Status</th></tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          '<tr class="' +
          (r[4] === "Fehler" ? "fehler" : r[4] === "Läuft" ? "aktiv" : "") +
          '">' +
          r.map((x) => "<td>" + e(x) + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function protokoll(j) {
  return [
    "orderDesk · Importprotokoll · Zeitangaben Europe/Berlin",
    ...(j.protokolle || []).flatMap((l) => [
      "",
      titel[l.typ] +
        " · " +
        new Date(l.beginn).toLocaleString("de-DE", {
          timeZone: "Europe/Berlin",
        }) +
        " · " +
        (l.fehlerphase ? "Fehler" : "Abgeschlossen"),
      "Start | Schritt | Fortschritt | Dauer | Status",
      ...zeilen(l).map((r) => r.join(" | ")),
      l.transaktion || "",
    ]),
  ].join("\n");
}
function anzeige(j) {
  const p = j.stand,
    jetzt = Date.now();
  if (!p || (!j.laeuft && !j.ende)) return "";
  const ende = !j.laeuft && !j.fehler,
    alter = jetzt - p.zeit;
  const prozent = ende
    ? 100
    : p.gesamt
      ? Math.min(99, Math.floor((100 * p.fertig) / p.gesamt))
      : null;
  const balken = (name, val, cls = "") =>
    '<progress class="' +
    cls +
    '" aria-label="' +
    e(name) +
    '" max="100" ' +
    (val === null ? "" : 'value="' + val + '"') +
    "></progress>";
  const rows = zeilen(j).reverse();
  const einheit =
    j.typ === "lesen"
      ? "Zeilen"
      : j.typ === "plaene"
        ? "Mandanten"
        : "Verarbeitungsschritten";
  return (
    '<section class="lauf"><div class="row" role="status"><h2>' +
    titel[j.typ] +
    " " +
    (j.laeuft ? "läuft" : j.fehler ? "abgebrochen" : "abgeschlossen") +
    "</h2><strong>" +
    (prozent === null ? "" : prozent + " %") +
    "</strong></div>" +
    (prozent === null && !j.laeuft ? "" : balken(titel[j.typ], prozent)) +
    (p.gesamt != null
      ? "<small>" +
        de(p.fertig) +
        " von " +
        de(p.gesamt) +
        " " +
        einheit +
        (p.anzahl
          ? " · " + p.tabellen + " von " + p.anzahl + " Tabellen"
          : "") +
        (p.umfang
          ? " · " + e(p.mandant) + ": " + de(p.lokal) + " von " + de(p.umfang)
          : "") +
        "</small>"
      : "") +
    (j.laeuft
      ? "<p><b>" +
        e(j.phase) +
        "</b> " +
        e([menge(p), p.info].filter(Boolean).join(" · ")) +
        "</p>" +
        (p.n
          ? balken("Aktueller Schritt", Math.floor((100 * p.i) / p.n), "teil")
          : "")
      : "") +
    (j.transaktion ? "<p>" + e(j.transaktion) + "</p>" : "") +
    (j.laeuft
      ? "<small>" +
        {
          lesen:
            "Danach: Zuordnungen prüfen. Es werden noch keine Geschäftsdaten gespeichert.",
          probe:
            "Danach: Rücknahme bestätigen und Ergebnis prüfen. Keine automatische Übernahme.",
          import: "Danach: Mengenkontrolle und Speicherbestätigung abwarten.",
          plaene:
            "Nur bestehende Aufträge abgleichen. Keine Serie wird aktiviert.",
        }[j.typ] +
        "</small>"
      : "") +
    '<div class="zeit row"><span>Laufzeit <b>' +
    dauer((j.ende || jetzt) - j.beginn) +
    "</b></span>" +
    (j.laeuft
      ? "<span>Letzter Fortschritt " +
        zeit(p.zeit) +
        " · vor " +
        dauer(alter) +
        "</span><span>Serverstand " +
        zeit(jetzt) +
        "</span>"
      : "<span>Ende " + zeit(j.ende) + "</span>") +
    "</div>" +
    (j.laeuft && alter >= 30000
      ? '<p class="warn">Seit mindestens 30 Sekunden kein neuer Fortschritt. Eine Datenbankabfrage kann noch laufen. Bitte keinen zweiten Import starten.</p>'
      : "") +
    (j.laeuft
      ? "<small>Berlin · Der Gesamtbalken zählt abgeschlossene Einheiten, keine Restzeit. 100 % erst nach Abschluss. Container nicht neu starten.</small>" +
        tabelle(rows.slice(0, 4)) +
        (rows.length > 4
          ? "<details><summary>Frühere Schritte · insgesamt (" +
            rows.length +
            ")</summary>" +
            tabelle(rows.slice(4)) +
            "</details>"
          : "")
      : "") +
    "</section>"
  );
}
function stats(o) {
  return (
    '<div class="grid">' +
    Object.entries(o)
      .map(
        ([k, v]) =>
          '<div class="stat">' + e(v) + "<small>" + e(k) + "</small></div>",
      )
      .join("") +
    "</div>"
  );
}
module.exports = ({ j, f, q, csrf, zielarten, felder, nonce }) => {
  const form = (a) =>
    '<form method="post" action="' +
    link +
    '" autocomplete="off">' +
    hidden("_csrf", csrf) +
    hidden("aktion", a) +
    hidden("token", j?.token);
  const step = !j
    ? 0
    : j.laeuft || j.fehler
      ? { lesen: 0, probe: 2, import: 3, plaene: 1 }[j.typ]
      : j.fertig || j.probe
        ? 3
        : 1;
  let h =
    '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>FreeFaktura-Import | orderDesk</title><style>" +
    styles +
    "</style></head><body><main>" +
    '<nav><b>orderDesk · Administration</b><a href="/orderdesk/status">Installation prüfen</a><a href="/view/orderdesk_einrichtung">Einrichtung</a></nav><h1>FreeFaktura importieren</h1>' +
    '<div class="steps">' +
    (j?.typ === "plaene" && (j.laeuft || j.fertig || j.fehler)
      ? ["Einlesen", "Positionspläne ergänzen"]
      : ["Einlesen", "Zuordnung", "Probelauf", "Übernahme"]
    )
      .map(
        (t, i) =>
          '<span class="' +
          (i < step || j?.fertig
            ? "done"
            : i === step
              ? j?.fehler
                ? "failed"
                : "now"
              : "") +
          '">' +
          (i + 1) +
          " · " +
          t +
          (i < step || j?.fertig
            ? " · fertig"
            : i === step && j?.laeuft
              ? " · läuft"
              : i === step && j?.fehler
                ? " · Fehler"
                : "") +
          "</span>",
      )
      .join("") +
    "</div>";
  if (!j) {
    if (!f.length)
      h +=
        '<section>Zuerst eine aktive Firma in der <a href="/view/orderdesk_einrichtung">Einrichtung</a> anlegen.</section>';
    else
      h +=
        "<section><h2>Quelldatenbank · MariaDB</h2><p>Eine konsistente Offline-Kopie mit einem reinen Lesekonto verwenden. Die Verbindung erfolgt vom Saltcorn-Server aus.</p>" +
        form("lesen") +
        '<div class="grid">' +
        label(
          "Zielmandant",
          select(
            "mandant",
            [
              ...([1, 2, 3].every((id) => f.some((x) => x.id === id))
                ? [["alle", "Alle drei: IB → 1, GC → 2, EU → 3"]]
                : []),
              ...f.map((x) => [x.id, x.name + " · " + x.id]),
            ],
            q.m || (f.length === 1 ? f[0].id : ""),
          ),
        ) +
        label(
          "IP-Adresse",
          input("host", "", "text", 'required placeholder="192.168.1.20"'),
        ) +
        label(
          "Port",
          input("port", "3306", "number", 'min="1" max="65535" required'),
        ) +
        label("Datenbank", input("datenbank", "it_hau", "text", "required")) +
        label(
          "Benutzername",
          input("benutzer", "", "text", 'autocomplete="off" required'),
        ) +
        label(
          "Kennwort",
          input(
            "passwort",
            "",
            "password",
            'autocomplete="new-password" required',
          ),
        ) +
        "</div>" +
        '<p><label><input type="checkbox" name="tls" value="ja" checked> MariaDB über TLS mit Zertifikatsprüfung verbinden</label><small>Diese Option betrifft nur Saltcorn → MariaDB, nicht das HTTPS im Browser. Das Zertifikat muss zur Datenbank-IP passen. Nur für eine Offline-Kopie ohne TLS in einem isolierten, geschützten Netz abwählen. Es erfolgt kein automatischer Wechsel auf eine unverschlüsselte Verbindung.</small></p>' +
        '<p><label><input type="checkbox" name="kopie" value="ja" required>' +
        stern +
        " Ich verwende eine Offline-Kopie mit Leserechten.</label></p>" +
        action("Verbindung prüfen und Daten einlesen") +
        "<small>Die Zugangsdaten werden nicht gespeichert. Die Quelle wird nur gelesen. Noch keine Übernahme nach orderDesk.</small></section>" +
        "<section><h2>Vor dem Start</h2>Für den gemeinsamen Import müssen die aktiven Mandanten IB (ID 1), GC (ID 2) und EU (ID 3) eingerichtet sein. Jeder Zielmandant benötigt einen leeren Bestand. Nur einen Worker betreiben. Die Vorschau verfällt nach 60 Minuten ohne Bedienung oder bei einem Neustart. Probelauf und Übernahme brauchen keine erneute Anmeldung an MariaDB.</section>";
  } else {
    h +=
      "<p>Ziel: <b>" +
      e(j.firma) +
      "</b>" +
      (j.alle ? " · gemeinsame Transaktion" : " · Mandant " + j.mandant) +
      "</p>";
    const url = link + "?lauf=" + encodeURIComponent(j.lauf || "");
    let marke = h.length;
    if (j.laeuft) {
      h +=
        '<div class="livebar"><span id="verbindung" class="muted" role="status">Letzter Serverstand · Verbinde …</span><button id="aktualisieren" type="button">Status aktualisieren</button><a id="neuLaden" href="' +
        url +
        '">Seite neu laden</a></div>' +
        "<noscript>Automatische Aktualisierung ist deaktiviert. Bitte „Seite neu laden“ verwenden.</noscript>" +
        '<div id="live">' +
        anzeige(j) +
        "</div><small>Du kannst die Seite in derselben Sitzung wieder öffnen. Aktualisieren startet keinen zweiten Lauf.</small>" +
        '<script nonce="' +
        e(nonce) +
        '">(' +
        liveAnzeige.toString() +
        ")()</script>";
    } else {
      h += anzeige(j);
      if (j.fehler)
        h +=
          '<p class="err" role="alert"><b>' +
          e(j.fehlerphase || j.phase) +
          "</b><br>" +
          e(j.fehler) +
          "</p>";
      marke = h.length;
      if (j.gespeichert)
        h +=
          '<p class="ok">' +
          e(j.gespeichert.name) +
          " um " +
          zeit(j.gespeichert.zeit) +
          " gespeichert. Vor der Übernahme ist ein neuer Probelauf erforderlich.</p>";
      if (j.protokolle?.length)
        h +=
          '<details id="protokoll" ' +
          "><summary>Schrittprotokoll · " +
          j.protokolle.reduce((n, l) => n + l.verlauf.length, 0) +
          ' Schritte</summary><a href="' +
          url +
          '&amp;protokoll=1">Protokoll als Text herunterladen</a>' +
          j.protokolle
            .slice()
            .reverse()
            .map(
              (l) =>
                "<h3>" +
                titel[l.typ] +
                " · " +
                zeit(l.beginn) +
                " · " +
                (l.fehlerphase ? "Fehler" : "Abgeschlossen") +
                "</h3>" +
                tabelle(zeilen(l)) +
                "<p>" +
                e(l.transaktion) +
                "</p>",
            )
            .join("") +
          "</details>";
      if (j.src) {
        h +=
          '<details><summary>Gespeicherten Stand laden oder Quelldaten neu einlesen</summary><p><a href="' +
          url +
          '">Gespeicherten Stand laden</a> öffnet dieselbe Vorschau. Ungespeicherte Formulareingaben gehen verloren. Die Datenbank wird nicht erneut ausgelesen.</p>' +
          "<p>Für eine neue Abfrage der MariaDB zuerst diese Vorschau verwerfen. Das entfernt manuelle Zuordnungen und die Freigabe des Probelaufs, aber keine Daten in Saltcorn oder FreeFaktura. Danach die Verbindung erneut eingeben.</p>" +
          form("schliessen") +
          action("Vorschau verwerfen und zurück zur Verbindung") +
          "</details>";
      }
    }
    if (!j.laeuft) {
      if (j.ergebnis)
        h +=
          "<section><h2>" +
          (j.typ === "plaene"
            ? "Positionspläne ergänzt · kein Vollimport"
            : j.fertig
              ? "Übernahme abgeschlossen"
              : "Ergebnis des Probelaufs") +
          '</h2><p class="ok">' +
          (j.typ === "plaene"
            ? '<a href="/view/orderdesk_auftrag_liste?filter=intervall">Positionspläne prüfen</a>'
            : j.fertig
              ? 'Daten gespeichert. <a href="/view/orderdesk_debitor_liste?m=' +
                j.mandant +
                '">Debitoren prüfen</a>'
              : "Keine Geschäftsdaten gespeichert. Die Transaktion wurde zurückgerollt.") +
          "</p>" +
          stats(j.ergebnis) +
          "</section>";
      if (j.src) {
        const s = j.src,
          m = j.map;
        if (s.AUTOMATED_SETTLEMENT?.length)
          h +=
            '<details id="plaene"><summary>Bereits importiert? Nur Wiederholungen ergänzen</summary><p>' +
            s.AUTOMATED_SETTLEMENT.length +
            " Quelldatensätze. Ergänzt fehlende Pläne oder die Rechnungshistorie unveränderter, noch nicht aktivierter Pläne. Eingerichtete Serien bleiben unverändert. Keine Rechnung wird erzeugt.</p>" +
            form("plaene") +
            '<label><input type="checkbox" name="sicherung" value="ja" required> ' +
            stern +
            " Sicherung und Ziel geprüft</label>" +
            label(
              "Zur Bestätigung ERGÄNZEN eingeben",
              input("freigabe", "", "text", "required"),
            ) +
            "<button>Positionspläne ergänzen</button></form></details>";
        if (j.probe)
          h +=
            '<section id="freigabe"><h2>Verbindlich übernehmen</h2>' +
            form("import") +
            "<p>Der geprüfte Bestand wird in <b>" +
            e(j.firma) +
            "</b> gespeichert. Aufträge bleiben außerhalb des Archivs. Rechnungen: Zahlungsstatus unter Rechnungen prüfen.</p>" +
            '<p><label><input type="checkbox" name="sicherung" value="ja" required>' +
            stern +
            " Ziel gesichert und Zuordnungen geprüft</label></p>" +
            label(
              "Zur Bestätigung IMPORTIEREN eingeben",
              input("freigabe", "", "text", "required"),
            ) +
            '<button class="danger">Jetzt endgültig importieren</button></form></section>';
        h +=
          "<section><h2>Gelesener Bestand</h2>" +
          stats({
            Kontakte: s.CONTACT.length,
            Artikel: s.PRODUCT.length,
            Belege: s.ORDER.length,
            Positionen: s.ORDER_ITEM.length,
            Zahlungen: s.PAYMENT.length,
          }) +
          "<small>Verbindung geschlossen. Nur der eingelesene Bestand und deine Zuordnungen bleiben vorübergehend im Arbeitsspeicher.</small></section>" +
          '<section id="nummern"><h2>Nummern und Belegarten</h2>' +
          form("felder") +
          '<div class="grid">';
        const { bestand, teil } = require("./bestand"),
          info = bestand(s);
        const mehrfach = Object.keys(info.kreise).length > 1;
        let konflikt = 0;
        if (m.fest) {
          const n = require("./importregeln").nummern(
            mehrfach && m.belegkreis ? teil(s, m.belegkreis) : s,
          );
          konflikt = n.fehler.length;
          h +=
            "<p>Nummernprüfung: " +
            n.arten.size +
            " zugeordnet · davon " +
            n.alt +
            " ältere IB-Nummern mit 0 und " +
            n.gc +
            " GC-Sonderfälle 2023-330000 bis 330002 mit GC-Vorrechnung. Konflikte: " +
            n.fehler.length +
            (n.fehler.length
              ? " · Import gesperrt, Quell-ID: " +
                e(n.fehler.slice(0, 10).join(", "))
              : "") +
            "</p>";
        }
        if (m.fest)
          h +=
            "<p><b>" +
            (j.alle
              ? "IB → 1 · GC → 2 · EU → 3"
              : e(m.fest) + " → " + j.mandant) +
            "</b><br>Feste Zuordnung. Kategorie „abgeschlossen“ wird inaktiv. Doppelte Nummern bleiben mit Quell-ID erhalten.</p>";
        if (mehrfach && !m.fest)
          h += label(
            "Belegkreis für diesen Zielmandanten",
            select(
              "belegkreis",
              [
                ...Object.entries(info.kreise).map(([k, n]) => [
                  k,
                  k + " · " + n,
                ]),
                ["*", "Alle ausdrücklich zusammenführen"],
              ],
              m.belegkreis,
            ),
          );
        for (const [titel, key, arr, v] of [
          ["Belegnummer", "beleg", s.ORDER, m.nummernfeld],
          ["Artikelnummer", "artikel", s.PRODUCT, m.artikelnummernfeld],
        ])
          h += label(
            titel,
            select(
              key,
              felder.map((k) => [
                k,
                k +
                  " · " +
                  (arr
                    .slice(0, 3)
                    .map((r) => r[k] || "leer")
                    .join(", ") || "keine Daten"),
              ]),
              v || (!arr.length ? "ID" : ""),
            ),
          );
        for (const [k, t] of Object.entries(m.typen))
          h += label(
            t.alt + " · " + t.anzahl + " Belege",
            select("typ" + k, zielarten, t.ziel),
          );
        h += "</div>" + action("Auswahl speichern");
        if (mehrfach)
          h +=
            "<p>Kunden, Kontakte und Artikel werden vollständig je Zielmandant übernommen. " +
            info.quer +
            " kreisübergreifende Vorgänger bleiben bei Trennung nur im historischen Originalkopf erhalten.</p>";
        h +=
          "<p>Gesamtbestand: " +
          info.ohne +
          " Belege ohne gültigen Kontaktverweis. Doppelte USER_ID je Belegtyp (Quell-IDs): " +
          e(info.rechnungen.map((a) => a.join(" / ")).join("; ") || "keine") +
          ". Doppelte Artikelnummern (Quell-IDs): " +
          e(info.artikel.map((a) => a.join(" / ")).join("; ") || "keine") +
          ".</p></section>";
        const term = String(q.suche || "")
          .trim()
          .toLowerCase();
        const offen = (c) => require("./zuordnung").offen(j.regeln[c.ID]);
        const alle = q.offen === "alle";
        const firmen = Object.values(j.regeln).filter(
          (r) => r.art === "Firma" && !r.konflikt,
        );
        const personen = Object.values(j.regeln).filter(
          (r) => r.art === "Person" && !r.konflikt,
        );
        const anzahl = s.CONTACT.filter(offen).length;
        const privat = Object.values(j.regeln).filter(
          (v) => v.art === "Privatkunde" && !v.konflikt,
        );
        const historisch = require("./empfaenger").historie(
          mehrfach && m.belegkreis ? teil(s, m.belegkreis) : s,
          j.regeln,
          m.ausnahmen,
        );
        const fehlt =
          Number(!m.nummernfeld) +
          Number(!m.artikelnummernfeld) +
          Number(mehrfach && !m.belegkreis) +
          Object.values(m.typen).filter((t) => !t.ziel).length;
        const todo = [
          ["nummern", "Nummernfelder und Belegarten", fehlt + konflikt],
          ["kontakte", "Firmen und Personen", anzahl],
          [
            "historie",
            "Historische Rechnungsempfänger",
            historisch.gruppen.length,
          ],
        ];
        const offenPunkt = todo.find((t) => t[2]);
        const ziel = offenPunkt?.[0] || (j.probe ? "freigabe" : "probe");
        const naechster = offenPunkt
          ? offenPunkt[1] + " prüfen"
          : j.probe
            ? "Zur Freigabe"
            : "Zum Probelauf";
        const einstieg =
          '<section class="schritt"><h2>' +
          (j.probe
            ? "Probelauf erfolgreich · Freigabe ausstehend"
            : j.fehler
              ? "Lauf nicht abgeschlossen · Fehler prüfen"
              : "Vorschau bereit · noch nichts importiert") +
          '</h2><div class="checkliste">' +
          todo
            .map(
              ([id, name, n]) =>
                '<a class="' +
                (n ? "offen" : "") +
                '" href="#' +
                id +
                '"><b>' +
                (n ? n + " offen" : "Keine offenen Punkte") +
                "</b>" +
                name +
                "</a>",
            )
            .join("") +
          '</div><p>Die Übersicht bezieht sich auf gespeicherte Angaben. Änderungen in jedem Abschnitt separat speichern.</p><div class="row"><a href="#' +
          ziel +
          '">Nächster Schritt: ' +
          naechster +
          "</a>" +
          (s.AUTOMATED_SETTLEMENT?.length
            ? '<a href="#plaene">Alternativ: nur Positionspläne ergänzen</a>'
            : "") +
          "</div></section>";
        h = h.slice(0, marke) + einstieg + h.slice(marke);
        const rows = s.CONTACT.filter((c) => {
          const r = j.regeln[c.ID];
          return (
            (alle || offen(c)) &&
            [
              c.ID,
              c.FIRSTNAME,
              c.LASTNAME,
              c.COMPANY,
              r.nummer,
              r.name,
              j.regeln[r.kunde]?.name,
              j.regeln[r.kunde]?.nummer,
            ]
              .join(" ")
              .toLowerCase()
              .includes(term)
          );
        });
        const pages = Math.max(1, Math.ceil(rows.length / 30)),
          page = Math.min(pages, Math.max(1, parseInt(q.seite) || 1));
        const url = (n) =>
          link +
          "?seite=" +
          n +
          "&amp;suche=" +
          e(encodeURIComponent(term)) +
          "&amp;offen=" +
          (alle ? "alle" : "ja") +
          "#kontakte";
        h +=
          '<section id="kontakte"><h2>Firmen und Personen · ' +
          anzahl +
          " ungeklärt</h2>" +
          stats({
            Firmen: firmen.length,
            Privatkunden: privat.length,
            "Inaktive Kontakte": Object.values(j.regeln).filter(
              (v) => v.aktiv === "nein",
            ).length,
            "Verknüpfte Personen": personen.length,
            "Belege über Personen": personen.reduce((n, r) => n + r.belege, 0),
          }) +
          '<p><a href="/orderdesk/import?analyse=1">Zuordnungsanalyse herunterladen</a> · Nur Summen und Kategorie-/Typbezeichnungen, keine Kontakt- oder Belegzeilen.</p>' +
          "<p>Die automatische Zuordnung gilt für alle Seiten. Nur Ausnahmen bearbeiten. Eine Person über Firmenname oder IT-Hau-Kundennummer suchen und aus der Liste wählen. „Auslassen“ übernimmt keinen Kontakt. Betroffene Belege benötigen eine Ausnahme.</p>" +
          '<datalist id="firmen">' +
          firmen
            .map(
              (v) =>
                '<option value="' +
                e(v.nummer) +
                '">' +
                e(v.name) +
                "</option>",
            )
            .join("") +
          "</datalist>" +
          '<form method="get" action="/orderdesk/import#kontakte" class="row"><label>' +
          input("suche", term, "search", 'placeholder="Name, ID oder Nummer"') +
          '</label><label><input type="checkbox" name="offen" value="alle" ' +
          (alle ? "checked" : "") +
          '> Auch zugeordnete anzeigen</label><button>Filtern</button><a href="/orderdesk/import?offen=alle#kontakte">Alle</a> <a href="/orderdesk/import#kontakte">Nur offene</a></form>' +
          form("kontakte") +
          hidden("seite", page) +
          hidden("suche", term) +
          hidden("offen", q.offen) +
          '<div class="scroll"><table><thead><tr><th>ID · Quelle</th><th>Art</th><th>IT-Hau-Nr.</th><th>Debitorenname</th><th>Zugeordnete Firma</th></tr></thead><tbody>';
        if (!rows.length)
          h +=
            '<tr><td colspan="5">' +
            (!anzahl && !alle
              ? "Keine offenen Kontaktzuordnungen."
              : "Keine Treffer.") +
            "</td></tr>";
        for (const c of rows.slice((page - 1) * 30, page * 30)) {
          const k = c.ID,
            r = j.regeln[k];
          h +=
            "<tr><td>" +
            e(k) +
            " · " +
            e([c.FIRSTNAME, c.LASTNAME, c.COMPANY].filter(Boolean).join(" ")) +
            (r.aktiv === "nein" ? " <b>Inaktiv</b>" : "") +
            "<small>" +
            e(r.konflikt || r.grund) +
            " · " +
            r.belege +
            " Belege</small><small>Master: " +
            e(c.FK_TBL_CONTACT_MASTER || "–") +
            " · Beziehung: " +
            e(r.hinweis || "–") +
            "</small></td><td>" +
            select(
              "art" + k,
              [
                "Firma",
                "Privatkunde",
                "Person",
                ...(r.art === "Archivkontakt" ? ["Archivkontakt"] : []),
                "Auslassen",
              ],
              r.art,
              "Prüfen",
            ) +
            "</td><td>" +
            input("nr" + k, r.nummer) +
            "<small>" +
            e(
              r.art === "Firma" || r.art === "Privatkunde"
                ? require("./debitor").nummer(r.nummer) || ""
                : "",
            ) +
            "</small></td><td>" +
            input("name" + k, r.name) +
            "</td><td>" +
            input(
              "firma" + k,
              j.regeln[r.kunde]?.nummer || "",
              "text",
              'list="firmen" placeholder="Firma suchen"',
            ) +
            "<small>" +
            e(j.regeln[r.kunde]?.name) +
            "</small>" +
            "</td></tr>";
        }
        h +=
          "</tbody></table></div>" +
          action("Diese Seite speichern") +
          '<div class="row">' +
          (page > 1 ? '<a href="' + url(page - 1) + '">Zurück</a>' : "") +
          "Seite " +
          page +
          " / " +
          pages +
          (page < pages ? '<a href="' + url(page + 1) + '">Weiter</a>' : "") +
          "</div></section>";
        h +=
          '<section id="historie"><h2>Historische Rechnungsempfänger</h2>' +
          stats({
            "Abweichende Empfänger erkannt": historisch.gewechselt,
            "Rückgriff auf Stamm": historisch.standard.length,
            "Gesperrter Sammeldebitor": historisch.sammel.length,
            "Manuell bestätigt": historisch.geklaert,
            "Offene Gruppen": historisch.gruppen.length,
          });
        if (historisch.gruppen.length) {
          h +=
            "<p>Erst die Kontakte klären. Identische Anschriften desselben Kontakts werden zusammen bestätigt. Leere Anschriften sind Einzelfälle. Bei unterschiedlichen Firmen zuerst die Einzelkorrektur verwenden.</p>" +
            '<datalist id="empfaenger">' +
            [...firmen, ...privat]
              .map(
                (v) =>
                  '<option value="' +
                  e(v.nummer) +
                  '">' +
                  e(v.name) +
                  (v.aktiv === "nein" ? " · inaktiv" : "") +
                  "</option>",
              )
              .join("") +
            "</datalist>" +
            form("historie") +
            '<div class="scroll"><table><tr><th>Beleg / Quell-ID</th><th>Damals (BILL_TO)</th><th>Heute</th><th>Damals gültige Kundennummer</th></tr>';
          for (const g of historisch.gruppen.slice(0, 25)) {
            h +=
              "<tr><td>" +
              e(g.nummer) +
              " · " +
              e(require("./datum").de(g.datum)) +
              "<small>" +
              g.ids.length +
              " Beleg(e) · IDs " +
              e(g.ids.slice(0, 8).join(", ")) +
              (g.ids.length > 8 ? " …" : "") +
              '</small></td><td style="white-space:pre-line">' +
              e(g.anschrift) +
              "</td><td>" +
              e(j.regeln[g.heute]?.name || "offen") +
              "</td><td>" +
              input(
                "ziel" + g.id,
                "",
                "text",
                'list="empfaenger" placeholder="Debitor suchen"',
              ) +
              "</td></tr>";
          }
          h += "</table></div>" + action("Ausgewählte Empfänger bestätigen");
        }
        h += "</section>";
        h +=
          "<details id='korrektur'><summary>Einzelne Belege oder Artikel korrigieren</summary><p>Bei abweichendem Empfänger die Quell-ID und den Grund eintragen. Leere Werte entfernen die bisherige Ausnahme dieser ID.</p>" +
          form("korrektur") +
          '<div class="grid">' +
          label("Objekt", select("objekt", ["Beleg", "Artikel"], "Beleg")) +
          label("Quell-ID", input("quellid", "", "number", "required")) +
          label("Abweichende Nummer", input("nummer")) +
          label("Beleg: Debitor (Quell-ID)", input("kunde", "", "number")) +
          label("Beleg: Grund", input("grund")) +
          label("Artikel: Steuer in %", input("steuer")) +
          "</div>" +
          action("Korrektur speichern");
        for (const [title, values] of [
          ["Belegnummern", m.belegnummern],
          ["Artikelnummern", m.artikelnummern],
          ["Steuer", m.artikelsteuer],
          ["Firmenwechsel", m.ausnahmen],
        ])
          for (const [k, v] of Object.entries(values))
            h +=
              "<p>" +
              title +
              " · " +
              e(k) +
              ": " +
              e(v?.kunde ? v.kunde + " · " + v.grund : v) +
              "</p>";
        h +=
          '</details><section id="probe"><h2>Probelauf</h2><p>Änderungen vor dem Wechsel der Seite oder dem Start jeweils speichern. Jede gespeicherte Änderung hebt eine frühere Freigabe auf. Die Prüfung schreibt keine dauerhaften Geschäftsdaten, technische IDs können weiterlaufen.</p>' +
          (offenPunkt
            ? '<p class="err">Vor dem Probelauf: <a href="#' +
              ziel +
              '">' +
              naechster +
              "</a></p>"
            : j.probe
              ? '<a href="#freigabe">Bereits geprüft · zur Freigabe</a>'
              : form("probe") + action("Gespeicherte Zuordnung prüfen")) +
          "</section>";
      }
      if (!j.src)
        h +=
          form("schliessen") +
          action(j.fertig ? "Abschließen" : "Zurück zur Verbindung");
      else h += '<a href="#top">Zum aktuellen Stand</a>';
    }
  }
  if (!j?.laeuft)
    h +=
      '<script nonce="' +
      e(nonce) +
      '">(' +
      formschutz.toString() +
      ")()</script>";
  return h + "</main></body></html>";
};
module.exports.anzeige = anzeige;
module.exports.protokoll = protokoll;
module.exports.hinweis = (text) =>
  '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Importstatus</title><style>' +
  styles +
  '</style><main><h1>Importstatus prüfen</h1><p class="err">' +
  e(text) +
  '</p><a href="/orderdesk/import">Aktuellen Stand öffnen</a> · <a href="/orderdesk/status">Installation prüfen</a></main></html>';
