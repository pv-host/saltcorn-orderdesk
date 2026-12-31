const {
  eur,
  calc,
  due,
  stages,
  Decimal,
  today,
  einzel,
  menge,
} = require("./hilfen");
const series = require("./serie");
const { tabs } = require("./struktur");
const { path, profile, num } = require("./ablauf");
const { query, aktenQuery, opBedingung } = require("./daten");
const e = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const link = (s, l) => `<a href="${e(require("./namen").pfad(s))}">${e(l)}</a>`;
const button = (s, l) =>
  `<a class="btn btn-sm btn-outline-primary m-1" href="${e(require("./namen").pfad(s))}">${e(l)}</a>`;
const { stern } = require("./hilfen");
const vorgaben = require("./vorgaben");
const unterzeile = (text) =>
  text ? '<small class="od-unterzeile">' + e(text) + "</small>" : "";
const turnus = (b) => b.art === "Rechnung" && (b.periode || b.turnusauftrag);
const jahresende =
  '<label class="d-block"><input type="checkbox" name="jahresende" value="ja"> Rechnungsdatum 31.12.2026 verwenden (Nummernkreis 2026). Nur bei zutreffendem Ausstellungsdatum wählen. Sonst gilt das Tagesdatum, frühestens 01.01.2027.</label>';
// Mengen, Prozente und Beträge stehen samt Spaltenüberschrift rechtsbündig.
const zahlspalten = new Set(
  "Abgerechnet|Anzahl|Beauftragt|Betrag|Betrag brutto|Bezahlt / verrechnet|Brutto|Einzelpreis|Gesamtpreis|Menge|Netto|Offen|Offen netto|Preis netto|Rabatt/Zuschlag|Rest brutto|USt|USt %".split(
    "|",
  ),
);
const grid = (heads, rows, widths) => {
  const titles = heads.split("|");
  const zahl = (i) => (zahlspalten.has(titles[i]) ? ' class="od-zahl"' : "");
  return (
    '<div class="table-responsive"><table class="table table-hover align-middle' +
    (widths
      ? " od-debitoren"
      : heads.startsWith("Pos.|Leistung|")
        ? " od-positionen"
        : "") +
    '">' +
    (widths
      ? "<colgroup>" +
        widths
          .map((w) => (w ? '<col style="width:' + w + 'rem">' : "<col>"))
          .join("") +
        "</colgroup>"
      : "") +
    "<thead><tr>" +
    titles
      .map((x, i) => {
        const lang =
          widths &&
          {
            "KD-Nr.": "Kundennummer",
            AN: "Angebote",
            AU: "Aufträge",
            Re: "Rechnungen",
            MA: "Mahnungen",
          }[x];
        return (
          '<th scope="col"' +
          zahl(i) +
          (lang ? ' title="' + lang + '" aria-label="' + lang + '"' : "") +
          ">" +
          e(x) +
          "</th>"
        );
      })
      .join("") +
    "</tr></thead><tbody>" +
    (rows
      .map((r) =>
        r.sonder
          ? '<tr><td></td><td colspan="' +
            (titles.length - 1 - (r.aktion ? 1 : 0)) +
            '"><div style="white-space:pre-wrap">' +
            r.sonder +
            "</div></td>" +
            (r.aktion ? "<td>" + r.aktion + "</td>" : "") +
            "</tr>"
          : "<tr>" +
            r
              .map(
                (x, i) =>
                  "<td" +
                  zahl(i) +
                  ' data-titel="' +
                  e(titles[i]) +
                  '"><div>' +
                  x +
                  "</div></td>",
              )
              .join("") +
            "</tr>",
      )
      .join("") ||
      '<tr><td colspan="' + titles.length + '">Keine Einträge</td></tr>') +
    "</tbody></table></div>"
  );
};
const datum = require("./datum");
const { de } = datum;
function kalender(name, title, val, req) {
  const value = val || (req ? today() : "");
  const change = `this.previousElementSibling.textContent=this.value?this.value.split('-').reverse().join('.'):'Datum wählen';
 if(this.name==='datum'&&this.value&&this.form.elements.faellig){
 const end=this.form.elements.faellig, days=(Date.parse(end.value)-Date.parse(this.dataset.alt))/86400000;
 if(Number.isInteger(days)&&days>=0){end.value=new Date(Date.parse(this.value)+days*86400000).toISOString().slice(0,10);end.dispatchEvent(new Event('input'))}
 this.dataset.alt=this.value;
 }
 if(this.name==='leistungvon'&&this.value){
 const end=this.form.elements.leistungbis;end.min=this.value;
 if(!end.value||end.value<this.value||end.value===this.dataset.alt){end.value=this.value;end.dispatchEvent(new Event('input'))}
 this.dataset.alt=this.value;
 }`;
  const set = (code) =>
    `const f=this.parentElement.querySelector('input'); f.value=${code}; f.dispatchEvent(new Event('input'))`;
  return `<div class="od-datum mb-2"><span>${e(title)}${req ? stern : ""}</span><div class="od-datumfeld"><label class="form-control"><span aria-hidden="true">${e(de(value) || "Datum wählen")}</span><input lang="de-DE" type="date" name="${name}" aria-label="${e(title)}" value="${e(value)}" data-alt="${e(value)}" ${req ? "required" : ""} onclick="if(this.showPicker){try{this.showPicker();event.preventDefault()}catch{}}" oninput="${e(change)}" onkeydown="if(event.key==='Enter'&&this.showPicker){event.preventDefault();this.showPicker()}"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="4" width="16" height="14" rx="2"/><path d="M2 8h16M6 1v6m8-6v6"/></svg></label><button type="button" class="btn btn-sm btn-outline-secondary" onclick="${e(set("'" + today() + "'"))}">Heute</button>${req ? "" : '<button type="button" class="btn btn-sm btn-light" onclick="' + e(set("''")) + '">Leeren</button>'}</div></div>`;
}
function zeitraum(b = {}) {
  const alt = datum.lesen(b.leistung);
  if (b.periode)
    return (
      "<p>Leistungszeitraum laut Turnus: " +
      e(datum.anzeige(b.leistung)) +
      "</p>"
    );
  const start = alt?.von || today();
  return (
    '<fieldset class="od-zeit"><legend>Leistungszeitraum</legend>' +
    (b.leistung && !alt
      ? '<p class="alert alert-warning">Bisher: ' +
        e(de(b.leistung)) +
        '. <label><input type="checkbox" required> Leistungsdaten im Kalender geprüft' +
        stern +
        "</label></p>"
      : "") +
    '<div class="od-paar">' +
    kalender("leistungvon", "Von", start, true) +
    kalender("leistungbis", "Bis", alt?.bis || start, true) +
    "</div><small>Für einen einzelnen Leistungstag beide Daten gleich lassen.</small></fieldset>"
  );
}
const input = (name, title, val = "", type = "text", req = true) =>
  type === "date"
    ? kalender(name, title, val, req)
    : `<label class="d-block mb-2">${e(title)}${req ? stern : ""}${type === "area" ? `<textarea class="form-control" name="${name}" ${req ? "required" : ""}>${e(val)}</textarea>` : `<input class="form-control" type="${type}" name="${name}" value="${e(val)}" ${req ? "required" : ""}>`}</label>`;
const einheitFeld = (v) =>
  input("einheit", "Einheit", v).replace(
    "<input ",
    '<input list="od-einheiten" ',
  );
const opt = (n, t, v) => input(n, t, v, "text", false);
const hidden = (n, v) => `<input type="hidden" name="${n}" value="${e(v)}">`;
const select = (n, list) =>
  `<select required name="${n}" class="form-select mb-2">${list.map((x) => `<option value="${e(x[0])}">${e(x[1])}</option>`).join("")}</select>`;
const popup = (
  title,
  content,
  label = title,
  css = "btn btn-sm btn-outline-primary m-1",
) =>
  `<button type="button" class="${css}" aria-label="${e(title)}" onclick="this.nextElementSibling.showModal()">${e(label)}</button><dialog style="width:50vw;max-height:90vh;border:1px solid #abbaca;border-radius:12px;padding:24px;color:#183145"><button type="button" style="float:right" class="btn btn-light" onclick="this.closest('dialog').close()">Schließen</button><h4>${e(title)}</h4><hr>${content}</dialog>`;
module.exports = async function ui(db, role, tab, req, smb) {
  const admin = role === "Admin",
    { finance, edit, stamm } = require("./rechte").darf(role);
  if (tab === "Einstellungen" && !admin) return "Administration erforderlich";
  const { rows, one, get } = db,
    q = req.query || {},
    p = await profile(db),
    token = req.csrfToken?.() || "";
  const liste = db.liste || rows;
  const firmen = await liste(
    "SELECT id,name,kuerzel,aktiv,resetstand,intervalle FROM orderdesk_firma ORDER BY id",
  );
  const firma = (m) => firmen.find((x) => x.id === m);
  const kurz = (m) => firma(m)?.kuerzel || firma(m)?.name || "Firma " + m;
  const badge = (m) =>
    '<span class="od-firma" title="' +
    e(firma(m)?.name) +
    '">' +
    e(kurz(m)) +
    "</span>";
  const darf = (m, recht) =>
    firma(m)?.aktiv !== "nein" &&
    require("./rechte").darf(
      admin
        ? "Admin"
        : db.choices.find((x) => x.id === m)?.rolle ||
            (m === db.mandant ? role : ""),
    )[recht];
  const mitFirma = (url, m) => url + (url.includes("?") ? "&" : "?") + "m=" + m;
  const ziel = (x) => mitFirma(path(x), x.mandant);
  const akte = (x) => "Kunden?k=" + (x.kunde || x.id) + "&m=" + x.mandant;
  function form(a, label, fields = "", b = {}, action = "aktion") {
    const m = b.mandant || db.mandant;
    return (
      '<form style="display:inline-block;vertical-align:top;' +
      (fields ? "width:100%" : "") +
      '" method="post" action="/orderdesk/' +
      action +
      '">' +
      hidden("m", m) +
      hidden("standort", firma(m)?.resetstand || "") +
      hidden("_csrf", token) +
      hidden("aktion", a) +
      hidden("id", b.id || 0) +
      hidden("version", b.version || 0) +
      fields +
      '<button class="btn btn-sm btn-primary m-1" type="submit">' +
      e(label) +
      "</button></form>"
    );
  }
  const pop = (a, title, fields, b, submit = "Speichern") =>
    popup(
      title,
      form(
        a,
        submit,
        [
          "artikel",
          "profil",
          "firma_neu",
          "kontakt",
          "kopf",
          "position",
          "neu",
          "serie",
          "abrechnen",
          "mahnstart",
          "zahlung",
        ].includes(a)
          ? '<div class="od-eingabe">' + fields + "</div>"
          : fields,
        b,
      ),
    );
  const wahl = (name, label, options, value) =>
    '<label class="d-block mb-2">' +
    e(label) +
    stern +
    '<select required name="' +
    e(name) +
    '" class="form-select form-control">' +
    options
      .map(
        ([v, t]) =>
          '<option value="' +
          e(v) +
          '" ' +
          (String(value ?? "") === String(v) ? "selected" : "") +
          ">" +
          e(t) +
          "</option>",
      )
      .join("") +
    "</select></label>";
  const nkfeld = (x) =>
    wahl(
      "nk",
      "Nebenkosten anwenden",
      [
        ["nein", "Nein"],
        ["ja", "Ja"],
      ],
      x.nk || "nein",
    );
  const adresse = (x) => {
    const legacy = x.anschrift && !x.strasse;
    return (
      input("strasse", "Straße und Hausnummer", x.strasse, "text", !legacy) +
      input("plz", "PLZ", x.plz, "text", !legacy) +
      input("ort", "Ort", x.ort, "text", !legacy) +
      input("land", "Land", x.land || "Deutschland") +
      (legacy
        ? input(
            "anschrift",
            "Bisherige Anschrift · bleibt bis zur Eingabe der Einzelangaben erhalten",
            x.anschrift,
            "area",
            false,
          )
        : "")
    );
  };
  const importstand = async (m) => {
    const [z] = await liste(
      "SELECT max(datum) tag FROM orderdesk_beleg WHERE mandant=$1 AND art='Rechnung' AND quellid IS NOT NULL",
      m,
    );
    return (
      '<p class="alert alert-warning">Letztes importiertes Rechnungsdatum dieser Firma: ' +
      e(z?.tag ? de(z.tag) : "unbekannt") +
      ". Das ist kein Nachweis der Vollständigkeit. Spätere Rechnungen vor der Freigabe abgleichen.</p>"
    );
  };
  const label = '<span class="od-status od-import">Import</span>';
  const kennung = (wert) => {
    if (!wert) return "";
    const farbe =
      /^(Storniert|Verworfen|Abgelehnt|Ungültig|Gesperrt|Fehler|Überfällig|Letzte Mahnung)$/i.test(
        wert,
      )
        ? "rot"
        : /prüfen|^Entwurf$|^Teilbezahlt$|^Offen$|^Zahlungserinnerung$|Mahnung$|^Ausstehend$/i.test(
              wert,
            )
          ? "gelb"
          : /^(Bezahlt|Erledigt|Abgerechnet|Beauftragt|Angenommen|Versandt|Ausgeglichen|Freigegeben|Aktiv|Bestätigt)$/i.test(
                wert,
              )
            ? "gruen"
            : /^(Fest|Festgeschrieben|Erstellt|Frist läuft|In Bearbeitung)$/i.test(
                  wert,
                )
              ? "blau"
              : "grau";
    return '<span class="od-status od-' + farbe + '">' + e(wert) + "</span>";
  };
  const metrics = (...pairs) =>
    '<div class="orderdesk-metrics">' +
    pairs
      .map(
        ([title, v]) =>
          "<div>" + e(title) + "<strong>" + e(v) + "</strong></div>",
      )
      .join("") +
    "</div>";
  const detail = tab === "Einstellungen" || !!q.b;
  let h =
    '<div class="od-arbeitsbereich" onsubmit="' +
    e("(" + require("./hinweise").senden.toString() + ")(event)") +
    '"><dialog class="od-hinweis" aria-labelledby="od-meldung"><h4 id="od-meldung"></h4><p></p><a class="btn btn-sm btn-outline-primary" target="_blank" rel="noopener" hidden>Firma in der Einrichtung öffnen</a> <button type="button" class="btn btn-sm btn-primary" onclick="this.closest(\'dialog\').close()">Zurück zur Eingabe</button></dialog><h2>' +
    e(tabs[tab]) +
    "</h2>" +
    (detail
      ? "<p>" +
        badge(db.mandant) +
        " " +
        e(p.name || "Ersteinrichtung") +
        "</p>"
      : "");
  h += `<style>
  :is(.container,.container-xl,.container-lg,.container-fluid,.page-body,.sc-view):has(.od-arbeitsbereich){max-width:none!important;min-width:0}
  .od-arbeitsbereich>h2{font-size:1.55rem;font-weight:650;letter-spacing:-.02em;margin-bottom:.6rem}
  .od-arbeitsbereich>h4{font-size:1.09rem;border-bottom:1px solid var(--bs-border-color,#ccd6d2);padding:.6rem 0;margin:1.15rem 0 .5rem}
  .od-arbeitsbereich>h5{font-size:1.09rem;font-weight:600;padding:.4rem 0;margin:1rem 0 .4rem}
  .od-arbeitsbereich .table-responsive{border:1px solid var(--bs-border-color,#d3dcdb);border-radius:.5rem;margin:.75rem 0}
  .od-arbeitsbereich .table{margin:0}
  .od-arbeitsbereich .table thead th{background:rgba(96,126,128,.12);padding-block:.65rem}
  .od-arbeitsbereich .table tbody tr:hover td{background:rgba(0,144,54,.055)}
  .od-arbeitsbereich>pre{background:none!important;color:inherit!important;font:inherit;white-space:pre-wrap;padding:0;border:0}
  .od-arbeitsbereich>details{padding:.65rem .85rem;margin:.45rem 0;border:1px solid var(--bs-border-color,#d3dcdb);border-radius:.45rem}.od-arbeitsbereich>details>summary{cursor:pointer;font-weight:600}
  .od-arbeitsbereich{width:100%;min-width:0;max-width:none;box-sizing:border-box;padding:clamp(6px,1.2vw,24px)}
  .od-arbeitsbereich .table>:is(thead,tbody)>tr>:is(th,td){padding:.34rem .48rem;line-height:1.28}
  .od-arbeitsbereich .table th{font-size:.76rem;letter-spacing:.015em}
  .od-arbeitsbereich .table td>div{font-size:.9rem}
  .od-arbeitsbereich .od-unterzeile{display:block;font-size:.86em;color:var(--bs-secondary-color,inherit);margin-top:.12rem}
  .od-arbeitsbereich td>div>.btn.btn-sm{padding:.18rem .4rem;font-size:.81rem;margin:.12rem!important}
  .od-arbeitsbereich .table .od-zahl{text-align:right;white-space:nowrap;overflow-wrap:normal;font-variant-numeric:tabular-nums}
  .od-arbeitsbereich .table:not(.od-positionen) .od-zahl{padding-inline:.9rem}
  .od-arbeitsbereich .table-responsive{max-width:100%;overflow-x:auto}
  .od-arbeitsbereich table{width:100%}.od-arbeitsbereich td{overflow-wrap:anywhere;vertical-align:middle}
  .od-arbeitsbereich .od-positionen :is(th,td):not(:nth-child(2)):not([colspan]){white-space:nowrap;overflow-wrap:normal;text-align:right;font-variant-numeric:tabular-nums}
  .od-positionen dialog{white-space:normal;text-align:left;overflow-wrap:anywhere}
  .od-positionen td:last-child:not([colspan]) .btn{white-space:nowrap}
  .od-positionen td:last-child:not([colspan])>div{overflow-x:auto}
  @media(min-width:801px){
  .od-arbeitsbereich .table .od-zahl{width:1%}
  .od-arbeitsbereich table.od-positionen{table-layout:auto}
  .od-arbeitsbereich .od-positionen tr>:not(:nth-child(2)):not([colspan]){width:1%;padding-inline:.31rem}
  .od-positionen td[data-titel="Leistung"]{min-width:12rem;white-space:normal}
  .od-positionen td[data-titel="Leistung"]>div{max-width:100%;overflow-wrap:anywhere}
  .od-positionen td:last-child:not([colspan])>div{overflow:visible}
  .od-arbeitsbereich .od-positionen td:last-child:not([colspan]) .btn.btn-sm{margin:.05rem!important;padding:.18rem .3rem}
  .od-arbeitsbereich .od-positionen td:last-child:not([colspan]){text-align:left}
  .od-arbeitsbereich table.od-debitoren{table-layout:fixed;min-width:62rem}
  .od-arbeitsbereich .od-debitoren>:is(thead,tbody)>tr>:is(th,td){padding-inline:.25rem}
  .od-debitoren col:nth-child(3){width:clamp(8rem,16vw,22rem)}
  .od-arbeitsbereich .od-debitoren th{white-space:nowrap;text-transform:none;letter-spacing:normal}
  .od-debitoren tr>:nth-child(n+5){text-align:center;font-variant-numeric:tabular-nums}
  .od-debitoren td:first-child{font-variant-numeric:tabular-nums}
  .od-debitoren td:nth-child(4)>div{font-size:.83rem}
  }
  .od-debitoren .od-sperre{background:#fce2df;color:#92281d;border:0;border-radius:.3rem;padding:.12rem .55rem;font-weight:600}
  @media(max-width:800px){.od-debitoren colgroup{display:none}}
  .od-arbeitsbereich .od-hinweis{width:50vw;padding:1.4rem;border:1px solid #bdcbd4;border-radius:.8rem;white-space:pre-line;overflow-wrap:anywhere}
  .od-arbeitsbereich dialog:has(.od-kunde){padding:1rem 1.3rem!important}
  .od-eingabe{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.35rem 1rem;font-size:.9rem}
  .od-eingabe>:is(fieldset,p,small,div,label:has(textarea,[name=name],[name=betreff],[name=referenz],[type=checkbox])){grid-column:1/-1}
  .od-eingabe textarea{min-height:6rem}.od-eingabe label{min-width:0}
  .od-kunde:has([name=kundenart] option[value=Firma]:checked) label:has([name=anrede],[name=titel],[name=vorname],[name=nachname]),.od-kunde:has([name=re_aktiv] option[value=nein]:checked) label:has([name^=re_]:not(select)){display:none!important}
  .od-kunde label:has([name=re_name],[name=re_aktiv]){grid-column:1/-1!important}
  @media(max-width:560px){.od-eingabe{display:block}}
  .od-kunde fieldset{border:0;border-top:1px solid var(--bs-border-color,#c8d4db);margin:.4rem 0 .65rem;padding:.3rem 0}
  .od-kunde legend{float:none;font-size:.95rem;font-weight:600;width:auto;margin:0;padding-right:.6rem}
  .od-kunde fieldset>div{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:.1rem .75rem}
  .od-kunde label{min-width:0;font-size:.84rem;grid-column:span 3;margin-bottom:.25rem!important}
  .od-kunde :is(input,select,textarea).form-control{box-sizing:border-box;width:100%;min-width:0;margin:.18rem 0!important;padding:.35rem .5rem}
  .od-kunde label:has([name=name],[name=anschrift],[name=sperre]){grid-column:1/-1}
  .od-kunde label:has([name=email],[name=rechnungsemail]){grid-column:span 6}
  .od-kunde label:has([name=strasse]){grid-column:span 4}
  .od-kunde label:has([name=land]){grid-column:span 2}
  .od-kunde label:has([name=plz],[name=anrede],[name=titel]){grid-column:span 2}
  .od-kunde label:has([name=ort],[name=vorname],[name=nachname],[name=referenz],[name=format]){grid-column:span 4}
  .od-kunde label:has([name=ziel],[name=ustid]){grid-column:span 2}
  .od-arbeitsbereich .od-hinweis [hidden]{display:none!important}
  @media(max-width:720px){.od-kunde fieldset>div{grid-template-columns:repeat(2,minmax(0,1fr))}.od-kunde fieldset>div>label:nth-child(n){grid-column:span 1}.od-kunde fieldset>div>label:has([name=name],[name=email],[name=rechnungsemail],[name=sperre],[name=anschrift],[name=strasse],[name=referenz],[name=format]){grid-column:1/-1}}
  @media(max-width:420px){.od-kunde fieldset>div{display:block}}
  .od-arbeitsbereich dialog{width:50vw!important;max-width:96vw;box-sizing:border-box;overflow:auto;max-height:90vh}
  .od-arbeitsbereich .od-person,.od-folgewerte{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.2rem 1rem}
  .od-person>h5,.od-person>p,.od-person>.breit,.od-person>label:has([name=vorzug],[name=email],[name=funktion]){grid-column:1/-1}
  .od-person>h5{border-bottom:1px solid #b7cfca;font-size:1rem;padding:.45rem 0;margin:.2rem 0}
  .od-folge{display:block;grid-column:1/-1;padding:.8rem;margin:.55rem 0;border:1px solid #bfd3ca;border-radius:.5rem;overflow-wrap:anywhere}
  .od-folge>b{display:block;margin-bottom:.45rem}
  .od-folgewerte{grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr));font-variant-numeric:tabular-nums;margin-bottom:.5rem}
  .od-folgewerte small{display:block;font-size:.8rem}
  .od-folge fieldset{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:.5rem;min-width:0}
  .od-folge fieldset small{grid-column:1/-1}
  .od-folge output:not(:empty){display:block;background:#fff1cf;color:#754506;padding:.55rem}
  @media(max-width:800px){.od-arbeitsbereich dialog{width:96vw!important}}
  @media(max-width:520px){.od-arbeitsbereich .od-person{display:block}}
  .od-arbeitsbereich dialog .form-control{max-width:100%}
  .od-arbeitsbereich .od-paar{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,224px),1fr));gap:0 .8rem}
  .od-arbeitsbereich .od-zeit{border:1px solid var(--bs-border-color,#c6d3db);border-radius:.5rem;padding:.65rem .85rem;margin:.6rem 0}
  .od-arbeitsbereich .od-zeit legend{width:auto;float:none;font-size:.95rem;font-weight:600;padding:0 .25rem;margin:0}
  .od-datumfeld{display:flex;align-items:stretch;gap:.3rem}.od-datumfeld label.form-control{position:relative;display:flex;justify-content:space-between;align-items:center;min-width:8rem;margin:0;font-variant-numeric:tabular-nums}
  .od-datumfeld label:focus-within{outline:2px solid #2675c6;outline-offset:1px}
  .od-arbeitsbereich .od-datumfeld input[type=date]{opacity:0;position:absolute;inset:0;margin:0;cursor:pointer;width:100%;height:100%}
  .od-datumfeld input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;cursor:pointer}
  .od-filter{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.75rem 0}.od-filter .form-select{width:auto;max-width:100%}.od-filter input[type=search]{flex:1 1 16rem;min-width:0}.od-arbeitsbereich td[data-titel="Datum"]{white-space:nowrap;font-variant-numeric:tabular-nums}
  .od-arbeitsbereich h4[id]{scroll-margin-top:5rem;margin:1rem 0 .5rem}.od-arbeitsbereich dialog::backdrop{background:#162b4059}
  .od-arbeitsbereich .od-stamm{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:1rem;padding:1.2rem;background:rgba(0,144,54,.08);border:1px solid #ccd8dd;border-radius:10px;margin:1rem 0;overflow-wrap:anywhere}
  .od-arbeitsbereich .od-stamm>div{min-width:0}
  .od-arbeitsbereich .od-titel{display:flex;gap:.55rem;align-items:center;flex-wrap:wrap}
  .od-arbeitsbereich .od-titel .btn{margin-left:auto}
  .od-arbeitsbereich .od-status{display:inline-block;vertical-align:middle;font-size:.8rem;font-weight:650;line-height:1.35;border-radius:.32rem;padding:.18rem .48rem;background:#e7ecf1;color:#394859}
  .od-arbeitsbereich :is(.od-entwurf,.od-gelb){background:#ffedc1;color:#784300}
  .od-arbeitsbereich .od-rot{background:#ffe0e1;color:#98202c}
  .od-arbeitsbereich .od-gruen{background:#cef1db;color:#125c38}
  .od-arbeitsbereich .od-blau{background:#d9eaff;color:#174b88}
  .od-arbeitsbereich .od-import{background:#176cb5;color:#fff}
  .od-arbeitsbereich pre{white-space:pre-wrap;overflow-wrap:anywhere}
  .od-arbeitsbereich .orderdesk-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(4px,1vw,16px);margin:1rem 0}
  .od-arbeitsbereich .orderdesk-metrics>div{border:1px solid var(--bs-border-color,#ced8df);border-radius:6px;overflow-wrap:anywhere;padding:clamp(6px,1vw,16px)}
  .od-arbeitsbereich .orderdesk-metrics strong{display:block;font-size:clamp(1rem,1.6vw,1.5rem)}
  .od-firma{display:inline-block;font-weight:600;font-size:.86em;padding:.22em .6em;background:#e3f2ef;color:#105d54;border-radius:.35em}
  @media(max-width:800px){.od-arbeitsbereich .table-responsive table,.od-arbeitsbereich tbody,.od-arbeitsbereich tr{display:block}
  .od-arbeitsbereich thead{display:none}.od-arbeitsbereich tr{border:1px solid var(--bs-border-color,#ced8df);border-radius:8px;margin:.8rem 0;padding:6px}
  .od-arbeitsbereich td{display:grid;grid-template-columns:minmax(0,40%) minmax(0,1fr);gap:8px;padding:6px}
  .od-arbeitsbereich .table td:before{content:attr(data-titel);font-weight:600;white-space:normal;overflow-wrap:anywhere;text-align:left}
  .od-arbeitsbereich .table:not(.od-positionen) td.od-zahl{padding-inline:.48rem}
  .od-arbeitsbereich td>div{min-width:0}
  .od-arbeitsbereich td:is([data-titel=""],[colspan]){display:block}
  .od-arbeitsbereich .orderdesk-metrics{font-size:.8rem}
  }</style>`;
  if (detail && p.testlauf)
    h +=
      '<div class="alert alert-warning"><b>Alter Testmodus aktiv</b> · Der neue Reset löscht sämtliche Daten aller Firmen außer der Einrichtung.</div>';
  if (detail && !p.name)
    h +=
      '<div class="alert alert-warning">Vor dem Abschluss bitte das Ausstellerprofil einrichten.</div>';
  h +=
    '<datalist id="od-einheiten">' +
    [
      "Stk",
      "Std.",
      "Tag",
      "Personentag",
      "Min.",
      "km",
      "m",
      "m²",
      "m³",
      "kg",
      "t",
      "l",
      "Pauschale",
      "Monat",
      "Quartal",
      "Jahr",
      "%",
    ]
      .map((x) => '<option value="' + x + '"></option>')
      .join("") +
    "</datalist>";
  const search = String(q.s || "").slice(0, 100),
    term = "%" + search + "%",
    page = Math.min(10000, num(q.seite || 0)),
    limit = " LIMIT 51 OFFSET " + page * 50;
  const status = String(
    q.status ??
      (tab === "Artikel" ? "Aktiv" : q.filter === "entwurf" ? "Entwurf" : ""),
  ).slice(0, 60);
  const filterfeld = (name, titel, alle, werte, wert) =>
    '<select class="form-select" onchange="this.form.submit()" aria-label="' +
    e(titel) +
    '" name="' +
    name +
    '"><option value="">' +
    e(alle) +
    "</option>" +
    werte
      .map(
        ([v, t]) =>
          '<option value="' +
          e(v) +
          '"' +
          (String(v) === wert ? " selected" : "") +
          ">" +
          e(t) +
          "</option>",
      )
      .join("") +
    "</select>";
  const optionen = (werte) =>
    [...new Set(werte.filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "de"))
      .map((x) => [x, x]);
  const statuswahl = (werte) =>
    filterfeld(
      "status",
      "Status",
      "Alle Status",
      optionen([...werte, status]),
      status,
    );
  const suche =
    '<input type="search" autofocus onfocus="this.select()" aria-label="Suche" name="s" class="form-control" placeholder="Nummer, Name oder Suchbegriff" value="' +
    e(search) +
    '">';
  const suchform = (felder = "") =>
    '<form method="get" class="od-filter">' +
    (q.filter && q.filter !== "entwurf" ? hidden("filter", q.filter) : "") +
    suche +
    felder +
    '<button class="btn btn-secondary">Suchen</button></form>';
  const stammSuche = suchform(statuswahl(["Aktiv", "Inaktiv"]));
  const pages = (arr) =>
    [page > 0 ? -1 : 0, arr.length > 50 ? 1 : 0]
      .filter(Boolean)
      .map((x) =>
        button(
          tab +
            "?s=" +
            encodeURIComponent(search) +
            "&seite=" +
            (page + x) +
            (status || tab === "Artikel"
              ? "&status=" + encodeURIComponent(status)
              : "") +
            (tab === "Kunden" ||
            tab === "Artikel" ||
            tab === "Angebote" ||
            tab === "Auftraege" ||
            tab === "Mahnen" ||
            tab === "Rechnungen"
              ? "&filter=" + encodeURIComponent(q.filter || "")
              : ""),
          x < 0 ? "Zurück" : "Weiter",
        ),
      )
      .join("");
  const kundenlink = (x) => link(akte(x), x.name) + unterzeile(x.kn);
  const dateilinks = (b) => {
    const a = (route, id, titel) =>
      '<a target="_blank" rel="noopener" href="/orderdesk/' +
      route +
      "?id=" +
      id +
      "&amp;m=" +
      b.mandant +
      '">' +
      e(titel) +
      "</a>";
    const links = b.quellid ? [a("importpdf", b.id, "Kontroll-PDF")] : [];
    for (const d of b.dateien || []) {
      const name =
        d.art === "Mahnung"
          ? stages[d.stufe - 1] || d.art
          : d.art !== b.art
            ? d.art
            : "";
      links.push(
        a(
          "dokument",
          d.id,
          [name, d.format === "ZUGFeRD" ? "PDF · ZUGFeRD" : d.format || "PDF"]
            .filter(Boolean)
            .join(" · "),
        ),
      );
    }
    return links.join("<br>");
  };
  const zuordnen = async (belege, lesen) => {
    if (!belege.length) return [];
    const index = new Map(belege.map((x) => [x.id, x]));
    const dateien = await lesen(
      "SELECT id,beleg,mandant,art,stufe,format,status,datum FROM orderdesk_beleg_dokument WHERE beleg=ANY($1::int[]) AND status IS DISTINCT FROM 'Ungültig' ORDER BY datum DESC NULLS LAST,id DESC",
      [...index.keys()],
    );
    for (const d of dateien) {
      const b = index.get(d.beleg);
      if (b?.mandant === d.mandant) (b.dateien ??= []).push(d);
    }
    return dateien;
  };
  const list = (arr) =>
    grid(
      "Firma|Dokumententyp|Beleg|Import|Datum|" +
        (tab === "Kunden" ? "" : "Kunde|") +
        "Betreff|Status|Netto" +
        (tab === "Kunden" ? "|Datei" : "") +
        (tab === "Auftraege" ? "|Abrechnung" : ""),
      arr.map((b) => [
        badge(b.mandant),
        e(b.art === "Altangebot" ? "Angebot" : b.art),
        link(
          ziel(b),
          b.nummer || (admin ? b.art + " #" + b.id : b.art + " öffnen"),
        ) +
          (turnus(b)
            ? unterzeile("Turnusabrechnung")
            : b.art === "Auftrag" && b.serienstatus
              ? unterzeile("Turnus · " + b.serienstatus)
              : ""),
        b.quellid ? label : "",
        e(de(b.datum)),
        ...(tab === "Kunden" ? [] : [kundenlink(b)]),
        e(b.betreff) +
          unterzeile(
            [b.facility, b.projekt !== b.betreff ? b.projekt : "", b.bestellnr]
              .filter(Boolean)
              .join(" · "),
          ) +
          (["Auftrag", "Mahnung"].includes(b.art) &&
          b.quellid &&
          b.hinweis &&
          !b.regelplan &&
          !b.serienstatus
            ? "<br><small>" + e(b.hinweis) + "</small>"
            : ""),
        kennung(b.status) +
          (b.art === "Gutschrift"
            ? unterzeile("Gutschrift")
            : b.art === "Rechnung" &&
                ["Fest", "Teilbezahlt", "Offen"].includes(b.status)
              ? unterzeile(
                  (+b.rest > 0 ? "Offen: " + eur(b.rest) : "Ausgeglichen") +
                    (b.mitgs ? " · mit Gutschrift" : ""),
                )
              : ""),
        b.netto != null ? eur(b.netto) : "",
        ...(tab === "Kunden" ? [dateilinks(b)] : []),
        ...(tab !== "Auftraege"
          ? []
          : [
              b.serienstatus
                ? kennung(b.serienstatus) +
                  (b.status === "Offen"
                    ? " · " +
                      e(series.service(series.period(b))) +
                      " " +
                      button(ziel(b), "Abrechnung")
                    : "")
                : b.regelplan && darf(b.mandant, "edit")
                  ? button(ziel(b), "Positionsplan prüfen")
                  : darf(b.mandant, "edit") &&
                      require("./belegkette").abrechenbar(b)
                    ? button(ziel(b), "Rechnung erstellen")
                    : b.quellid &&
                        ["Abrechnung prüfen", "Erledigt"].includes(b.status) &&
                        darf(b.mandant, "edit")
                      ? button(ziel(b), "Turnus prüfen")
                      : "",
            ]),
      ]),
    );
  const statusfeld = (x) =>
    wahl(
      "aktiv",
      "Status",
      [
        ["ja", "Aktiv"],
        ["nein", "Inaktiv"],
      ],
      x.aktiv || "ja",
    );
  const customer = (x) =>
    pop(
      "kunde",
      x.id
        ? "Debitor bearbeiten · gemeinsame Stammdaten"
        : "Debitor anlegen · alle Firmen",
      '<div class="od-kunde"><fieldset><legend>Stammdaten</legend><div>' +
        (x.id
          ? '<p style="grid-column:1/-1">Kundennummer: ' +
            e(x.nummer) +
            "</p>" +
            opt("debitor", "Debitorennummer", x.debitor).replace(
              "<input ",
              x.debitor ? "<input readonly " : "<input ",
            )
          : '<p style="grid-column:1/-1">Kundennummer und Debitorennummer werden automatisch vergeben.</p>') +
        wahl(
          "kundenart",
          "Debitorenart",
          [
            ["Firma", "Firma"],
            ["Privatkunde", "Privatkunde"],
          ],
          x.kundenart || "Firma",
        ) +
        statusfeld(x) +
        input("name", "Firma oder vollständiger Rechnungsname", x.name) +
        "</div><small>Kimai / Facility" +
        (admin ? " / IT-Hau" : "") +
        ": 90xxxx ergibt für die Buchhaltung automatisch 1xxxx.</small></fieldset>" +
        "<fieldset><legend>Stammanschrift</legend><div>" +
        adresse(x) +
        "</div></fieldset>" +
        "<fieldset><legend>Rechnungsanschrift</legend><div>" +
        wahl(
          "re_aktiv",
          "Rechnung senden an",
          [
            ["nein", "Stammanschrift"],
            ["ja", "Abweichende Rechnungsanschrift"],
          ],
          x.re_strasse ? "ja" : "nein",
        ).replace(
          "<select ",
          `<select onchange="for(const k of ['re_strasse','re_plz','re_ort'])this.form.elements[k].required=this.value==='ja'" `,
        ) +
        opt("re_name", "Rechnungsname · leer = Stammname", x.re_name) +
        ["strasse", "plz", "ort"]
          .map((k, i) =>
            input(
              "re_" + k,
              ["Straße und Hausnummer", "PLZ", "Ort"][i],
              x["re_" + k],
            ).replace(" required", x.re_strasse ? " required" : ""),
          )
          .join("") +
        opt("re_land", "Land", x.re_land || "Deutschland") +
        "</div></fieldset>" +
        "<fieldset><legend>Kontakt</legend><div>" +
        ["Anrede", "Titel", "Vorname", "Nachname"]
          .map((l) => opt(l.toLowerCase(), l, x[l.toLowerCase()]))
          .join("") +
        input("email", "Kommunikations-E-Mail", x.email, "email", false) +
        input(
          "rechnungsemail",
          "Rechnungs-E-Mail",
          x.rechnungsemail,
          "email",
          false,
        ) +
        "</div></fieldset><fieldset><legend>Abrechnung</legend><div>" +
        wahl(
          "format",
          "Rechnungsformat · alle Firmen",
          [
            ["Profil", "Ausstellerprofil"],
            ["XRechnung", "Nur XRechnung (XML)"],
          ],
          x.format,
        ) +
        opt("referenz", "Käuferreferenz / Leitweg-ID", x.referenz) +
        opt("ustid", "USt-ID", x.ustid) +
        input("ziel", "Ziel in Tagen", x.ziel ?? 14, "number").replace(
          "<input ",
          '<input title="Zahlungsziel in Tagen" min="0" max="365" ',
        ) +
        opt(
          "sperre",
          "Mahnsperre · " + kurz(x.mandant) + " · Grund, leer hebt auf",
          x.sperre,
        ) +
        "</div></fieldset></div>",
      x,
    );
  let kontakte = [];
  const create = (x, art) =>
    pop(
      "neu",
      art + " · " + kurz(x.mandant),
      hidden("kunde", x.id) +
        hidden("art", art) +
        ((ps) =>
          ps.length
            ? wahl(
                "kontakt",
                "Ansprechpartner für die Briefanrede",
                [
                  ["", "Keine persönliche Anrede"],
                  ...ps.map((p) => [p.id, p.name]),
                ],
                ps.find((p) => p.vorzug === "ja")?.id || "",
              )
                .replace(stern, "")
                .replace("select required", "select")
            : "")(kontakte.filter((p) => p.kunde === x.id)) +
        input("betreff", "Betreff") +
        kalender(
          "datum",
          art === "Rechnung" ? "Rechnungsdatum" : "Belegdatum",
          today(),
          true,
        ) +
        (art === "Rechnung"
          ? opt("bestellnr", "Externe Referenz / Bestellnummer") + zeitraum()
          : ""),
      { mandant: x.mandant },
      "Entwurf anlegen",
    );
  if (tab === "Einstellungen" && admin) {
    h +=
      "<details><summary>Rollen und Rechte</summary>" +
      grid(
        "Rolle|Berechtigungen",
        Object.entries(require("./rechte").beschreibung),
      ) +
      "</details>";
    if (q.korrektur != null)
      h +=
        "<p>Importkorrektur: " + e(q.korrektur) + " Belege aktualisiert.</p>";
    const altbestand = await one(
      "SELECT count(*) n FROM orderdesk_beleg WHERE quellid IS NOT NULL AND alt IS NOT NULL AND nksatz IS NULL AND (status='Archiv' OR art IN ('Angebot','Auftrag'))",
    );
    if (+altbestand.n)
      h += pop(
        "importkorrektur",
        "Import korrigieren (" + altbestand.n + ")",
        "<p>Nur aktueller Mandant: NK, Steuersätze, Rabatte und Status aus den Quelldaten neu ermitteln. Nur unveränderte Artikelversionen werden korrigiert. Keine Löschung.</p><label><input required type='checkbox' name='sicherung' value='ja'> Sicherung erstellt</label>",
        {},
        "Korrektur anwenden",
      );
    const vorlagen = (await db.papiere?.()) || [];
    const hintergrund = (x) =>
      !x.briefkopf || ["Standard", "Blanko"].includes(x.briefkopf)
        ? "Blanko"
        : x.briefkopf === "PDF"
          ? vorlagen.find(
              (z) =>
                z.id === x.papierid &&
                require("./papier").passend(z.filename, x.kuerzel),
            )?.filename
          : null;
    h += metrics(
      ["Mandanten", db.choices.length],
      ["Aktiv", db.choices.filter((x) => x.aktiv !== "nein").length],
      ["Druckhintergrund", hintergrund(p) || "Neu auswählen"],
    );
    if (db.papiere)
      h +=
        '<p><a class="btn btn-outline-primary" href="/orderdesk/status">Installation prüfen</a></p>' +
        '<details class="mb-3"><summary>FreeFaktura-Erstimport · Mandant ' +
        e(db.mandant) +
        "</summary>" +
        '<p>Zuerst die Firma einrichten. Der Zielmandant benötigt einen leeren Bestand. Eine MariaDB-Offline-Kopie mit Lesekonto bereithalten.</p></details><p><a class="btn btn-primary" href="/orderdesk/import?m=' +
        e(db.mandant) +
        '">FreeFaktura-Import öffnen</a></p>';

    const fonts = (await db.schriften?.()) || [],
      schrift = require("./schrift");
    const druckfelder = (x) => {
      const saved = JSON.parse(x.schriften || "{}");
      return (
        '<fieldset><legend>PDF-Schriften</legend><small>Dateien → orderdesk/ oder orderdesk/fonts/ · TTF/OTF bis 5 MiB. Nach Upload neu laden. Blanko: Helvetica, bei ZUGFeRD eingebettete Lato. Ohne eigene Auswahl folgen Positionen der Grundschrift, der Titel der Hervorhebung.</small><div class="od-eingabe">' +
        Object.entries(schrift.rollen)
          .map(([id, label]) => {
            const cur = saved[id] || "Blanko",
              missing = cur !== "Blanko" && !fonts.some((z) => z.name === cur);
            return wahl(
              "font_" + id,
              label,
              [
                ...(missing ? [["", "Datei fehlt: " + cur]] : []),
                [
                  "Blanko",
                  id === "MetaOffice-Regular" || id === "MetaOffice-Bold"
                    ? "Blankoschrift (Standard)"
                    : "Standard übernehmen",
                ],
                ...fonts.map((z) => [
                  z.name,
                  z.name.slice(z.name.lastIndexOf("/") + 1) +
                    (z.name.includes("/fonts/") ? " · fonts" : " · orderdesk"),
                ]),
              ],
              missing ? "" : cur,
            );
          })
          .join("") +
        "</div></fieldset>"
      );
    };
    const profilfelder = (x) =>
      input("name", "Firma", x.name) +
      input("kuerzel", "Kürzel", x.kuerzel).replace(
        "<input ",
        x.kuerzel ? "<input readonly " : "<input ",
      ) +
      (x.anschrift && (!x.strasse || !x.plz || !x.ort)
        ? '<p class="alert alert-warning">Für den Fensterbrief bitte Straße mit Hausnummer, PLZ und Ort getrennt eintragen. Die bisherige Anschrift allein genügt nicht.</p>'
        : "") +
      adresse(x) +
      opt("email", "Rechnungs-E-Mail", x.email) +
      opt("ustid", "USt-ID", x.ustid) +
      input("steuer", "Steuernummer oder USt-ID", x.steuer) +
      input("bank", "Bankverbindung", x.bank) +
      opt("iban", "IBAN für E-Rechnungen", x.iban) +
      opt("kontakt", "Ansprechpartner auf Dokumenten", x.kontakt) +
      opt("telefon", "Telefon / Durchwahl auf Dokumenten", x.telefon) +
      "<p><b>Register und Vertretung</b><br>Nur ausfüllen, soweit nicht bereits auf dem Briefpapier enthalten.</p>" +
      opt("sitz", "Sitz der Gesellschaft", x.sitz) +
      opt("gericht", "Registergericht / Amtsgericht", x.gericht) +
      opt("register", "Register und Nummer, z. B. HRB 12345", x.register) +
      input(
        "vertretung",
        "Vertretung, z. B. Geschäftsführung",
        x.vertretung,
        "area",
        false,
      ) +
      wahl(
        "ausgabe",
        "Rechnungsausgabe",
        [
          ["ZUGFeRD", "ZUGFeRD · EN 16931"],
          ["PDF", "PDF ohne XML"],
        ],
        x.ausgabe || (x.name ? "PDF" : "ZUGFeRD"),
      ) +
      wahl(
        "besteuerung",
        "Buchhaltung",
        [
          ["Bilanz", "Bilanz"],
          ["Ist", "Ist"],
        ],
        x.besteuerung,
      ) +
      (x.id
        ? wahl(
            "aktiv",
            "Aktiv",
            [
              ["ja", "Ja"],
              ["nein", "Nein"],
            ],
            x.aktiv,
          )
        : "") +
      wahl(
        "briefkopf",
        "Druckhintergrund",
        [
          ...(!hintergrund(x) ? [["", "Bitte neu auswählen"]] : []),
          ["Blanko", "Blanko (ohne Hintergrund)"],
          ...vorlagen
            .filter((z) => require("./papier").passend(z.filename, x.kuerzel))
            .map((z) => ["PDF:" + z.id, z.filename]),
        ],
        !hintergrund(x)
          ? ""
          : x.briefkopf === "PDF"
            ? "PDF:" + x.papierid
            : "Blanko",
      ) +
      "<small>Dateien → orderdesk/ · A4 hoch, 1–2 Seiten, bis 5 MiB. Die aktuelle Datei wird bei Vorschau und Festschreibung geladen.</small>" +
      input(
        "intervalle",
        "Karenztage und vier Zahlungsfristen",
        x.intervalle || "3,10,10,14,7",
      ) +
      druckfelder(x);
    h +=
      "<h4>Firmen (Mandanten)</h4>" +
      "<p>PDF-Schriften · " +
      e(p.kuerzel) +
      ": " +
      e(
        Object.entries(JSON.parse(p.schriften || "{}"))
          .map(([k, v]) => schrift.rollen[k] + ": " + v)
          .join(" · ") || "Blankoschrift (Standard)",
      ) +
      "</p>" +
      grid(
        "Kürzel|Firma|Buchhaltung|Aktiv|Druckhintergrund|Aktion",
        db.choices.map((x) => [
          e(x.kuerzel),
          e(x.name),
          e(x.besteuerung || "Bilanz"),
          x.aktiv === "nein" ? "Nein" : "Ja",
          e(hintergrund(x) || "Neu auswählen"),
          x.id === p.id
            ? pop(
                "profil",
                p.name ? "Bearbeiten" : "Einrichten",
                profilfelder(p),
              )
            : button("Einstellungen?m=" + x.id, "Öffnen"),
        ]),
      );
    if (p.name) h += pop("firma_neu", "Mandant anlegen", profilfelder({}));
    for (const v of await db.vorlagen())
      h += pop(
        p.name ? "firma_neu" : "profil",
        "Aus InvoiceDesk übernehmen: " + v.kuerzel,
        "<p>Einmalige Kopie der Firmendaten. Bitte Adresse, Steuerangaben und Bankverbindung prüfen. Keine Rechteübernahme.</p>" +
          profilfelder(v),
      );
    if (p.briefkopf === "PDF" && hintergrund(p))
      h +=
        '<a class="btn btn-sm btn-outline-primary" target="_blank" href="/orderdesk/papier?id=' +
        p.id +
        '">Druckhintergrund prüfen</a>';
    const sz = (await db.smbZiel?.()) || {};
    h +=
      '<h4 class="mt-3">SMB-Ablage</h4><p>Optionales Modul <b>saltcorn-smb-ablage</b> in dieser Saltcorn-Instanz · ' +
      (!db.smbName
        ? "nicht geladen"
        : !db.smbApi
          ? "Schnittstelle fehlt"
          : smb
            ? "Grundangaben vorhanden, Verbindung separat prüfen"
            : "noch nicht konfiguriert") +
      ". Ohne SMB bleiben Dokumente in orderDesk verfügbar.</p>" +
      "<p>Ablageverzeichnis im Grundmodul: <b>" +
      e(db.smbName ? sz.zentral || "leer" : "nicht verfügbar") +
      "</b>. Server, Freigabe und Basisverzeichnis werden dort gepflegt.</p>" +
      form(
        "smbordner",
        "Verzeichnis speichern",
        opt(
          "smbordner",
          "Ablageverzeichnis orderDesk (alle Firmen)",
          sz.lokal || "",
        ) +
          "<small>Relativ zur Basis, z. B. Belege. Ist im Grundmodul ein Ordner eingetragen, hier denselben angeben. Beide Felder leer: direkt unter der Basis. Bestehende Dateien werden nicht verschoben.</small>",
        {},
        "smbordner",
      ) +
      (sz.fehler
        ? '<p role="alert" class="alert alert-danger">' + e(sz.fehler) + "</p>"
        : "<p>Ziel ab Basisverzeichnis: <b>" +
          e(
            [sz.name, p.kuerzel || "Firma", "Ausgang", "Jahr", "Monat"]
              .filter(Boolean)
              .join("/"),
          ) +
          "</b></p>") +
      '<a class="btn btn-sm btn-outline-primary" href="' +
      (db.smbName
        ? "/plugins/configure/" + encodeURIComponent(db.smbName)
        : "/plugins") +
      '">' +
      (db.smbName ? "SMB-Konfiguration öffnen" : "Module öffnen") +
      "</a> " +
      (smb && db.smbTest && !sz.fehler
        ? form(
            "smbtest",
            "SMB-Schreib-/Lesetest",
            "",
            { mandant: db.mandant },
            "smbtest",
          )
        : "") +
      "<p>Der Test prüft das gespeicherte Ziel. Buchhaltung: Beleg → Dokumente → SMB-Ablage. Kein automatischer Versand.</p>";
    const jahr = /^20\d\d$/.test(q.jahr) ? String(q.jahr) : today().slice(0, 4);
    const kreise = await rows(
      "SELECT * FROM orderdesk_nummernkreis ORDER BY kennung",
    );
    h +=
      "<h4>" +
      e(p.kuerzel || "Ersteinrichtung") +
      " · Nummernkreise und feste Texte</h4>" +
      '<form method="get" class="mb-2">' +
      hidden("m", db.mandant) +
      "<label>Belegjahr " +
      stern +
      ' <input required type="number" min="2000" max="2099" name="jahr" value="' +
      jahr +
      '"></label> <button class="btn btn-sm btn-outline-primary">Anzeigen</button></form>' +
      grid(
        "Belegart|Nächste Nummer|Vor Positionen|Nach Beträgen|Einrichtung",
        Object.keys(vorgaben.arten).map((art) => {
          const v = vorgaben.lesen(p, art);
          const z = kreise.find((x) => x.kennung === vorgaben.kreis(art, jahr));
          const n = (z?.wert || 0) + 1;
          const name = art + " · " + (p.kuerzel || "Firma");
          const mahnung = art === "Mahnung";
          return [
            e(art),
            mahnung ? "Rechnungsbezug" : e(vorgaben.nummer(v, jahr, n)),
            v.vor ? "Ja" : "Nein",
            v.nach ? "Ja" : "Nein",
            (mahnung
              ? ""
              : pop(
                  "nummern",
                  "Nummernkreis · " + art,
                  "<p>" +
                    e(name) +
                    " · " +
                    jahr +
                    ". Präfix und Mindeststellen gelten für alle Jahre dieser Belegart. {JJJJ} oder {JJ} steht für das Belegjahr. Für eine rein numerische Nummer das Präfix leer lassen. Der Zähler gilt nur für das gewählte Jahr.</p>" +
                    hidden("art", art) +
                    ((ps) =>
                      ps.length
                        ? wahl(
                            "kontakt",
                            "Ansprechpartner für die Briefanrede",
                            [
                              ["", "Keine persönliche Anrede"],
                              ...ps.map((p) => [p.id, p.name]),
                            ],
                            ps.find((p) => p.vorzug === "ja")?.id || "",
                          )
                            .replace(stern, "")
                            .replace("select required", "select")
                        : "")(kontakte.filter((p) => p.kunde === x.id)) +
                    hidden("jahr", jahr) +
                    opt("praefix", "Präfix", v.praefix) +
                    input(
                      "stellen",
                      "Mindeststellen (1 bis 10)",
                      v.stellen,
                      "number",
                    ) +
                    input(
                      "naechste",
                      "Nächste laufende Zahl · " + jahr,
                      n,
                      "number",
                    ) +
                    "<p>Bisheriger Stand: " +
                    (n - 1) +
                    ". Kein Zurücksetzen. Ohne Jahreskürzel den Startwert beim Jahreswechsel prüfen.</p>",
                )) +
              pop(
                "texte",
                "Texte · " + art,
                hidden("art", art) +
                  ((ps) =>
                    ps.length
                      ? wahl(
                          "kontakt",
                          "Ansprechpartner für die Briefanrede",
                          [
                            ["", "Keine persönliche Anrede"],
                            ...ps.map((p) => [p.id, p.name]),
                          ],
                          ps.find((p) => p.vorzug === "ja")?.id || "",
                        )
                          .replace(stern, "")
                          .replace("select required", "select")
                      : "")(kontakte.filter((p) => p.kunde === x.id)) +
                  "<p>" +
                  e(name) +
                  ". Gilt auch für offene Entwürfe. Individuelle Einleitung und Hinweise bleiben erhalten. Zum Entfernen Feld leeren.</p>" +
                  input(
                    "vor",
                    mahnung ? "Vor dem Mahntext" : "Vor den Positionen",
                    v.vor,
                    "area",
                    false,
                  ) +
                  input("nach", "Nach den Zahlbeträgen", v.nach, "area", false),
              ),
          ];
        }),
      ) +
      "<h4>" +
      e(p.kuerzel) +
      " · Rechte</h4>";
    const personen = await db.personen(),
      rollen = await db.zuordnungen(),
      namen = require("./rechte").namen;
    const label = (x) =>
      [x.vorname, x.name].filter(Boolean).join(" ") || x.email;
    const auswahl = personen
      .filter((x) => !x.disabled)
      .map((x) => [
        x.id,
        label(x) +
          (x.sign ? " (" + x.sign + ")" : "") +
          (label(x) !== x.email ? " · " + x.email : ""),
      ]);
    const person = (id) => {
      const x = personen.find((x) => x.id === id);
      return x ? label(x) : "Nicht verfügbar";
    };
    const scope = wahl(
      "alle",
      "Geltung",
      [
        ["nein", "Nur " + (p.name || "aktuelle Firma")],
        ["ja", "Alle Firmen einschließlich künftiger"],
      ],
      "nein",
    );
    const felder = (vertretung = false, id = "") =>
      wahl(
        "benutzer",
        vertretung ? "Vertretung durch" : "Person",
        [["", "Bitte wählen"], ...auswahl],
        id,
      ) +
      (vertretung
        ? wahl(
            "vertreten",
            "Vertretung für",
            [["", "Bitte wählen"], ...auswahl],
            "",
          )
        : "") +
      scope +
      wahl(
        "rolle",
        "Rolle",
        [...namen, vertretung ? "Alle Rollen" : "Kein Zugriff"].map((x) => [
          x,
          x,
        ]),
        "Lesen",
      ) +
      input("von", "Gültig ab", "", "date", vertretung) +
      input("bis", "Gültig bis einschließlich", "", "date", vertretung);
    h +=
      "<h4>Personen</h4><p>Personen werden in der Saltcorn-Benutzerverwaltung gepflegt. Firmenrollen gelten ausschließlich für orderDesk.</p>" +
      grid(
        "Vorname|Name|Kürzel|E-Mail|Rolle für " + e(p.kuerzel || "diese Firma"),
        personen.map((x) => [
          e(x.vorname),
          e(x.name),
          e(x.sign),
          e(x.email),
          x.disabled
            ? "Inaktiv"
            : pop("firmenrolle", "Rolle zuweisen", felder(false, x.id)),
        ]),
      );
    h +=
      "<h4>Firmenrollen und Vertretungen</h4><p>Mehrere Rollen ergänzen sich. Kein Zugriff sperrt die Firma. Die Vertretung erhält nur direkt zugewiesene Rollen der vertretenen Person.</p>" +
      pop("firmenrolle", "Firmenrolle hinzufügen", felder()) +
      pop("firmenrolle", "Vertretung einrichten", felder(true)) +
      grid(
        "Person|Firma|Rolle|Vertretung für|Von|Bis|Aktion",
        rollen.map((x) => [
          e(person(x.benutzer)),
          x.alle === "ja" ? "Alle Firmen" : e(p.kuerzel),
          e(x.rolle) + (x.alt ? " (Bestand)" : ""),
          x.vertreten ? e(person(x.vertreten)) : "",
          e(de(x.von)),
          e(de(x.bis)),
          pop(
            "entziehen",
            "Entfernen",
            hidden("alt", x.alt ? "ja" : "nein") +
              "<p>" +
              e(person(x.benutzer)) +
              " · " +
              e(x.rolle) +
              " · " +
              (x.alle === "ja" ? "alle Firmen" : e(p.kuerzel)) +
              " entfernen? Weitere Rechte oder Sperren können wirksam werden.</p>",
            x,
            "Zuordnung entfernen",
          ),
        ]),
      );

    const reset = require("./reset"),
      stand = await reset.vorschau(db);
    if (q.reset === "ok")
      h +=
        '<p class="alert alert-success">Alle Firmen wurden zurückgesetzt. Die Einrichtung ist erhalten.</p>';
    const warnung =
      "<p><b>Alle Firmen, auch inaktive:</b> " +
      e(stand.firmen.join(", ")) +
      ". Die aktuelle Firmenauswahl schränkt den Reset nicht ein.</p>" +
      "<p>Alle Belege einschließlich Archiv, Debitoren, Ansprechpartner, Artikel, Zahlungen, PDFs, Protokolle und Importzuordnungen werden unwiderruflich gelöscht. Auch unmarkierte und echte Daten sind betroffen.</p>" +
      "<p>Erhalten bleiben nur die Einrichtung mit Firmen, Briefpapier, Personen, Rollen, Vertretungen und " +
      stand.vorgaben +
      " hinterlegten Nummernvorgaben. Laufende Zähler werden zurückgesetzt. InvoiceDesk und andere Plugins bleiben unverändert.</p>";
    const liste = grid(
      "Daten aller Firmen|Anzahl",
      Object.entries(stand.counts).map(([k, v]) => [e(k), v]),
    );
    h +=
      "<hr><h4>Ende der Testphase</h4>" +
      warnung +
      liste +
      pop(
        "testreset",
        "Alle Bewegungsdaten zurücksetzen",
        warnung +
          liste +
          (stand.smb
            ? wahl(
                "smb",
                "Externe SMB-Dateien: " + stand.smb,
                [
                  ["", "Bitte wählen"],
                  ["nein", "Dateien behalten und Pfade anzeigen"],
                  ["ja", "Zugehörige Dateien mit passender Prüfsumme löschen"],
                ],
                "",
              )
            : "") +
          hidden("stand", stand.hash) +
          '<label style="display:block"><input type="checkbox" name="sicherung" value="ja" required style="width:auto">' +
          stern +
          " Ich habe die Daten aller Firmen gesichert und die Folgen geprüft.</label>" +
          input("bestaetigung", "Zur Bestätigung eingeben: " + reset.code),
        {},
        "Daten aller Firmen endgültig löschen",
      );
  } else if (tab === "Vorschlaege") {
    const kandidaten = await series.wechselListe(liste);
    for (const mandant of new Set(kandidaten.map((b) => b.mandant))) {
      if (!darf(mandant, "edit")) continue;
      const gruppe = kandidaten.filter((b) => b.mandant === mandant);
      h +=
        "<details><summary>" +
        badge(mandant) +
        " Überwachung bis 31.12.2026 · " +
        gruppe.length +
        " Vorschläge</summary><p>Je Auftrag ein Entwurf, festschreibbar ab 01.01.2027. Abweichende Fälle unter Aufträge → Import: Intervalle prüfen. Nur einzeln geprüfte, noch offene Aufträge auswählen.</p>" +
        (await importstand(mandant)) +
        form(
          "uebergang",
          "Auswahl als Entwürfe vorbereiten",
          jahresende +
            grid(
              "Auswahl|Auftrag|Kunde|Letzte Rechnung|Zeitraum|Menge|Netto",
              gruppe.map((b) => [
                '<input type="checkbox" name="auswahl" value="' +
                  b.id +
                  ":" +
                  b.version +
                  '">',
                link(ziel(b), b.nummer),
                kundenlink(b),
                e(b.regel.letzte.nummer),
                e(de(b.regel.anschluss) + " bis 31.12.2026"),
                e(b.regel.menge * b.regel.anzahl + " " + b.regel.einheit),
                eur(b.netto),
              ]),
            ) +
            '<label><input required type="checkbox" name="geprueft" value="ja"> ' +
            stern +
            " Verträge laufen fort. Keine weiteren Abrechnungen für diese Leistungen, auch außerhalb des Imports. Konditionen bestätigt.</label>",
          { mandant },
        ) +
        "</details>";
    }
    const list = await series.proposals({ rows: liste }),
      now = today();
    const ready = (x) =>
      x.serienstatus === "Aktiv" &&
      x.ok &&
      (x.umstellung || x.termin <= now) &&
      !x.entwurf;
    const due = list.filter(ready),
      later = list.filter((x) => !ready(x));
    h +=
      "<p>Stand " +
      e(de(now)) +
      " · Pro Auftrag wird der zusammengefasste Zeitraum aller fälligen Intervalle angezeigt. Erst nach Prüfung festschreiben.</p>";
    h +=
      '<div class="orderdesk-metrics"><div>Fällige Perioden<strong>' +
      due.length +
      "</strong></div><div>Netto der Vorschläge<strong>" +
      eur(due.reduce((n, x) => n.plus(x.netto), new Decimal(0))) +
      "</strong></div><div>In Bearbeitung<strong>" +
      list.filter((x) => x.entwurf).length +
      "</strong></div></div>";
    for (const [title, arr] of [
      ["Fällige Vorschläge und Übergangsentwürfe", due],
      ["Entwürfe, kommende Termine und Pausen", later],
    ]) {
      h +=
        "<h4>" +
        title +
        "</h4>" +
        grid(
          "Firma|Auftrag|Kunde|Leistung|Turnus / Zeitraum|Netto|Aktion",
          arr.map((x) => [
            badge(x.mandant),
            link(ziel(x), x.nummer),
            kundenlink(x),
            e(x.betreff),
            e(
              x.n +
                " × " +
                x.rhythmus +
                " " +
                x.einheit +
                (x.umstellung ? " · ab 01.01.2027" : ""),
            ) +
              unterzeile(datum.ausgabe(x.von, x.bis)) +
              unterzeile("Fällig ab " + de(x.termin)),
            eur(x.netto),
            x.entwurf
              ? button(
                  mitFirma("Rechnungen?b=" + x.entwurf, x.mandant),
                  "Entwurf öffnen",
                )
              : x.serienstatus === "Pausiert"
                ? "Pausiert"
                : !ready(x)
                  ? "Geplant"
                  : !x.debitor
                    ? "Nummer fehlt"
                    : darf(x.mandant, "edit")
                      ? form(
                          "vorschlag",
                          "Entwurf erstellen",
                          hidden("periode", x.von) +
                            hidden("bis", x.bis) +
                            (x.jahresabschluss ? jahresende : ""),
                          x,
                        )
                      : "Fällig",
          ]),
        );
    }
  } else if (tab === "Kunden" && !q.k) {
    const aktivitaet = await liste(`SELECT kunde,max(zeit) zeit FROM (
      SELECT b.kunde, max(a.zeit) zeit FROM orderdesk_beleg_protokoll a JOIN orderdesk_beleg b ON b.id=a.beleg AND b.mandant=a.mandant GROUP BY b.kunde
      UNION ALL SELECT k.id,max(a.zeit) FROM orderdesk_beleg_protokoll a JOIN orderdesk_debitor_firma k ON a.details=k.id::text AND a.mandant=k.mandant WHERE a.aktion='kunde' GROUP BY k.id
      UNION ALL SELECT z.kunde,max(a.zeit) FROM orderdesk_beleg_protokoll a JOIN orderdesk_ansprechpartner z ON a.details=z.id::text AND a.mandant=z.mandant WHERE a.aktion='kontakt' GROUP BY z.kunde
      UNION ALL SELECT b.kunde,max(b.datum) FROM orderdesk_beleg b WHERE b.quellid IS NOT NULL GROUP BY b.kunde) nutzung GROUP BY kunde`);
    const zuletzt = new Map(aktivitaet.map((x) => [x.kunde, x.zeit || ""]));
    const zaehler =
      " LEFT JOIN (SELECT b.kunde,count(*) FILTER(WHERE b.art IN ('Angebot','Altangebot')) angebote,count(*) FILTER(WHERE b.art='Auftrag') auftraege,count(*) FILTER(WHERE b.art='Rechnung') rechnungen,count(*) FILTER(WHERE b.art='Mahnung') mahnungen FROM orderdesk_beleg b WHERE b.status NOT IN ('Entwurf','Verworfen') GROUP BY b.kunde) docs ON docs.kunde=k.id LEFT JOIN (SELECT b.kunde,count(*) anzahl FROM orderdesk_beleg_dokument a JOIN orderdesk_beleg b ON b.id=a.beleg WHERE a.art='Mahnung' AND a.status<>'Ungültig' GROUP BY b.kunde) mahn ON mahn.kunde=k.id ";
    const filter = String(q.filter || "");
    const basis = await liste(
      `SELECT k.id,k.mandant,k.stamm,k.name,k.kundenart,k.aktiv,k.nummer,k.debitor,k.plz,k.ort,k.email,k.sperre,
      docs.angebote,docs.auftraege,docs.rechnungen,coalesce(docs.mahnungen,0)+coalesce(mahn.anzahl,0) mahnungen,
      (k.debitor IS NULL OR (k.nummer ~ '^90[0-9]{4}$' AND k.debitor <> '1'||right(k.nummer,4))) pruefen,
      (docs.kunde IS NULL AND mahn.kunde IS NULL) leer,
      ARRAY(SELECT COALESCE('import:'||(NULLIF(a.alt,'')::json->>'id'),'nr:'||NULLIF(trim(a.personennr),''),'id:'||a.id)
        FROM orderdesk_ansprechpartner a WHERE a.kunde=k.id AND a.mandant=k.mandant) personen,
      ($1='%%' OR k.name ILIKE $1 OR k.email ILIKE $1 OR k.rechnungsemail ILIKE $1 OR concat_ws(' ',k.plz,k.ort) ILIKE $1 OR k.nummer ILIKE $1 OR k.debitor ILIKE $1
      ${admin ? "OR EXISTS(SELECT 1 FROM orderdesk_import_zuordnung a WHERE a.kunde=k.id AND a.mandant=k.mandant AND a.nummer ILIKE $1)" : ""}
      OR EXISTS(SELECT 1 FROM orderdesk_ansprechpartner a WHERE a.kunde=k.id AND a.mandant=k.mandant AND concat_ws(' ',a.name,a.email,a.telefon,a.mobil,a.funktion,a.position,a.abteilung,a.personennr) ILIKE $1)) treffer
      FROM orderdesk_debitor_firma k ` +
        zaehler +
        " ORDER BY k.name,k.mandant,k.id",
      term,
    );
    const gruppen = new Map();
    for (const k of basis) {
      const key = k.stamm || "id" + k.id;
      if (!gruppen.has(key)) gruppen.set(key, []);
      gruppen.get(key).push(k);
    }
    const kunden = Array.from(gruppen.values(), (konten) => {
      const k = {
        ...(konten.find((x) => x.treffer && x.aktiv !== "nein") ||
          konten.find((x) => x.treffer) ||
          konten[0]),
        konten,
      };
      k.aktuell = konten
        .map((x) => zuletzt.get(x.id) || "")
        .sort()
        .pop();
      k.leer = konten.every((x) => x.leer);
      k.kontakte = new Set(konten.flatMap((x) => x.personen)).size;
      k.ohne =
        !k.kontakte && konten.every((x) => x.kundenart !== "Privatkunde");
      k.pruefen = konten.some((x) => x.pruefen);
      for (const f of ["angebote", "auftraege", "rechnungen", "mahnungen"])
        k[f] = konten.reduce((n, x) => n + Number(x[f] || 0), 0);
      return k;
    });
    const stats = {
      gesamt: kunden.length,
      pruefen: kunden.filter((x) => x.pruefen).length,
      ohne: kunden.filter((x) => x.ohne).length,
      leer: kunden.filter((x) => x.leer).length,
    };
    const arr = kunden
      .sort(
        (a, b) =>
          b.aktuell.localeCompare(a.aktuell) ||
          b.stamm - a.stamm ||
          a.name.localeCompare(b.name, "de"),
      )
      .filter(
        (k) =>
          k.treffer &&
          (!status || status === (k.aktiv === "nein" ? "Inaktiv" : "Aktiv")) &&
          (filter === "offen"
            ? k.pruefen
            : filter === "ohne"
              ? k.ohne
              : ["leer", "global"].includes(filter)
                ? k.leer
                : true),
      )
      .slice(page * 50, page * 50 + 51);
    h +=
      '<div class="orderdesk-metrics"><div>' +
      link("Kunden", "Debitoren") +
      "<strong>" +
      stats.gesamt +
      "</strong></div><div>" +
      link("Kunden?filter=offen", "Nummer prüfen") +
      "<strong>" +
      stats.pruefen +
      "</strong></div><div>" +
      link("Kunden?filter=leer", "Ohne Dokument in freigegebenen Firmen") +
      "<strong>" +
      stats.leer +
      "</strong></div></div>" +
      '<div style="margin:1rem 0">' +
      firmen
        .filter((x) => darf(x.id, "stamm"))
        .slice(0, 1)
        .map((x) => customer({ mandant: x.id }))
        .join("") +
      button(
        "Kunden?filter=ohne",
        "Ohne Ansprechpartner (" + stats.ohne + ")",
      ) +
      (["leer", "global"].includes(filter)
        ? "<h4>Ohne Dokument in freigegebenen Firmen</h4>"
        : "") +
      (filter || search ? button("Kunden", "Alle Debitoren") : "") +
      "</div>" +
      (filter === "offen"
        ? "<h4>Nummer prüfen</h4>"
        : filter === "ohne"
          ? "<h4>Ohne Ansprechpartner</h4>"
          : "") +
      "<h4>Aktuelle Debitoren</h4>" +
      stammSuche.replace(
        "Nummer, Name oder Suchbegriff",
        "Kundennummer, Firma, Privatkunde, PLZ, Ort, Kontakt oder E-Mail",
      ) +
      grid(
        "KD-Nr.|Firma/Privatkunde|PLZ/Ort|E-Mail|Kontakte|AN|AU|Re|MA|Mahnsperre",
        arr.slice(0, 50).map((k) => {
          const sperren = k.konten.filter((x) => x.sperre);
          const ort = [k.plz, k.ort].filter(Boolean).join(" ");
          return [
            link(akte(k), k.nummer) +
              (k.pruefen
                ? ' <span class="badge text-bg-warning">Prüfen</span>'
                : ""),
            link(akte(k), k.name) +
              (k.aktiv === "nein" ? " · <b>Inaktiv</b>" : ""),
            e(ort),
            e(k.email),
            e(k.kontakte),
            ...["angebote", "auftraege", "rechnungen", "mahnungen"].map((f) =>
              e(k[f]),
            ),
            sperren.length
              ? popup(
                  "Mahnsperre",
                  sperren
                    .map(
                      (x) =>
                        "<p>" +
                        link(akte(x), kurz(x.mandant)) +
                        ": " +
                        e(x.sperre) +
                        "</p>",
                    )
                    .join(""),
                  "Ja",
                  "od-sperre",
                )
              : "Nein",
          ];
        }),
        [5, null, null, 16, 5.75, 2.55, 2.55, 2.55, 2.55, 6.5],
      ) +
      pages(arr);
  } else if (tab === "Kunden") {
    const k = await get("kunde", num(q.k));
    if (!k) return "Kunde fehlt";
    h += metrics(
      ["Debitorennummer (Buchhaltung)", k.debitor || "Offen"],
      ["Kundennummer", k.nummer],
      ["Status", k.aktiv === "nein" ? "Inaktiv" : "Aktiv"],
    );
    h +=
      button("Kunden", "Alle Debitoren") +
      "<h4>" +
      e(k.name) +
      '</h4><div class="od-stamm"><div><b>Stammanschrift</b><div style="white-space:pre-line">' +
      e(k.anschrift) +
      "</div></div><div><b>" +
      e(k.kundenart || "Firma") +
      (k.aktiv === "nein" ? " · Inaktiv" : "") +
      "</b><br>" +
      "Kommunikations-E-Mail: " +
      e(k.email || "Nicht hinterlegt") +
      "<br>Rechnungs-E-Mail: " +
      e(k.rechnungsemail || "Nicht hinterlegt") +
      "<br>USt-ID: " +
      e(k.ustid || "Nicht hinterlegt") +
      "</div><div><b>Zahlungsziel</b><br>" +
      e(k.ziel) +
      " Tage<br>" +
      (k.sperre ? "Mahnsperre: " + e(k.sperre) : "Keine Mahnsperre") +
      "</div></div>";
    const zielnr = require("./debitor").nummer(k.nummer, null);
    if (zielnr && k.debitor !== zielnr) {
      h +=
        '<div class="alert alert-warning">Vorgesehene Debitorennummer: ' +
        e(zielnr) +
        ". " +
        (admin && (!k.debitor || k.debitor === k.nummer)
          ? pop(
              "umstellen",
              "Nummer umstellen",
              "<p>Für alle Mandanten auf " +
                e(zielnr) +
                " umstellen? Bestehende Dokumente bleiben unverändert.</p>" +
                hidden("zielnr", zielnr),
              k,
              "Für alle Mandanten bestätigen",
            )
          : "Bitte durch die Administration prüfen lassen.") +
        "</div>";
    }
    const auswahl = (n, l, werte, x) =>
      wahl(
        n,
        l,
        [...new Set(["", ...werte, x[n] || ""])].map((v) => [
          v,
          v || "Keine Angabe",
        ]),
        x[n],
      )
        .replace(stern, "")
        .replace("select required", "select");
    const contact = (x) =>
      pop(
        "kontakt",
        x.id ? "Bearbeiten" : "Ansprechpartner hinzufügen",
        hidden("kunde", k.id) +
          `<div class="od-person" oninput="const f=event.target.form.elements;if(['anrede','titel','vorname','nachname'].includes(event.target.name)){const a=f.anrede.value,t=f.titel.value,n=f.nachname.value,v=f.vorname.value;const prefix=a==='Frau'?'Sehr geehrte Frau':(['Herr','Herrn'].includes(a)?'Sehr geehrter Herr':'Guten Tag');f.briefart.querySelector('[value=auto]').textContent=[prefix,t,prefix==='Guten Tag'?v:'',n||'…'].filter(Boolean).join(' ')+',';if(f.briefart.value==='bestand')f.briefart.value='auto'}if(event.target.name==='briefanrede')f.briefart.value='frei'" ><h5>Person</h5>` +
          "<p>Personennummer: " +
          e(x.personennr || "automatisch") +
          "</p>" +
          auswahl("anrede", "Anrede", ["Herr", "Frau", "Divers"], x).replace(
            "<select ",
            `<select onchange="this.form.elements.briefart.value='auto'" `,
          ) +
          auswahl(
            "titel",
            "Titel",
            [
              "Dr.",
              "Dr.-Ing.",
              "Prof.",
              "Prof. Dr.",
              "Dipl.-Ing.",
              "Dipl.-Kfm.",
              "Dipl.-Kffr.",
            ],
            x,
          ) +
          opt("vorname", "Vorname", x.vorname) +
          input(
            "nachname",
            "Name (Nachname)",
            x.nachname || (!x.vorname ? x.name : ""),
          ) +
          "<h5>Briefanrede und Dokumente</h5>" +
          wahl(
            "briefart",
            "Briefanrede",
            [
              ...(x.briefanrede ? [["bestand", x.briefanrede]] : []),
              ["auto", x.name ? require("./debitor").brief(x) : "Guten Tag …"],
              ["tag", "Guten Tag …"],
              ["du", "Hallo …"],
              ["allgemein", "Sehr geehrte Damen und Herren,"],
              ["frei", "Eigene Briefanrede"],
            ],
            x.briefanrede ? "bestand" : "auto",
          ) +
          opt("briefanrede", "Eigene Briefanrede", x.briefanrede) +
          wahl(
            "vorzug",
            "Für neue Dokumente vorauswählen",
            [
              ["nein", "Nein"],
              ["ja", "Ja"],
            ],
            x.vorzug || "nein",
          ) +
          "<h5>Aufgabe und Kontakt</h5>" +
          opt("abteilung", "Abteilung", x.abteilung) +
          opt("position", "Position", x.position) +
          opt("funktion", "Funktion / Zuständigkeit", x.funktion) +
          input("email", "E-Mail", x.email, "email", false) +
          input("telefon", "Telefon", x.telefon, "tel", false) +
          input("mobil", "Mobil", x.mobil, "tel", false) +
          "<h5>Status</h5>" +
          statusfeld(x) +
          "</div>",
        x,
      );
    if (stamm && k.kundenart !== "Archiv") h += customer(k) + contact({});
    const konten = await liste(
      "SELECT id,mandant,aktiv,kundenart FROM orderdesk_debitor_firma WHERE stamm=$1 ORDER BY mandant",
      k.stamm,
    );
    kontakte = await liste(
      "SELECT a.id,a.kunde,a.name,a.vorzug FROM orderdesk_ansprechpartner a JOIN orderdesk_debitor_firma k ON k.id=a.kunde WHERE k.stamm=$1 AND a.aktiv IS DISTINCT FROM 'nein' ORDER BY a.name",
      k.stamm,
    );
    const historie = await liste(
      aktenQuery +
        "WHERE k.stamm=$1 ORDER BY b.datum DESC NULLS LAST,b.id DESC",
      k.stamm,
    );
    const dateien = await zuordnen(historie, liste);
    const offen = new Map();
    for (const z of historie) {
      if (z.art === "Altangebot") z.art = "Angebot";
      if (z.op && new Decimal(z.rest).gt(0))
        offen.set(
          z.mandant,
          (offen.get(z.mandant) || new Decimal(0)).plus(z.rest),
        );
    }
    const aussteller = String(q.aussteller || ""),
      art = String(q.art || "");
    const treffer = historie
      .flatMap((z) => {
        if (aussteller && String(z.mandant) !== aussteller) return [];
        if ((!art || z.art === art) && (!status || z.status === status))
          return [z];
        if (!art || z.art === art) return [];
        return (z.dateien || [])
          .filter((d) => d.art === art && (!status || d.status === status))
          .map((d) => ({
            ...z,
            art: d.art,
            datum: d.datum || z.datum,
            status: d.status,
            quellid: null,
            netto: null,
            dateien: [d],
          }));
      })
      .sort(
        (a, b) =>
          String(b.datum || "").localeCompare(a.datum || "") || b.id - a.id,
      );
    h +=
      "<h4>Beleg anlegen</h4>" +
      grid(
        "Aussteller|Offen|Neuer Beleg",
        konten.map((x) => [
          badge(x.mandant) + " " + e(firma(x.mandant)?.name),
          eur(offen.get(x.mandant) || 0),

          darf(x.mandant, "edit") &&
          x.aktiv !== "nein" &&
          x.kundenart !== "Archiv"
            ? create(x, "Angebot") +
              create(x, "Auftrag") +
              create(x, "Rechnung")
            : "Keine Erfassung",
        ]),
      );
    h +=
      "<h4>Ansprechpartner</h4>" +
      grid(
        "Person und Briefanrede|Abteilung / Position|Funktion|Kontaktdaten|" +
          "Personennummer|",
        (
          await rows(
            "SELECT * FROM orderdesk_ansprechpartner WHERE kunde=$1 ORDER BY name,id",
            k.id,
          )
        ).map((x) => [
          "<b>" +
            e([x.anrede, x.titel, x.name].filter(Boolean).join(" ")) +
            (x.aktiv === "nein" ? " · Inaktiv" : "") +
            "</b><br>" +
            e(x.briefanrede),
          [x.abteilung, x.position].filter(Boolean).map(e).join("<br>"),
          e(x.funktion),
          [x.email, x.telefon, x.mobil].filter(Boolean).map(e).join("<br>"),
          e(x.personennr) + (x.vorzug === "ja" ? " · Vorauswahl" : ""),
          stamm && k.kundenart !== "Archiv" ? contact(x) : "",
        ]),
      );
    h +=
      (k.re_strasse
        ? "<h4>Rechnungsanschrift</h4><pre>" +
          e(require("./stamm").rechnung(k).anschrift) +
          "</pre>"
        : "") +
      '<h4 id="od-geschichte">Beleggeschichte</h4>' +
      '<form method="get" action="#od-geschichte" class="od-filter">' +
      hidden("k", k.id) +
      hidden("m", k.mandant) +
      filterfeld(
        "aussteller",
        "Mandant",
        "Alle Mandanten",
        konten.map((x) => [x.mandant, kurz(x.mandant)]),
        aussteller,
      ) +
      filterfeld(
        "art",
        "Dokumententyp",
        "Alle Dokumententypen",
        optionen([...historie, ...dateien].map((x) => x.art)),
        art,
      ) +
      statuswahl(
        [...historie, ...dateien.filter((d) => d.art === art)].map(
          (x) => x.status,
        ),
      ) +
      '<noscript><button class="btn btn-secondary">Filtern</button></noscript>' +
      button(akte(k) + "#od-geschichte", "Filter zurücksetzen") +
      "</form>" +
      list(treffer);
  } else if (tab === "Artikel") {
    const { ids } = require("./artikel");
    const erlaubt = firmen.filter((x) => darf(x.id, "stamm"));
    const sichtbar = (x) => ids(x).filter((m) => firma(m));
    const marken = (x) => sichtbar(x).map(badge).join(" ");
    const filter = firmen.find((x) => String(x.id) === q.filter)?.id || null;
    const article = (x) =>
      pop(
        "artikel",
        x.id
          ? "Bearbeiten · " + sichtbar(x).map(kurz).join(", ")
          : "Artikel anlegen",
        input("nummer", "Artikelnummer", x.nummer) +
          input("name", "Artikelbezeichnung", x.name) +
          kalender(
            "gueltigab",
            "Änderungen ab",
            x.gueltigab > today() ? x.gueltigab : today(),
            true,
          ) +
          input(
            "langtext",
            "Langtext · im Angebot drucken",
            x.langtext,
            "area",
            false,
          ) +
          hidden("firmenwahl", "ja") +
          '<fieldset class="mb-3"><legend style="font-size:1rem">Verfügbar bei' +
          stern +
          '</legend><div style="display:flex;flex-wrap:wrap;gap:10px">' +
          erlaubt
            .map(
              (m) =>
                '<label style="display:inline-flex;align-items:center;gap:6px;border:1px solid #a1b7bb;border-radius:6px;padding:6px 12px;cursor:pointer" title="' +
                e(m.name) +
                '"><input style="width:auto" type="checkbox" name="firma_' +
                m.id +
                '" value="ja" ' +
                ((x.id ? ids(x).includes(m.id) : erlaubt.length === 1)
                  ? "checked"
                  : "") +
                ">" +
                e(kurz(m.id)) +
                "</label>",
            )
            .join("") +
          "</div><small>Eine oder mehrere Firmen auswählen. Preis und Einheit gelten gemeinsam.</small></fieldset>" +
          einheitFeld(x.einheit) +
          input("preis", "Einzelpreis netto", x.preis) +
          input("steuer", "USt %", x.steuer ?? 19) +
          nkfeld(x) +
          wahl(
            "aktiv",
            "Aktiv",
            [
              ["ja", "Ja"],
              ["nein", "Nein"],
            ],
            x.aktiv ?? "ja",
          ),
        {
          ...x,
          mandant: x.id
            ? sichtbar(x).find((m) => darf(m, "stamm"))
            : erlaubt[0].id,
        },
      );
    const arr = await liste(
      "SELECT a.* FROM orderdesk_artikel a WHERE ($3::text='' OR CASE WHEN a.aktiv='ja' THEN 'Aktiv' ELSE 'Inaktiv' END=$3) AND ($2::int IS NULL OR $2=ANY(string_to_array(a.firmen,',')::int[])) AND (a.name ILIKE $1 OR a.nummer ILIKE $1 OR EXISTS(SELECT 1 FROM orderdesk_firma k WHERE k.id=ANY(string_to_array(a.firmen,',')::int[]) AND (k.name ILIKE $1 OR k.kuerzel ILIKE $1))) ORDER BY a.nummer,a.id" +
        limit,
      term,
      filter,
      status,
    );
    const staende = await liste(
      "SELECT a.*, (SELECT to_jsonb(u)->>'sign' FROM users u WHERE u.id=a.benutzer) AS sign FROM orderdesk_artikel_historie a WHERE artikel=ANY($1::int[]) ORDER BY version DESC",
      arr.slice(0, 50).map((x) => x.id),
    );
    const historie = (x) => {
      const versionen = staende.filter(
        (r) => r.artikel === x.id && r.mandant === x.mandant,
      );
      const felder = {
        firmen: "Verfügbar bei",
        nummer: "Nummer",
        name: "Leistung",
        langtext: "Langtext",
        einheit: "Einheit",
        preis: "Preis netto",
        steuer: "USt %",
        nk: "Nebenkosten",
        aktiv: "Aktiv",
      };
      return popup(
        "Historie",
        "<h5>" +
          marken(x) +
          " " +
          e(x.nummer + " · " + x.name) +
          "</h5>" +
          versionen
            .map((r, i) => {
              const alt = versionen[i + 1];
              return (
                "<hr><b>Version " +
                r.version +
                (r.gueltigab
                  ? " · ab " + e(de(r.gueltigab))
                  : " · Ausgangsbestand") +
                "</b> · " +
                e(datum.protokoll(r.zeit)) +
                " · " +
                (r.benutzer
                  ? e(r.sign || "Benutzer #" + r.benutzer)
                  : "System / Übernahme") +
                grid(
                  alt ? "Feld|Vorher|Danach" : "Feld|Ausgangsstand",
                  Object.entries(felder)
                    .filter(([k]) => !alt || alt[k] !== r[k])
                    .map(([k, label]) => [
                      label,
                      ...(alt
                        ? [k === "firmen" ? marken(alt) : e(alt[k])]
                        : []),
                      k === "firmen" ? marken(r) : e(r[k]),
                    ]),
                )
              );
            })
            .join(""),
      );
    };
    h +=
      (erlaubt.length ? article({}) : "") +
      (admin
        ? pop(
            "artikelcsv",
            "Artikel aus CSV importieren",
            '<p>Nur neue Artikel. UTF-8, Semikolon oder Komma, bis 500 KB. Bei einem Fehler wird nichts übernommen.</p><a download="Artikelstamm.csv" href="data:text/csv;charset=utf-8,' +
              encodeURIComponent(
                "\uFEFF" + require("./artikel").vorlage + "\r\n",
              ) +
              '">CSV-Vorlage herunterladen</a><p>Nummer, Name, Einheit, Preis und Steuer sind Pflicht. Firmenkürzel mit | trennen. Leere Firmenfelder verwenden die folgende Auswahl.</p>' +
              erlaubt
                .map(
                  (m) =>
                    '<label class="me-3"><input type="checkbox" name="firma_' +
                    m.id +
                    '" value="ja"> ' +
                    e(kurz(m.id)) +
                    "</label>",
                )
                .join("") +
              '<label class="d-block my-3">CSV-Datei' +
              stern +
              '<input class="form-control" type="file" accept=".csv,text/csv" required></label>',
            {},
            "Artikel importieren",
          )
        : "") +
      (admin && /^\d+$/.test(q.importiert)
        ? '<p role="status">' + e(q.importiert) + " Artikel importiert.</p>"
        : "") +
      button("Artikel", "Alle Firmen") +
      firmen.map((x) => button("Artikel?filter=" + x.id, kurz(x.id))).join("") +
      (filter ? "<p>Verfügbar bei " + badge(filter) + "</p>" : "") +
      stammSuche +
      grid(
        "Artikel|Verfügbar bei|Preis netto|USt %|NK|Status|",
        arr
          .slice(0, 50)
          .map((x) => [
            e(x.name) +
              (x.gueltigab ? unterzeile("Gültig ab " + de(x.gueltigab)) : "") +
              (x.quellid ? label : "") +
              unterzeile(
                x.nummer +
                  (admin && x.dublettenid ? " · IT-Hau-ID " + x.quellid : ""),
              ),
            marken(x),
            eur(x.preis || 0) + unterzeile(x.einheit ? "je " + x.einheit : ""),
            e(x.steuer || 0) + " %",
            x.nk === "ja" ? "Ja" : "Nein",
            x.aktiv === "ja" ? "Aktiv" : "Inaktiv",
            (ids(x).some((m) => darf(m, "stamm")) &&
            (admin || ids(x).every((m) => erlaubt.some((z) => z.id === m)))
              ? article(x)
              : "") + historie(x),
          ]),
      ) +
      pages(arr);
  } else if (tab === "Posten") {
    const posten = (
      await liste(
        query +
          "WHERE " +
          opBedingung +
          " AND concat_ws(' ',b.nummer,k.name,k.nummer,k.debitor,b.bestellnr,b.projekt,b.facility) ILIKE $1 ORDER BY b.faellig,b.mandant,b.nummer",
        term,
      )
    ).filter((x) => +x.rest > 0);
    const mahnstatus = (x) => due(x, firma(x.mandant));
    const op = posten.filter((x) => !status || mahnstatus(x) === status);
    const spaet = (x) => x.faellig && x.faellig < today(),
      sum = (xs) => eur(xs.reduce((s, x) => s.plus(x.rest), new Decimal(0)));
    h +=
      suchform(statuswahl(posten.map(mahnstatus))) +
      metrics(
        ["Offene Posten", op.length],
        ["Offen", sum(op)],
        ["Überfällig", sum(op.filter(spaet))],
      ) +
      button(
        "Rechnungen?filter=pruefen",
        "Ungeklärte Zahlungen separat prüfen",
      ) +
      grid(
        "Firma|Rechnung|Debitor|Datum|Fällig|Brutto|Bezahlt / verrechnet|Offen|Mahnstatus",
        op.map((x) => [
          badge(x.mandant),
          link(ziel(x), x.nummer),
          kundenlink(x),
          e(de(x.datum)),
          e(de(x.faellig)) + (spaet(x) ? unterzeile("Überfällig") : ""),
          eur(x.brutto),
          eur(new Decimal(x.brutto).minus(x.rest)),
          eur(x.rest),
          kennung(due(x, firma(x.mandant))),
        ]),
      );
  } else if (tab === "Mahnen") {
    const arr = await liste(
      query + "WHERE " + opBedingung + " ORDER BY b.faellig,b.id",
    );
    const open = arr.filter((x) => new Decimal(x.rest).gt(0));
    const schritt = (x) => due(x, firma(x.mandant));
    const ready = open.filter((x) => stages.includes(schritt(x)));
    h += metrics(
      ["Offene Rechnungen", open.length],
      ["Schreiben fällig", ready.length],
      ["Frist oder Prüfung", open.length - ready.length],
    );
    h += `<p>${open.length} offen · Rest brutto ${eur(open.reduce((sum, x) => sum.plus(x.rest), new Decimal(0)))} · <strong>${ready.length} fällig für Schreiben</strong></p><p>Erst Zahlungseingänge prüfen. Versand erfolgt manuell. Importierte Archivbelege sind ausgeschlossen.</p>`;
    for (const [label, a] of [
      ["Vorschläge", ready],
      [
        "Fristen, Sperren und Nachprüfung",
        open.filter((x) => !stages.includes(schritt(x))),
      ],
    ])
      h +=
        "<h4>" +
        label +
        "</h4>" +
        grid(
          "Firma|Rechnung|Kunde|Fällig|Rest brutto|Stufe|Letzte Frist|Nächster Schritt",
          a.map((b) => [
            badge(b.mandant),
            link(ziel(b), b.nummer),
            kundenlink(b),
            e(de(b.faellig)),
            eur(b.rest),
            b.stufe,
            e(de(b.naechste)),
            kennung(schritt(b)),
          ]),
        );
    const fehlt = q.filter === "bezug";
    const archiv = await liste(
      query +
        "WHERE b.art='Mahnung' AND ($2::text='' OR b.status=$2) " +
        (fehlt ? " AND b.hinweis='Rechnungsbezug prüfen' " : "") +
        "AND (b.nummer ILIKE $1 OR k.name ILIKE $1) ORDER BY b.datum DESC,b.id DESC" +
        limit,
      term,
      status,
    );
    h +=
      "<h4>Importierte Mahnungen</h4>" +
      button(
        fehlt ? "Mahnen" : "Mahnen?filter=bezug",
        fehlt ? "Alle importierten Mahnungen" : "Rechnungsbezug prüfen",
      ) +
      suchform(
        statuswahl(
          (
            await liste(
              "SELECT DISTINCT status FROM orderdesk_beleg WHERE art='Mahnung'",
            )
          ).map((x) => x.status),
        ),
      ) +
      list(archiv.slice(0, 50)) +
      pages(archiv);
  } else if (!q.b) {
    const typ =
      tab === "Auftraege"
        ? "='Auftrag'"
        : tab === "Angebote"
          ? " IN ('Angebot','Altangebot')"
          : " NOT IN ('Angebot','Altangebot','Auftrag','Mahnung')";
    const [stats] = await liste(
      "SELECT array_agg(DISTINCT b.status) zustand,count(*) gesamt,count(*) FILTER(WHERE b.quellid IS NOT NULL) importe,count(*) FILTER(WHERE b.status='Entwurf') entwurf FROM orderdesk_beleg b WHERE b.art" +
        typ,
    );
    h += metrics(
      ["Gesamt", stats.gesamt],
      ["Entwürfe", stats.entwurf],
      ["Import", stats.importe],
    );
    const serie = tab === "Auftraege" && q.filter === "intervall";
    const zahlfilter =
      tab === "Rechnungen" && ["saldo", "pruefen"].includes(q.filter);
    if (tab === "Rechnungen")
      h +=
        button("Rechnungen?filter=saldo", "Import: offen / teilbezahlt") +
        button("Rechnungen?filter=pruefen", "Import: Zahlung prüfen") +
        button(
          q.filter === "turnus" ? "Rechnungen" : "Rechnungen?filter=turnus",
          q.filter === "turnus" ? "Alle Rechnungen" : "Turnusabrechnungen",
        ) +
        (zahlfilter ? button("Rechnungen", "Alle Rechnungen") : "");
    if (tab === "Auftraege")
      h +=
        button("Vorschlaege", "Rechnungsvorschläge") +
        button(
          serie ? "Auftraege" : "Auftraege?filter=intervall",
          serie ? "Alle Aufträge" : "Import: Intervalle prüfen",
        ) +
        (serie
          ? "<p>Positionspläne aus Faktura und Hinweise aus Rechnungsdaten. Erst nach Prüfung aktivieren.</p>"
          : "");
    const arr = await liste(
      query +
        "JOIN orderdesk_firma a ON a.id=b.mandant WHERE b.art" +
        typ +
        (tab === "Rechnungen" && q.filter === "turnus"
          ? " AND b.art='Rechnung' AND (b.periode IS NOT NULL OR b.turnusauftrag IS NOT NULL)"
          : "") +
        " AND ($2::text='' OR b.status=$2)" +
        (zahlfilter
          ? " AND b.art='Rechnung' AND b.quellid IS NOT NULL AND b.status " +
            (q.filter === "saldo"
              ? " IN ('Offen','Teilbezahlt')"
              : "='Zahlung prüfen'")
          : "") +
        (serie
          ? " AND b.quellid IS NOT NULL AND b.serienstatus IS NULL AND (b.regelplan IS NOT NULL OR b.hinweis LIKE 'Intervall prüfen:%')"
          : "") +
        " AND (a.kuerzel ILIKE $1 OR a.name ILIKE $1 OR k.name ILIKE $1 OR k.nummer ILIKE $1 OR k.debitor ILIKE $1 OR b.nummer ILIKE $1 OR b.betreff ILIKE $1 OR b.bestellnr ILIKE $1 OR b.projekt ILIKE $1 OR b.facility ILIKE $1 OR b.status ILIKE $1) ORDER BY b.datum DESC NULLS LAST,b.id DESC" +
        limit,
      term,
      status,
    );
    h +=
      button("Kunden", "Neu aus Kundenakte") +
      suchform(
        statuswahl(stats.zustand || []) +
          (status || search || q.filter
            ? button(tab, "Filter zurücksetzen")
            : ""),
      ) +
      list(arr.slice(0, 50)) +
      pages(arr);
  } else {
    const b = await one(query + "WHERE b.id=$1", num(q.b));
    if (!b) return "Beleg fehlt";
    if (!b.quellid) b.hinweis = require("./hinweise").belegtext(b.hinweis);
    const draft = b.status === "Entwurf" && edit;
    const artname = b.art === "Altangebot" ? "Angebot" : b.art;
    h +=
      '<h4 class="od-titel">' +
      e(artname + (b.nummer ? " " + b.nummer : admin ? " #" + b.id : "")) +
      kennung(b.status) +
      (turnus(b) ? " Wiederkehrende Turnusabrechnung" : "") +
      (b.quellid
        ? label +
          (admin ? " IT-Hau-ID " + e(b.quellid) : "") +
          '<a class="btn btn-sm btn-outline-primary" target="_blank" rel="noopener" href="/orderdesk/importpdf?id=' +
          b.id +
          '">Import-Dokument als PDF</a>'
        : "") +
      '</h4><div class="od-stamm od-belegkopf"><div><b>Beleganschrift</b><br>' +
      link(akte(b), b.kn + " · " + b.name) +
      '<div style="white-space:pre-line">' +
      e(b.anschrift) +
      "</div></div><div><b>Betreff</b><br>" +
      e(b.betreff || "Nicht hinterlegt") +
      (b.facility ? "<br>Facility: " + e(b.facility) : "") +
      (b.projekt && b.projekt !== b.betreff
        ? "<br>Projekt: " + e(b.projekt)
        : "") +
      (b.bestellnr ? "<br>Bestellnummer: " + e(b.bestellnr) : "") +
      "</div><div><b>Belegdaten</b><br>" +
      (b.art === "Rechnung" ? "Rechnungsdatum: " : "Datum: ") +
      e(de(b.datum)) +
      (b.art === "Rechnung" && b.festtag
        ? "<br>Festgeschrieben am: " + e(de(b.festtag))
        : "") +
      (b.art === "Rechnung"
        ? "<br>" +
          (b.leistung
            ? "Leistungszeitraum: " + e(datum.anzeige(b.leistung))
            : "Leistungszeitraum fehlt")
        : "") +
      "<br>Netto: <b>" +
      (b.netto != null ? eur(b.netto) : "Offen") +
      "</b></div></div>" +
      (b.hinweis && !(b.quellid && (b.serienstatus || b.regelplan))
        ? "<p>" + e(de(b.hinweis)) + "</p>"
        : "");
    const alt = b.quellid ? JSON.parse(b.alt || "{}") : {};
    const vorher = [b.quelle, b.revisionvon, b.turnusauftrag].filter(Boolean);
    const importIds = [alt.stammID, ...(alt.mahnbezug || [])].filter(Boolean);
    const verwandt = await rows(
      "SELECT id,kunde,mandant,nummer,art,status,datum,betreff,netto,quellid,quelle,revisionvon,turnusauftrag FROM orderdesk_beleg WHERE kunde=$1 AND id<>$2 AND (id=ANY($3::int[]) OR quellid=ANY($4::int[]) OR quelle=$2 OR revisionvon=$2 OR turnusauftrag=$2) ORDER BY datum DESC NULLS LAST,id DESC",
      b.kunde,
      b.id,
      vorher,
      importIds,
    );
    await zuordnen(verwandt, rows);
    const verbunden = (titel, belege) =>
      !belege.length
        ? ""
        : "<h4>" +
          titel +
          "</h4>" +
          grid(
            "Datum|Dokument|Beleg|Import|Betreff|Status|Netto|Datei",
            belege.map((x) => [
              e(de(x.datum)),
              e(x.art === "Altangebot" ? "Angebot" : x.art),
              link(ziel(x), x.nummer || x.art + " öffnen"),
              x.quellid ? label : "",
              e(x.betreff),
              kennung(x.status),
              x.netto != null ? eur(x.netto) : "",
              dateilinks(x),
            ]),
          );
    h += verbunden(
      "Bezug",
      verwandt.filter(
        (x) => vorher.includes(x.id) || importIds.some((n) => +n === x.quellid),
      ),
    );
    h += '<h4 id="od-positionen">Positionen</h4>';
    if (turnus(b)) {
      const auftrag = await get("beleg", b.turnusauftrag || b.quelle);
      if (auftrag?.art === "Auftrag" && auftrag.kunde === b.kunde)
        h +=
          "<p>" +
          link(path(auftrag), "Turnusauftrag " + auftrag.nummer) +
          (b.periode
            ? " · " +
              e(
                (b.turnuszahl || 1) +
                  " × " +
                  (b.rhythmus || auftrag.rhythmus) +
                  " " +
                  (b.einheit || auftrag.einheit),
              )
            : "") +
          "</p>";
    }
    const lines = await rows(
      "SELECT * FROM orderdesk_beleg_position WHERE beleg=$1 ORDER BY sortierung,id",
      b.id,
    );
    if (draft && b.revisionvon) {
      const fehlend = await require("./positionen").fehlendeOptionen(
        db,
        b,
        lines,
      );
      if (fehlend.length)
        h += pop(
          "optionen",
          "Optionale Positionen übernehmen (" + fehlend.length + ")",
          "<p>Diese Positionen des Originals fehlen im Entwurf. Nur bei Bedarf wieder ergänzen. Sie werden nicht summiert.</p><ul>" +
            fehlend.map((x) => "<li>" + e(x.text) + "</li>").join("") +
            "</ul>",
          b,
          "Fehlende Positionen ergänzen",
        );
    }
    if (draft && b.quelle && !b.periode) {
      const fehlend = await require("./positionen").wiederherstellbar(
        db,
        b,
        lines,
      );
      if (fehlend.length)
        h += pop(
          "nachholen",
          b.art === "Auftrag"
            ? "Positionen aus Angebot ergänzen"
            : "Positionen aus Auftrag ergänzen / Angebot",
          fehlend
            .map(
              ([x]) =>
                '<label class="d-block"><input type="checkbox" name="hole_' +
                x.id +
                '" value="ja"> ' +
                e(
                  [
                    x.nachtrag === "angebot"
                      ? "Zusatzleistung aus Angebot bestätigen"
                      : "",
                    x.pos,
                    x.text,
                    x.typ === "Optional" ? "Bedarf" : "",
                    x.frei + " " + x.einheit,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ) +
                "</label>",
            )
            .join(""),
          b,
          "Auswahl ergänzen",
        );
    }
    const gruppen = require("./positionen").gruppen(lines);
    const leistungen = gruppen
      .filter((g) => require("./positionen").leistung(g[0]))
      .map((g) => g[0]);
    const neuSort = Math.max(0, ...lines.map((z) => z.sortierung)) + 1;
    const folge = verwandt.filter((x) => x.quelle === b.id);
    const turnusRegeln = require("./turnus"),
      lokal = turnusRegeln.eigen(b);
    const taktForm = (x, suffix = "") =>
      '<fieldset class="border rounded p-2 mb-2"><legend class="fs-6">Leistung und Abrechnung</legend>' +
      input(
        "takt" + suffix,
        "Leistung alle (0 = einmalig)",
        x.takt || 0,
        "number",
      ).replace('type="number"', 'type="number" min="0" max="365"') +
      wahl(
        "takteinheit" + suffix,
        "Zeitraum",
        ["Monate", "Wochen", "Tage"].map((z) => [z, z]),
        x.takteinheit || "Monate",
      ) +
      input(
        "buendel" + suffix,
        "Abrechnungsintervall (Turnusse je Rechnung)",
        x.buendel || 1,
        "number",
      ).replace('type="number"', 'type="number" min="1" max="365" step="1"') +
      input(
        "abtag" + suffix,
        "Erster Termin (leer = Auftragsdatum)",
        x.abtag || "",
        "date",
        false,
      ) +
      "<small>Menge und Preis je Leistungsturnus. Monatlich 100 EUR: Leistung alle 1 Monat und Abrechnungsintervall 3 ergeben 300 EUR nach drei Monaten. Bei 1 gilt der bisherige Termin zum Periodenbeginn. Bedarf wird nicht automatisch berechnet.</small></fieldset>";
    const kette = require("./belegkette");
    let vergleich = [];
    if (draft && b.art === "Rechnung" && b.quelle && !b.periode) {
      const q = await get("beleg", b.quelle);
      if (q?.kunde === b.kunde && q.art === "Auftrag" && kette.abrechenbar(q))
        vergleich = await kette.rest(db, q);
    }
    const warnungen = kette.mehrmengen(vergleich, lines);
    const warntext = warnungen.length
      ? '<div class="alert alert-warning" role="alert"><b>Beauftragte Menge überschritten</b><ul>' +
        warnungen.map((x) => "<li>" + e(x) + "</li>").join("") +
        "</ul></div>"
      : "";
    const mengenfeld = (name, wert, x) => {
      const feld = input(name, x ? "Jetzt abrechnen" : "Menge", wert);
      if (!x) return feld;
      return (
        feld.replace(
          "<input ",
          `<input inputmode="decimal" data-offen="${e(x.frei)}" oninput="const n=Number(this.value.replace(',','.'));this.parentElement.nextElementSibling.textContent=n>Number(this.dataset.offen)?'Achtung: Mehrmenge '+(n-Number(this.dataset.offen)).toLocaleString('de-DE',{maximumFractionDigits:6})+' gegenüber der offenen Menge.':''" `,
        ) + '<output aria-live="polite"></output>'
      );
    };
    const folgeblock = (x, inhalt, angebot = false) => {
      const m = (n) => menge(n, x.einheit);
      const werte = [
        [angebot ? "Angebotsmenge" : "Beauftragt", m(x.menge)],
        ...(!angebot
          ? [
              ["Abgerechnet", m(x.berechnet)],
              ["Offen", m(x.saldo ?? x.frei)],
              ["Offen netto", eur((x.saldo ?? x.frei).times(einzel(x)))],
            ]
          : []),
        ["EP netto", eur(x.preis || 0)],
        ["USt", String(x.steuer || 0) + " %"],
      ];
      if (+x.rabatt)
        werte.push([
          "Rabatt/Zuschlag",
          require("./hilfen").prozent(x.rabatt) + " %",
        ]);
      return (
        '<section class="od-folge"><b>' +
        e(
          [
            x.pos,
            x.text,
            require("./hilfen").typ(x) === "Optional" ? "Bedarf" : "",
          ]
            .filter(Boolean)
            .join(" · "),
        ) +
        '</b><div class="od-folgewerte">' +
        werte
          .map(([a, v]) => "<div><small>" + e(a) + "</small>" + e(v) + "</div>")
          .join("") +
        "</div>" +
        inhalt +
        "</section>"
      );
    };
    const positionsfelder = (x) =>
      hidden("pid", x.id || 0) +
      (!x.id && !x.typ && b.quelle && b.art === "Rechnung" && !b.periode
        ? '<label><input required type="checkbox" name="nachtrag" value="ja"> Zusatzleistung außerhalb der Auftragspositionen bestätigt ' +
          stern +
          "</label>"
        : "") +
      (x.typ === "Text" || x.typ === "Freitext"
        ? (x.typ === "Freitext"
            ? hidden("sortierung", x.sortierung ?? neuSort) +
              (x.id
                ? ""
                : wahl(
                    "nach",
                    "Einfügen nach",
                    [
                      ["0", "Am Anfang"],
                      ...gruppen.map(([z]) => [
                        z.id,
                        (z.pos || z.typ || "") + " · " + z.text.slice(0, 56),
                      ]),
                    ],
                    gruppen.at(-1)?.[0].id || "0",
                  ))
            : hidden(
                "unter",
                x.unter || gruppen.find((g) => g.includes(x))?.[0].id,
              )) +
          wahl(
            "druck",
            "Im Dokument ausgeben",
            [
              ["ja", "Ja, mitdrucken"],
              ["nein", "Nein, nur intern"],
            ],
            x.druck || "ja",
          )
        : hidden("sortierung", x.sortierung ?? neuSort)) +
      (x.pos ? "<small>Position " + e(x.pos) + "</small>" : "") +
      input("text", x.typ || "Leistung", x.text, "area") +
      (x.typ
        ? hidden("typ", x.typ)
        : !x.id
          ? wahl(
              "typ",
              "Positionsart",
              [
                ["Leistung", "Leistung"],
                ...(["Angebot", "Auftrag"].includes(b.art)
                  ? [["Optional", "Bedarfsposition · Gesamtpreis 0,00 EUR"]]
                  : []),
              ],
              "Leistung",
            )
          : "") +
      (x.typ && !["Optional", "NK"].includes(x.typ)
        ? ""
        : input("langtext", "Langtext", x.langtext, "area", false) +
          "<small>Der Langtext bleibt zugeordnet und erscheint nur im Angebot.</small>" +
          (b.art === "Auftrag" && b.quelle && x.ursprung && !x.typ
            ? "<p>Menge laut Angebot: " + e(x.menge) + "</p>"
            : mengenfeld(
                "menge",
                x.menge ?? 1,
                vergleich.find((o) => o.id === x.ursprung),
              )) +
          (x.ausStamm
            ? input(
                "einheit",
                "Einheit laut Artikel",
                "",
                "text",
                false,
              ).replace("<input ", "<input readonly ")
            : x.artikel || x.ursprung
              ? "<p>Einheit: " + e(x.einheit) + "</p>"
              : einheitFeld(x.einheit || "Stk")) +
          (["Angebot", "Auftrag"].includes(b.art) && x.typ !== "NK"
            ? taktForm(x)
            : "") +
          input("preis", "Preis netto", x.preis) +
          input(
            "rabatt",
            "Rabatt/Zuschlag % (− / +)",
            require("./hilfen").prozent(x.rabatt),
          ) +
          input("steuer", "USt %", x.steuer ?? 19) +
          (x.typ === "NK"
            ? "<small>" + x.typ + " · nicht in der Summe enthalten</small>"
            : nkfeld(x)));
    const pos = (x) =>
      pop(
        "position",
        x.id
          ? "Ändern"
          : x.typ === "Text"
            ? "Text …"
            : x.typ || "Position erfassen",
        positionsfelder(x),
        b,
      );
    if (draft) {
      h += warntext;
      const probleme = require("./ablauf").kopfFehler(p, b, today());
      if (probleme.length)
        h +=
          '<div class="alert alert-warning" role="alert"><b>Vor der Festschreibung prüfen</b><ul class="mb-0">' +
          probleme.map((z) => "<li>" + e(z) + "</li>").join("") +
          "</ul></div>";
      const personen = await rows(
        "SELECT id,name,briefanrede FROM orderdesk_ansprechpartner WHERE kunde=$1 AND aktiv IS DISTINCT FROM 'nein' ORDER BY name",
        b.kunde,
      );
      h +=
        pop(
          "kopf",
          "Kopf bearbeiten",
          input("betreff", "Betreff", b.betreff) +
            opt("projekt", "Projektnummer / Zeichen", b.projekt) +
            opt("facility", "Facility-Nr.", b.facility) +
            (b.art === "Rechnung"
              ? opt(
                  "bestellnr",
                  "Externe Referenz / Bestellnummer",
                  b.bestellnr,
                )
              : "") +
            opt("bearbeiter", "Bearbeitet von / Durchwahl", b.bearbeiter) +
            opt("anrede", "Briefanrede", b.anrede) +
            (personen.length
              ? "Anrede aus Firmenkontakt übernehmen" +
                select("kontakt", [
                  ["", "Eingabe beibehalten"],
                  ...personen.map((x) => [
                    x.id,
                    x.name + (x.briefanrede ? " · " + x.briefanrede : ""),
                  ]),
                ]).replace("select required", "select")
              : "") +
            input(
              "textvor",
              "Firmentext vor den Positionen",
              b.textvor ?? vorgaben.lesen(p, b.art).vor,
              "area",
              false,
            ) +
            input("einleitung", "Einleitung", b.einleitung, "area", false) +
            input("anschrift", "Empfänger", b.anschrift, "area") +
            (b.art === "Rechnung" ? zeitraum(b) : "") +
            '<div class="od-paar">' +
            input(
              "datum",
              b.art === "Rechnung" ? "Rechnungsdatum" : "Belegdatum",
              b.datum,
              "date",
            ) +
            (b.art === "Rechnung"
              ? input("faellig", "Fällig am", b.faellig, "date")
              : "") +
            "</div>" +
            input("hinweis", "Hinweis", b.hinweis, "area", false) +
            input(
              "textnach",
              "Firmentext nach den Beträgen",
              b.textnach ?? vorgaben.lesen(p, b.art).nach,
              "area",
              false,
            ) +
            "<small>Zum Entfernen Text leeren und speichern. Änderungen gelten nur für diesen Entwurf.</small>",
          b,
        ) +
        (b.periode ? "" : pos({})) +
        pos({ typ: "Überschrift" }) +
        pos({ typ: "Freitext", druck: "ja" });
      const arts = b.periode
        ? []
        : await require("./artikel").stand(db, b.datum);
      if (arts.length)
        h += popup(
          "Aus Artikelstamm",
          `<select class="form-select" onchange="const f=this.nextElementSibling;const o=this.selectedOptions[0];for(const k of ['text','langtext','preis','steuer','einheit','nk','artikel','revision']) f.elements[k].value=o.dataset[k]||''"><option>Leistung wählen</option>${arts.map((x) => `<option data-langtext="${e(x.langtext)}" data-revision="${x.version}" data-artikel="${x.id}" data-nk="${e(x.nk || "nein")}" data-text="${e(x.name)}" data-preis="${e(x.preis)}" data-steuer="${e(x.steuer)}" data-einheit="${e(x.einheit)}">${e(x.nummer + " · " + x.name)}</option>`).join("")}</select>` +
            form(
              "position",
              "Übernehmen",
              positionsfelder({ ausStamm: true }) +
                hidden("artikel", "") +
                hidden("revision", ""),
              b,
            ),
        );
    }
    const kontrolle = b.quellid
      ? require("./kontrolle").kontrolle(b, lines)
      : null;
    const aktionen = (x) => {
      if (!draft) return "";
      const i = gruppen.findIndex((g) => g[0].id === x.id);
      const pid = hidden("pid", x.id);
      const pfeil = (richtung, zeichen, titel) =>
        form("verschieben", zeichen, pid + hidden("richtung", richtung), b)
          .replace("width:100%", "width:auto")
          .replace(
            "<button ",
            '<button title="' + titel + '" aria-label="' + titel + '" ',
          );
      return (
        pos(x) +
        (x.typ === "Optional" ||
        x.optionwert === "ja" ||
        (!x.typ && b.art === "Auftrag")
          ? form(
              "optionwechsel",
              x.typ
                ? b.art === "Rechnung"
                  ? "Abrechnen"
                  : "Übernehmen"
                : b.art === "Auftrag"
                  ? "Als Bedarf"
                  : "Wieder optional",
              pid,
              b,
            ).replace("width:100%", "width:auto")
          : "") +
        (!x.typ || x.typ === "Optional"
          ? pos({ typ: "Text", unter: x.id, parent: x, druck: "nein" })
          : "") +
        (["Text", "Freitext"].includes(x.typ)
          ? form(
              "druck",
              x.druck === "nein" ? "Mitdrucken" : "Nur intern",
              pid,
              b,
            ).replace("width:100%", "width:auto")
          : "") +
        (gruppen[i]?.length > 1
          ? pop(
              "entfernen",
              "Entfernen",
              pid + "<p>Position mit allen zugeordneten Texten entfernen?</p>",
              b,
              "Mit Texten entfernen",
            )
          : form("entfernen", "Entfernen", pid, b).replace(
              "width:100%",
              "width:auto",
            )) +
        (i > 0 ? pfeil("hoch", "↑", "Nach oben verschieben") : "") +
        (i >= 0 && i < gruppen.length - 1
          ? pfeil("runter", "↓", "Nach unten verschieben")
          : "")
      );
    };
    let laufnummer = 0;
    const drucknummer = (x) => {
      laufnummer++;
      return e(b.quellid ? x.pos : x.pos || laufnummer);
    };
    const sonder = (x) => {
      const text = e([x.pos, x.text].filter(Boolean).join("  "));
      return {
        sonder:
          x.typ === "Überschrift"
            ? "<strong>" + text + "</strong>"
            : "<div>" +
              text +
              (x.druck === "nein"
                ? unterzeile("Nur intern · keine Ausgabe")
                : "") +
              "</div>",
        aktion: aktionen(x),
      };
    };
    const markierung = (x) => {
      if (
        (b.art === "Angebot" ||
          (b.art === "Auftrag" && !b.quellid && !b.serienstatus) ||
          lokal) &&
        require("./positionen").leistung(x)
      ) {
        const r = lokal && JSON.parse(b.regelplan).find((z) => z.id === x.id);
        return (
          "<br><small>" +
          e(
            r
              ? require("./positionen").taktText({
                  ...x,
                  takt: r.takt,
                  takteinheit: r.zeit,
                  buendel: r.buendel,
                  abtag: null,
                }) +
                  " · nächster Leistungsbeginn " +
                  de(r.start)
              : b.quellid && x.takt == null && !lokal
                ? "Turnus nicht belegt"
                : require("./positionen").taktText(x),
          ) +
          "</small>"
        );
      }
      if (x.turnusinfo && !(b.art === "Auftrag" && b.regelplan))
        return (
          "<br><strong>Turnusabrechnung · " + e(x.turnusinfo) + "</strong>"
        );
      if (!x.typ && x.optionwert !== "ja" && b.art === "Rechnung" && b.periode)
        return (
          "<br><strong>Turnusabrechnung · " +
          e(b.turnuszahl || 1) +
          (b.turnuszahl > 1 ? " Intervalle" : " Intervall") +
          "</strong>"
        );
      if (!x.typ && b.art === "Auftrag" && b.serienstatus && !b.regelplan)
        return (
          "<br><strong>Turnus · " +
          e(b.rhythmus + " " + b.einheit) +
          "</strong>"
        );
      const id = x.alt && JSON.parse(x.alt).position?.ID;
      if (!id || !b.regelplan) return "";
      return JSON.parse(b.regelplan)
        .filter((r) => r.position === id)
        .map(
          (r) =>
            "<br><strong>Turnus: " +
            e(
              r.monate === 3
                ? "quartalsweise"
                : r.monate === 12
                  ? "jährlich"
                  : "prüfen",
            ) +
            " · " +
            e(
              r.menge +
                " " +
                r.einheit +
                " · " +
                (r.start
                  ? b.serienstatus
                  : r.pruefen || "noch nicht aktiviert"),
            ) +
            "</strong>",
        )
        .join("");
    };
    if (kontrolle) {
      h += grid(
        "Pos.|Leistung|Menge|Einzelpreis|Rabatt/Zuschlag|USt|Gesamtpreis|NK-Anteil",
        kontrolle.lines.map((x) =>
          ["Text", "Überschrift"].includes(x.typ)
            ? sonder(x)
            : [
                drucknummer(x),
                e(x.text) +
                  markierung(x) +
                  (x.wert ? "" : "<br><small>Nicht summiert</small>") +
                  (edit &&
                  b.art === "Angebot" &&
                  b.status === "Offen" &&
                  require("./positionen").leistung(x) &&
                  !folge.some(
                    (z) =>
                      z.art === "Auftrag" &&
                      !["Storniert", "Verworfen"].includes(z.status),
                  )
                    ? pop(
                        "angebotstakt",
                        "Turnus festlegen",
                        hidden("pid", x.id) +
                          "<p>Nur für den Folgeauftrag. Das Original bleibt unverändert.</p>" +
                          taktForm(x),
                        b,
                        "Speichern",
                      )
                    : ""),
                e(x.menge + " " + x.einheit),
                eur(x.preis || 0),
                e(require("./hilfen").prozent(x.rabatt)) + " %",
                e(x.steuer || 0) + " %",
                x.wert ? eur(x.netto) : "–",
                x.nk === "ja" ? eur(x.nkb) : "Nein",
              ],
        ),
      );
      h += grid("Berechnung|Betrag", [
        ["Netto-Honorarsumme", eur(kontrolle.sum)],
        ...kontrolle.teile.map((x) => [
          e(x.nk ? "Nebenkosten" : x.name) +
            (x.satz == null
              ? ""
              : " " +
                e(String(x.satz).replace(".", ",")) +
                " % aus " +
                eur(x.basis)),
          eur(x.betrag),
        ]),
        ["Rechensumme netto", eur(kontrolle.gesamt)],
      ]);
      if (!kontrolle.differenz.eq(0))
        h +=
          '<p class="alert alert-warning">Differenz zum Originalnetto: ' +
          eur(kontrolle.differenz) +
          " · bitte prüfen</p>";
    } else
      h += grid(
        "Pos.|Leistung|Menge|Einzelpreis|Gesamtpreis|Rabatt/Zuschlag|USt|NK|",
        gruppen.map(([x, ...texte]) =>
          x.typ && !["Optional", "NK"].includes(x.typ)
            ? sonder(x)
            : [
                drucknummer(x),
                e(x.text) +
                  markierung(x) +
                  (x.nachtrag
                    ? unterzeile(
                        x.nachtrag === "angebot"
                          ? "Nachtrag aus Angebot"
                          : "Zusatzleistung",
                      )
                    : "") +
                  (x.langtext
                    ? unterzeile(
                        (b.art === "Angebot" ? "Druck: " : "Intern: ") +
                          x.langtext,
                      )
                    : "") +
                  (["NK", "Optional"].includes(x.typ)
                    ? unterzeile(
                        x.typ === "Optional"
                          ? "Bedarfsposition · nicht summiert"
                          : "Altposition · nicht summiert",
                      )
                    : "") +
                  (x.artikelversion
                    ? "<br><small>Artikel " +
                      e(x.artikelnummer) +
                      " · Version " +
                      e(x.artikelversion) +
                      "</small>"
                    : "") +
                  texte
                    .map(
                      (t) =>
                        '<div class="mt-2 ps-2 border-start" style="white-space:pre-wrap">' +
                        e(t.text) +
                        '<small class="d-block">' +
                        (t.druck === "nein"
                          ? "Nur intern · keine Ausgabe"
                          : "Wird mitgedruckt") +
                        "</small>" +
                        aktionen(t) +
                        "</div>",
                    )
                    .join(""),
                e(x.menge + " " + x.einheit),
                eur(
                  b.art === "Gutschrift"
                    ? new Decimal(x.preis).neg()
                    : x.preis || 0,
                ),
                eur(
                  x.typ
                    ? 0
                    : new Decimal(x.preis || 0)
                        .times(x.menge || 0)
                        .times(new Decimal(100).minus(x.rabatt || 0))
                        .div(100)
                        .times(
                          ["Gutschrift", "Storno"].includes(b.art) ? -1 : 1,
                        )
                        .toDP(2),
                ),
                e(require("./hilfen").prozent(x.rabatt)) + " %",
                e(x.steuer || 0) + " %",
                x.nk === "ja" ? "Ja" : "Nein",
                aktionen(x),
              ],
        ),
      );
    const t =
      ["Entwurf", "Verworfen"].includes(b.status) && lines.length
        ? calc(lines, 1, b.nksatz, b.nkinfo)
        : b.snapshot
          ? JSON.parse(b.snapshot).totals || b
          : b;
    if (!kontrolle && lines.length) {
      h += grid("Berechnung|Betrag", [
        ["Netto-Honorarsumme", eur(t.positionen ?? t.netto ?? 0)],
        [
          t.nkOffen
            ? "Nebenkosten · Satz festlegen"
            : e(require("./hilfen").nkText(t)),
          eur(t.nkinfo === "ja" ? 0 : t.nk || 0),
        ],
        ["Netto", eur(t.netto || 0)],
        ...(t.taxes || []).map((z) => [
          "USt " + e(+z.rate) + " %",
          eur(z.amount),
        ]),
        ["Gesamtbetrag", eur(t.brutto || 0)],
      ]);
      if (draft && !b.periode && lines.some((x) => x.nk === "ja"))
        h += pop(
          "nk",
          "Nebenkosten festlegen",
          input(
            "nksatz",
            "Nebenkosten in % auf markierte Leistungen nach Rabatt/Zuschlag · 0 für Verzicht",
            b.nksatz ?? "0",
          ),
          b,
        );
    }
    if (kontrolle && t.brutto)
      h += grid("Originalbeleg|Betrag", [
        ["Netto", eur(t.netto)],
        ["Steuer", eur(t.steuer)],
        ["Brutto", eur(t.brutto)],
      ]);
    const rechnungen = folge.filter((x) => x.art === "Rechnung");
    const laufend = rechnungen.find((x) => x.status === "Entwurf");
    let abrechnungsstand;
    if (
      b.art === "Auftrag" &&
      (!b.regelplan || lokal) &&
      rechnungen.some((x) => x.status === "Fest" && !x.quellid) &&
      !rechnungen.some((x) => x.quellid)
    ) {
      try {
        abrechnungsstand = await kette.rest(db, b);
      } catch (err) {
        if (!b.quellid) throw err;
        abrechnungsstand = [];
        h +=
          '<p class="alert alert-warning">Abrechnung gesperrt: ' +
          e(err.message) +
          "</p>";
      }
      const stand = kette.abweichung(abrechnungsstand);
      if (stand.length)
        h +=
          '<h4 id="od-mengen">Abgerechnete Mengen</h4>' +
          grid(
            "Position|Stand|Beauftragt|Abgerechnet|Offen|Offen netto",
            stand.map((x) => [
              e([x.pos, x.text].filter(Boolean).join(" · ")),
              '<span class="od-status' +
                (/^M/.test(x.stand) ? " od-entwurf" : "") +
                '">' +
                x.stand +
                "</span>",
              e(menge(x.menge, x.einheit)),
              e(menge(x.berechnet, x.einheit)),
              x.typ ? "–" : e(menge(x.saldo, x.einheit)),
              x.typ ? "–" : eur(x.saldo.times(einzel(x))),
            ]),
          ) +
          "<p><small>Minus = mehr abgerechnet als beauftragt." +
          (kette.abrechenbar(b)
            ? " Weitere Rechnungen sind bis zum Abschluss des Auftrags möglich."
            : "") +
          "</small></p>";
    }
    h += '<h4 id="od-aktionen">Aktionen</h4>';
    if (draft) {
      const sperre = await vorgaben.sperre(db, b);
      const hinweis = sperre
        ? '<p role="alert">' +
          e(sperre.text) +
          "</p>" +
          button(
            mitFirma("Rechnungen?b=" + sperre.id, b.mandant),
            "Ursprungsrechnung öffnen",
          ) +
          "<p>Der Entwurf bleibt gespeichert. Wenn keine Ersatzrechnung benötigt wird, „Entwurf verwerfen“ wählen.</p>"
        : "";
      if (lines.some((x) => !x.typ) && !t.nkOffen)
        h +=
          `<a class="btn btn-outline-primary" target="_blank" href="/orderdesk/vorschau?id=${b.id}&amp;m=${b.mandant}">${b.art === "Rechnung" && (await get("kunde", b.kunde)).format === "XRechnung" ? "XML-Entwurf herunterladen" : "Interne Druckvorschau"}</a>` +
          (sperre
            ? popup("Festschreiben", hinweis).replace(
                "<dialog ",
                q.sperre === "1" ? "<dialog open " : "<dialog ",
              )
            : pop(
                "fest",
                "Festschreiben",
                (b.art === "Rechnung"
                  ? "<p>Festschreibung: " +
                    e(de(today())) +
                    " · automatisch beim Bestätigen</p>" +
                    '<div class="od-paar">' +
                    kalender("datum", "Rechnungsdatum", b.datum, true) +
                    kalender("faellig", "Fällig am", b.faellig, true) +
                    "</div><p>Das Rechnungsdatum bestimmt den Nummernkreis und das Datum auf der Rechnung. Tatsächliches Ausstellungsdatum verwenden. Zahlungsziel prüfen.</p>"
                  : "") +
                  warntext +
                  (warnungen.length
                    ? '<label class="d-block"><input type="checkbox" name="mehrmenge" value="ja" required> Mehrmenge geprüft und zur Abrechnung bestätigt ' +
                      stern +
                      "</label>"
                    : "") +
                  "<p>Endgültige Nummer vergeben und Inhalt sperren?</p>",
                b,
                "Verbindlich festschreiben",
              ));
      h += pop(
        "verwerfen",
        "Entwurf verwerfen",
        "<p>Entwurf schließen?</p>",
        b,
        "Verwerfen",
      );
    }

    if (
      edit &&
      b.status === "Verworfen" &&
      !b.quellid &&
      !b.nummer &&
      !b.snapshot &&
      ["Angebot", "Auftrag", "Rechnung"].includes(b.art)
    )
      h += pop(
        "reaktivieren",
        "Entwurf reaktivieren",
        "<p>Den Entwurf mit seinen gespeicherten Positionen wieder zur Bearbeitung öffnen?</p>",
        b,
        "Reaktivieren",
      );
    if (b.art === "Auftrag") {
      const historisch = await rows(
        "SELECT b.id,b.nummer,b.datum,b.art,b.status,b.leistung,b.turnuszahl,b.rhythmus,b.einheit,b.periode,b.bis,string_agg(DISTINCT z.turnusinfo,'; ') info FROM orderdesk_beleg b LEFT JOIN orderdesk_beleg_position z ON z.beleg=b.id AND z.turnusinfo IS NOT NULL WHERE b.kunde=$2 AND b.art='Rechnung' AND (b.turnusauftrag=$1 OR (b.quelle=$1 AND b.periode IS NOT NULL)) AND b.status<>'Verworfen' GROUP BY b.id,b.nummer,b.datum,b.art,b.status,b.leistung,b.turnuszahl,b.rhythmus,b.einheit,b.periode,b.bis ORDER BY b.datum DESC,b.id DESC",
        b.id,
        b.kunde,
      );
      if (historisch.length)
        h +=
          "<details><summary>Turnusabrechnungen (" +
          historisch.length +
          ")</summary>" +
          grid(
            "Rechnung|Datum|Turnus und Leistungszeitraum|Status",
            historisch.map((r) => [
              link(path(r), r.nummer || "Entwurf"),
              e(de(r.datum)),
              e(
                r.info ||
                  (r.turnuszahl || 1) +
                    " × " +
                    (r.rhythmus || b.rhythmus) +
                    " " +
                    (r.einheit || b.einheit) +
                    " · " +
                    datum.ausgabe(r.periode, r.bis),
              ),
              kennung(r.status),
            ]),
          ) +
          "</details>";
    }
    if (b.art === "Auftrag" && laufend)
      h += button(
        mitFirma("Rechnungen?b=" + laufend.id, b.mandant),
        "Rechnungsentwurf öffnen",
      );
    if (b.regelplan && !lokal) {
      const plan = JSON.parse(b.regelplan);
      const positionsname = (x) =>
        lines.find(
          (z) => z.alt && JSON.parse(z.alt).position?.ID === x.position,
        )?.text || "Auftragsposition";
      h +=
        "<h4>Faktura · Wiederholungen je Position</h4>" +
        grid(
          (admin ? "Regel / Artikel" : "Leistung") +
            "|Leistung|Abrechnung|Menge je Rechnung × Preis|Letzte verknüpfte Rechnung|Faktura-Stand|Nächster Beginn",
          plan.map((x) => [
            e(admin ? x.id + " / " + x.artikel : positionsname(x)),
            turnusRegeln.monatsposten(x)
              ? "Monatlich · 1 " + e(x.einheit)
              : "Je Intervall",
            x.monate === 1 ? "Monatlich" : x.monate + " Monate",
            e(x.menge + " " + x.einheit) +
              " × " +
              eur(x.preis || 0) +
              (x.geprueftAb
                ? unterzeile(
                    "Geprüft · erster offener Beginn " + de(x.geprueftAb),
                  )
                : x.anschluss
                  ? unterzeile("Letzte Menge passt zum Leistungszeitraum")
                  : x.letzte && Number(x.letzte.menge) !== Number(x.menge)
                    ? unterzeile("Abweichende letzte Menge prüfen")
                    : ""),
            x.letzte
              ? e(
                  x.letzte.nummer +
                    " · " +
                    de(x.letzte.datum) +
                    " · Menge " +
                    x.letzte.menge,
                )
              : "Nicht eindeutig",
            e(de(x.gemeldet)),
            e(
              x.grund ||
                de(x.start) ||
                x.pruefen ||
                (x.anschluss
                  ? "Vorschlag ab " + de(x.anschluss)
                  : "Nicht aktiviert"),
            ),
          ]),
        );
      for (const x of plan) {
        const folge = x.historie || [],
          befunde = turnusRegeln.abgleichHistorie(x);
        h +=
          "<details><summary>" +
          e(positionsname(x)) +
          " · " +
          (x.historie
            ? folge.length + " Rechnungspositionen seit " + de(b.datum)
            : "Historie über Positionsabgleich ergänzen") +
          (x.bis ? " · erkannt bis " + de(x.bis) : "") +
          "</summary>" +
          (folge.length
            ? grid(
                "Rechnung|Datum|Leistungszeit laut Text|Menge|Einzelpreis|Abgleich",
                folge.map((z) => [
                  e(z.nummer) +
                    (z.zuordnung === "Fachschlüssel"
                      ? unterzeile("Ohne Belegkette · prüfen")
                      : ""),
                  e(de(z.datum)),
                  z.bis
                    ? e(de(z.von) + " bis " + de(z.bis))
                    : "Zeitraum prüfen",
                  e(z.menge + " " + (z.einheit || "")),
                  eur(z.preis || 0),
                  e(befunde.get(z)),
                ]),
              )
            : "Keine zugeordneten Rechnungspositionen. Andere Belegketten prüfen.") +
          "</details>";
      }
      if (
        edit &&
        !laufend &&
        !b.serienstatus &&
        ["Offen", "Erledigt", "Abrechnung prüfen"].includes(b.status) &&
        plan.some((x) => !x.grund)
      )
        h += pop(
          "serie",
          "Positionsplan prüfen",
          hidden("einheit", "Monate") +
            (await importstand(b.mandant)) +
            "<p>Nur laufende Leistungen wählen. Die angezeigte Importmenge gilt bereits für das gesamte bisherige Rechnungsintervall. Zeitraum und Menge je Rechnung in der Historie prüfen. Auch spätere und außerhalb der Belegkette erstellte Rechnungen berücksichtigen.</p>" +
            plan
              .filter((x) => !x.grund)
              .map(
                (x) =>
                  '<fieldset><legend><label><input type="checkbox" name="regel_' +
                  (admin ? Number(x.id) : "p" + plan.indexOf(x)) +
                  '" value="ja" onchange="this.closest(\'fieldset\').querySelector(\'input[type=date]\').required=this.checked"> ' +
                  e(
                    (admin ? x.artikel : positionsname(x)) +
                      " · alle " +
                      x.monate +
                      " Monate · " +
                      x.menge +
                      " " +
                      x.einheit +
                      " × " +
                      eur(x.preis),
                  ) +
                  "</label></legend>" +
                  (turnusRegeln.monatsposten(x)
                    ? wahl(
                        "intervall_" +
                          (admin ? Number(x.id) : "p" + plan.indexOf(x)),
                        "Abrechnung für 1 " + x.einheit + " je Monat",
                        [
                          [1, "Monatlich"],
                          [3, "Quartalsweise"],
                          [6, "Halbjährlich"],
                          [12, "Jährlich"],
                        ],
                        x.monate,
                      )
                    : "") +
                  "<p>" +
                  e(
                    x.bis
                      ? "Leistungszeit erkannt bis " + de(x.bis)
                      : "Letzte Leistungszeit nicht belegt",
                  ) +
                  " · " +
                  e(
                    x.pruefen ||
                      (x.anschluss
                        ? "Letzter Zeitraum plausibel"
                        : "Abrechnungsstand prüfen"),
                  ) +
                  "</p>" +
                  kalender(
                    "von_" + (admin ? Number(x.id) : "p" + plan.indexOf(x)),
                    "Erster offener Periodenbeginn (bei Auswahl Pflicht)",
                    x.anschluss || "",
                    false,
                  ) +
                  "</fieldset>",
              )
              .join("") +
            '<label><input type="checkbox" required name="geprueft" value="ja"> ' +
            stern +
            " Bisherige Rechnungen und Abweichungen geprüft. Der gewählte Beginn ist je Position der erste noch nicht abgerechnete Tag. Vertrag und Konditionen bestätigt.</label>",
          b,
          "Auswahl aktivieren",
        );
    }
    if (b.serienstatus)
      h +=
        "<p>Regelauftrag · " +
        kennung(b.serienstatus) +
        (lokal ? " · Rechnungsintervall: alle " : " · alle ") +
        b.rhythmus +
        " " +
        e(b.einheit) +
        " · ab " +
        e(de(lokal ? series.at(b) : b.starttag)) +
        (b.endtag ? " · letzter Termin " + e(de(b.endtag)) : "") +
        " · " +
        (b.regelids
          ? rechnungen.filter((x) => !x.quellid && x.status === "Fest").length
          : b.folge) +
        " abgerechnet</p>";
    if (edit && b.status === "Offen" && b.serienstatus && !laufend) {
      const t = series.period(b);
      h +=
        "<p>Nächster Leistungszeitraum: " +
        e(datum.ausgabe(t.von, t.bis)) +
        " · abrechenbar ab " +
        e(de(t.termin)) +
        "</p>";
      if (
        b.serienstatus === "Aktiv" &&
        t.ok &&
        (t.umstellung || t.termin <= today())
      )
        h += form(
          "vorschlag",
          t.umstellung
            ? "Übergangsentwurf vorbereiten"
            : "Fällige Rechnung erstellen",
          hidden("periode", t.von) +
            hidden("bis", t.bis) +
            (t.jahresabschluss ? jahresende : ""),
          b,
        );
      h +=
        button("Vorschlaege", "Rechnungsvorschläge") +
        form(
          b.serienstatus === "Aktiv" ? "pause" : "fortsetzen",
          b.serienstatus === "Aktiv" ? "Pausieren" : "Fortsetzen",
          "",
          b,
        ) +
        pop(
          "beenden",
          "Serie beenden",
          "Weitere Termine dauerhaft beenden?",
          b,
          "Beenden",
        );
    }
    if (b.abschlussdatum)
      h +=
        "<p>" +
        kennung(b.status) +
        e(" · " + de(b.abschlussdatum) + " · " + b.abschlussperson) +
        "</p>";
    if (b.vermerk) h += "<p>Interner Vermerk: " + e(b.vermerk) + "</p>";
    if (edit && !b.testlauf && !["Archiv", "Abgelehnt"].includes(b.status))
      h += pop(
        "vermerk",
        "Vermerk bearbeiten",
        input(
          "vermerk",
          "Interner Bearbeitungsvermerk · nicht auf dem Ausdruck",
          b.vermerk,
          "area",
          false,
        ),
        b,
      );
    if (b.revisionvon) {
      const o = await get("beleg", b.revisionvon);
      if (o) h += link(ziel(o), "Ursprungsbeleg " + o.nummer);
    }
    if (b.art === "Rechnung" && b.status !== "Entwurf") {
      const ersatz = await one(
        "SELECT * FROM orderdesk_beleg WHERE revisionvon=$1 AND status='Entwurf'",
        b.id,
      );
      if (ersatz) h += button(ziel(ersatz), "Zurück zum Ersatzentwurf");
    }
    if (
      edit &&
      !b.testlauf &&
      ["Angebot", "Auftrag", "Rechnung"].includes(b.art) &&
      !["Archiv", "Abgelehnt", "Ersetzt", "Entwurf", "Verworfen"].includes(
        b.status,
      )
    ) {
      h += pop(
        "revision",
        "Bearbeiten",
        "<p>Das Original bleibt erhalten. Die neue Fassung erhält beim Festschreiben eine neue Nummer. Für Rechnungen ist zuvor ein Storno erforderlich. Bereits fakturierte Leistungen nicht erneut übernehmen.</p>",
        b,
        "Überarbeitung öffnen",
      );
      const angebot = b.art === "Angebot" && b.status === "Offen";
      if (
        angebot ||
        (b.art === "Auftrag" &&
          [
            "Offen",
            "Erledigt",
            "Beendet",
            "Abgerechnet",
            "Abrechnung prüfen",
          ].includes(b.status))
      ) {
        h += pop(
          angebot ? "ablehnen" : "abschliessen",
          angebot ? "Angebot ablehnen" : "Auftrag abschließen",
          input("abschlussdatum", "Datum", today(), "date") +
            input(
              "abschlussperson",
              angebot ? "Abgelehnt durch" : "Abgeschlossen durch",
            ) +
            (b.serienstatus ? "<p>Dies beendet auch den Turnus.</p>" : ""),
          b,
          angebot ? "Als abgelehnt markieren" : "Abschließen",
        );
      }
    }
    if (edit && b.status === "Offen" && b.art === "Angebot") {
      const auftrag = folge.find(
        (x) =>
          x.art === "Auftrag" && !["Verworfen", "Storniert"].includes(x.status),
      );
      h += auftrag
        ? button(path(auftrag), "Auftrag öffnen")
        : pop(
            "beauftragen",
            "Auftrag aus Angebot erstellen",
            "<p>Die Angebotsmengen bleiben erhalten. Den Turnus können Sie je Leistung für den neuen Auftrag festlegen.</p>" +
              leistungen
                .map((x) => folgeblock(x, taktForm(x, "_" + x.id), true))
                .join(""),
            b,
            "Auftragsentwurf erstellen",
          );
    }
    if (
      edit &&
      !laufend &&
      (kette.abrechenbar(b) ||
        (b.quellid && ["Erledigt", "Abrechnung prüfen"].includes(b.status))) &&
      b.art === "Auftrag" &&
      (!b.serienstatus || lokal)
    ) {
      let offen;
      try {
        if (!b.regelplan || lokal)
          offen = abrechnungsstand ?? (await kette.rest(db, b));
      } catch (err) {
        if (!b.quellid) throw err;
        h +=
          '<p class="alert alert-warning">Abrechnung gesperrt: ' +
          e(err.message) +
          "</p>";
      }
      const pruefen = b.quellid
        ? '<label class="d-block mb-2"><input type="checkbox" name="geprueft" value="ja" required>' +
          stern +
          " Frühere Rechnungen geprüft. Die gewählte Leistung ist noch nicht abgerechnet.</label>"
        : "";
      if (
        !b.regelplan &&
        b.status !== "Abgerechnet" &&
        offen?.some((x) => !x.typ) &&
        !rechnungen.some((x) => x.status === "Fest")
      )
        h += pop(
          "serie",
          "Regelauftrag einrichten · je Position",
          hidden("positionsplan", "ja") +
            "<p>Nur wiederkehrende Leistungen einrichten. Ersten noch offenen Termin je Leistung angeben. 0 bleibt einmalig.</p>" +
            offen
              .filter((x) => !x.typ)
              .map(
                (x) =>
                  "<strong>" +
                  e([x.pos, x.text].filter(Boolean).join(" · ")) +
                  "</strong>" +
                  taktForm({ ...x, abtag: today() }, "_" + x.id),
              )
              .join("") +
            pruefen,
          b,
          "Aktivieren",
        );
      if (
        (!b.regelplan || lokal) &&
        offen?.some((z) => !z.typ || z.typ === "Optional") &&
        kette.abrechenbar(b) &&
        !rechnungen.some((x) => x.quellid)
      )
        h += pop(
          "abrechnen",
          lokal
            ? "Einmalige Leistungen und Bedarf abrechnen"
            : "Rechnung erstellen",
          pruefen +
            opt("bestellnr", "Externe Referenz / Bestellnummer", b.bestellnr) +
            zeitraum() +
            (b.status === "Abgerechnet"
              ? '<p class="alert alert-info">Der Auftrag ist vollständig abgerechnet. Weitere Mengen gelten als Mehrmenge und werden vor der Festschreibung bestätigt.</p>'
              : "") +
            "<p>Offene Mengen sind vorbelegt. Bedarf mit der tatsächlichen Menge abrechnen. 0 lässt die Position aus. Mehrmengen vor der Festschreibung bestätigen.</p>" +
            offen
              .filter((z) => !z.typ || z.typ === "Optional")
              .map((z) =>
                folgeblock(
                  z,
                  mengenfeld(
                    "menge_" + z.id,
                    z.typ === "Optional" ? "0" : z.frei.toString(),
                    z,
                  ),
                ),
              )
              .join(""),
          b,
          "Rechnungsentwurf erzeugen",
        );
      if (!b.quellid && !b.serienstatus && b.status === "Offen")
        h += pop(
          "auftrag_storno",
          "Auftrag stornieren",
          input("grund", "Begründung"),
          b,
          "Stornieren",
        );
    }
    h += verbunden(
      "Folgebelege",
      verwandt.filter((x) =>
        [x.quelle, x.revisionvon, x.turnusauftrag].includes(b.id),
      ),
    );
    const docs = await rows(
      "SELECT id,art,stufe,status,datum,frist,pfad,format FROM orderdesk_beleg_dokument WHERE beleg=$1 ORDER BY datum DESC NULLS LAST,id DESC",
      b.id,
    );
    const dateistatus = String(q.dateistatus || "");
    const zustaende = optionen(docs.map((x) => x.status));
    h +=
      '<h4 id="od-dokumente">Dokumente</h4>' +
      (zustaende.length > 1 || dateistatus
        ? '<form class="od-filter" method="get" action="#od-dokumente">' +
          hidden("m", b.mandant) +
          hidden("b", b.id) +
          filterfeld(
            "dateistatus",
            "Dokumentstatus",
            "Alle Status",
            zustaende,
            dateistatus,
          ) +
          '<noscript><button class="btn btn-secondary">Filtern</button></noscript></form>'
        : "") +
      grid(
        "Dokument|Datum|Status|Ablage",
        docs
          .filter((d) => !dateistatus || d.status === dateistatus)
          .map((d) => [
            d.status === "Ungültig"
              ? "Verworfen"
              : `<a target="_blank" href="/orderdesk/dokument?id=${d.id}&amp;m=${b.mandant}">${e(d.art === "Mahnung" ? stages[d.stufe - 1] : d.art)} · ${e(d.format || "PDF")}</a>`,
            e(de(d.datum)),
            kennung(d.status),
            e(d.pfad) ||
              (smb &&
              !b.testlauf &&
              finance &&
              ["Fest", "Versandt"].includes(d.status)
                ? form("ablage", "SMB-Ablage", "", d, "ablage")
                : ""),
          ]),
      );
    if (b.art === "Rechnung" && b.status !== "Entwurf")
      h += '<h4 id="od-zahlung">Zahlungen und Mahnen</h4>';
    const z = await rows(
      "SELECT * FROM orderdesk_zahlung WHERE beleg=$1 ORDER BY datum",
      b.id,
    );
    if (z.length)
      h += grid(
        "Zahlungseingang|Betrag brutto|Referenz|",
        z.map((x) => [
          e(de(x.datum)),
          eur(x.betrag),
          x.gutschrift
            ? link(path({ art: "Gutschrift", id: x.gutschrift }), x.referenz) +
              unterzeile("Verrechnung · kein Bankeingang")
            : e(
                !admin && /^IT-Hau:/i.test(x.referenz)
                  ? "Übernommene Zahlung"
                  : x.referenz,
              ),
          finance &&
          !x.gutschrift &&
          b.status === "Fest" &&
          +x.betrag > 0 &&
          !z.some((y) => y.referenz === "KORREKTUR:" + x.id)
            ? pop(
                "gegenbuchung",
                "Gegenbuchung",
                hidden("zid", x.id) + input("grund", "Grund der Korrektur"),
                b,
                "Zahlung ausgleichen",
              )
            : "",
        ]),
      );
    if (b.art === "Rechnung" && z.some((x) => x.gutschrift)) {
      const sum = (gs) =>
        z
          .filter((x) => Boolean(x.gutschrift) === gs)
          .reduce((n, x) => n.plus(x.betrag), new Decimal(0));
      h +=
        "<p>Zahlungen: " +
        eur(sum(false)) +
        " · Gutschriften: " +
        eur(sum(true)) +
        " · " +
        (+b.rest === 0 ? "Ausgeglichen" : "Offen: " + eur(b.rest)) +
        "</p>";
    }
    if (
      finance &&
      !b.testlauf &&
      b.art === "Rechnung" &&
      +b.rest > 0 &&
      (b.status === "Fest" ||
        (b.quellid && ["Teilbezahlt", "Offen"].includes(b.status)))
    ) {
      try {
        const basis = await require("./gutschrift").basis(db, b);
        const vorschau = `const f=this.closest('form'), o=this.querySelector('output'), rest=Number(this.dataset.rest);
          let brutto=0;
          for(const el of this.querySelectorAll('input')){
            const v=el.value.trim().replace(',','.');
            const cents=Math.round(Number(v)*100);
            if(!/^\\d+(?:\\.\\d{1,2})?$/.test(v)||cents>Number(el.dataset.max)){brutto=NaN;break}
            brutto+=cents+Math.floor((cents*Number(el.dataset.rate)+5000)/10000)
          }
          const fmt=c=>(c/100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' EUR';
          o.textContent=Number.isFinite(brutto)?'Gutschrift brutto: '+fmt(brutto)+' · danach offen: '+fmt(rest-brutto)+(brutto>rest?' · Betrag zu hoch':''):'Nettobeträge prüfen';
          f.querySelector('button[type=submit]').disabled=!(brutto>0&&brutto<=rest)`;
        h += pop(
          "gutschrift",
          "Gutschrift erstellen",
          "<p>Rechnung " +
            e(b.nummer) +
            " · offen brutto: <strong>" +
            eur(b.rest) +
            "</strong>. Positive Nettobeträge je Steuersatz eintragen. Die Gutschrift wird sofort festgeschrieben und als Zahlungseingang verrechnet, nicht als Bankzahlung.</p>" +
            '<div data-rest="' +
            new Decimal(b.rest).times(100).toFixed(0) +
            '" oninput="' +
            e(vorschau) +
            '">' +
            basis
              .map((g, i) =>
                input(
                  "netto_" + i,
                  "Netto in EUR · " +
                    e(g.rate) +
                    " % USt · max. Steuerbasis " +
                    eur(g.netto),
                  "0,00",
                ).replace(
                  "<input ",
                  '<input data-max="' +
                    g.netto.times(100).toFixed(0) +
                    '" data-rate="' +
                    new Decimal(g.rate).times(100).toFixed(0) +
                    '" ',
                ),
              )
              .join("") +
            '<output aria-live="polite" class="d-block mb-2 fw-bold">Gutschrift brutto: 0,00 EUR · danach offen: ' +
            eur(b.rest) +
            "</output></div>" +
            (datum.lesen(b.leistung) ? "" : zeitraum(b)) +
            input("grund", "Grund der Rechnungskorrektur", "", "area"),
          b,
          "Gutschrift festschreiben und verrechnen",
        );
      } catch (err) {
        h +=
          '<p class="alert alert-warning">Gutschrift nicht verfügbar: ' +
          e(err.message) +
          "</p>";
      }
    }
    if (b.quellid && b.art === "Rechnung") {
      h +=
        "<p>Insgesamt verrechnet: " +
        eur(new Decimal(b.brutto).minus(b.rest)) +
        " · Saldo: " +
        eur(b.rest) +
        "</p>";
      if (b.status === "Zahlung prüfen")
        h +=
          "<p>Zahlungskennzeichen und Buchungen prüfen. Keine automatische Mahnung.</p>";
      if (
        finance &&
        !b.mahnfreigabe &&
        ["Offen", "Teilbezahlt"].includes(b.status) &&
        +b.rest > 0
      )
        h += pop(
          "mahnstart",
          "Mahnwesen freigeben",
          kalender("faellig", "Ursprüngliche Fälligkeit", b.faellig, true) +
            input(
              "stufe",
              "Bisherige Mahnstufe (0 bis 4)",
              b.stufe || 0,
              "number",
            ) +
            kalender(
              "naechste",
              "Letzte Mahnfrist ab Stufe 1",
              b.naechste,
              false,
            ) +
            '<label><input type="checkbox" required name="geprueft" value="ja"> ' +
            stern +
            " Original, Empfänger, Zahlungen und letzte Mahnung geprüft</label>",
          b,
          "Freigeben",
        );
    }
    if (
      b.art === "Rechnung" &&
      (b.status === "Fest" ||
        (b.quellid && ["Offen", "Teilbezahlt"].includes(b.status)))
    ) {
      const step = due(b, p),
        pending = docs.find((x) => x.status === "Erstellt");
      h +=
        "<h4>Offen brutto: " +
        eur(b.rest) +
        " · fällig " +
        e(de(b.faellig)) +
        "</h4><p>" +
        e(
          [step, b.sperre, b.kundensperre, de(b.naechste)]
            .filter(Boolean)
            .join(" · "),
        ) +
        "</p>";
      if (finance) {
        if (+b.rest > 0)
          h += pop(
            "zahlung",
            "Zahlung erfassen",
            input("betrag", "Betrag", b.rest) +
              input(
                "datum",
                "Zahlungsdatum",
                require("./hilfen").today(),
                "date",
              ) +
              input("referenz", "Buchungsreferenz · z. B. Bankumsatz-ID") +
              "<small>Je Rechnung nur einmal verwendbar. Verhindert die doppelte Erfassung derselben Zahlung.</small>",
            b,
          );
        h += pop(
          "sperren",
          "Mahnsperre",
          opt("sperre", "Grund, leer zum Aufheben", b.sperre),
          b,
        );
        if (pending)
          h +=
            pop(
              "versandt",
              "Versand bestätigen",
              input("weg", "Tatsächlicher Versandweg und Nachweis") +
                "<p>Nur nach manuellem Versand bestätigen. Frist: " +
                e(de(pending.frist)) +
                "</p>",
              b,
              "Als versandt verbuchen",
            ) + form("verwerfen_mahnung", "Schreiben verwerfen", "", b);
        else if (stages.includes(step))
          h += form("mahnen", step + " erstellen", "", b);
        if (!b.quellid && new Decimal(b.rest).eq(b.brutto))
          h += pop(
            "storno",
            "Stornieren",
            input("grund", "Begründung"),
            b,
            "Gegenbeleg erstellen",
          );
      }
    }
    if (admin && b.alt)
      h += popup(
        "Importdaten",
        "<pre style='white-space:pre-wrap'>" +
          e(JSON.stringify(JSON.parse(b.alt), null, 2)) +
          "</pre>",
      );
    h += popup(
      "Verlauf",
      grid(
        "Zeit|Benutzer|Aktion|Details",
        (
          await rows(
            "SELECT a.*, (SELECT to_jsonb(u)->>'sign' FROM users u WHERE u.id=a.benutzer) AS sign FROM orderdesk_beleg_protokoll a WHERE beleg=$1 ORDER BY id DESC",
            b.id,
          )
        ).map((j) => [
          e(datum.protokoll(j.zeit)),
          e(j.sign || (j.benutzer ? "Benutzer #" + j.benutzer : "System")),
          e(j.aktion),
          e(
            !admin &&
              (/IT-Hau|FreeFaktura/i.test(j.details) ||
                (/Positionsplan aktiviert/.test(j.aktion) &&
                  String(j.details).startsWith("[")))
              ? "Übernahme"
              : de(j.details),
          ),
        ]),
      ),
    );
  }
  if (!admin) h = h.replace(/ARCHIV-IT-HAU/gi, "Archiv");
  return (h + "</div>").replace(
    /href="(\/(?:view\/orderdesk_|orderdesk\/)[^"]*)"/g,
    (all, url) =>
      /(?:[?&]|&amp;)m=/.test(url) ||
      (url.startsWith("/view/") && !/[?&][bk]=/.test(url))
        ? all
        : 'href="' +
          url +
          (url.includes("?") ? "&amp;" : "?") +
          "m=" +
          db.mandant +
          '"',
  );
};
