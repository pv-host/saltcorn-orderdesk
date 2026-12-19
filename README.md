# orderDesk | Installation und Betrieb

Ausgabe: **saltcorn-orderdesk-v0.9.0** · Testversion vom 19.12.2026 · Saltcorn mit PostgreSQL-Schema public, mehrere Rechnungsaussteller mit einheitlicher Debitorennummer, EUR.

Diese Version ist für eine Abnahme auf einer separaten Testinstanz gedacht. Sie verwaltet aktive neue Geschäftsvorgänge und kann bestehende FreeFaktura-Belege in ein gesperrtes Archiv übernehmen. Sie ersetzt noch keine fachliche Prüfung der Altzuordnung und der Rechnungsformulare.

## Installation neben InvoiceDesk

Für die erste Abnahme eine gesicherte Testkopie der InvoiceDesk-Instanz verwenden. Auf der Zielinstanz zuerst Datenbank, Dateien, Konfiguration und Pluginordner sichern. Fremde Tabellen mit dem Präfix orderdesk_, gleichnamige Ansichten orderdesk_ und ein bereits vorhandenes fremdes Menü „orderDesk“ vorab ausschließen. Kein neues Saltcorn-Schema anlegen und InvoiceDesk nicht neu installieren. Das Paket liegt als eigenständiges lokales Plugin neben InvoiceDesk und ist kein Pack.

In einer getrennten Umgebung wurde orderDesk neben InvoiceDesk 2.9.1 mit Saltcorn 1.6.4 geprüft. Die Theme-Zuordnung wird vom Plugin nicht geändert. Das vorhandene Standardlayout beibehalten, Tabler zunächst nur einer Testrolle in den Saltcorn-Layoutzuordnungen zuweisen. Kein zusätzliches invoicedesk-theme nötig. Die Buchhaltungsrollen und Mandanten in orderDesk werden separat eingerichtet. Bei der Erstinstallation nur einen Worker starten und die erfolgreiche Einrichtung prüfen, danach die übrigen Worker starten.

## Technische Namen

Das ZIP heißt `saltcorn-orderdesk-v0.9.0.zip`. Der npm-Name, der Pluginordner und die Saltcorn-Registrierung heißen `saltcorn-orderdesk`. Das Menü heißt weiterhin `orderDesk`. Deutsche Fachbegriffe im Singular und kleingeschriebene Namen mit Unterstrichen orientieren sich an InvoiceDesk. Das Präfix `orderdesk_` verhindert Überschneidungen mit dessen Tabellen (insbesondere firma, firmenrolle und beleg). Die vorhandenen Benutzer aus users werden verwendet. Keine Umbenennung fremder Plugins oder Tabellen.

| Tabelle bis 0.6.1 | Tabelle ab 0.7.0 |
|---|---|
| orderdesk_profil | orderdesk_firma |
| orderdesk_recht | orderdesk_berechtigung |
| orderdesk_kunde | orderdesk_debitor_firma |
| orderdesk_kontakt | orderdesk_ansprechpartner |
| orderdesk_position | orderdesk_beleg_position |
| orderdesk_journal | orderdesk_beleg_protokoll |
| orderdesk_dokument | orderdesk_beleg_dokument |
| orderdesk_kreis | orderdesk_nummernkreis |
| orderdesk_altzuordnung | orderdesk_import_zuordnung |

Unverändert: orderdesk_firmenrolle, orderdesk_debitor, orderdesk_artikel, orderdesk_beleg und orderdesk_zahlung. Die bestehenden Felder und Belegnummern bleiben erhalten.

| Arbeitsbereich | Aufruf |
|---|---|
| Debitoren | /view/orderdesk_debitor_liste |
| Angebote | /view/orderdesk_angebot_liste |
| Aufträge | /view/orderdesk_auftrag_liste |
| Rechnungsvorschläge | /view/orderdesk_rechnung_vorschlag_liste |
| Rechnungen | /view/orderdesk_rechnung_liste |
| Mahnwesen | /view/orderdesk_mahnwesen |
| Artikel und Leistungen | /view/orderdesk_artikel_liste |
| Einrichtung | /view/orderdesk_einrichtung |

Das Viewtemplate heißt `orderdesk_arbeitsbereich`. Die Aktion `orderdesk_einrichten`, der Konfigurationsschlüssel `orderdesk_version`, die Belegpräfixe OD und die Routen unter `/orderdesk/` bleiben bestehen.

## Wechsel von saltcorn-faktura 0.4.0 oder orderDesk 0.6.1 zu saltcorn-orderdesk

Für eine Neuinstallation diesen Abschnitt überspringen. Bei einer bestehenden lokalen Installation nicht zusätzlich installieren und das alte Plugin nicht deinstallieren. Der Umstieg ersetzt die Registrierung und benennt die bestehenden Tabellen, Schlüssel, Sequenzen, Indizes, Saltcorn-Verweise, Standardansichten und Menüpunkte in einer Transaktion um. Eigene Skripte, Berichte, Links, individuelle Ansichten und externe Ablagen separat prüfen. Keine Änderungen an historischen Belegnummern, PDF-Inhalten oder bereits gespeicherten Pfaden.

1. Erst mit einer Testkopie üben. Offene alte Rechnungsentwürfe mit Auftragsbezug abschließen oder verwerfen: Sie haben noch keine Zuordnung zu einzelnen Auftragspositionen. Aktive Testphase vorher abschließen. Dienste und Worker anhalten. Datenbank, Dateien und bisheriges Plugin zusammen sichern.
2. Paket in den endgültigen Ordner saltcorn-orderdesk entpacken. Im selben Container und Pfad wie der spätere Saltcorn-Dienst arbeiten. Im Ordner `npm ci` einschließlich der Entwicklungsabhängigkeiten ausführen. `ORDERDESK_PG_URL` geschützt auf die zu migrierende Datenbank setzen, nicht im Handbuch oder Shell-Verlauf hinterlegen.
3. `node umstieg.js` führt die Umstellung mit anschließendem Rollback aus. Tabellen-, Ansichten- und Belegzahl prüfen. Bei einem Fehler nicht fortfahren. Der Umstieg ist auf das lokale Vorgängerplugin mit den unveränderten Systembeschreibungen ausgelegt.
4. Nach erfolgreicher Sicherung und Prüfung `node umstieg.js --anwenden` ausführen. Danach `npm ci --omit=dev` und zunächst nur einen Saltcorn-Worker starten (`SALTCORN_NWORKERS=1`). Nicht erneut install-plugin aufrufen. Ersteinrichtung und Neuanmeldung abwarten.
5. Unter `/view/orderdesk_einrichtung` die Mandanten, Berechtigungen und Nummernkreise abgleichen. Alte Rechnungen und PDFs stichprobenartig prüfen. Die neue Route ist `/orderdesk/`, Tabellen beginnen mit `orderdesk_`, Ansichten mit `orderdesk_` und Umgebungsvariablen mit `ORDERDESK_`. Bei Fehlern alle zusammengehörigen Sicherungen wiederherstellen.

Die bisherigen technischen Namen kommen nur zur Erkennung des Altbestandes und im Umstiegswerkzeug vor. Die frühere Datenquelle FreeFaktura und die eigenständigen Plugins InvoiceDesk und invoicedesk-theme werden nicht umbenannt.

## Rechnungsvorlage

Je Firma in Saltcorn unter Dateien den Ordner Briefpapier anlegen und ein leeres, statisches PDF ohne Empfänger, Links, Formulare oder Anhänge hochladen. A4 hoch, unrotiert, maximal 5 MiB. Bei einer Seite wird nur das erste Blatt hinterlegt, bei zwei Seiten wird Blatt 2 auf den Folgeseiten verwendet. Keine Originalrechnung als Hintergrund hochladen.

Unter orderDesk → Einrichtung → Firmen die Firma wählen, Bearbeiten öffnen, „PDF-Vorlage“ und die Datei auswählen. Eine Kopie bleibt beim Mandanten. Bei Änderungen die Datei neu auswählen. „Briefpapier prüfen“ zeigt die Vorlage. Vor Festschreibung zusätzlich einen ein- und mehrseitigen Entwurf mit Anschrift, Kopf, Fuß und Bankdaten kontrollieren. Die Textpositionen sind fest. „Standard aus Profil“ benötigt keine Vorlage. Das mitgelieferte GEU-PDF ist nur für die passende Firma bestimmt. PDF-Briefpapier gilt für Angebote, Aufträge und Rechnungen. Mahnungen und Stornos verwenden das separate Standardformular.

1. Im Entwurf „Kopf bearbeiten“ öffnen. Projektnummer, Bearbeiter mit Durchwahl, Leistungszeitraum, Anrede, Einleitung, Empfänger, Datum, Zahlungsziel und Hinweis festlegen. Die Auswahl eines Kontakts mit Briefanrede übernimmt dessen Anredetext beim Speichern, nicht dessen Personennummer. Die Firma bleibt Debitor.
2. Bei Bedarf eine Druckposition wie 2.1.1 zusätzlich zur Reihenfolge angeben. Bei Artikeln und freien Positionen „Nebenkosten anwenden“ wählen. Der Artikelwert ist ein veränderbarer Vorschlag. Sobald mindestens eine Position markiert ist, den Prozentsatz unter „Nebenkosten festlegen“ bestätigen. 0 % bedeutet ausdrücklichen Verzicht. Bei Übernahme eines Angebots den Satz im Auftrag neu bestätigen. Rechnungen übernehmen den Auftragssatz.
3. Basis sind die rabattierten Nettowerte der markierten Positionen, getrennt nach USt-Satz. Beispiel: 7 % auf 11.500,00 € ergeben 805,00 € netto. 900,00 € unmarkierte Druckkosten bleiben außen vor. Insgesamt 13.205,00 € netto, bei 19 % USt 15.713,95 € brutto. Keine zusätzliche manuelle NK-Zeile anlegen.
4. In der PDF-Vorschau Anschrift, Referenzen, Preise, Steuergruppen, Endbetrag und Zahlungsdaten prüfen. Lange Listen erhalten Folgeseiten mit Spaltenüberschriften und Seitenzahlen. Bereits festgeschriebene Dokumente bleiben unverändert.

## Testphase und Zurücksetzen

Ein separater Teststart entfällt. Das Update löscht nichts. Nur in einem gesicherten Testbestand ausführen: Ein bestätigter Reset betrifft alle orderDesk-Firmen einschließlich inaktiver Firmen, auch unmarkierte echte Daten und das importierte Archiv.

1. Schreibzugriffe und Importe pausieren, Datenbank und externe Ablage sichern. Als Saltcorn-Administrator unter orderDesk → Einrichtung → Ende der Testphase Firmen und Mengen prüfen.
2. „Alle Bewegungsdaten zurücksetzen“ öffnen. Bei SMB-Dateien zwischen Behalten und Löschen wählen. Sicherung bestätigen, ORDERDESK ALLE FIRMEN ZURÜCKSETZEN eingeben und endgültig bestätigen. Nach Änderungen am Bestand die Vorschau neu laden. Bei Datenbankfehlern wird die gesamte Transaktion zurückgerollt.
3. Entfernt werden zentrale Debitoren, Firmenzuordnungen, Kontakte, Artikel einschließlich Historie, Leistungen, Angebote, Aufträge und Serien, Rechnungen, Stornos, Zahlungen, Positionen, Mahnungen, interne PDFs, Journal, Importzuordnungen und laufende Nummernstände. Alte Testmarkierungen entfallen.
4. Erhalten bleiben Firmenprofile, Briefpapier, Einstellungen, Benutzer, Berechtigungen, Rollen und Vertretungen. Ab 0.8.0 manuell angehobene Nummernstände gelten als Vorgaben nach dem Reset. Frühere Stände sind nicht von laufenden Zählern unterscheidbar und entfallen. Vor dem Echtbetrieb Nummernkreise prüfen und gegebenenfalls anheben.
5. Die optionale SMB-Bereinigung erfolgt erst nach der Datenbanktransaktion anhand von Pfad und PDF-Prüfsumme. Angezeigte Restpfade sofort sichern und separat prüfen. Sicherungen, Downloads und Daten anderer Plugins wie InvoiceDesk und Hibiscus werden nicht zurückgesetzt.

## Technische Neuinstallation

1. Sicherung erstellen und mit einer Testinstanz mit PostgreSQL beginnen. Getestet mit Saltcorn 1.6.4 und Node 20.20.2. Mehrere fachliche Mandanten in einem Saltcorn-System, keine SQLite- oder Saltcorn-Multischema-Installation. Nicht in eine bestehende Anwendung mit fremden orderdesk_-Tabellen installieren.
2. ZIP entpacken. Den Ordner saltcorn-orderdesk in ein dauerhaftes, vom Saltcorn-Prozess lesbares Verzeichnis legen. In Docker muss genau dieser Ordner auch nach Neustarts im Container vorhanden sein. Alle Befehle im Kontext des Saltcorn-Dienstes mit dessen Datenbankkonfiguration ausführen.
3. Abhängigkeiten installieren und das Plugin als lokales Modul einbinden. Den Beispielpfad entsprechend ersetzen:

```sh
cd /opt/plugins/saltcorn-orderdesk
npm ci --omit=dev
saltcorn install-plugin -d "$PWD"
```

4. Alternativ nach npm ci den Ordner in der Saltcorn-Modulverwaltung als lokales Plugin auswählen. Nur einen der beiden Installationswege verwenden. Dienst neu starten. Falls @saltcorn/data nicht aufgelöst wird, den Suchpfad NODE_PATH des Dienstes auf das node_modules-Verzeichnis mit der zur CLI gehörenden @saltcorn/data-Installation setzen. Keine zweite Saltcorn-Datenbibliothek in den Pluginordner installieren.
5. Als Administrator Menü „orderDesk“ prüfen. Direktzugang: /view/orderdesk_einrichtung. Es müssen 15 orderdesk_-Tabellen und acht orderdesk_-Ansichten vorhanden sein. Bei fehlenden Objekten die Admin-Aktion orderdesk_einrichten ausführen und das Serverprotokoll prüfen. Die Aktion ergänzt fehlende Objekte; sie ist kein Reset.
6. Wenn ein Erstimport vorgesehen ist, vor der manuellen Kundenanlage den Import auf einem getrennten leeren Ziel testen. Beispieldaten und spätere Importdaten nicht vermischen.

## Einrichtung und Rollen

In Einrichtung Name, Anschrift mit allen gewünschten Unternehmensangaben, Steuerangabe, Bankverbindung, eindeutiges Ablagekürzel und Tagesfristen hinterlegen. Nach dem ersten Profil über „Mandant anlegen“ weitere Firmen hinzufügen. Das Ablagekürzel bleibt anschließend fest. Nummernkreise gelten je Mandant. Im Menü „Nummernkreis anheben“ die zuletzt vergebene laufende Zahl eintragen, nicht die nächste. Beispiel: RE-2026 mit 371 führt zu OD-RE-2026-00372. AN steht für Angebot, AU steht für Auftrag, ST für Storno. Ohne Vorbelegung beginnt ein neues Jahr bei 00001. Die historischen Nummern werden nicht automatisch zur Ermittlung des Nummernkreises verwendet. Vor dem Echtbetrieb Nummerngleichheit und Übergang prüfen.

| Zugriff | Rechte |
|---|---|
| Keine Zuordnung / Kein Zugriff | Keine Fachdaten, auch wenn der Menüpunkt sichtbar ist |
| Lesen | Stammdaten, Belege, Archivdetails und PDFs einsehen |
| Stammdaten | Zusätzlich Debitoren, Ansprechpartner und Artikel pflegen |
| Erfassung | Zusätzlich Angebote, Aufträge und Rechnungen erfassen und festschreiben, keine Stammdatenpflege |
| Bearbeitung | Zusätzlich Kunden, Kontakte, Artikel und Belege bearbeiten, Aufträge und Rechnungen festschreiben, offene Aufträge stornieren |
| Buchhaltung | Zusätzlich Zahlung, Gegenbuchung, Rechnungsstorno, Mahnsperre, Mahnung und SMB |
| Saltcorn-Admin | Alle Funktionen sowie Profil, Nummernkreise und Benutzerrechte |

Unter Einrichtung → Personen werden Saltcorn-Benutzer mit Anzeigevorname, Anzeigename, Kürzel und E-Mail aufgeführt. Fehlen die Anzeigeangaben, dient die E-Mail als Kennung. Namen und Benutzerkonten in Saltcorn pflegen. Ansprechpartner einer Kundenfirma sind keine internen Benutzer.

- Firmen: Eigene aktive InvoiceDesk-Firmen mit neuem Kürzel können als Vorlage übernommen werden. Die Pseudo-Firma ZENTRAL bleibt außen vor. Die Übernahme ist eine einmalige Kopie, keine Synchronisierung. Bilanz/Ist ist eine Profilangabe, keine automatische Verbuchung.
- Firmenrollen: Person auswählen, Rolle für diese oder alle Firmen einschließlich künftiger vergeben. Mehrere Einträge ergänzen sich. Stammdaten und Erfassung zusammen entsprechen Bearbeitung. Kein Zugriff hat Vorrang. Bei alten, als Bestand gekennzeichneten Rechten verdrängt die Einzelzuordnung das globale Bestandsrecht. Beim Entfernen können andere Rechte wieder wirksam werden.
- Vertretung: Stellvertreter, vertretene Person, Firma oder alle Firmen, Rolle oder alle Rollen sowie Von und Bis wählen. Beide Tage zählen, Zeitzone Europe/Berlin. Es gelten nur tatsächlich bestehende direkte Rollen; keine Kettenvertretung, kein Adminzugang und keine Weiterleitung von InvoiceDesk-Aufgaben.
- Saltcorn-Administratoren behalten die Administration. Keine automatische Übernahme von InvoiceDesk-Berechtigungen. Tabellen bleiben nur für Administratoren zugänglich. Keine generischen Schreibrechte oder ungeschützten Zusatzansichten einrichten. Änderungen über die orderDesk-Dialoge vornehmen.

## Mandanten und zentrale Debitoren

- **Gleiches Konto:** orderdesk_debitor speichert die gemeinsame Kundennummer und die Debitorennummer nur einmal. Die übernommene Firmen-Kundennummer, nicht die Personen-Kundennummer, ist das gemeinsame Zuordnungsmerkmal. Vorher prüfen, dass identische Kundennummern tatsächlich dieselbe Firma bezeichnen. Keine Zusammenführung über den Namen.
- **Praxisbeispiel:** Unter A die Firma mit Kundennummer 901547 anlegen und das Feld Debitorennummer leer lassen. Ergebnis: 11547. Unter B dieselbe Kundennummer (Kimai / Facility) angeben. Die Zuordnung ist zentral. Doppelvergabe und widersprüchliche Nummern sind gesperrt.
- **Offene Nummer:** Bei ungeklärter Zuordnung kann der Kundenstamm ohne Debitorennummer bestehen. Sobald die zentrale Nummer erstmalig ergänzt wird, gilt sie für alle zugeordneten Mandanten. Rechnungen können ohne Nummer nicht festgeschrieben werden. Bereits ausgestellte PDFs werden nicht geändert.
- **Getrennte Daten:** orderdesk_debitor_firma enthält die mandantenspezifische Anschrift, Zahlungsziele und Mahnsperre. Kontakte, Artikel, Aufträge, Serien, Rechnungen, Dokumente, Zahlungen, Nummernkreise, Rechte und Journal bleiben getrennt. Die gemeinsame Nummer gewährt kein Leserecht auf Vorgänge anderer Mandanten.
- **Wechsel:** Oberhalb der Arbeitsbereiche den Mandanten wählen. Innerhalb der orderDesk-Navigation bleibt die Auswahl im Link. Bei Einstieg über einen Saltcorn-Menüpunkt ohne Mandantenparameter gilt der zuletzt gewählte Mandant der Sitzung, sonst der erste freigegebene. Vor jeder Buchung die Kopfzeile prüfen.

### Debitorenverwaltung ab 0.3.0

1. Unter „Debitoren“ nach alter Firmen- oder Personennummer, neuer Debitorennummer, Firma, Name, Funktion, Telefonnummer oder E-Mail suchen. Die drei Kennzahlen gelten für den gesamten gewählten Mandanten. Die Beschriftungen öffnen die gesamte Liste, die Nummernprüfung oder Firmen ohne Ansprechpartner.
2. Über „Debitor anlegen“ Firma, Kundennummer (Kimai / Facility), Rechnungsanschrift und Zahlungsziel erfassen. Nur genau sechsstellige Firmen-Nummern mit Präfix 90 werden auf 1 plus die letzten vier Ziffern abgebildet. 900001 wird zu 10001. Bei anderen Nummernkreisen manuell zuordnen oder offen lassen. Die Regel vor einem Echtimport bestätigen.
3. Auf die Firma klicken. In der Firmenakte stehen Rechnungsanschrift, Kontaktdaten, Zahlungsziel, Mahnsperre und Beleggeschichte. Über „Ansprechpartner hinzufügen“ beliebig viele Personen anlegen. Anrede (Herr/Frau), Titel und vollständige Briefanrede werden getrennt gepflegt. Position bezeichnet die berufliche Stellung, Funktion die Zuständigkeit, z. B. Rechnungseingang. Die IT-Hau-Personennummer dient nur der Recherche, nicht der Buchung.
4. Aufträge und Rechnungen aus der Firmenakte erstellen. Der Beleg gehört der Firma und benötigt keinen Ansprechpartner. Das Layout bestehender Dokumente bleibt unverändert.

## Regelaufträge und Rechnungsvorschläge

1. Gewünschten Auftrag wie bisher mit Preis und Positionen für **eine vollständige Periode** festschreiben. Unter Aufträge den offenen Auftrag aufrufen und „Regelauftrag einrichten“ wählen. Ohne diese Auswahl bleibt er einmalig.
2. Ersten Abrechnungstag, Intervall und Einheit angeben. Beispiele: 2 Wochen, 1 Monat, 3 Monate, 6 Monate oder 12 Monate. Optional letzten zulässigen Abrechnungsbeginn eintragen. Die Abrechnung erfolgt im Voraus; keine anteilige Kürzung am Enddatum. Ein Start am 31. verwendet im Februar den letzten möglichen Tag, im März wieder den 31.
3. „Rechnungsvorschläge“ zeigt je Auftrag die älteste offene Periode mit Debitor, Leistung und Betrag. Datum ist der aktuelle Tag in Europe/Berlin. Geplante, pausierte und bereits in Bearbeitung befindliche Termine stehen getrennt. Ohne Debitorennummer zuerst das Konto ergänzen.
4. „Entwurf erstellen“ übernimmt die Positionen, den Zeitraum und die aktuelle Rechnungsanschrift. Vorschau prüfen, dann festschreiben. Erst jetzt wird die nächste Periode freigegeben. Bei Rückstand nacheinander die weiteren Vorschläge bearbeiten. Es gibt keine automatische Festschreibung und keinen Versand.
5. Ein verworfener Entwurf stellt denselben Zeitraum erneut bereit. Ein Storno einer bereits ausgestellten Serienrechnung dreht die Serie nicht zurück. Eine erforderliche Ersatzrechnung separat mit Bezug erstellen. Pausieren verschiebt keine Daten; beim Fortsetzen werden offene Termine nachgeholt. Beenden ist endgültig. Bei geänderten Preisen oder Rhythmus die alte Serie beenden und einen neuen Auftrag mit eindeutigem Anschlussdatum erstellen.

## Eigener Demobestand

Der beigefügte Webtest zeigt dieselben Arbeitsbereiche mit einer Testrolle Buchhaltung, nicht die Saltcorn-Administration. In der Einrichtung lassen sich Firmenrollen und Vertretungen für zwei Beispielpersonen und der Reset des gesamten Demobestands testen; weitere Einstellungen sind dort nur zur Ansicht. Für eine eigene lokale Demo eine neue PostgreSQL-Datenbank mit Namen orderdesk_demo, eigener Saltcorn-Konfiguration, Plugin und Testbenutzer demo@example.invalid (normale Benutzerrolle) anlegen. Das neue Profil noch nicht befüllen. Keine produktiven Dienste verbinden. Mit npm ci auch die Testabhängigkeiten installieren, ORDERDESK_DEMO_URL auf diese lokale Datenbank setzen und node demo.js ausführen. Nur für eine leere Demo verwenden. Keine Echtdaten eintragen.

Der Generator erzeugt zwei Mandanten mit gemeinsamen Nummern, fünf bzw. drei Regelaufträgen, Teilzahlungen und Mahnsperren. Albquell Technik GmbH ist der gemeinsame Debitor 11547 (IT-Hau 901547). Zum Testen einen Vorschlag übernehmen, Vorschau öffnen, festschreiben und im zweiten Mandanten dieselbe Nummer suchen: Die neue Rechnung darf dort nicht erscheinen. Die früheren Serien aus TBL_AUTOMATED_SETTLEMENT werden bewusst nicht automatisch aktiviert.

## Artikelversionen ab 0.9.0

Beim Update Sicherung anlegen, Dienste anhalten, das Paket im bestehenden Pluginpfad ersetzen, npm ci ausführen und mit einem Worker neu starten. Die Einrichtung legt orderdesk_artikel_historie an. Vorhandene Artikel beginnen als aktiv mit Version 1. Dieser Ausgangsstand dokumentiert den Zeitpunkt der Übernahme, nicht die ursprüngliche Anlage. Altpositionen bleiben unverändert, ohne nachträgliche Zuordnung durch Preis- oder Textvergleich.

- Unter Artikel und Leistungen zeigt „Historie“ je Artikel frühere und neue Feldwerte, Zeitpunkt (Berlin) und Benutzer-ID bei Änderungen aus orderDesk. Technische Änderungen und Importe ohne Benutzer-ID erscheinen als System / Übernahme.
- Nummer, Bezeichnung, Einheit, Nettopreis, Steuer, Nebenkosten und Aktivstatus werden versioniert. Speichern ohne Änderung erzeugt keine neue Version. „Aktiv: Nein“ nimmt den Artikel aus der Auswahl, ohne Vorgänge zu verändern. Reaktivieren ist möglich.
- Neue Positionen verwenden den aktuellen aktiven Stand. Nach einer zwischenzeitlichen Änderung die Ansicht neu laden und den Artikel erneut auswählen. Abweichende Entwurfswerte bleiben positionsbezogen. Die Herkunft wird als Artikelnummer und Version angezeigt.
- Angebot, Auftrag, Teil- und Serienrechnungen behalten die übernommenen Werte auch bei späterer Preisänderung oder Deaktivierung. Die Historie wird beim bestätigten Gesamtreset mit gelöscht.

## Kunden, Artikel und Belege

1. Debitoren → Debitor anlegen: Kundennummer als Text einschließlich führender Nullen, Firma, Straße und Hausnummer, PLZ, Ort, Land, Zahlungsziel, optional E-Mail und USt-ID. Ein Ansprechpartner wird nicht benötigt. Kontakte mit Vorname, Nachname, Kontaktdaten, Position, Funktion und Anrede in der Kundenakte ergänzen. Die neue Kundennummer bleibt nach der Anlage fest.
2. Artikel und Leistungen: Nummer, Bezeichnung, Einheit, Nettoeinzelpreis und Steuersatz pflegen. Neue Belegpositionen können auch frei erfasst werden.
3. In der Firmenakte ein Angebot anlegen, festschreiben und daraus einen Auftrag erzeugen. Alternativ Auftrag oder Rechnung direkt anlegen. Der Leistungszeitraum und die Fälligkeit gehören nur zur Rechnung. Übersichten und Vorschläge zeigen Netto. Im Zahlungsverkehr und Mahnwesen zählt die offene Bruttoforderung.
4. Position erfassen oder aus Artikelstamm übernehmen. Preise netto, maximal sechs Nachkommastellen, Rabatt und USt in Prozent, keine Tausendertrennzeichen. Netto je Zeile auf Cent, dann USt je Steuersatz gerundet. Bei 0 % Hinweis eintragen. Keine automatische Übernahme spezieller alter Preisformeln.
5. PDF-Vorschau prüfen und festschreiben. Im offenen Auftrag „Teil- oder Gesamtrechnung“ wählen. Offene Mengen sind voreingestellt, 0 verschiebt eine Position. Den Leistungszeitraum ergänzen. Pro Auftrag ist nur ein Rechnungsentwurf gleichzeitig zulässig. Prüfung bei Abschluss: Mengen, Ursprung, Einheit, Preise, Rabatt und Steuer. Erst nach vollständiger Abrechnung schließt der Auftrag. Teilrechnungen werden je Rechnung gerundet; Rundungsdifferenzen bei Aufteilung prüfen. Keine kumulative Abschlags- oder Schlussrechnung. Regelaufträge werden vollständig pro Periode abgerechnet.
6. Eine unbeglichene Rechnung kann die Buchhaltung mit Begründung vollständig stornieren. Ein negativer Gegenbeleg entsteht, das Original bleibt erhalten, ein zugehöriger Auftrag wird wieder geöffnet. Tatsächliche Rückzahlungen sind außerhalb des Plugins zu klären. Kein Storno durch Löschen.

## Offene Posten und Mahnwesen

Zuerst Zahlungseingänge abgleichen. In der festgeschriebenen Rechnung jeweils Betrag, Datum und je Beleg eindeutige Referenz speichern. Teilzahlungen reduzieren den Rest. Mehr als der Restbetrag wird nicht angenommen. Bei fehlerhafter Erfassung die Gegenbuchung mit Begründung verwenden; sie setzt eine Mahnsperre bis zur Prüfung.

Die Voreinstellung 3,10,10,14,7 ist ein organisatorischer Vorschlag. Ein Tag ist ein Kalendertag, heute wird in Europe/Berlin bestimmt. Keine automatische rechtliche Verzugsprüfung.

| Schritt | Erstmalig vorgeschlagen | Neue Zahlungsfrist |
|---|---|---:|
| Zahlungserinnerung | Fälligkeit plus 3 Tage | 10 Tage |
| 1. Mahnung | Tag nach Ablauf der letzten Frist | 10 Tage |
| 2. Mahnung | Tag nach Ablauf der letzten Frist | 14 Tage |
| Letzte Mahnung | Tag nach Ablauf der letzten Frist | 7 Tage |
| Einzelfall prüfen | Nach letzter Frist | Keine weitere Eskalation |

1. Mahnwesen öffnen. Die Liste zeigt offene neue Rechnungen, Restbetrag, Stufe, Fristen und Sperren. Ein Vorschlag ist noch kein Versand.
2. Über die Rechnungsnummer den Beleg öffnen. Bei Reklamation oder Zahlungsvereinbarung einen Sperrgrund im Beleg oder für alle Rechnungen im Kundenstamm eintragen. Ein leeres Feld hebt die betreffende Sperre auf.
3. Schreiben erstellen und PDF auf Empfänger, Restbetrag, Bankdaten und Frist prüfen. Die Angaben basieren auf dem Originalstand der Rechnung. Bei geänderten Bank- oder Adressdaten nicht ungeprüft versenden. Falls bereits ein Schreiben erstellt ist, dieses prüfen oder verwerfen.
4. Erst nach tatsächlichem Versand am selben Tag „Versand bestätigen“ auswählen und Versandweg bzw. Nachweis eintragen. Erst jetzt steigt die Stufe. Es erfolgt kein E-Mail-Versand. Bei geändertem Rest, neuem Tag oder Sperre kein veraltetes Schreiben verwenden. Bei unklarem Versand zuerst Verlauf prüfen, nicht automatisch erneut senden.
5. Eine erfasste Zahlung macht ein noch nicht bestätigtes Schreiben ungültig. Vollständig bezahlte, gesperrte, stornierte und archivierte Rechnungen erhalten keinen neuen Vorschlag. Keine automatischen Gebühren, Verzugszinsen oder Inkassoaufträge.

## Zusammenspiel mit den vorhandenen Plugins

- InvoiceDesk 2.8.1: Quellcode für Einrichtung, Rollen, geschützte Dokumente, Verlauf und Ablage geprüft. orderDesk verwendet ein eigenes Datenmodell, eigenständige Benutzerrechte und kein Eingangsrechnungs-Freigabeverfahren. Keine Abhängigkeit von InvoiceDesk und keine Synchronisation seiner Firmen oder Benutzerrechte.
- SMB-Ablage 2.1.1: optional in derselben Instanz installieren und konfigurieren. Zunächst mit Testordner prüfen. Bei festgeschriebenen PDFs und bestätigten Mahnungen erscheint für die Buchhaltung „SMB-Ablage“. Die Plugin-API konfiguriert, relPath und put wird aufgerufen. Beispiel: DEMO/Ausgang/2026/12/OD-RE-2026-00001_Rechnung_0.pdf. Ein Fehler lässt die lokale PDF-Kopie bestehen. Die SMB-Freigabe selbst ist nicht getestet.
- Hibiscus 2.4.2: vormerken und umsatzAbgleich bedienen ausgehende Überweisungen. Kein Aufruf aus der orderDesk. Für spätere Zahlungsvorschläge ist eine separate lesende Umsatzschnittstelle mit eindeutiger Umsatz-ID und Bestätigung erforderlich. Bis dahin Eingänge manuell erfassen.

## FreeFaktura-Erstimport

Nur gegen eine konsistente MariaDB-Offline-Kopie mit Lesekonto ausführen. Separates Werkzeug import.js, nicht im Webmenü. Auf dem Importrechner mit npm ci einschließlich Entwicklungsabhängigkeiten arbeiten. Verbindungen über die lokal geschützten Umgebungsvariablen ORDERDESK_MARIA_URL und ORDERDESK_PG_URL setzen. Keine Kennwörter in die Zuordnungsdatei schreiben. Die Ausgabe enthält interne IDs und muss geschützt werden.

```sh
npm ci
umask 077
node import.js > zuordnung.json
# Zuordnung fachlich ergänzen. Erst Probelauf, dann auf freigegebener Testkopie:
node import.js zuordnung.json
node import.js zuordnung.json --uebernehmen
```

Ohne Übernahmeschalter wird die Transaktion zurückgerollt. Technische PostgreSQL-Sequenzen können trotzdem weiterlaufen. Ein zweiter Import in befüllte Fachtabellen wird blockiert. Kein laufender Abgleich und kein automatisches Zusammenführen. Große Testimporte benötigen entsprechend Arbeitsspeicher, da die Quelle in den Speicher eingelesen wird.

Beispiel der relevanten Schlüssel, alle IDs und Feldzuordnungen nur zur Illustration:

```json
{
  "mandant":1,
  "debitorAusKundennummer":false,
  "kunden": {"10":{"nummer":"901547","ziel":14},"20":{"nummer":"901548"}},
  "kontakte":{"11":{"kunde":10,"nummer":"P-001","anrede":"Frau","position":"Leitung","funktion":"Rechnungseingang"},"12":{"kunde":10,"nummer":"P-002"},"13":{"nurArchiv":true}},
  "ausnahmen":{"701":{"kunde":20,"nummer":"P-001","grund":"Firma zum damaligen Belegdatum bestätigt"}},
  "typen":{"1":{"ziel":"Auftrag"},"2":{"ziel":"Rechnung"},"3":{"ziel":"Altangebot"}},
  "nummernfeld":"MANUELL",
  "belegnummern":{"701":"RE-2018-0001"},
  "artikelnummernfeld":"MANUELL",
  "artikelnummern":{"31":"A-100"},
  "artikelsteuer":{"31":19}
}
```

- mandant ist die ID aus der Kopfzeile. Pro Lauf nur einen vorab getrennten Ausstellerbestand in den leeren Zielmandanten laden. Die Zieldatenbank darf andere Mandanten enthalten. Bei gemischten IT-Hau-Beständen die Daten zuvor fachlich trennen; das Werkzeug verteilt keine Rechnungen selbstständig.
- Für 90xxxx wird im Import immer die 1xxxx-Regel verwendet. Eine abweichende manuelle Nummer stoppt den Import. debitorAusKundennummer für andere Nummernkreise auf false lassen, außer wenn eine 1:1-Übernahme ausdrücklich gewollt ist. Nummern als JSON-Zeichenfolgen angeben.
- Die Schlüssel unter kunden sind die technischen Kontakt-IDs der bestätigten Kundenkonten. nummer ist die bisherige Kundennummer (Kimai / Facility) als Text. Ein Firmenname aus COMPANY oder der Zuordnung ist erforderlich. Weitere optionale Felder: name, anschrift, email und ziel. Eine Firma nur einmal definieren.
- Jede übrige Kontakt-ID muss unter kontakte ausdrücklich entschieden werden. kunde ist die technische ID der zugehörigen Firma. nummer ist die alte Personennummer, nicht das neue Konto. Optional anrede, titel, briefanrede, abteilung, position, funktion, email, telefon und mobil zuordnen. TITLE, SALUTATION und eindeutige Anredetexte aus GENDER werden vorbelegt. Automatisch werden nur eindeutig typisierte Einzelwerte aus CONTACT_PHONE übernommen. Bei mehreren Treffern oder unbekannten Typen die Zuordnung ergänzen; Rohwerte bleiben im Archivfeld alt erhalten. nurArchiv belässt den Kontakt außerhalb des operativen Imports; betroffene Belege benötigen dann eine bestätigte Ausnahme.
- kontakte_pruefen enthält Kontakt-ID, Master-ID und Kategorie-ID. beziehungen enthält Parent, Related und Typ-ID. Das sind Prüfhilfen, keine automatisch freigegebenen Zuordnungen. ausnahmen hat je Altbeleg-ID Vorrang, etwa bei Firmenwechsel. Fehlende Konten oder unklare Bezüge stoppen den Lauf.
- Für jede verwendete Belegart ziel festlegen. Historische Aufträge mit dem Ziel Auftrag erscheinen in der Auftragsliste, andere Arten unter Rechnungen. Alle sind gesperrt. Nummernfelder ID, USER_ID oder MATCHCODE nur verwenden, wenn an Originalen bestätigt. Bei MANUELL Nummern je ID liefern. Bei Bedarf Einzelüberschreibungen angeben. Historische Nummern müssen je Zielart eindeutig sein.
- Beträge, Positionen, Merkmale, Texte, Zuschläge, Zahlungen und Vorgänger werden als Archivdaten übernommen. Kommunikationsrohdaten und Positionsmerkmale stehen im jeweiligen alt-Feld. Fremde Dateien werden nicht kopiert. Die Originaldatenbank und das Originalarchiv bleiben erforderlich. Keine automatische Übernahme alter offener Posten in aktive Mahnläufe oder alter Aufträge zur Abrechnung.

## Abnahme vor einem Echtbetrieb

Zeilen, Zuordnungen, Beträge und Originaldokumente nach der Übernahme abgleichen. Offene Altforderungen bis zur abgestimmten Überleitung im Altsystem nachhalten. Nur ein führendes System je Rechnung.

Mit npm test laufen die Rechentests. Für die Integrationsprüfungen ORDERDESK_TEST_URL ausschließlich auf eine leere PostgreSQL-Testdatenbank mit installierten orderdesk_-Tabellen setzen. Die Tests laufen mit synthetischen Daten und Rollback. Zusätzlich in der eigenen Testumgebung Rechte, Beleglayout, Nummernwechsel, gleichzeitige Bedienung, Wiederherstellung und SMB testen.

Nicht enthalten sind kumulative Schlussrechnungen, E-Rechnungsformate wie XRechnung/ZUGFeRD, automatischer Versand, Bankabruf, unbeaufsichtigte Serienläufe und unveränderbare externe Langzeitarchivierung. Die eingebauten Sperren sind Anwendungsregeln, keine Zertifizierung. Vor Produktivfreigabe Pflichtangaben, Steuerfälle, Archivierung, Berechtigungen und benötigte Ausgabeformate fachlich abnehmen.
