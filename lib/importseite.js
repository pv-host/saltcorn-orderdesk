"use strict";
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
  '<select name="' +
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
const label = (t, h) => "<label>" + e(t) + h + "</label>";
const action = (t) => '<button type="submit">' + t + "</button></form>";
const link = "/orderdesk/import";
const styles = `
*{box-sizing:border-box}body{background:#f3f6f9;color:#1d3343;font:15px/1.5 system-ui;margin:0}
main{width:min(1160px,96%);margin:32px auto}nav,.row,.steps{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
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
.lauf progress{height:20px;display:block;margin:15px 0 8px}.lauf .zeit{font-variant-numeric:tabular-nums;border-top:1px solid #dbe4ea;margin-top:15px;padding-top:12px}.lauf .warn{background:#fff4dc;color:#724b08;padding:10px}
.stat{font-size:23px;font-weight:600}.stat small{font-size:14px;font-weight:400}progress{width:100%;accent-color:#08756e}form{margin:0}pre{white-space:pre-wrap}
`;
function anzeige(j) {
  const p = j.stand,
    jetzt = Date.now(),
    laeuft = j.laeuft;
  if (!p || (!laeuft && !j.ende)) return "";
  const de = (n) => n.toLocaleString("de-DE");
  const dauer = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  };
  const zeit = (t) =>
    new Date(t).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" });
  const titel = { lesen: "Einlesen", probe: "Probelauf", import: "Übernahme" }[
    j.typ
  ];
  const status = laeuft ? "läuft" : j.fehler ? "abgebrochen" : "abgeschlossen";
  const prozent =
    !laeuft && !j.fehler
      ? 100
      : p.gesamt
        ? Math.min(99, Math.floor((100 * p.fertig) / p.gesamt))
        : null;
  const alter = jetzt - p.zeit;
  return (
    '<section class="lauf" role="status"><div class="row"><h2>' +
    titel +
    " " +
    status +
    "</h2><strong>" +
    (prozent === null ? "" : prozent + " %") +
    "</strong></div>" +
    (prozent === null && !laeuft
      ? ""
      : '<progress aria-label="' +
        titel +
        '" max="100" ' +
        (prozent === null ? "" : 'value="' + prozent + '"') +
        "></progress>") +
    (laeuft
      ? "<b>" +
        e(j.phase) +
        "</b>" +
        (p.n ? " · " + de(p.i) + " von " + de(p.n) : "")
      : "") +
    (p.gesamt
      ? "<small>" +
        de(p.fertig) +
        " von " +
        de(p.gesamt) +
        (j.typ === "lesen"
          ? " Tabellen · " + de(p.zeilen) + " Zeilen gelesen"
          : " Arbeitsschritten über alle gewählten Mandanten") +
        "</small>"
      : "") +
    '<div class="zeit row"><span>Laufzeit <b>' +
    dauer((j.ende || jetzt) - j.beginn) +
    "</b></span>" +
    (laeuft
      ? "<span>Letzter Fortschritt " +
        zeit(p.zeit) +
        " · vor " +
        dauer(alter) +
        "</span><span>Serverstand " +
        zeit(jetzt) +
        "</span>"
      : "<span>Ende " + zeit(j.ende) + "</span>") +
    "</div>" +
    (laeuft && alter >= 30000
      ? '<p class="warn">Seit mindestens 30 Sekunden kein neuer Fortschritt. Eine Datenbankabfrage kann noch laufen. Bitte keinen zweiten Import starten.</p>'
      : "") +
    (laeuft
      ? "<small>Aktualisierung alle 3 Sekunden · Uhrzeiten Berlin. Prozent nach abgeschlossenen Schritten, nicht nach Restzeit. 100 % erst nach erfolgreichem Abschluss. Saltcorn-Container nicht neu starten.</small>"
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
module.exports = ({ j, f, q, csrf, zielarten, felder }) => {
  const form = (a) =>
    '<form method="post" action="' +
    link +
    '" autocomplete="off">' +
    hidden("_csrf", csrf) +
    hidden("aktion", a) +
    hidden("token", j?.token);
  const step =
    !j || (j.typ === "lesen" && !j.src)
      ? 0
      : j.fertig || j.probe || (j.typ === "import" && j.laeuft)
        ? 3
        : j.laeuft
          ? 2
          : 1;
  let h =
    '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    (j?.laeuft
      ? '<meta http-equiv="refresh" content="3;url=/orderdesk/import">'
      : "") +
    "<title>FreeFaktura-Import | orderDesk</title><style>" +
    styles +
    "</style></head><body><main>" +
    '<nav><b>orderDesk · Administration</b><a href="/orderdesk/status">Installation prüfen</a><a href="/view/orderdesk_einrichtung">Einrichtung</a></nav><h1>FreeFaktura importieren</h1>' +
    '<div class="steps">' +
    ["Quelle", "Zuordnung", "Probelauf", "Übernahme"]
      .map(
        (t, i) =>
          '<span class="' +
          (i === step ? "now" : "") +
          '">' +
          (i + 1) +
          " · " +
          t +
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
        '<p><label><input type="checkbox" name="kopie" value="ja" required> Ich verwende eine Offline-Kopie mit Leserechten.</label></p>' +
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
    h += anzeige(j);
    if (!j.laeuft) {
      if (j.fehler)
        h +=
          '<p class="err" role="alert">' +
          e(j.fehler) +
          " · " +
          e(j.phase) +
          "</p>";
      if (j.ergebnis)
        h +=
          "<section><h2>" +
          (j.fertig ? "Übernahme abgeschlossen" : "Probelauf erfolgreich") +
          '</h2><p class="ok">' +
          (j.fertig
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
        if (j.probe)
          h +=
            "<section><h2>Verbindlich übernehmen</h2>" +
            form("import") +
            "<p>Der geprüfte Bestand wird in <b>" +
            e(j.firma) +
            "</b> gespeichert. Historische Belege bleiben gesperrte Archivbelege.</p>" +
            '<p><label><input type="checkbox" name="sicherung" value="ja" required> Ziel gesichert und Zuordnungen geprüft</label></p>' +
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
          "<section><h2>Nummern und Belegarten</h2>" +
          form("felder") +
          '<div class="grid">';
        const { bestand, teil } = require("./bestand"),
          info = bestand(s);
        const mehrfach = Object.keys(info.kreise).length > 1;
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
              e(g.datum) +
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
          "<details><summary>Einzelne Belege oder Artikel korrigieren</summary><p>Bei abweichendem Empfänger die Quell-ID und den Grund eintragen. Leere Werte entfernen die bisherige Ausnahme dieser ID.</p>" +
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
          "</details><section><h2>Probelauf</h2><p>Änderungen vor dem Wechsel der Seite oder dem Start jeweils speichern. Jede gespeicherte Änderung hebt eine frühere Freigabe auf. Die Prüfung schreibt keine dauerhaften Geschäftsdaten, technische IDs können weiterlaufen.</p>" +
          form("probe") +
          action("Gespeicherte Zuordnung prüfen") +
          "</section>";
      }
      h +=
        form("schliessen") +
        action(
          j.fertig
            ? "Abschließen"
            : j.src
              ? "Vorschau verwerfen und neu beginnen"
              : "Zurück zur Verbindung",
        );
    }
  }
  return h + "</main></body></html>";
};
