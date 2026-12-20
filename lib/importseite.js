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
.stat{font-size:23px;font-weight:600}.stat small{font-size:14px;font-weight:400}progress{width:100%;accent-color:#08756e}form{margin:0}pre{white-space:pre-wrap}
`;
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
            f.map((x) => [x.id, x.name + " · " + x.id]),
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
        '<p><label><input type="checkbox" name="tls" value="ja" checked> MariaDB über TLS mit Zertifikatsprüfung verbinden</label><small>Nur in einem geschützten Netz ohne TLS arbeiten. Das Zertifikat muss zur IP-Adresse passen.</small></p>' +
        '<p><label><input type="checkbox" name="kopie" value="ja" required> Ich verwende eine Offline-Kopie mit Leserechten.</label></p>' +
        action("Verbindung prüfen und Daten einlesen") +
        "<small>Die Zugangsdaten werden nicht gespeichert. Die Quelle wird nur gelesen. Noch keine Übernahme nach orderDesk.</small></section>" +
        "<section><h2>Vor dem Start</h2>Ein Worker, ein leerer Zielmandant und ausreichend Arbeitsspeicher für die Quelldaten sind erforderlich. Die Vorschau verfällt nach 60 Minuten ohne Bedienung oder bei einem Neustart. Probelauf und Übernahme brauchen keine erneute Anmeldung an MariaDB.</section>";
  } else {
    h += "<p>Ziel: <b>" + e(j.firma) + "</b> · Mandant " + j.mandant + "</p>";
    if (j.laeuft)
      h +=
        "<section><h2>" +
        {
          lesen: "Quelle wird gelesen",
          probe: "Probelauf läuft",
          import: "Übernahme läuft",
        }[j.typ] +
        "</h2><progress></progress><p>" +
        e(j.phase) +
        "</p><small>Aktualisierung alle drei Sekunden. Du kannst diese Seite schließen und später im selben Browser wieder öffnen. Saltcorn nicht neu starten.</small></section>";
    else {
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
        h += "</div>" + action("Auswahl speichern") + "</section>";
        const term = String(q.suche || "")
          .trim()
          .toLowerCase();
        const offen = (c) => {
          const r = j.regeln[c.ID];
          return (
            !r.art ||
            (r.art !== "Auslassen" &&
              (!r.nummer ||
                (r.art === "Firma"
                  ? !r.name
                  : j.regeln[r.kunde]?.art !== "Firma")))
          );
        };
        const rows = s.CONTACT.filter((c) => {
          const r = j.regeln[c.ID];
          return (
            (q.offen !== "ja" || offen(c)) &&
            [c.ID, c.FIRSTNAME, c.LASTNAME, c.COMPANY, r.nummer, r.name]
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
          (q.offen === "ja" ? "ja" : "") +
          "#kontakte";
        h +=
          '<section id="kontakte"><h2>Firmen und Personen · ' +
          s.CONTACT.filter(offen).length +
          " ungeklärt</h2>" +
          "<p>Vorschläge aus COMPANY, USER_ID und Master-ID prüfen. Bei Personen die Quell-ID der Firma eintragen, nicht die Kundennummer. „Auslassen“ übernimmt keinen Kontakt. Zugehörige Belege benötigen eine Ausnahme.</p>" +
          '<form method="get" action="/orderdesk/import#kontakte" class="row"><label>' +
          input("suche", term, "search", 'placeholder="Name, ID oder Nummer"') +
          '</label><label><input type="checkbox" name="offen" value="ja" ' +
          (q.offen === "ja" ? "checked" : "") +
          '> Nur ungeklärte</label><button>Filtern</button><a href="/orderdesk/import#kontakte">Alle</a></form>' +
          form("kontakte") +
          hidden("seite", page) +
          hidden("suche", term) +
          hidden("offen", q.offen) +
          '<div class="scroll"><table><thead><tr><th>ID · Quelle</th><th>Art</th><th>IT-Hau-Nr.</th><th>Firmenname</th><th>Firmen-ID bei Person</th></tr></thead><tbody>';
        for (const c of rows.slice((page - 1) * 30, page * 30)) {
          const k = c.ID,
            r = j.regeln[k];
          h +=
            "<tr><td>" +
            e(k) +
            " · " +
            e([c.FIRSTNAME, c.LASTNAME, c.COMPANY].filter(Boolean).join(" ")) +
            "<small>Master: " +
            e(c.FK_TBL_CONTACT_MASTER || "–") +
            " · Beziehung: " +
            e(r.hinweis || "–") +
            "</small></td><td>" +
            select(
              "art" + k,
              ["Firma", "Person", "Auslassen"],
              r.art,
              "Prüfen",
            ) +
            "</td><td>" +
            input("nr" + k, r.nummer) +
            "<small>" +
            e(
              r.art === "Firma"
                ? require("./debitor").nummer(r.nummer) || ""
                : "",
            ) +
            "</small></td><td>" +
            input("name" + k, r.name) +
            "</td><td>" +
            input("firma" + k, r.kunde) +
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
          "<details><summary>Einzelne Belege oder Artikel korrigieren</summary><p>Bei abweichender Firma die Quell-ID und den Grund eintragen. Leere Werte entfernen die bisherige Ausnahme dieser ID.</p>" +
          form("korrektur") +
          '<div class="grid">' +
          label("Objekt", select("objekt", ["Beleg", "Artikel"], "Beleg")) +
          label("Quell-ID", input("quellid", "", "number", "required")) +
          label("Abweichende Nummer", input("nummer")) +
          label("Beleg: Firmen-ID", input("kunde", "", "number")) +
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
