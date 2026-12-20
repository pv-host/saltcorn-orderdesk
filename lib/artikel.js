"use strict";
// Auch Import, Altbestand und direkte Änderungen über native Saltcorn-Tabellen erfassen.
async function installieren(db) {
  await db.query(`
CREATE UNIQUE INDEX IF NOT EXISTS orderdesk_artikel_revision ON orderdesk_artikel_historie(artikel,version);
CREATE OR REPLACE FUNCTION orderdesk_artikel_stand() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.aktiv := coalesce(NEW.aktiv,'ja');
 NEW.nk := coalesce(NEW.nk,'nein');
 IF NEW.aktiv NOT IN ('ja','nein') THEN RAISE EXCEPTION 'Aktiv: ja oder nein'; END IF;
 IF TG_OP='INSERT' THEN NEW.version:=1;
 ELSE
 IF OLD.mandant IS DISTINCT FROM NEW.mandant THEN RAISE EXCEPTION 'Artikel gehört zu anderer Firma'; END IF;
 NEW.version:=coalesce(OLD.version,0)+1;
 IF OLD.version IS NOT NULL AND ROW(NEW.nummer,NEW.name,NEW.einheit,NEW.preis,NEW.steuer,NEW.nk,NEW.aktiv)
 IS NOT DISTINCT FROM ROW(OLD.nummer,OLD.name,OLD.einheit,OLD.preis,OLD.steuer,OLD.nk,OLD.aktiv)
 THEN NEW.version:=OLD.version; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION orderdesk_artikel_protokoll() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.version IS NOT DISTINCT FROM OLD.version THEN RETURN NEW; END IF;
 INSERT INTO orderdesk_artikel_historie(mandant,artikel,version,zeit,benutzer,nummer,name,einheit,preis,steuer,nk,aktiv)
 VALUES(NEW.mandant,NEW.id,NEW.version,to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 nullif(current_setting('orderdesk.benutzer',true),'')::int,NEW.nummer,NEW.name,NEW.einheit,NEW.preis,NEW.steuer,NEW.nk,NEW.aktiv);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orderdesk_artikel_stand ON orderdesk_artikel;
CREATE TRIGGER orderdesk_artikel_stand BEFORE INSERT OR UPDATE ON orderdesk_artikel FOR EACH ROW EXECUTE FUNCTION orderdesk_artikel_stand();
DROP TRIGGER IF EXISTS orderdesk_artikel_protokoll ON orderdesk_artikel;
CREATE TRIGGER orderdesk_artikel_protokoll AFTER INSERT OR UPDATE ON orderdesk_artikel FOR EACH ROW EXECUTE FUNCTION orderdesk_artikel_protokoll();
UPDATE orderdesk_artikel SET aktiv=coalesce(aktiv,'ja') WHERE version IS NULL;
`);
}
module.exports = { installieren };
