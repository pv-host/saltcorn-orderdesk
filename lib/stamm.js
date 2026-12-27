"use strict";
// Nur bisher ungeprüfte Importkonten ohne jede Geschäftsbeziehung deaktivieren.
const abgleich = `WITH inaktiv AS (
UPDATE orderdesk_debitor d SET aktiv='nein' WHERE d.aktiv IS NULL
AND EXISTS(SELECT 1 FROM orderdesk_debitor_firma k WHERE k.stamm=d.id AND k.alt IS NOT NULL)
AND NOT EXISTS(SELECT 1 FROM orderdesk_debitor_firma k JOIN orderdesk_beleg b ON b.kunde=k.id AND b.mandant=k.mandant WHERE k.stamm=d.id)
AND NOT EXISTS(SELECT 1 FROM orderdesk_debitor_firma k WHERE k.stamm=d.id AND k.alt IS NULL)
RETURNING d.id)
UPDATE orderdesk_debitor_firma SET aktiv='nein' WHERE stamm IN(SELECT id FROM inaktiv)`;
const basis =
  "stamm nummer name anschrift email rechnungsemail ustid kundenart aktiv vorname nachname anrede titel telefon mobil strasse plz ort land ziel re_name re_strasse re_plz re_ort re_land".split(
    " ",
  );
async function verteilen(db, stamm, firma) {
  await db.write(
    `INSERT INTO orderdesk_debitor_firma(mandant,${basis.join(",")})
  SELECT p.id,${basis.map((k) => "k." + k).join(",")} FROM orderdesk_firma p CROSS JOIN
  (SELECT DISTINCT ON(stamm) * FROM orderdesk_debitor_firma WHERE ($1::int IS NULL OR stamm=$1) AND kundenart IS DISTINCT FROM 'Archiv' ORDER BY stamm,(aktiv IS DISTINCT FROM 'nein') DESC,id) k
  WHERE ($2::int IS NULL OR p.id=$2) AND p.aktiv IS DISTINCT FROM 'nein' AND p.name IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM orderdesk_debitor_firma vorhanden WHERE vorhanden.mandant=p.id AND vorhanden.stamm=k.stamm) ON CONFLICT DO NOTHING`,
    stamm || null,
    firma || null,
  );
}
async function gemeinsam(db, r, f, neu) {
  await db.write(
    "UPDATE orderdesk_debitor SET format=coalesce($1,format),referenz=coalesce($2,referenz),aktiv=$3 WHERE id=$4",
    f.format === undefined
      ? null
      : f.format === "XRechnung"
        ? "XRechnung"
        : "Profil",
    f.referenz === undefined ? null : String(f.referenz).trim().slice(0, 200),
    r.aktiv,
    r.stamm,
  );
  if (neu) await verteilen(db, r.stamm);
  else {
    const keys = basis.filter((k) => !["nummer", "stamm", "ziel"].includes(k));
    await db.write(
      `UPDATE orderdesk_debitor_firma SET ${keys.map((k, i) => k + "=$" + (i + 2)).join(",")} WHERE stamm=$1 AND kundenart IS DISTINCT FROM 'Archiv'`,
      r.stamm,
      ...keys.map((k) => r[k]),
    );
  }
}
function rechnung(k) {
  if (k.rechnungsemail) k = { ...k, email: k.rechnungsemail };
  if (!k.re_strasse) return k;
  const {
    re_name: name,
    re_strasse: strasse,
    re_plz: plz,
    re_ort: ort,
    re_land: land,
  } = k;
  return {
    ...k,
    name,
    strasse,
    plz,
    ort,
    land,
    anschrift: [name, strasse, plz + " " + ort, land]
      .filter(Boolean)
      .join("\n"),
  };
}
module.exports = { abgleich, verteilen, gemeinsam, rechnung };
