"use strict";
const { check } = require("./hilfen");
const { tabelle } = require("./namen");
const { createHash, randomUUID } = require("node:crypto");
const daten = {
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
  kreis: "Nummernstände",
};
const tabellen = Object.keys(daten).map(tabelle);
const code = "ORDERDESK ALLE FIRMEN ZURÜCKSETZEN";
async function vorschau(db) {
  const counts = {},
    stand = [];
  for (const [key, label] of Object.entries({ ...daten, profil: "Firmen" })) {
    const r = await db.write(
      "SELECT count(*)::int AS n,md5(string_agg(id::text||':'||xmin::text||':'||ctid::text,',' ORDER BY id)) AS version FROM " +
        tabelle(key),
    );
    if (key !== "profil") counts[label] = r.n;
    stand.push([key, r.n, r.version]);
  }
  const { firmen } = await db.write(
    "SELECT json_agg(coalesce(kuerzel,name,id::text) ORDER BY id) AS firmen FROM orderdesk_firma",
  );
  const { smb } = await db.write(
    "SELECT count(DISTINCT pfad)::int AS smb FROM orderdesk_beleg_dokument WHERE coalesce(pfad,'')<>''",
  );
  const { vorgaben } = await db.write(
    "SELECT count(*)::int AS vorgaben FROM orderdesk_nummernkreis WHERE startwert IS NOT NULL",
  );
  return {
    counts,
    firmen,
    smb,
    vorgaben,
    hash: createHash("sha256").update(JSON.stringify(stand)).digest("hex"),
  };
}
async function change(db, user, f) {
  check(+user?.role_id === 1 && user.id, "Nur Administratoren");
  check(
    f.aktion === "testreset" && f.bestaetigung === code && f.sicherung === "ja",
    "Sicherung und Bestätigung für alle Firmen erforderlich",
  );
  await db.write(
    "LOCK TABLE orderdesk_firma," +
      tabellen.join(",") +
      " IN ACCESS EXCLUSIVE MODE NOWAIT",
  );
  const stand = await vorschau(db);
  check(stand.hash === f.stand, "Daten geändert. Vorschau erneut laden.");
  const dateien = [];
  if (stand.smb) {
    check(["ja", "nein"].includes(f.smb), "SMB-Auswahl erforderlich");
    let last = 0;
    while (true) {
      const d = await db.write(
        "SELECT id,pfad,pdf FROM orderdesk_beleg_dokument WHERE id>$1 AND coalesce(pfad,'')<>'' ORDER BY id LIMIT 1",
        last,
      );
      if (!d) break;
      last = d.id;
      dateien.push({
        pfad: d.pfad,
        hash: d.pdf
          ? createHash("sha256")
              .update(Buffer.from(d.pdf, "base64"))
              .digest("hex")
          : null,
      });
    }
  }
  const { vorgaben } = await db.write(
    "SELECT json_agg(json_build_object('mandant',mandant,'kennung',kennung,'startwert',startwert)) AS vorgaben FROM orderdesk_nummernkreis WHERE startwert IS NOT NULL",
  );
  await db.write(
    "TRUNCATE TABLE " + tabellen.join(",") + " RESTART IDENTITY RESTRICT",
  );
  for (const v of vorgaben || [])
    await db.write(
      "INSERT INTO orderdesk_nummernkreis(mandant,kennung,wert,startwert) VALUES($1,$2,$3,$3)",
      v.mandant,
      v.kennung,
      v.startwert,
    );
  await db.write(
    "UPDATE orderdesk_firma SET testlauf=NULL,resetstand=$1",
    randomUUID(),
  );
  return { reset: true, dateien, loeschen: f.smb === "ja" };
}
// Erst nach erfolgreichem COMMIT. Niemals Dateinamen allein als Löschkriterium nutzen.
async function ablage(result, api) {
  const rest = [],
    gesehen = new Set();
  for (const d of result.dateien) {
    if (gesehen.has(d.pfad)) continue;
    gesehen.add(d.pfad);
    try {
      if (
        result.loeschen &&
        d.hash &&
        api?.konfiguriert() &&
        typeof api.remove === "function"
      ) {
        const r = await api.remove(d.pfad, d.hash);
        if (r?.geloescht || r?.fehlt) continue;
      }
    } catch {}
    rest.push(d.pfad);
  }
  return rest;
}
module.exports = { vorschau, change, ablage, code, tabellen };
