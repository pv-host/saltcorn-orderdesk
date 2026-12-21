"use strict";
const { check } = require("./hilfen");
const ids = (x) =>
  String(x.firmen ?? x.mandant)
    .split(",")
    .map(Number);
async function auswahl(db, user, f, old) {
  const alt = old ? ids(old) : [];
  const neu =
    f.firmenwahl === "ja"
      ? Object.keys(f)
          .filter((k) => /^firma_[1-9]\d*$/.test(k) && f[k] === "ja")
          .map((k) => Number(k.slice(6)))
      : old
        ? alt
        : [db.mandant];
  check(
    neu.length && neu.every(Number.isSafeInteger),
    "Mindestens eine Firma auswählen",
  );
  const alle = await db.firmen(user);
  const darf = (m) =>
    alle.some(
      (x) =>
        x.id === m &&
        (Number(user.role_id) === 1 || require("./rechte").darf(x.rolle).stamm),
    );
  check(
    [...alt, ...neu].every(darf),
    "Stammdatenrecht für alle beteiligten Firmen erforderlich",
  );
  check(
    neu.every((m) => alle.some((x) => x.id === m && x.aktiv !== "nein")),
    "Inaktive Firma nicht auswählbar",
  );
  for (const m of alt)
    if (alle.some((x) => x.id === m && x.aktiv === "nein")) neu.push(m);
  return neu.sort((a, b) => a - b).join(",");
}
// Auch Import, Altbestand und direkte Änderungen über native Saltcorn-Tabellen erfassen.
async function installieren(db) {
  await db.query(`
ALTER TABLE orderdesk_beleg_position DROP CONSTRAINT IF EXISTS orderdesk_firmenbezug_position_artikel;
DROP TRIGGER IF EXISTS orderdesk_artikel_stand ON orderdesk_artikel;
DROP TRIGGER IF EXISTS orderdesk_artikel_protokoll ON orderdesk_artikel;
-- Nur beim ersten Umstieg: Ausgangsversionen mit identischer Quell-ID und Nutzdaten.
CREATE TEMP TABLE od_kopien ON COMMIT DROP AS
WITH vergleich AS (
SELECT a.*, (SELECT jsonb_agg(jsonb_build_array(h.version,h.nummer,h.name,h.einheit,h.preis,h.steuer,h.nk,h.aktiv) ORDER BY h.version) FROM orderdesk_artikel_historie h WHERE h.artikel=a.id) verlauf
FROM orderdesk_artikel a WHERE a.firmen IS NULL AND a.quellid IS NOT NULL AND a.alt IS NOT NULL AND a.version>=1
AND NOT EXISTS(SELECT 1 FROM orderdesk_artikel_historie h WHERE h.artikel=a.id AND h.benutzer IS NOT NULL))
SELECT min(id) ziel,array_agg(id) original,string_agg(mandant::text,',' ORDER BY mandant) firmen
FROM vergleich GROUP BY quellid,alt,nummer,dublettenid,name,einheit,preis,steuer,nk,aktiv,version,verlauf HAVING count(*)>1;
UPDATE orderdesk_artikel a SET firmen=k.firmen FROM od_kopien k WHERE a.id=k.ziel;
UPDATE orderdesk_beleg_position p SET artikel=k.ziel FROM od_kopien k WHERE p.artikel=ANY(k.original) AND p.artikel<>k.ziel;
DELETE FROM orderdesk_artikel_historie h USING od_kopien k WHERE h.artikel=ANY(k.original) AND h.artikel<>k.ziel;
DELETE FROM orderdesk_artikel a USING od_kopien k WHERE a.id=ANY(k.original) AND a.id<>k.ziel;
UPDATE orderdesk_artikel SET firmen=mandant::text WHERE firmen IS NULL;
UPDATE orderdesk_artikel_historie h SET firmen=a.firmen FROM orderdesk_artikel a WHERE h.artikel=a.id AND h.firmen IS NULL;
DROP TABLE pg_temp.od_kopien;
CREATE OR REPLACE FUNCTION orderdesk_artikelfreigabe() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.artikel IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND ROW(OLD.artikel,OLD.mandant,OLD.beleg,OLD.artikelversion) IS NOT DISTINCT FROM ROW(NEW.artikel,NEW.mandant,NEW.beleg,NEW.artikelversion) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM orderdesk_artikel a WHERE a.id=NEW.artikel AND (a.aktiv='ja' OR EXISTS(SELECT 1 FROM orderdesk_beleg b JOIN orderdesk_artikel_historie h ON h.artikel=a.id AND h.version=NEW.artikelversion WHERE b.id=NEW.beleg AND b.mandant=NEW.mandant AND h.aktiv='ja' AND (h.gueltigab IS NULL OR h.gueltigab<=b.datum) AND a.gueltigab>b.datum)) AND NEW.mandant=ANY(string_to_array(a.firmen,',')::int[]) FOR SHARE) THEN RETURN NEW; END IF;
 -- Ein Folgebeleg darf eine historische, inzwischen gesperrte Version weiterführen.
 IF EXISTS(SELECT 1 FROM orderdesk_beleg b JOIN orderdesk_beleg_position p ON p.beleg IN (b.quelle,b.revisionvon) AND p.mandant=b.mandant
 WHERE b.id=NEW.beleg AND b.mandant=NEW.mandant AND p.artikel=NEW.artikel AND p.artikelversion=NEW.artikelversion AND p.artikelnummer=NEW.artikelnummer) THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Artikel ist für diese Firma nicht freigegeben' USING ERRCODE='23503';
END $$;
DROP TRIGGER IF EXISTS orderdesk_artikelfreigabe ON orderdesk_beleg_position;
CREATE TRIGGER orderdesk_artikelfreigabe BEFORE INSERT OR UPDATE OF artikel,artikelversion,mandant,beleg ON orderdesk_beleg_position FOR EACH ROW EXECUTE FUNCTION orderdesk_artikelfreigabe();
CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_artikel_revision ON orderdesk_artikel_historie(artikel,version);
CREATE OR REPLACE FUNCTION orderdesk_artikel_stand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.aktiv := coalesce(NEW.aktiv,'ja');
 NEW.nk := coalesce(NEW.nk,'nein');
 NEW.firmen:=coalesce(NEW.firmen,NEW.mandant::text);
 IF NEW.firmen !~ '^[1-9][0-9]*(,[1-9][0-9]*)*$' OR (SELECT count(*) FROM orderdesk_firma WHERE id=ANY(string_to_array(NEW.firmen,',')::int[]))<>cardinality(string_to_array(NEW.firmen,',')) THEN RAISE EXCEPTION 'Firmenauswahl ungültig'; END IF;
 IF NEW.aktiv NOT IN ('ja','nein') THEN RAISE EXCEPTION 'Aktiv: ja oder nein'; END IF;
 IF TG_OP='INSERT' THEN NEW.version:=1;
 ELSE
 IF OLD.mandant IS DISTINCT FROM NEW.mandant THEN RAISE EXCEPTION 'Artikel gehört zu anderer Firma'; END IF;
 NEW.version:=coalesce(OLD.version,0)+1;
 IF OLD.version IS NOT NULL AND NEW.firmen=OLD.firmen AND ROW(NEW.nummer,NEW.name,NEW.einheit,NEW.preis,NEW.steuer,NEW.nk,NEW.aktiv,NEW.gueltigab,NEW.langtext)
 IS NOT DISTINCT FROM ROW(OLD.nummer,OLD.name,OLD.einheit,OLD.preis,OLD.steuer,OLD.nk,OLD.aktiv,OLD.gueltigab,OLD.langtext)
 THEN NEW.version:=OLD.version; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION orderdesk_artikel_protokoll() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.version IS NOT DISTINCT FROM OLD.version THEN RETURN NEW; END IF;
 INSERT INTO orderdesk_artikel_historie(mandant,artikel,version,zeit,benutzer,nummer,name,einheit,preis,steuer,nk,aktiv,firmen,gueltigab,langtext)
 VALUES(NEW.mandant,NEW.id,NEW.version,to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 nullif(current_setting('orderdesk.benutzer',true),'')::int,NEW.nummer,NEW.name,NEW.einheit,NEW.preis,NEW.steuer,NEW.nk,NEW.aktiv,NEW.firmen,NEW.gueltigab,NEW.langtext);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orderdesk_artikel_stand ON orderdesk_artikel;
CREATE TRIGGER orderdesk_artikel_stand BEFORE INSERT OR UPDATE ON orderdesk_artikel FOR EACH ROW EXECUTE FUNCTION orderdesk_artikel_stand();
DROP TRIGGER IF EXISTS orderdesk_artikel_protokoll ON orderdesk_artikel;
CREATE TRIGGER orderdesk_artikel_protokoll AFTER INSERT OR UPDATE ON orderdesk_artikel FOR EACH ROW EXECUTE FUNCTION orderdesk_artikel_protokoll();
UPDATE orderdesk_artikel SET aktiv=coalesce(aktiv,'ja') WHERE version IS NULL;
`);
}
async function stand(db, tag, id) {
  const rows = await db.rows(
    `SELECT DISTINCT ON (a.id) a.id,z.nummer,z.name,z.einheit,z.preis,z.steuer,z.nk,z.langtext,z.version,z.gueltigab,z.aktiv,z.firmen
 FROM orderdesk_artikel a JOIN orderdesk_artikel_historie z ON z.artikel=a.id
 WHERE (z.gueltigab IS NULL OR z.gueltigab<=$1) AND ($2::int IS NULL OR a.id=$2)
 ORDER BY a.id,z.gueltigab DESC NULLS LAST,z.version DESC`,
    tag,
    id || null,
  );
  return rows
    .filter((x) => x.aktiv === "ja")
    .sort((a, b) => a.nummer.localeCompare(b.nummer));
}
module.exports = { installieren, ids, auswahl, stand };
