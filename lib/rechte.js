"use strict";
const { check, date, today } = require("./hilfen");
const namen = [
  "Lesen",
  "Stammdaten",
  "Erfassung",
  "Bearbeitung",
  "Buchhaltung",
];
const darf = (role) => ({
  lesen: role === "Admin" || namen.includes(role),
  stamm: ["Admin", "Stammdaten", "Bearbeitung", "Buchhaltung"].includes(role),
  edit: ["Admin", "Erfassung", "Bearbeitung", "Buchhaltung"].includes(role),
  finance: ["Admin", "Buchhaltung"].includes(role),
});
async function personen(c) {
  return (
    await c.query(
      "SELECT u.id,u.email,u.disabled,to_jsonb(u)->>'anzeigevorname' AS vorname,to_jsonb(u)->>'anzeigename' AS name,to_jsonb(u)->>'sign' AS sign FROM users u ORDER BY 5,4,2",
    )
  ).rows;
}
async function vorlagen(c) {
  const names = [
    "id",
    "name",
    "kuerzel",
    "eigene_firma",
    "aktiv",
    "anschrift",
    "steuernummer",
    "ust_id",
    "besteuerung",
    "email_rechnung",
  ];
  const ok = await c.query(
    "select column_name from information_schema.columns where table_schema='public' and table_name='firma' and column_name=any($1)",
    [names],
  );
  if (ok.rowCount !== names.length) return [];
  return (
    await c.query(
      "SELECT name,kuerzel,anschrift,steuernummer AS steuer,ust_id AS ustid,email_rechnung AS email,besteuerung FROM firma WHERE eigene_firma AND aktiv IS DISTINCT FROM false AND upper(kuerzel)<>'ZENTRAL' AND NOT EXISTS (SELECT 1 FROM orderdesk_firma WHERE lower(orderdesk_firma.kuerzel)=lower(firma.kuerzel)) ORDER BY kuerzel",
    )
  ).rows;
}
async function zuordnungen(c, m) {
  return (
    await c.query(
      "SELECT id,benutzer,rolle,alle,von,bis,vertreten,mandant,false AS alt FROM orderdesk_firmenrolle WHERE mandant=$1 OR alle='ja' UNION ALL SELECT id,benutzer,rolle,CASE WHEN mandant IS NULL THEN 'ja' ELSE 'nein' END,NULL,NULL,NULL,mandant,true FROM orderdesk_berechtigung WHERE mandant=$1 OR mandant IS NULL ORDER BY benutzer,rolle",
      [m],
    )
  ).rows;
}
async function effektiv(c, id) {
  const tag = today();
  const rows = (
    await c.query(
      `WITH basis AS (
 SELECT p.id,r.benutzer,r.rolle FROM orderdesk_firma p JOIN orderdesk_berechtigung r ON (r.mandant=p.id OR (r.mandant IS NULL AND NOT EXISTS(SELECT 1 FROM orderdesk_berechtigung l WHERE l.mandant=p.id AND l.benutzer=r.benutzer)))
 UNION ALL
 SELECT p.id,r.benutzer,r.rolle FROM orderdesk_firma p JOIN orderdesk_firmenrolle r ON r.mandant=p.id OR r.alle='ja'
 WHERE r.vertreten IS NULL AND (r.von IS NULL OR r.von<=$2) AND (r.bis IS NULL OR r.bis>=$2)
 ), rechte AS (
 SELECT id,rolle FROM basis WHERE benutzer=$1
 UNION ALL
 SELECT b.id,b.rolle FROM orderdesk_firmenrolle a JOIN basis b ON a.vertreten=b.benutzer AND (a.alle='ja' OR a.mandant=b.id)
 JOIN users u ON u.id=a.vertreten AND u.disabled IS NOT TRUE
 WHERE a.benutzer=$1 AND a.von<=$2 AND a.bis>=$2 AND (a.rolle='Alle Rollen' OR a.rolle=b.rolle) AND b.rolle<>'Kein Zugriff'
 AND NOT EXISTS(SELECT 1 FROM basis x WHERE x.id=b.id AND x.benutzer=b.benutzer AND x.rolle='Kein Zugriff'))
 SELECT p.id,p.name,p.kuerzel,array_agg(DISTINCT r.rolle) rollen FROM orderdesk_firma p JOIN rechte r ON p.id=r.id JOIN users u ON u.id=$1 WHERE p.aktiv IS DISTINCT FROM 'nein' AND u.disabled IS NOT TRUE GROUP BY p.id ORDER BY p.id`,
      [id, tag],
    )
  ).rows;
  return rows.map(({ rollen, ...p }) => {
    const hat = (r) => rollen.includes(r);
    const rolle = hat("Kein Zugriff")
      ? "Kein Zugriff"
      : hat("Buchhaltung")
        ? "Buchhaltung"
        : hat("Bearbeitung") || (hat("Erfassung") && hat("Stammdaten"))
          ? "Bearbeitung"
          : namen.findLast(hat) || "";
    return { ...p, rolle };
  });
}
async function aendern(db, f, log) {
  if (f.aktion === "entziehen") {
    const x = (await db.zuordnungen()).find(
      (x) => x.id === +f.id && x.alt === (f.alt === "ja"),
    );
    check(x, "Zuordnung nicht gefunden");
    const alt = x.alt ? "orderdesk_berechtigung" : "orderdesk_firmenrolle";
    const deleted = await db.write(
      "DELETE FROM " +
        alt +
        " WHERE id=$1 AND benutzer=$2 AND rolle=$3 RETURNING id",
      x.id,
      x.benutzer,
      x.rolle,
    );
    check(deleted, "Zuordnung geändert");
    await log(null, "Rolle entzogen", JSON.stringify(x));
    return "Einstellungen";
  }
  const benutzer = Number(f.benutzer),
    vertreten = f.vertreten ? Number(f.vertreten) : null,
    alle = f.alle === "ja" ? "ja" : "nein";
  const users = await db.personen(),
    aktiv = (id) => users.some((x) => x.id === id && !x.disabled);
  check(
    aktiv(benutzer) &&
      (!f.vertreten || (aktiv(vertreten) && benutzer !== vertreten)),
    "Aktive, verschiedene Personen wählen",
  );
  check(
    [...namen, vertreten ? "Alle Rollen" : "Kein Zugriff"].includes(f.rolle),
    "Ungültige Rolle",
  );
  const von = f.von ? date(f.von) : null,
    bis = f.bis ? date(f.bis) : null;
  check(
    (!vertreten || (von && bis)) && (!von || !bis || von <= bis),
    "Vertretungszeitraum prüfen",
  );
  const x = { benutzer, vertreten, rolle: f.rolle, alle, von, bis };
  check(
    !(await db.zuordnungen()).some((z) =>
      Object.keys(x).every((k) => x[k] === z[k]),
    ),
    "Zuordnung besteht bereits",
  );
  await db.save("firmenrolle", x);
  await log(null, vertreten ? "Vertretung" : "Firmenrolle", JSON.stringify(x));
  return "Einstellungen";
}
module.exports = {
  beschreibung: {
    "Kein Zugriff": "Sperrt den Mandanten auch bei weiteren Rollen.",
    Lesen:
      "Freigegebene Stammdaten, Belege, Dokumente und Vorschläge ansehen und herunterladen.",
    Stammdaten:
      "Lesen sowie Debitoren, Kontakte und Artikel pflegen. Gemeinsame Debitorendaten gelten firmenübergreifend.",
    Erfassung:
      "Lesen sowie Angebote, Aufträge und Rechnungen erstellen, bearbeiten, festschreiben, ablehnen bzw. abschließen und Serien verwalten.",
    Bearbeitung: "Stammdaten und Erfassung zusammen.",
    Buchhaltung:
      "Bearbeitung sowie Zahlungen, Gutschriften, Gegenbuchungen, Rechnungstorno, Mahnwesen und SMB-Ablage.",
    Admin:
      "Alle Firmen und Funktionen einschließlich Einrichtung, Benutzerrechten, Vertretungen, Nummernkreisen, Import und Testreset.",
  },
  namen,
  darf,
  personen,
  vorlagen,
  zuordnungen,
  effektiv,
  aendern,
};
