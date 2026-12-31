# orderDesk | Installation und Betrieb

Ausgabe: **orderdesk-v1.0.0** · Version vom 31.12.2026 · Saltcorn mit PostgreSQL-Schema public, mehrere Rechnungsaussteller mit einheitlicher Debitorennummer, EUR.

## Belegansicht in Version 1.0.0

Unter der Überschrift stehen Beleganschrift, Betreff und Belegdaten in einem hellgrünen Feld. Die Anschrift stammt aus dem Beleg. Der verlinkte Debitor öffnet die aktuelle Akte.

- Gelb: Entwurf, offen, teilbezahlt oder zu prüfen.
- Blau: festgeschrieben, erstellt oder laufende Frist. „Fest“ bedeutet nicht automatisch bezahlt.
- Grün: beispielsweise beauftragt, abgerechnet, bezahlt oder versandt.
- Rot: beispielsweise storniert, gesperrt oder abgelehnt. Grau kennzeichnet weitere Zustände wie Archiv.
- Das blaue Kennzeichen „Import“ zeigt die Herkunft aus dem Altbestand, unabhängig vom Status. Bei neuen Belegen bleibt die Spalte leer.

## Einrichtung

Datenbank, Plugin und Saltcorn-Dateien sichern. Den bisherigen Pluginordner ersetzen, Saltcorn neu starten, /orderdesk/status als Administrator prüfen und bei Bedarf „Struktur und Ansichten ergänzen“ ausführen. Für die Schriftauswahl wird das optionale Firmenfeld schriften verwendet. Kein Reset, kein Neuimport und keine Änderung an Saltcorn oder am Proxy. Vor dem ersten neuen Beleg die Schriften je Firma prüfen.

### SMB einrichten oder ändern

orderDesk selbst braucht kein SMB. Nur für die externe Kopie wird saltcorn-smb-ablage (Projektstand 2.1.1) in derselben Saltcorn-Instanz benötigt. Es genügt nicht, das Modul in einer anderen InvoiceDesk-Instanz zu installieren. Die Zugangsdaten gehören ausschließlich in die Modulkonfiguration.

1. Einrichtung → SMB-Ablage zeigt „nicht geladen“, eine fehlende Schnittstelle, eine fehlende Konfiguration oder vorhandene Grundangaben. Das Vorhandensein der Angaben ist kein Verbindungstest.
2. „SMB-Konfiguration öffnen“ wählen, alternativ Einstellungen → Module → saltcorn-smb-ablage. Server, Port (üblicherweise 445), Domäne, Benutzer, Passwort, Freigabe, Basis- und Ablageverzeichnis einstellen. Signierung und Verschlüsselung möglichst auf required belassen. Ein leeres Passwortfeld lässt in Version 2.1.1 das bestehende Passwort unverändert.
3. In orderDesk → Einrichtung → SMB-Ablage das „Ablageverzeichnis orderDesk (alle Firmen)“ relativ zum Basisverzeichnis eingeben und „Verzeichnis speichern“ wählen. Beispiel: buero (Freigabe), organisation (vorhandene Basis), Belege (orderDesk) ergeben buero/organisation/Belege/IBV/Ausgang/2026/12. Mehrere Ebenen sind möglich. Sind beide Ablageverzeichnisse leer, beginnt die Firmenstruktur direkt unter der Basis.
   - Grundmodul leer: orderDesk ergänzt seinen Ordner selbst. Für getrennte Anwendungen ist das die flexibelste Variante.
   - Grundmodul belegt: Nach dem Update denselben Ordner in orderDesk bestätigen, auch die Schreibweise beachten. Der Ordner wird nur einmal verwendet. Bei Abweichung oder fehlender Bestätigung sperrt orderDesk die externe Ablage und den Test. Das Grundmodul wird nicht verändert.
   - Änderungen am Grundmodul vorher mit anderen Anwendungen abstimmen. Bestehende Dateien und Pfade werden nicht automatisch verschoben oder umgeschrieben. Bei einem Wechsel der zentralen Ablage alte relative Pfade prüfen, insbesondere vor einer SMB-Bereinigung.
4. Ziel ab Basisverzeichnis kontrollieren, dann „SMB-Schreib-/Lesetest“ wählen. Der Test schreibt, liest und entfernt eine temporäre Datei in _Verbindungstest unter dem gespeicherten Ziel. Die Berechtigungen der Firmenordner gesondert prüfen.
5. Buchhaltung oder Administration: Beleg → Dokumente → SMB-Ablage bei festgeschriebenen Ausgaben oder bestätigten Mahnungen. Die vorhandene Datei bleibt in orderDesk. Die Aktion ist manuell, kein Versand an die Kanzlei. Bei Fehlern die Ablage prüfen, nicht neu fakturieren.

### Schriften je Firma

Die drei eigenen Meta-Dateien liegen nicht im Plugin. Das separate Schriftpaket entpacken und die einzelnen TTF-Dateien in Saltcorn unter Dateien → orderdesk → fonts hochladen, nicht das ZIP. Auch /orderdesk/ direkt wird durchsucht. Schreib- und Leserechte für Schriftdateien dem Lizenzumfang entsprechend beschränken. TTF oder OTF, maximal 5 MiB je Datei. Keine Installation im Betriebssystem.

Unter Einrichtung → Firmen (Mandanten) → Öffnen → Bearbeiten → PDF-Schriften wählen: Grundschrift MetaOffc-Norm.ttf, Positionen MetaOffc-CondNormal.ttf, Belegtitel MetaScOffc-Norm.ttf. Für das frühere normalgewichtige Schriftbild bei Hervorhebung ebenfalls MetaOffc-Norm.ttf wählen. Hervorgehobene Positionen folgen bei Standardübernahme der gewählten Positionsschrift. Alternativ alle Felder auf Blankoschrift bzw. Standard übernehmen stellen. Bei normalen Blanko-PDFs wird Helvetica verwendet, bei ZUGFeRD die eingebettete Lato aus dem Plugin. Diese beiden technischen Ersatzschnitte bleiben mit ihrer Lizenz im Paket. XRechnung als reine XML benötigt keine Schrift.

Die Auswahl erfolgt je Firma und unabhängig vom Druckhintergrund. Nach dem Upload die Ansicht aktualisieren. Die Auswahl verweist auf den Dateinamen. Neue Dateien am besten mit neuem Namen ablegen, auswählen, speichern und die Vorschau mit Umlauten, Euro-Beträgen und mehreren Seiten prüfen. Fehlende ausgewählte Dateien nicht still ersetzen. Festgeschriebene Dateien bleiben unverändert.

### Finanzbuchhaltung

Die zentrale Übergabe von Eingangs- und Ausgangsrechnungen ist für `saltcorn-fibu` vorgesehen und wird separat entwickelt. orderDesk benötigt dieses Modul nicht.

## Update 0.31.0: Installation und Abgleich

Die Einrichtung ergänzt das optionale Ganzzahlfeld buendel an den Belegpositionen. Ohne Eintrag bleibt das bisherige Intervall bestehen. Die Umstellung ändert weder abgeschlossene Perioden noch aktive Importpläne, Originalrechnungen oder festgeschriebene PDFs. Neue Sammelintervalle gelten ab der Einrichtung des jeweiligen Positionsplans.

„Abgerechnete Mengen“ steht im Auftrag vor „Aktionen“. Bei zuordenbaren Einzelrechnungen zeigt die Tabelle den Stand pro Position, einschließlich Minder- und Mehrmengen. Ein abgeschlossener Auftrag erlaubt keine weitere Rechnung. Die Turnuslogik und die Freigabeprüfung für Altbelege bleiben bestehen.

Die Debitorenakte führt Belege und Dateilinks in einer gemeinsamen Tabelle. Im Einzelbeleg zeigen „Bezug“ und „Folgebelege“ die Verknüpfungen desselben Debitors beim selben Aussteller. Der angezeigte Mengensaldo darf negativ sein. Der Vorschlag für die nächste Abrechnung bleibt mindestens null. Die Anzeige ändert weder Zahlungen noch archivierte Dokumente.

Beim erstmaligen Wechsel von einer Version vor 0.30.0 setzt orderDesk alle IT-Hau-Artikel mit Quell-ID auf inaktiv. Das gilt auch für nachbearbeitete Importartikel. Der Artikelverlauf bleibt erhalten. Der Konfigurationswert orderdesk_it_artikel_inaktiv verhindert, dass spätere Freigaben beim Neustart verloren gehen. Ein neuer IT-Hau-Import legt Artikel direkt inaktiv an. Manuell angelegte Artikel und CSV-Artikel ohne Quell-ID bleiben unberührt.

Zur Kontrolle unter „Artikel und Leistungen“ den Filter „Inaktiv“ wählen. Einen importierten Beleg und seine Folgepositionen mit der Sicherung vergleichen. Die Übernahme verwendet die gespeicherten Positionen, nicht den heutigen Katalog. Weder bestehende Dokumentdateien noch das Briefpapier werden umgeschrieben.

Nur Administratoren können neue Artikel per CSV anlegen. Die Vorlage steht im Importdialog bereit. Zuerst mit einer kleinen Datei die Firmenfreigaben und Preise prüfen. Alle Zeilen einer Datei werden in derselben Transaktion verarbeitet. Bei einer bereits vorhandenen Nummer auch den inaktiven Bestand prüfen, statt einen zweiten Artikel anzulegen.

Beim Update von Versionen vor 0.29.0 ergänzt orderDesk die Rechnungs-E-Mail am Debitor und die Felder personkey, altnummer und vorzug bei Ansprechpartnern. Der automatische Abgleich umfasst alle Aussteller. Bei gleicher IT-Hau-ID und gleichem Stamm behalten Firmenkopien dieselbe Personennummer. Bei Konflikten hat der Debitor Vorrang, dann eine bereits zugeordnete Person, sonst die erste nach interner ID. Abweichende bisherige Nummern bleiben in altnummer erhalten. Die importierten Belege werden dadurch nicht umnummeriert.

Die Vergabe erfolgt innerhalb der Schreibtransaktion unter PostgreSQL-Sperre. Sie beginnt bei 900001 bzw. oberhalb der höchsten vorhandenen 90xxxx-Nummer einschließlich Importzuordnungen. Nach 909999 wird die Anlage gestoppt. Keine Nummern direkt in Tabellen eintragen. Nach dem Update einen Debitor, eine Person und einen weiteren Debitor in der Testumgebung anlegen und die Folge kontrollieren.

Bei Rabatt/Zuschlag in der Maske bedeutet -10 einen Abzug und +10 einen Aufschlag von jeweils zehn Prozent auf den Netto-Einzelpreis. Der interne Wert hat aus Gründen der Kompatibilität das umgekehrte Vorzeichen. Bestehende Positionen nicht umrechnen.

Die Debitorenakte zeigt den offenen Bruttobetrag je freigegebenem Aussteller nach denselben Kriterien wie die OP-Liste. Die Beleggeschichte lässt sich nach Mandant, Dokumententyp und Status eingrenzen. Das Suchfeld bleibt beim Laden fokussiert. Direkt dahinter steht die Statusauswahl. Bei einer Änderung wird das GET-Formular sofort mit dem vorhandenen Suchtext gesendet. Die Filter der Beleggeschichte führen nach jeder Auswahl zurück zu diesem Abschnitt. Suchtext und Status bleiben beim Blättern erhalten.

Bei einem Wechsel von Versionen vor 0.28.0 ergänzt die Einrichtung an den Positionen takt, takteinheit und abtag. Beim Update werden eindeutige Zuordnungen zwischen importiertem Angebot und Auftragsregel innerhalb derselben Firma und desselben Debitors als Zusatzangabe ergänzt. Kein Neuimport und kein Reset. Die Vorschlagsliste verwendet die jeweils nächste fällige Positionsgruppe. Bereits aktivierte Altserien laufen nach ihrer bisherigen Regel weiter. Der zusätzliche PDF-Regressionstest im Quellpaket benötigt pdftotext, nicht die Plugin-Installation.

Vor dem Wechsel auf 0.31.0 Datenbank und Plugin sichern. Den Pluginordner vollständig ersetzen, Saltcorn neu starten und /orderdesk/status prüfen. Ein Reset oder Neuimport ist nicht erforderlich.

- **Festschreibung:** Der Entwurf zeigt fehlende oder ungültige Kopfdaten einzeln an. Bei fehlendem Empfänger den Belegkopf korrigieren, nicht das Firmenprofil. Eine fehlende PDF-Vorlage hat eine eigene Meldung. Die neue Prüfung verlangt keine Änderung an Saltcorn selbst.
- **Import:** In Altbelegen bleiben Nummer, Datum, Anschrift, Positionen, Preise, Summen und Rohdaten erhalten. Auch fehlende Positionsnummern bleiben in der Importansicht leer. Der Kontrollausdruck ist kein Original-PDF. Jahreskennungen mit laufender Nummer wie 2008-17 werden als Projekt übernommen, ebenso EU26-012. 0157-21 ergibt die Facility [0157]. Bei bestehenden Importen wird die aus der Jahreszahl automatisch erzeugte Facility [2008] entfernt. Abweichende vorhandene Zuordnungen bleiben erhalten.
- **Debitoren:** Fehlende Zuordnungen zum gemeinsamen Stamm werden bei der Einrichtung, nach dem Import und bei neuen Ausstellern ergänzt. Das gesperrte Archiv-Sammelkonto wird nicht verteilt. Belege und Zahlungen bleiben beim ursprünglichen Aussteller.
- **Druck:** Beim Update den bisherigen Pluginordner ersetzen, nicht überkopieren. Die eingebauten Grafiken und der mitgelieferte Briefbogen entfallen. Bisheriges „Standard“ entspricht „Blanko“. Bei den alten Varianten „Post“ oder „GEU“ vor der nächsten PDF-Ausgabe unter Einrichtung → Firmen → Bearbeiten neu wählen. Bei bestehenden PDF-Zuordnungen muss die Datei in Dateien → orderdesk/ verfügbar sein. Einträge mit „Neu auswählen“ vor dem Druck prüfen. Keine Änderung an gespeicherten Belegdateien.

Für das reine Update genügen Schritte 1 und 2. Die Einrichtung ergänzt festtag, turnusauftrag und turnusinfo. Beim Update aus 0.23.0 werden bestehende Importbelege aus den lokalen Originaldaten je Firma gekennzeichnet. Frühere Festschreibungstage werden nicht geschätzt. Für fehlende Positionspläne oder eine Übernahme aus 0.22 zusätzlich Schritt 4 ausführen. Der Menüeintrag „Offene Posten“ wird auch bei bestehenden Installationen unmittelbar nach „Rechnungen“ eingeordnet. Weder Testreset noch Vollimport ausführen.

- **Firma:** Unter Einrichtung → Firmen das richtige Kürzel öffnen. Sitz, Registergericht, Registerart mit Nummer, vertretungsberechtigte Personen, Ansprechpartner und Telefon prüfen. Nur zur Firma gehörende Angaben eintragen, z. B. „Amtsgericht Stuttgart“ und „HRB 12345“. Das Plugin prüft nicht die rechtliche Vollständigkeit. Bei hinterlegtem Briefbogen auf doppelte Angaben achten. Die untersten 67 PDF-Punkte für die Fußzeile reservieren. Vorschau von Seite 1 und einer Folgeseite prüfen.
- **Bedarf und NK:** Bedarfspositionen haben 0,00 EUR Gesamtpreis. Im Rechnungsdialog Menge 0 belassen oder den tatsächlichen Aufwand erfassen. Einheitlicher NK-Satz auf markierte Leistungen nach Positionsrabatt, 0 % ohne Zuschlag.
- **Rechte:** Im Verlauf steht das aktuelle sign aus dem Saltcorn-Benutzerkonto, bei fehlendem Kürzel die Benutzernummer. Technische Importangaben sind der Administration vorbehalten. Die Rollen selbst bleiben unverändert. Erfassung darf festschreiben. Siehe separates PDF zur Rechtevergabe.
- **Abgleich:** Die importierten GC-Positionspläne berücksichtigen auch Rechnungen, deren direkter Vorgänger selbst eine Rechnung ist. Leistungsenden aus einem einzelnen Monatsbereich oder Berichtsjahr werden getrennt vom Rechnungsdatum dargestellt. Die Anzeige ist kein Vollständigkeitsnachweis. Nur den ersten fachlich geprüften offenen Beginn eintragen. Vor Auftrag und innerhalb bereits erkannter Zeiträume liegende Startdaten werden zurückgewiesen. Nicht eindeutig datierte Vorgänge können eine manuelle Prüfung außerhalb der Anwendung erfordern.


1. Datenbank und Plugin sichern. Zuerst in der Testinstanz das Installationspaket entpacken, den bisherigen Pluginordner ersetzen und Saltcorn neu starten. Keine Änderung am Saltcorn-Grundsystem, kein Zurücksetzen und kein vollständiger Neuimport erforderlich.
2. Als Administrator /orderdesk/status prüfen. Soll: 9 Ansichten, 15 Tabellen, 9 Menüeinträge. Bei Bedarf Struktur und Ansichten ergänzen. Die Einrichtung ergänzt die orderDesk-Felder, die Artikelhistorie, die Ansicht /view/orderdesk_offene_posten und den Periodenindex für getrennte Positionsgruppen.
3. Das Update liest gespeicherte Importköpfe: freie Felder für Facility und Projekt werden aus MATCHCODE ergänzt, fehlende Rechnungsfälligkeiten aus ORDER_DATE und NETDAYS. Die oben beschriebene Korrektur der Jahreskennung ist die einzige Ausnahme bei schon belegten Zuordnungsfeldern. Für ältere Archivimporte zuerst den Zahlungsstatus nach dem Abschnitt „Importkorrektur“ prüfen.
4. Für bestehende Aufträge die konsistente Offline-Kopie über /orderdesk/import mit Leserechten erneut einlesen. Für den vorliegenden Bestand GC (Mandant 2) oder alle drei Aussteller wählen. In der Vorschau **nur „Bereits importiert? Nur Wiederholungen ergänzen“** verwenden. Sicherung bestätigen, ERGÄNZEN eingeben und „Positionspläne ergänzen“ ausführen. Nicht den Vollimport starten. Bei einer Erstübernahme werden die Regeln bereits im normalen Probelauf und Import verarbeitet.
5. Die Ergänzung liest TBL_AUTOMATED_SETTLEMENT, TBL_ORDER, TBL_ORDER_ADDITION und TBL_ORDER_ITEM aus der eingelesenen Quelle. Ohne Wiederholungstabelle bleibt der bisherige Import möglich. Bei noch nicht aktivierten, unveränderten Regeln werden Historie und Anschlussprüfung aktualisiert. Identische Pläne, eingerichtete Serien und Aufträge mit neuen laufenden Folgebelegen werden übersprungen. Nur übereinstimmende Quell-ID, Belegnummer, Kontakt und Matchcode kommen infrage. Der Lauf aktiviert keine Serie, erstellt keine Rechnung und sendet keine Mahnung.
6. **Abnahme:** Eindeutige Fälle gemeinsam unter Rechnungsvorschläge freigeben. Die übrigen Aufträge unter Aufträge → Import: Intervalle prüfen öffnen. Unklare Mehrfachregeln sowie Kontakt- oder Matchcodeabweichungen sind gesperrt. Nur für bestätigte laufende Positionen den nächsten offenen Zeitraum freigeben. Bei gemischten Turnussen vor dem Festschreiben den vorgeschlagenen Zeitraum, die Menge, den Preis, den Leistungswortlaut, die Steuer und NK prüfen. Abweichende Vertragsbedingungen zuerst klären. Die Auswahl gilt für den gesamten Plan.
7. **Buchhaltung:** Offene Posten gegen Saldenliste abgleichen. Importrechnungen erst nach Einzelprüfung für Mahnungen freigeben. Käuferreferenz und Bestellnummer getrennt prüfen. Für elektronische Rechnungen vor dem Einsatz zusätzlich die Ausgabe mit dem vorgesehenen Empfängerverfahren validieren.

## Rechnungsdatum und Festschreibung

**Alle Rechnungen:** Das Rechnungsdatum lässt sich im Entwurf und im Dialog „Festschreiben“ unabhängig vom tatsächlichen Festschreibungstag wählen. Das gilt auch bei freier Erfassung, Auftrags- und Teilrechnungen sowie Turnus- und Ersatzrechnungen. Das Programm protokolliert den tatsächlichen Festschreibungszeitpunkt automatisch. Für bereits festgeschriebene Rechnungen gibt es keine nachträgliche Datumsänderung.

1. Rechnungsdatum im Kalender wählen. Beim Ändern wird die Fälligkeit um dieselbe Anzahl Tage verschoben. Abweichende Zahlungsvereinbarungen anschließend unter „Fällig am“ eintragen. Das Leistungsdatum bleibt davon unabhängig.
2. Vor dem Bestätigen Rechnungsjahr, Fälligkeit und Vorschau prüfen. Der Nummernkreis folgt dem Rechnungsdatum, ebenso die Datumsangabe in PDF und elektronischer Rechnung. Bei geänderten Daten für eine neue Vorschau zunächst den Kopf speichern. Keine Festschreibung mit zukünftigem Rechnungsdatum oder Fälligkeit vor dem Rechnungsdatum.
3. Für den Jahreswechsel steht bei passenden Einzel- und Sammelvorschlägen „Rechnungsdatum 31.12.2026 verwenden“ zur Wahl. Eine Festschreibung im Januar 2027 bleibt mit ihrem tatsächlichen Datum sichtbar. Der Leistungszeitraum bis Ende 2026 allein rechtfertigt kein früheres Ausstellungsdatum. Nach [§ 14 Abs. 4 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html) sind Ausstellungsdatum und Leistungszeitpunkt eigenständige Angaben.

## Turnusrechnungen wiederfinden

Unter **Rechnungen → Turnusabrechnungen** erscheinen neue und erkannte historische Rechnungen. In der Rechnung führen die markierten Positionen und der Verweis zum zugehörigen Auftrag. Im Auftrag „Turnusabrechnungen“ aufklappen: Belegnummer, Datum, Turnus, vorhandene Leistungszeiträume und Status werden mit einem direkten Verweis auf den jeweiligen Beleg angezeigt. Einmalige Nebenleistungen auf gemischten Rechnungen werden nicht als Turnusposition gekennzeichnet.

Die Zuordnung folgt der Belegkette innerhalb der Firma und prüft Debitor, Quellkontakt, Matchcode und Artikel. Ohne eindeutige hinterlegte Regel kann die Kennzeichnung „monatliche Leistung · historisch“ aus mindestens zwei getrennten Rechnungen mit passend ausgewiesenen Überwachungsmonaten folgen. Diese Kennzeichnung aktiviert keinen Vertrag. Importierte Originaldokumente bleiben unverändert.

## Überwachung zum Jahreswechsel 2026/2027

1. Unter **Rechnungsvorschläge** den Abschnitt „Überwachung bis 31.12.2026“ der jeweiligen Firma öffnen. Die Liste enthält nur eindeutige, noch nicht eingerichtete Einzelregeln mit passender letzter Rechnung. Die Auftragsposition zeigt den Turnus. Der Abgleich liest keine Kündigung aus dem Fehlen einer Rechnung ab.
2. Gegen den aktuellen Abrechnungsstand und die Vertragsliste abgleichen. Es ist nichts vorausgewählt. Nur geprüfte, laufende und tatsächlich noch offene Leistungen markieren. Erst danach die gemeinsame Bestätigung setzen und „Auswahl als Entwürfe vorbereiten“ wählen. Das aktiviert die ausgewählten Regeln und erstellt je Auftrag einen eigenen Entwurf. Kein Versand und keine automatische Festschreibung.
3. Beispiel: Letzte Rechnung für Januar bis Dezember 2024 mit zwölf Einheiten. Die Regel lautet drei Einheiten je Quartal. Für 01.01.2025 bis 31.12.2026 werden acht Quartale mit insgesamt 24 Einheiten berechnet. Bei 100,00 EUR und 5 % zu berechnenden NK sind das 2.520,00 EUR netto. Erst ab 01.01.2027 festschreiben. Rechnungsdatum, Fälligkeit, Anschrift und Leistungsdaten prüfen.
4. Erst nach dem Festschreiben beginnt die nächste Periode am 01.01.2027. Bei neu aktivierter quartalsweiser Überwachung wird das erste Quartal ab 01.04.2027 angeboten. Wird es ausgelassen, umfasst der Vorschlag ab 01.07.2027 Januar bis Juni. Bestehende Entwürfe bleiben unverändert. Zum Erweitern einen noch nicht gestellten Entwurf nach Prüfung verwerfen und den neuen Vorschlag öffnen. Individuelle Entwurfstexte vorher sichern.
5. Nicht vorgeschlagene Regeln unter **Aufträge → Import: Intervalle prüfen** getrennt klären. Bei mehreren Regeln alle gewünschten Leistungen vor der Aktivierung auswählen. Ein unbekannter Vertragsstatus, fehlende Rechnung oder abweichende Konditionen sind kein Beleg für eine offene Leistung. Bereits aktive Serien behalten ihre bisherige Fälligkeitslogik.

## Prüfregeln für die Einrichtung

- „Änderungen ab“ wirkt auf die Artikelversion bei Auswahl zum Belegdatum. Alte undatierte Stände dienen als Ausgangsstand. Die aktuelle Firmenfreigabe bleibt erforderlich. Bereits gespeicherte Belegpositionen werden nicht neu bewertet.
- Artikel-Langtexte bleiben intern erhalten und erscheinen nur auf Angeboten. Zusätzliche Erläuterungen sind als gebundene Textzeilen separat druckbar.
- Bei neuen Rechnungen gilt die gemeinsame abweichende Rechnungsanschrift, sonst die Stammanschrift. Lieferanten- bzw. Käuferreferenz und Bestellreferenz nicht mit der Buchungsreferenz einer Zahlung verwechseln.
- Einzelheiten zur Bedienung stehen im Benutzerhandbuch. Bei Widersprüchen zu historischen Versionshinweisen gilt dieser Abschnitt.

## Update 0.20.2: Dialoge, Debitoren, Angebotspositionen und PDF-Schriften

Plugin und Datenbank sichern. Pluginordner ersetzen, bei Bedarf eigene Schriften wieder einspielen und Saltcorn neu starten. Keine Änderung an der Grundinstallation, kein Reset und kein Neuimport erforderlich. Unter /orderdesk/status prüfen. Für den Fensterbrief im Firmenprofil Straße mit Hausnummer, PLZ und Ort in die einzelnen Felder eintragen.

Die Breite von Name und PLZ/Ort ist variabel. Die Debitorenbearbeitung gruppiert Nummern, Rechnungsanschrift, Kontakt und Abrechnung. Bei Problemen mit Belegen und Stammdaten zeigt ein Dialog konkrete Hilfen. Optionale Importpositionen bleiben beim Überarbeiten als nicht summierte Leistungen erhalten. Bestehende Angebotsentwürfe bei Bedarf über „Optionale Positionen übernehmen“ ergänzen. Diese Aktion kann auch bewusst entfernte Optionen wiederherstellen. Vorher Liste prüfen.

## Update 0.20.1: Kompakte Debitorenliste

 Kontakte und Belege werden für die zugänglichen Firmen zusammengeführt. Keine Datenmigration erforderlich.

## Update 0.20.0: Auftragsverwaltung

Vor dem Update Datenbank und Plugin sichern. Pluginordner ersetzen, Saltcorn neu starten und als Admin /orderdesk/status öffnen. Bei Bedarf „orderDesk-Struktur ergänzen“ ausführen. Prüfen: 9 Ansichten, 15 Tabellen, 9 Menüeinträge unter Auftragsverwaltung. Kein Reset, kein Neuimport, keine Änderung an der Grundinstallation. Das Benutzerhandbuch liegt separat bei.

Datumswahl und Anzeigen nutzen den Berliner Kalendertag. Intern bleiben Belegdaten im ISO-Format, Leistungsdaten im bestehenden Feld als TT.MM.JJJJ bzw. TT.MM.JJJJ bis TT.MM.JJJJ. Unstrukturierte alte Leistungsangaben in Entwürfen vor dem Festschreiben prüfen und als Datum erfassen. Gespeicherte Originale bleiben unverändert.

## Update 0.19.0: Ersatzrechnung, Nummernkreise und Dokumenttexte

Plugin und Datenbank sichern. Pluginordner ersetzen, Saltcorn neu starten und /orderdesk/status prüfen. Die Einrichtung ergänzt die Profilvorgaben sowie die Felder unter und druck an Belegpositionen. Die vorhandenen Nummernstände bleiben erhalten. Kein Reset, kein Neuimport.

### Wenn Festschreiben gesperrt ist

1. „Bearbeiten“ an einer bereits gestellten Rechnung erzeugt einen Ersatzentwurf. Das Original bleibt gültig. „Festschreiben“ nennt im Popup das Original und öffnet es über „Ursprungsrechnung öffnen“. Eine neue, unabhängige Rechnung stattdessen aus dem Auftrag oder der Debitorenakte erstellen.
2. Nur bei tatsächlich beabsichtigtem Ersatz und noch unbeglichener orderDesk-Rechnung: Buchhaltung oder Admin öffnet das Original, wählt „Stornieren“, begründet den Vorgang und bestätigt „Gegenbeleg erstellen“. Anschließend „Zurück zum Ersatzentwurf“ wählen, Vorschau prüfen und festschreiben.
3. Bei Zahlungen oder Gutschriften zuerst die Buchhaltung prüfen lassen. Nur falsch zugeordnete Zahlungen gegenbuchen. Für eine Preisminderung eine zugeordnete Gutschrift prüfen. Bei Importrechnungen ist die Stornierung im Ursprungssystem zu klären; ein externes Storno schaltet den Ersatzentwurf hier nicht frei. Nicht benötigte Entwürfe verwerfen.

### Vorgaben je Firma

Unter „Einrichtung“ bei der gewünschten Firma „Öffnen“ wählen. Unter „Nummernkreise und feste Texte“ Belegjahr anzeigen. Für Angebot, Auftrag, Rechnung, Gutschrift und Storno jeweils die nächste laufende Zahl, Mindeststellen und ein optionales Präfix einstellen. Beispiel: IBV-{JJ}- und 6 Stellen mit nächster Zahl 123 ergeben 2026 die Nummer IBV-26-000123. Leeres Präfix und 310123 ergeben 310123. Präfix und Stellen gelten für die jeweilige Art über alle Jahre, der Zähler je Jahr. Kein Rückwärtssetzen und keine Mehrfachvergabe innerhalb derselben Firma und Belegart. Mahnungen beziehen sich weiterhin auf die Rechnungsnummer.

„Texte“ öffnet für jede Belegart einschließlich Mahnung zwei optionale Felder: vor den Positionen bzw. dem Mahntext und nach den Beträgen. Diese Angaben ergänzen die individuelle Einleitung und den Hinweis. Eine Änderung gilt für künftige Ausgaben und offene Entwürfe. Bereits gespeicherte Dokumentdateien bleiben unverändert.

### Positionen und Druckfreigabe

Im Entwurf verschieben ↑ und ↓ eine Überschrift oder eine Leistung mit ihren Texten um eine Stelle. Manuell vorgegebene Drucknummern bleiben erhalten. Direkt bei der Leistung „Text …“ wählen. Neue Texte sind im Dialog auf „Nein, nur intern“ voreingestellt. „Ja, mitdrucken“ gibt sie unter der Leistung aus. „Nur intern“ und „Mitdrucken“ wechseln die Ausgabe später. Für unabhängige Absätze „Freitext“ wählen. Beim Entfernen der Leistung werden ihre Texte mit entfernt. Bei Teilabrechnung gehen die gebundenen Texte nur mit tatsächlich gewählten Leistungen weiter. Die Druckwahl bleibt erhalten. Interne Texte werden nicht in PDF oder Rechnungs-XML ausgegeben. Bisherige Texte bleiben sichtbar, auch wenn keine eindeutige vorangehende Leistung vorhanden ist.

## Update 0.18.0: Überschriften, Texte und Gutschriften

Vor dem Update Datenbank und Plugin sichern. Plugin austauschen, Saltcorn neu starten und /orderdesk/status prüfen. Es kommen zwei Felder hinzu: typ in den Positionen und gutschrift in den Zahlungen. Keine Neuinstallation der Grundinstanz, kein Reset und kein Neuimport. Bereits festgeschriebene Dateien bleiben unverändert.

### Positionsarten

- Überschriften und Texte benötigen weder Menge noch Preis. Die laufende Nummer zählt nur Leistungen. Bedienung siehe Update 0.19.0.
- Historische IT-Hau-Daten: ITEM_TYPE 4 wird als Überschrift, 2 als Text und 1 als nicht summierte Option behandelt. Vorhandene Platzhalter wie 1 psch. oder alte Preise der Typen 2 und 4 werden nicht gedruckt. Die Rohdaten bleiben erhalten. Beim Kontrollausdruck eine Stichprobe mit dem Original abgleichen.
- Überschriften und Texte gehen ohne Rechenwerte in Folgebelege ein. In der E-Rechnung sind druckbare Zusatztexte als Hinweise an der Leistung enthalten.

### Rechnung korrigieren

1. Als Buchhaltung oder Admin die offene, bereits gestellte Rechnung öffnen und „Gutschrift erstellen“ wählen. Bei importierten offenen oder teilbezahlten Rechnungen müssen Empfänger und Steueraufteilung nachvollziehbar sein. Fehlenden Leistungszeitraum ergänzen.
2. Positive Nettobeträge je Steuersatz eingeben, unbenutzte Felder auf 0,00 lassen und den Grund nennen. Vorschau von Bruttobetrag und Restsaldo vor dem verbindlichen Festschreiben prüfen. Beispiel: Rechnung 238,00 EUR, Bankzahlung 59,50 EUR, Gutschrift 50,00 EUR netto bei 19 % = 59,50 EUR brutto. Offen bleiben 119,00 EUR.
3. „Gutschrift festschreiben und verrechnen“ erstellt einen eigenen negativen Korrekturbeleg im Nummernkreis GS-JJJJ mit dem ursprünglichen Kunden und Mandanten. Der Rechnung wird genau eine positive Verrechnung je Gutschrift zugeordnet. Die Gutschrift ist im Zahlungseingang verlinkt, getrennt von Bankzahlungen. Im XML wird die Korrektur als Typ 381 mit Originalbezug und positiven Beträgen ausgegeben.
4. Weitere Teilgutschriften sind bis zum offenen Betrag und zur verbleibenden Steuerbasis möglich. Vorbereitete Mahnungen werden ungültig. Vollständig ausgeglichene Posten erscheinen nicht mehr im Mahnlauf. Eine Gutschrift öffnet keinen Auftrag erneut und ist nicht per Zahlungsgegenbuchung löschbar. Für einen vollständigen Storno ohne Zahlung bleibt „Storno“ eine separate Funktion.
5. Keine Verrechnung über den offenen Betrag, keine Auszahlung, keine automatische Zuordnung historischer Gutschriften anhand ähnlicher Beträge. Vollständig beglichene oder unklare Altfälle gesondert prüfen. Bei Centabweichungen durch geteilte Umsatzsteuerbeträge die Aufteilung vorab prüfen.

## Update 0.17.1: Kompakte Listen und Pflichtfelder

Listen zeigen die Kundennummer. Die gemeinsame Debitorennummer bleibt über die Suche auffindbar und steht in der Debitorenakte unter „Debitorennummer (Buchhaltung)“. Beispiel: 901547 → 11547. Die Zuordnung bleibt beim Update erhalten. Ein roter Stern kennzeichnet Pflichtfelder. Beträge in Ansichten und neu erzeugten PDFs erscheinen als 1.234,56 EUR. Vorhandene Dokumente bleiben unverändert.

## Update 0.17.0: Ein Artikel, mehrere Firmen

1. Datenbank und Plugin sichern. Den bisherigen Pluginordner ersetzen, Saltcorn neu starten und /orderdesk/status prüfen. Das Update ergänzt die Firmenfreigaben im Artikel und seiner Historie. Kein Reset oder Neuimport.
2. Unter **Artikel und Leistungen → Artikel anlegen** Nummer und Bezeichnung einmal eintragen. Unter **Verfügbar bei** z. B. IBV und GC ankreuzen, GEU frei lassen. Eine Firma ist mindestens erforderlich. Preis, Steuer, Einheit, Nebenkosten und Aktivstatus gelten für alle angekreuzten Firmen.
3. Die Übersicht zeigt einen Eintrag mit den freigegebenen Firmenkürzeln. Die Schaltflächen über der Liste filtern nur diese Ansicht. Unter **Bearbeiten** eine weitere Firma ankreuzen oder abwählen. Zum vollständigen Ausblenden in der Positionserfassung auf „Aktiv: Nein“ stellen.
4. Ein neuer IBV- oder GC-Beleg bietet im Beispiel den Artikel an, ein GEU-Beleg nicht. Frühere Positionen und daraus abgeleitete Folgebelege behalten die damaligen Daten. Änderungen der Firmenwahl erzeugen einen neuen Artikelstand. Zur Bearbeitung braucht man Stammdatenrechte für alle bisherigen und neu ausgewählten Firmen. Wer nur auf eine Teilmenge Zugriff hat, kann den Artikel in den freigegebenen Firmen verwenden, aber nicht für andere Firmen verändern.

Beim Update werden unveränderte Importkopien mit derselben IT-Hau-ID, identischen Quelldaten, Feldern und übereinstimmender Systemhistorie zusammengeführt. Alle bisherigen Freigaben bleiben dabei erhalten. Die technische Artikelreferenz wird auf den gemeinsamen Datensatz umgestellt; die Seiteninhalte und die gespeicherten Positionswerte bleiben unverändert. Abweichende Preisstände, von Benutzern bearbeitete Daten, manuelle Anlagen und unterschiedliche Quell-IDs werden nicht allein wegen gleicher Nummern kombiniert. Beim gemeinsamen Neuimport gilt zunächst die Freigabe für alle drei beteiligten Firmen. Anschließend die Auswahl je Artikel prüfen.

## Update 0.16.0: Belegstatus, gemeinsame Debitoren und E-Rechnung

1. Datenbank und bisheriges Plugin sichern. Den Pluginordner vollständig ersetzen, Saltcorn neu starten und /orderdesk/status kontrollieren. Das Update ergänzt Felder, setzt archivierte Angebote ohne zugehörigen Auftrag auf „Offen“, solche mit Auftrag auf „Beauftragt“ und alte archivierte Aufträge auf „Offen“. Bei alten Importen ohne NK-Satz die Importkorrektur prüfen. Kein Testreset oder Neuimport.
2. Unter Debitoren einmal zentral anlegen. Name, Adresse, Aktivstatus, USt-ID, E-Mail, Käuferreferenz und XML-Vorgabe werden gemeinsam gepflegt. Beim Speichern werden die gemeinsamen Daten auch in den übrigen Firmen aktualisiert. Der einzelne Vorgang behält seinen Aussteller. Zahlungsziel und Mahnsperre werden in der jeweiligen Firmenakte gepflegt. Die Freigabe der Rolle Stammdaten erlaubt also auch Änderungen am gemeinsamen Debitor.
3. Ohne Firmenzuordnung ist der zentrale Stamm inaktiv. Beim Altimport wurden auch Kunden ohne tatsächliche Geschäftsbeziehung in Firmenkonten kopiert. Beim ersten Abgleich werden deshalb ausschließlich importierte Debitoren ohne Beleg in irgendeiner Firma als inaktiv behandelt. Unter „Ohne Dokument“ fachlich prüfen und bei Bedarf reaktivieren. Neu angelegte Debitoren brauchen noch keinen Beleg. Der Import-Sammeldebitor bleibt gesperrt.
4. Unter Angebote → Angebot öffnen → „Auftrag aus Angebot erstellen“ werden Positionen in einen Entwurf derselben Firma übernommen. Bei neuen Angeboten NK im Auftrag bestätigen. „Angebot ablehnen“ speichert Datum und Person; der angemeldete Benutzer steht zusätzlich im Verlauf. „Abgelehnt“ ist der gesperrte Endstatus. Über „Auftrag abschließen“ kann auch ein teilweise abgerechneter Auftrag beendet werden. Zuvor offene Entwürfe klären. Ein aktiver Turnus endet mit dem Abschluss.
5. Entwürfe direkt bearbeiten. „Bearbeiten“ legt bei Angeboten, Aufträgen und Rechnungen eine verknüpfte neue Fassung an. Bei Aufträgen bereits abgerechnete Leistungen vor dem Festschreiben entfernen, eine aktive Serie zuvor beenden. Die ursprüngliche Fassung und ihre Folgebelege bleiben erhalten. Bei Rechnungen ist vor Freigabe der Ersatzrechnung ein Storno erforderlich. Für importierte Rechnungen ist kein lokales Storno verfügbar; die Korrektur im ursprünglichen System klären. Auf nicht archivierten Belegen können zusätzlich interne Vermerke gepflegt werden. Stornos und versandte Mahnschreiben werden nicht nachträglich umgeschrieben.

### Rechnungsformat und Postversand

1. Einrichtung → Firmen → Öffnen → Bearbeiten: Namen, Straße, PLZ, Ort, E-Mail, Ansprechpartner, Telefon, Steuerangaben, Bank und IBAN vervollständigen. „Blanko (ohne Hintergrund)“ oder eine PDF aus /orderdesk/ einstellen. Bei ZUGFeRD die fertige Ausgabe einschließlich eigener Vorlage vor dem Echtbetrieb auf PDF/A-3 und fachliche Konformität prüfen. Die technische Vorlagenprüfung ist keine PDF/A-Zertifizierung.
2. Debitor → Bearbeiten: Name, Straße, PLZ, Ort, Land und Rechnungs-E-Mail pflegen. Bei Bedarf „Nur XRechnung (XML)“ und die vom Empfänger vorgegebene Käuferreferenz bzw. Leitweg-ID setzen. Das gilt bei allen Ausstellern statt der Profileinstellung. Leistungszeitraum im Format TT.MM.JJJJ bis TT.MM.JJJJ angeben. Bei Serien ist er vorbelegt. Die XML-Vorschau ist ein Entwurf, kein Versandbeleg.
3. Nach Festschreibung die Datei aus der Dokumentenliste herunterladen. ZUGFeRD enthält factur-x.xml; XRechnung wird ausschließlich als CII-XML ausgegeben. Die Einzelausgabe erfolgt ohne externen Dienst. Unterstützt werden regulär besteuerte EUR-Rechnungen, Nachlässe im Nettopreis und pro Steuersatz ausgewiesene Nebenkosten. Steuerfreie Sonderfälle, unbekannte Einheiten, abweichende Rechnungsanschriften oder fehlende Pflichtdaten müssen vor der E-Ausgabe geklärt werden. Kein automatischer Versand. Vor dem Echtbetrieb einen vollständigen Kundenfall im empfangenden System abnehmen.
4. Druck auf weißem A4, tatsächliche Größe 100 %, keine Seitenanpassung. Anschriftfeld Form B ab 20 mm links und 45 mm oben, 85 × 45 mm; Text links ab ca. 25 mm. Höchstens sechs Empfängerzeilen. Bei 105 und 210 mm falten. Mit eigenem Drucker und Umschlag Sichtbarkeit von Absender, PLZ und Ort prüfen. PDF-Hintergrund nicht zusätzlich auf vorgedrucktes Papier drucken.

Fachliche Orientierung: [FeRD: ZUGFeRD](https://www.ferd-net.de/standards/zugferd), [KoSIT: XRechnung 3.0.2](https://xeinkauf.de/app/uploads/2024/07/XRechnung-v3.0.2.pdf), [Anschriftfeld](https://din5008.net/anschrift/), [Falzmarken](https://din5008.net/brief-falten/).

## Auftragsabrechnung 0.15.0

Unter **Aufträge → Rechnung erstellen** den Auftrag öffnen. Im gleichnamigen Dialog Zeitraum und offene Mengen prüfen, dann einen Entwurf erzeugen. Bei einem bestehenden Entwurf stattdessen „Rechnungsentwurf öffnen“ wählen. Für wiederkehrende Leistungen „Regelauftrag einrichten“ verwenden. Die nächste fällige Rechnung lässt sich direkt am Auftrag oder unter „Rechnungsvorschläge“ anlegen.

Bei IT-Hau-Aufträgen zuerst die bisherigen Rechnungen und den Leistungsumfang prüfen und bestätigen. Eine Einzelabrechnung ist nur bei offenen Aufträgen ohne importierte Folgerechnung möglich. Die Prüfung der Restmengen erfasst nur in orderDesk festgeschriebene Rechnungen. Historische Abschläge werden nicht automatisch verrechnet. Bei abweichenden Netto- oder Bruttosummen und unvollständigen Importpositionen die Importkorrektur und den Kontrollausdruck prüfen. Nicht summenwirksame Zeilen werden nicht berechnet.

Über **Aufträge → Import: Intervalle prüfen** mögliche Regelaufträge öffnen. Der erkannte Monatsabstand ist ein Vorschlag. Bei bestätigter Einrichtung wird auch ein bisher als „Erledigt“ oder „Abrechnung prüfen“ geführter Importauftrag wieder geöffnet. Den ersten noch offenen Leistungsbeginn manuell setzen, da historische Rechnungsdaten keinen sicheren Rückschluss auf das Ende der letzten Leistung erlauben. Die Preise müssen genau eine Periode abdecken. Originaldaten bleiben erhalten, der Bearbeitungsstatus wird fortgeschrieben. Keine automatische Aktivierung, Festschreibung oder Versendung.

## Firmenübergreifende Ansicht 0.14.0

- Die allgemeine Firmenauswahl entfällt. Angebote, Aufträge, Rechnungsvorschläge, Rechnungen, Mahnungen und Artikel zeigen das Firmenkürzel je Zeile. Suche nach Firmenname oder Kürzel in den Angebots-, Auftrags-, Rechnungs- und Artikellisten. Kennzahlen gelten für die freigegebenen Firmen. Für Mahnungen gelten die Fristen des jeweiligen Ausstellers.
- Debitoren erscheinen einmal pro zentralem Stamm. Die Zähler umfassen die freigegebenen Firmen. Die Beleggeschichte zeigt alle berechtigten Firmen mit Kürzel; Kontakte bleiben an ihre bisherige Firmenberechtigung gebunden. Die Rechnungsanschrift wird gemeinsam gepflegt.
- Bei einem neuen Beleg den Aussteller über die passende Schaltfläche in der Debitorenakte festlegen. Neue Debitoren stehen automatisch in allen aktiven Firmen bereit. Angebote nur über „Auftrag aus Angebot erstellen“ fortführen. Aussteller, Nummernkreis und Briefpapier bleiben an die jeweilige Firma gebunden. Im Artikelstamm die gewünschten Firmen ankreuzen.
- Kein Reset und kein Neuimport. Beim Update ergänzen zusammengesetzte Fremdschlüssel auf den Plugin-Tabellen die Firmenprüfung für neue und geänderte Verknüpfungen. Bestehende Daten werden nicht umgeschrieben oder nachträglich validiert. Listen verwenden die verfügbare Breite und wechseln bei höchstens 800 Pixeln zur Kartenansicht.

## Importkorrektur 0.13.1

1. Datenbank und Plugin sichern. Paket wie beim Update beschrieben austauschen. Kein Reset erforderlich.
2. Als Administrator unter Einrichtung → Firmen den jeweiligen Eintrag öffnen. Unter Einrichtung → Import korrigieren die Anzahl prüfen, Sicherung bestätigen und Korrektur anwenden. Die Schaltfläche erscheint nur für alte Archivimporte mit Quell-ID und ohne NK-Satz. Neue Importe sind bereits umgestellt. Die Korrektur verwendet gespeicherte Originalfelder und Zahlungen, keine Verbindung zu FreeFaktura. Sie ändert keine Originalbeträge und aktualisiert importierte Artikel nur in Version 1.
3. In Rechnungen die Filter „Import: offen / teilbezahlt“ und „Import: Zahlung prüfen“ aufrufen. Nur bei belegtem vollständigem Ausgleich einer Nichtnullrechnung gilt Archiv. Bei widersprüchlichem Bezahlt-Kennzeichen, Überzahlung oder Sonderfällen den Ursprung prüfen, nicht erneut mahnen. Buchhaltung und Administration können bei offenen und teilbezahlten Rechnungen Zahlungen ergänzen. Die letzte Restzahlung setzt den Archivstatus. Importrechnungen lösen keine automatischen Mahnungen aus.
4. Aufträge werden als Offen, Erledigt oder Abrechnung prüfen geführt, nicht als Archiv. Ein Rechnungsbezug allein beweist keinen Abschluss. Historische Belege bleiben im Original erhalten. Für die Abrechnung gilt der Abschnitt zu Version 0.15.0.
5. Den Beleg öffnen und „Import-Dokument als PDF“ wählen. Der Kontrollausdruck enthält Menge, Beschreibung, Netto-Einzelpreis, Positionsnetto und NK-Anteil. Nur ITEM_TYPE 0 zählt zur Summe. ALLOW_ADDITION 0 bedeutet NK-fähig. Prozente stehen als Dezimalbruch in der Quelle. Die Berechnung berücksichtigt Positionsrabatte und anschließend Zuschläge und Abzüge in gespeicherter Reihenfolge. NK-Anteile werden proportional und centgenau verteilt, nicht doppelt addiert. Nettoabweichungen sind gesondert ausgewiesen. Umsatzsteuer und Brutto bleiben Quellwerte. Zahlungen erscheinen einzeln mit Datum und Betrag, fehlende Daten werden nicht ergänzt.

## Änderungen in 0.13.0

Prüflisten nach dem Import: „Mahnwesen → Importierte Mahnungen → Rechnungsbezug prüfen“ und „Aufträge → Import: Intervalle prüfen“. Beide Anzahlen stehen auch im Ergebnis des Probelaufs.

Das Update verändert keine Tabellen und überschreibt keinen Import. Labels, PDF-Auszüge und Zähler verwenden auch bestehende Quell-IDs. Zusätzliche Stammverweise, Mahnbezüge und Intervallhinweise entstehen beim neuen Erstimport, nicht rückwirkend. Niemals einen Produktivbestand für einen erneuten Import zurücksetzen.

- Nummern: Aus dem sechsstelligen Kern der Originalnummer bestimmt die erste Stelle Angebot (1), Auftrag (2), Rechnung (3) oder Mahnung (7). Die zweite Stelle kennzeichnet IBV (1, Quelle IB), GC (2 oder 4) und GEU (3, Quelle EU). Jahr und Nachtrag bleiben erhalten. Der Import gleicht jeden Kern mit dem Quelltyp ab. Historische IB-Nummern mit zweiter Stelle 0 sind zulässig. Die Nummern 2023-330000 bis 2023-330002 bleiben nur dann bei GC, wenn Quelltyp und Vorrechnung GC ausweisen und der Kontakt übereinstimmt. Andere Konflikte stoppen den Lauf.
- Belegketten: Der direkte Vorgänger steht unter Bezug. Für dieselbe historische Kontozuordnung wird bei mehreren gleichartigen Vorgängern der passende Stammbeleg zusätzlich gesucht. Mandanten- oder debitorenfremde Vorgänger bleiben als Quell-ID im Originalkopf ohne Navigation erhalten. Rechnungsnummern in Mahnpositionen und Mahntexten werden nur bei eindeutiger Übereinstimmung im Mandanten und beim historischen Debitor verlinkt. Ohne belastbaren Bezug bleibt die Mahnung einzeln im Mahnwesen.
- Aufträge → Import: Intervalle prüfen. Mindestens drei über die Kette zugeordnete Rechnungen in jeweils gleichen Abständen von 1, 2, 3, 6 oder 12 Kalendermonaten ergeben einen Hinweis. Die Erkennung ist keine Vertragsprüfung. Abschläge lassen sich nicht sicher aus der Anzahl ableiten. Zur Fortführung einen neuen Auftrag mit aktuellen Konditionen anlegen, festschreiben und Intervall sowie ersten noch nicht abgerechneten Termin festlegen. Archivbelege erzeugen keine Vorschläge oder Mahnläufe.
- Debitoren: Die vier Zähler berücksichtigen Archivbelege und ausgestellte Dokumente des Mandanten, keine Entwürfe oder verworfenen Belege. Neue gültige Mahnschreiben zählen zusätzlich zu den importierten Mahnungen. Die Zahlen belegen nicht den Versand. „Ohne Dokument“ bezieht sich auf alle dem Benutzer freigegebenen Firmen.
- In der Belegansicht erzeugt „Import-Dokument als PDF“ einen gekennzeichneten Auszug mit historischer Anschrift, Positionen und Quellsummen. Das ist kein Original, keine Neuausstellung und keine neue Zahlungsaufforderung. Der Auszug verwendet kein aktuelles Briefpapier, verbraucht keine Nummer und verändert das Archiv nicht. Neue Dokumente nutzen die gemeinsame PDF-Vorlage und das eingerichtete Briefpapier. Importierte Artikel behalten ihr Label auch nach Bearbeitung.

## Neuinstallation

### Einmalige Bereinigung früherer Testinstallationen

Vorher Datenbank und Pluginordner sichern und Wiederherstellbarkeit prüfen. Alte Module saltcorn-faktura oder orderDesk, falls noch registriert, in der Modulverwaltung entfernen. Nicht das aktuelle saltcorn-orderdesk entfernen. Während der Einrichtung nur einen Worker betreiben und andere Zugriffe anhalten.

Bei Altbeständen wartet die Einrichtung auf die Freigabe unter /orderdesk/status. Als Administrator die angezeigten Tabellen mit Datensatzanzahl, Ansichten und Einstellungen kontrollieren. Nur wenn sämtliche aufgeführten Daten entfallen dürfen: Sicherung bestätigen, ALTBESTAND LÖSCHEN eingeben und „Altbestand löschen und orderDesk einrichten“ wählen. Die Daten einschließlich früherer Mandanten, Rollen, Belege und eingebetteter PDFs sind danach nur aus der Sicherung wiederherstellbar. Es findet keine Übernahme statt.

lib/altbestand.js entfernt die erkannten alten ff_- und orderDesk-Objekte mit Feldregistrierungen, zugehörigen Indizes und Sequenzen, Ansichten, Menüverweisen und alten Versionsschlüsseln. Kein pauschales Löschen nach Präfix. Fremde Abhängigkeiten oder unklare Zuordnungen stoppen die Bereinigung. Die Löschung erfolgt in einer Transaktion, der Aufbau der aktuellen Struktur anschließend separat. Bei Fehler im Neuaufbau /orderdesk/status erneut öffnen und die Struktur ergänzen. Danach Saltcorn neu starten und 8/9 Ansichten, 15/15 Tabellen und 8/9 Menüeinträge prüfen.

Die aktuelle Struktur ab 0.7, fremde Plugins, externe Dateien, Backups und Systemprotokolle bleiben bestehen. Der Testphasen-Reset ist ein anderer Vorgang. Keine automatische Löschung bei Updates oder Neustarts.

1. ZIP entpacken und den Ordner saltcorn-orderdesk dauerhaft im Dateisystem der Saltcorn-Instanz ablegen.
2. In der Saltcorn-Modulverwaltung genau diesen Ordner als lokales Modul installieren. Alternativ den CLI-Befehl im Abschnitt „Technische Neuinstallation“ verwenden, nicht beides.
3. Dienst neu starten. Als Administrator über Auftragsverwaltung → Einrichtung → Installation prüfen die Tabellen, Felder, Ansichten und Menüeinträge kontrollieren.
4. Firma einrichten. Bei Übernahme aus FreeFaktura zuerst den Abschnitt „FreeFaktura-Erstimport“ lesen. Andernfalls unter Debitoren einen Debitor anlegen und aus der Firmenakte ein Angebot erstellen.

### Paketstruktur

Wie bei InvoiceDesk liegt der Quellcode der Anwendung direkt im Pluginordner. Es gibt keinen Build-Schritt und kein Sammelskript mit eingebetteter Anwendungslogik. Immer den ganzen Ordner einschließlich lib übernehmen. Für den normalen Betrieb ist keine npm-Installation erforderlich. Saltcorn stellt @saltcorn/data bereit.

- index.js: registriert das Plugin, seine Routen, die Ansichtsvorlage und die Administrationsaktion.
- package.json und package-lock.json: eindeutiger Modulname, Version, Node-Voraussetzung und reproduzierbare Treiberversionen für den optionalen Import.
- lib/struktur.js und lib/namen.js: Tabellen, Felddefinitionen, Arbeitsbereiche und technische Namen.
- lib/aufbau.js: Einrichtung und Ergänzung von Tabellen, Feldern, Indizes, Ansichten und Menüeinträgen.
- lib/maske.js, lib/ablauf.js, lib/rechte.js und lib/daten.js: Bedienoberfläche, Geschäftsvorgänge, Rechte und Datenzugriff.
- lib/artikel.js, lib/debitor.js, lib/belegkette.js und lib/serie.js: Fachfunktionen.
- lib/pdf.js und lib/papier.js: Ausgabe und Prüfung der externen PDF-Hintergründe. lib/druck enthält nur die technischen ZUGFeRD-Ersatzschriften, Lizenz und Farbprofil.
- lib/hilfen.js, lib/reset.js und lib/import.js: Berechnungen, Testabschluss und Offline-Import.
- lib/importseite.js und lib/importlauf.js: temporäre Administration des Erstimports unter /orderdesk/import.
- lib/vendor: mitgelieferte Dezimal-, MariaDB- und PDF-Bibliotheken einschließlich Lizenztexten.

### Aktualisierung und Prüfung der Ansichten

1. Datenbank und Pluginordner sichern, Saltcorn anhalten. Für eine bestehende lokale Installation ab 0.7 das ZIP separat entpacken, den bisherigen Ordner durch den enthaltenen Ordner saltcorn-orderdesk ersetzen und den registrierten Pfad beibehalten. Nicht deinstallieren, keinen Testreset ausführen. Bei Docker muss der Pfad im Container erreichbar sein.
2. Saltcorn zunächst mit einem Worker starten. Die Laufzeitbibliotheken sind im ZIP enthalten. Die @saltcorn/data-Bibliothek muss wie bisher aus der Saltcorn-Installation auflösbar sein. Beim Laden werden auch bei gleicher Versionsnummer die neun Ansichten und ihre Menüeinträge geprüft und fehlende ergänzt.
3. Als Saltcorn-Administrator direkt /orderdesk/status auf derselben Instanz öffnen. Soll: 9 / 9 Ansichten und 15 / 15 Tabellen. Die Statusseite ist eine Pluginroute und benötigt keine vorhandene Ansicht. Bei Bedarf „Struktur und Ansichten ergänzen“ ausführen. Kein Datenreset. Bei einem Namenskonflikt nicht blind löschen, sondern die gemeldete Ansicht prüfen.
4. Die Statusseite verlinkt die neunArbeitsbereiche. Unter Administration → Ansichten nach orderdesk_ suchen, nicht nach neunverschiedenen Vorlagen. Alle neunsind eigenständige, tabellenlose Saltcorn-Ansichten mit einer gemeinsamen Vorlage orderdesk_arbeitsbereich. Sie werden keiner einzelnen Fachtabelle zugeordnet. Direktzugang: /view/orderdesk_einrichtung.
5. Bei HTTP 403 als Administrator anmelden. Bei HTTP 404 zuerst unter Module den Ladezustand, die Version und den registrierten Pfad prüfen. Im Startprotokoll nach saltcorn-orderdesk, orderDesk Einrichtung und Cannot find module suchen. Bei noch fehlenden Ansichten die erste Fehlermeldung, Saltcorn-Version und Installationsart zur Diagnose angeben, ohne Zugangsdaten.

Diese Version ist für eine Abnahme auf einer separaten Testinstanz gedacht. Sie verwaltet aktive neue Geschäftsvorgänge und kann bestehende FreeFaktura-Belege mit gesicherten Originalwerten übernehmen. Sie ersetzt noch keine fachliche Prüfung der Altzuordnung und der Rechnungsformulare.

## Installation neben InvoiceDesk

Für die erste Abnahme eine gesicherte Testkopie der InvoiceDesk-Instanz verwenden. Auf der Zielinstanz zuerst Datenbank, Dateien, Konfiguration und Pluginordner sichern. Fremde Tabellen mit dem Präfix orderdesk_, gleichnamige Ansichten orderdesk_ und ein bereits vorhandenes fremdes Menü „Auftragsverwaltung“ vorab ausschließen. Kein neues Saltcorn-Schema anlegen und InvoiceDesk nicht neu installieren. Das Paket liegt als eigenständiges lokales Plugin neben InvoiceDesk und ist kein Pack.

In einer getrennten Umgebung wurde orderDesk neben InvoiceDesk 2.9.1 mit Saltcorn 1.6.4 geprüft. Die Theme-Zuordnung wird vom Plugin nicht geändert. Das vorhandene Standardlayout beibehalten, Tabler zunächst nur einer Testrolle in den Saltcorn-Layoutzuordnungen zuweisen. Kein zusätzliches invoicedesk-theme nötig. Die Buchhaltungsrollen und Mandanten in orderDesk werden separat eingerichtet. Bei der Erstinstallation nur einen Worker starten und die erfolgreiche Einrichtung prüfen, danach die übrigen Worker starten.

## Technische Namen

Das ZIP heißt `orderdesk-v1.0.0.zip`. Der npm-Name, der Pluginordner und die Saltcorn-Registrierung heißen `saltcorn-orderdesk`. Das Menü heißt `Auftragsverwaltung`. Deutsche Fachbegriffe im Singular und kleingeschriebene Namen mit Unterstrichen orientieren sich an InvoiceDesk. Das Präfix `orderdesk_` verhindert Überschneidungen mit dessen Tabellen (insbesondere firma, firmenrolle und beleg). Die vorhandenen Benutzer aus users werden verwendet. Keine Umbenennung fremder Plugins oder Tabellen.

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

## Rechnungsvorlage

In Saltcorn unter Dateien → orderdesk/ pro Firma ein leeres, statisches PDF ohne Empfänger, Links, Formulare oder Anhänge hochladen. A4 hoch, unrotiert, maximal 5 MiB. Eine einzelne Seite wird auf allen Seiten hinterlegt, bei zwei Seiten wird Blatt 2 auf den Folgeseiten verwendet. Keine Originalrechnung als Hintergrund hochladen.

Unter Auftragsverwaltung → Einrichtung → Firmen die Firma wählen, Bearbeiten öffnen, im Feld „Druckhintergrund“ die Datei auswählen. IBV bzw. IB: ibv_bg_briefbogen.pdf, GEU bzw. EU: geu_bg_briefbogen.pdf, GC: gc_bg_briefbogen.pdf. Erkannte fremde Präfixe werden bei eingerichteten Firmen ausgeblendet und beim Speichern geprüft. Neutrale Dateinamen sind für alle Firmen wählbar. Die Auswahl gilt für alle neu erzeugten Beleg-PDFs einschließlich Mahnungen, Stornos und Gutschriften. Auch ZUGFeRD erhält den eingestellten Hintergrund. Reine XRechnungen bleiben XML. Beim Festschreiben wird das aktuelle PDF aus dem Ordner gelesen, nicht eine ältere Datenbankkopie. Bei fehlender oder ungültiger Datei wird abgebrochen. Nach Ersetzen einer Datei unter gleichem Namen die Vorschau erneut kontrollieren. Die aktuell gewählte Vorlage ist über „Druckhintergrund prüfen“ abrufbar. Schreibzugriff auf den Vorlagenordner auf zuständige Personen begrenzen. Bei „Blanko“ bleiben Absender, Rücksendeadresse und Belegdaten sichtbar.

1. Im Entwurf „Kopf bearbeiten“ öffnen. Projektnummer, Bearbeiter mit Durchwahl, Leistungszeitraum, Anrede, Einleitung, Empfänger, Datum, Zahlungsziel und Hinweis festlegen. Die Auswahl eines Kontakts mit Briefanrede übernimmt dessen Anredetext beim Speichern, nicht dessen Personennummer. Die Firma bleibt Debitor.
2. Nummern werden automatisch vergeben. Neue Leistungen erhalten in Folgebelegen eine neue Nummer hinter den bisherigen. Bei jeder Leistung NK mit Ja oder Nein kennzeichnen. Unter „Nebenkosten festlegen“ den einheitlichen Satz eintragen.
3. Basis sind die rabattierten Nettowerte der markierten Positionen, getrennt nach USt-Satz. Beispiel: 7 % auf 11.500,00 EUR ergeben 805,00 EUR netto. 900,00 EUR unmarkierte Druckkosten bleiben außen vor. Insgesamt 13.205,00 EUR netto, bei 19 % USt 15.713,95 EUR brutto. Keine zusätzliche manuelle NK-Zeile anlegen.
4. In der PDF-Vorschau Anschrift, Referenzen, Preise, Steuergruppen, Endbetrag und Zahlungsdaten prüfen. Lange Listen erhalten Folgeseiten mit Spaltenüberschriften und Seitenzahlen. Bereits festgeschriebene Dokumente bleiben unverändert.

## Testphase und Zurücksetzen

Ein separater Teststart entfällt. Das Update löscht nichts. Nur in einem gesicherten Testbestand ausführen: Ein bestätigter Reset betrifft alle orderDesk-Firmen einschließlich inaktiver Firmen, auch unmarkierte echte Daten und das importierte Archiv.

1. Schreibzugriffe und Importe pausieren, Datenbank und externe Ablage sichern. Als Saltcorn-Administrator unter Auftragsverwaltung → Einrichtung → Ende der Testphase Firmen und Mengen prüfen.
2. „Alle Bewegungsdaten zurücksetzen“ öffnen. Bei SMB-Dateien zwischen Behalten und Löschen wählen. Sicherung bestätigen, ORDERDESK ALLE FIRMEN ZURÜCKSETZEN eingeben und endgültig bestätigen. Nach Änderungen am Bestand die Vorschau neu laden. Bei Datenbankfehlern wird die gesamte Transaktion zurückgerollt.
3. Entfernt werden zentrale Debitoren, Firmenzuordnungen, Kontakte, Artikel einschließlich Historie, Leistungen, Angebote, Aufträge und Serien, Rechnungen, Stornos, Zahlungen, Positionen, Mahnungen, interne PDFs, Journal, Importzuordnungen und laufende Nummernstände. Alte Testmarkierungen entfallen.
4. Erhalten bleiben Firmenprofile, Briefpapier, Einstellungen, Benutzer, Berechtigungen, Rollen und Vertretungen. Manuell angehobene Nummernstände gelten als Vorgaben nach dem Reset. Frühere Stände sind nicht von laufenden Zählern unterscheidbar und entfallen. Vor dem Echtbetrieb Nummernkreise prüfen und gegebenenfalls anheben.
5. Die optionale SMB-Bereinigung erfolgt erst nach der Datenbanktransaktion anhand von Pfad und PDF-Prüfsumme. Angezeigte Restpfade sofort sichern und separat prüfen. Sicherungen, Downloads und Daten anderer Plugins wie InvoiceDesk und Hibiscus werden nicht zurückgesetzt.

## Technische Neuinstallation

1. Sicherung erstellen und mit einer Testinstanz mit PostgreSQL beginnen. Getestet mit Saltcorn 1.6.4 und Node 20.20.2. Mehrere fachliche Mandanten in einem Saltcorn-System, keine SQLite- oder Saltcorn-Multischema-Installation. Nicht in eine bestehende Anwendung mit fremden orderdesk_-Tabellen installieren.
2. ZIP entpacken. Den Ordner saltcorn-orderdesk in ein dauerhaftes, vom Saltcorn-Prozess lesbares Verzeichnis legen. In Docker muss genau dieser Ordner auch nach Neustarts im Container vorhanden sein. Alle Befehle im Kontext des Saltcorn-Dienstes mit dessen Datenbankkonfiguration ausführen.
3. Das Plugin als lokales Modul einbinden. Den Beispielpfad entsprechend ersetzen:

```sh
cd /opt/plugins/saltcorn-orderdesk
saltcorn install-plugin -d "$PWD"
```

4. Alternativ den entpackten Ordner in der Saltcorn-Modulverwaltung als lokales Plugin auswählen. Nur einen der beiden Installationswege verwenden. Dienst neu starten. Falls @saltcorn/data nicht aufgelöst wird, den Suchpfad NODE_PATH des Dienstes auf das node_modules-Verzeichnis mit der zur CLI gehörenden @saltcorn/data-Installation setzen. Keine zweite Saltcorn-Datenbibliothek in den Pluginordner installieren.
5. Als Administrator Menü „Auftragsverwaltung“ prüfen. Direktzugang: /view/orderdesk_einrichtung. Es müssen 15 orderdesk_-Tabellen und neunorderdesk_-Ansichten vorhanden sein. Bei fehlenden Objekten die Admin-Aktion orderdesk_einrichten ausführen und das Serverprotokoll prüfen. Die Aktion ergänzt fehlende Objekte; sie ist kein Reset.
6. Wenn ein Erstimport vorgesehen ist, vor der manuellen Kundenanlage den Import auf einem getrennten leeren Ziel testen. Beispieldaten und spätere Importdaten nicht vermischen.

## Einrichtung und Rollen

In Einrichtung Name, Anschrift mit allen gewünschten Unternehmensangaben, Steuerangabe, Bankverbindung, eindeutiges Ablagekürzel und Tagesfristen hinterlegen. Nach dem ersten Profil über „Mandant anlegen“ weitere Firmen hinzufügen. Das Ablagekürzel bleibt anschließend fest. Nummernkreise gelten je Mandant. Unter „Nummernkreise und feste Texte“ die nächste laufende Zahl eintragen. Beispiel: 372 führt mit dem Standardpräfix im Jahr 2026 zu OD-RE-2026-00372. AN steht für Angebot, AU steht für Auftrag, ST für Storno. Ohne Vorbelegung beginnt ein neues Jahr bei 00001. Die historischen Nummern werden nicht automatisch zur Ermittlung des Nummernkreises verwendet. Vor dem Echtbetrieb Nummerngleichheit und Übergang prüfen.

| Zugriff | Rechte |
|---|---|
| Keine Zuordnung / Kein Zugriff | Keine Fachdaten, auch wenn der Menüpunkt sichtbar ist |
| Lesen | Stammdaten, Belege, Archivdetails und PDFs einsehen |
| Stammdaten | Zusätzlich Debitoren, Ansprechpartner und Artikel pflegen |
| Erfassung | Lesen, Belege erfassen, überarbeiten und festschreiben, Angebote ablehnen oder in Aufträge übernehmen, Aufträge abschließen und stornieren, Serien verwalten. Keine Stammdatenpflege |
| Bearbeitung | Alle Rechte von Stammdaten und Erfassung |
| Buchhaltung | Zusätzlich Zahlung, Gegenbuchung, Rechnungsstorno, Mahnsperre, Mahnung und SMB |
| Saltcorn-Admin | Alle Funktionen sowie Profil, Nummernkreise und Benutzerrechte |

Unter Einrichtung → Personen werden Saltcorn-Benutzer mit Anzeigevorname, Anzeigename, Kürzel und E-Mail aufgeführt. Fehlen die Anzeigeangaben, dient die E-Mail als Kennung. Namen und Benutzerkonten in Saltcorn pflegen. Ansprechpartner einer Kundenfirma sind keine internen Benutzer.

- Firmen: Eigene aktive InvoiceDesk-Firmen mit neuem Kürzel können als Vorlage übernommen werden. Die Pseudo-Firma ZENTRAL bleibt außen vor. Die Übernahme ist eine einmalige Kopie, keine Synchronisierung. Bilanz/Ist ist eine Profilangabe, keine automatische Verbuchung.
- Firmenrollen: Person auswählen, Rolle für diese oder alle Firmen einschließlich künftiger vergeben. Mehrere Einträge ergänzen sich. Stammdaten und Erfassung zusammen entsprechen Bearbeitung. Kein Zugriff hat Vorrang. Bei alten, als Bestand gekennzeichneten Rechten verdrängt die Einzelzuordnung das globale Bestandsrecht. Beim Entfernen können andere Rechte wieder wirksam werden.
- Vertretung: Stellvertreter, vertretene Person, Firma oder alle Firmen, Rolle oder alle Rollen sowie Von und Bis wählen. Beide Tage zählen, Zeitzone Europe/Berlin. Es gelten nur tatsächlich bestehende direkte Rollen; keine Kettenvertretung, kein Adminzugang und keine Weiterleitung von InvoiceDesk-Aufgaben.
- Saltcorn-Administratoren behalten die Administration. Keine automatische Übernahme von InvoiceDesk-Berechtigungen. Tabellen bleiben nur für Administratoren zugänglich. Keine generischen Schreibrechte oder ungeschützten Zusatzansichten einrichten. Änderungen über die orderDesk-Dialoge vornehmen.

## Mandanten und zentrale Debitoren

- **Gleiches Konto:** orderdesk_debitor speichert die gemeinsame Kundennummer und die Debitorennummer nur einmal. Die übernommene Firmen-Kundennummer, nicht die Personen-Kundennummer, ist das gemeinsame Zuordnungsmerkmal. Vorher prüfen, dass identische Kundennummern tatsächlich dieselbe Firma bezeichnen. Keine Zusammenführung über den Namen.
- **Praxisbeispiel:** Die Firma hat beim Import die Kundennummer 901547. Ergebnis: 11547. Unter B steht dieselbe Nummer zur Verfügung. Die Zuordnung ist zentral. Doppelvergabe und widersprüchliche Nummern sind gesperrt.
- **Offene Nummer:** Bei ungeklärter Zuordnung kann der Kundenstamm ohne Debitorennummer bestehen. Sobald die zentrale Nummer erstmalig ergänzt wird, gilt sie für alle zugeordneten Mandanten. Rechnungen können ohne Nummer nicht festgeschrieben werden. Bereits ausgestellte PDFs werden nicht geändert.
- **Getrennte Daten:** orderdesk_debitor_firma enthält die gemeinsame aktuelle Anschrift sowie firmenspezifische Zahlungsziele und Mahnsperren. Kontakte, Artikel, Aufträge, Serien, Rechnungen, Dokumente, Zahlungen, Nummernkreise, Rechte und Journal bleiben getrennt. Die gemeinsame Nummer gewährt kein Leserecht auf Vorgänge anderer Mandanten.
- **Aussteller:** Die Listen zeigen alle freigegebenen Firmen gemeinsam. Für einen Erstbeleg die Schaltfläche mit dem passenden Firmenkürzel in der Debitorenakte verwenden. Für Folgebelege gilt die Firma des Vorgängers. Einstellungen der jeweiligen Firma über Einrichtung → Firmen → Öffnen aufrufen.

### Debitorenverwaltung

1. Unter „Debitoren“ nach Kundennummer, neuer Debitorennummer, Firma, Name, Funktion, Telefonnummer oder E-Mail suchen. Die drei Kennzahlen gelten für den gesamten für den Benutzer sichtbaren Firmenbestand. Die Beschriftungen öffnen die gesamte Liste, die Nummernprüfung oder die Liste ohne Dokument. Ohne Ansprechpartner bleibt als eigener Filter verfügbar.
2. Über „Debitor anlegen“ Firma, Rechnungsanschrift und Zahlungsziel erfassen. Die Kundennummer wird automatisch vergeben. Nur genau sechsstellige Kundennummern mit Präfix 90 werden auf 1 plus die letzten vier Ziffern abgebildet. 900001 wird zu 10001. Bei anderen Nummernkreisen manuell zuordnen oder offen lassen. Die Regel vor einem Echtimport bestätigen.
3. Auf die Firma klicken. In der Firmenakte stehen Rechnungsanschrift, Kontaktdaten, Zahlungsziel, Mahnsperre und Beleggeschichte. Über „Ansprechpartner hinzufügen“ beliebig viele Personen anlegen. Anrede (Herr/Frau), Titel und vollständige Briefanrede werden getrennt gepflegt. Position bezeichnet die berufliche Stellung, Funktion die Zuständigkeit, z. B. Rechnungseingang. Eindeutige IT-Hau-Personennummern im Bereich 90xxxx bleiben der Person zugeordnet.
4. Aufträge und Rechnungen aus der Firmenakte erstellen. Der Beleg gehört der Firma und benötigt keinen Ansprechpartner. Das Layout bestehender Dokumente bleibt unverändert.

## Monatliche Leistung quartalsweise abrechnen

Tragen Sie je Position die Menge und den Preis für einen Leistungsturnus ein. Das Abrechnungsintervall gibt an, wie viele dieser Turnusse auf eine Rechnung kommen. Die Spalte „Import“ zeigt bei übernommenen Belegen das blaue Kennzeichen „Import“, bei neuen Belegen bleibt sie leer.

| Feld | Beispiel |
|---|---|
| Menge und Einheit | 1 Monat |
| Einzelpreis netto | 100,00 EUR |
| Leistung alle / Zeitraum | 1 / Monate |
| Abrechnungsintervall | 3 |
| Erster Termin | 01.01.2027 |

Ab 01.04.2027 ist die Rechnung für 01.01. bis 31.03.2027 fällig zur Erstellung: eine Position mit Menge 3 zum Preis von 100,00 EUR, also 300,00 EUR netto vor Nebenkosten. Der Auftrag behält Menge 1. Liegt am 01.07. noch keine Rechnung vor, werden zwei vollständige Quartale mit Menge 6 vorgeschlagen. Ein vorhandener Entwurf bleibt unverändert. Der nächste Zeitraum beginnt erst nach der Festschreibung.

Bei Intervall 1 gilt wie bisher der Leistungsbeginn als Vorschlagstermin. Ab 2 wird nach Ablauf der angegebenen Anzahl vollständiger Leistungsturnusse abgerechnet. Die Zählung beginnt am gewählten Datum, nicht automatisch am Kalenderquartal. Für eine einmalige Leistung „Leistung alle“ auf 0 setzen.

## Mischauftrag: Erstleistung, Überprüfung und Bedarf

Erfassen Sie die Leistungen im selben Angebot. „Leistung alle“, „Zeitraum“ und „Abrechnungsintervall“ gelten nur für die jeweilige Position. Der erste Termin ist der Beginn der ersten abzurechnenden Periode. Ohne Datum beginnt sie am Auftragsdatum.

| Position | Intervall | Erster Termin | Abrechnung |
|---|---|---|---|
| Erstaufnahme | 0 | leer | Einmalig |
| Überprüfung | 3 Monate | 01.04.2027 | Ab April je Quartal |
| Jahresbericht | 12 Monate | 01.01.2028 | Je Jahr |
| Zusätzliche Beratung | 0 | leer | Als Bedarf, nur bei Abruf |

1. **Angebot erstellen:** Menge und Preis je Leistungsturnus angeben, nicht für die gesamte Vertragslaufzeit. Die Summe umfasst die einmaligen Leistungen und je einen Ansatz der verbindlichen Turnusleistungen. Sie ist kein Jahresgesamtpreis.
2. **Auftrag aus Angebot erstellen:** Die Angebotsmenge bleibt zunächst unverändert. Im Auftragsentwurf wird eine normale Leistung mit „Als Bedarf“ zur Bedarfsposition. Unter „Ändern“ lässt sich jetzt ihre Menge anpassen. „Übernehmen“ stellt bei einer ursprünglich verbindlichen Leistung die Angebotsmenge wieder her. Einheiten aus dem Artikel oder Vorgänger sind nicht editierbar.
3. **Auftrag festschreiben:** Bei verbindlichen Turnuspositionen startet die Terminplanung. Prüfen Sie vorher, ob ein im Angebot genannter erster Termin noch passt. Bei Bedarf entsteht kein automatischer Vorschlag.
4. **Abrechnen:** Über „Einmalige Leistungen und Bedarf abrechnen“ die Erstleistung und tatsächlich abgerufene Mengen abrechnen. Die wiederkehrenden Leistungen erscheinen unter „Rechnungsvorschläge“. Verschiedene Intervalle werden nacheinander angeboten. Einen vorhandenen Entwurf zuerst festschreiben oder verwerfen. Nur die abgerechneten Intervalle rücken weiter.
5. **Übernommene Angebote:** Eine eindeutige Regel aus einem verknüpften Importauftrag erscheint an der passenden Angebotsposition. „Turnus nicht belegt“ bedeutet, dass keine eindeutige Zuordnung vorliegt. Bei offenen Importangeboten ohne Folgeauftrag über „Turnus festlegen“ ergänzen oder bei der Auftragserstellung prüfen. Die Vorgabe gilt nur für den Folgeauftrag. Historische Texte, Preise und Summen bleiben erhalten.

## Gebundene Texte und Freitext

- **„Text …“ an der Position:** Der Hinweis steht innerhalb der Leistung vor der Trennlinie. Er wird mit der Leistung verschoben und entfernt. Standard ist „Nur intern“. „Mitdrucken“ übernimmt den Hinweis in die Ausgabe.
- **„Freitext“ im Entwurf:** Bei „Einfügen nach“ den Anfang oder die vorhergehende Position auswählen. Der Absatz hat keine Positionsnummer und keinen Preis. Er lässt sich separat verschieben, bearbeiten und löschen. Standard ist „Mitdrucken“, für interne Hinweise „Nein, nur intern“ wählen.

## Regelaufträge und Rechnungsvorschläge

1. Turnus und Preis pro Periode im Entwurf je Leistung erfassen. Für einen offenen Auftrag ohne Regel und bisherige reguläre Abrechnung steht „Regelauftrag einrichten · je Position“ zur Verfügung.
2. Einen ersten offenen Termin je wiederkehrender Position wählen. Der Monatsbeginn bleibt am Ausgangsdatum verankert: Vom 31.01. geht es zum letzten Februartag und dann wieder zum 31.03.
3. „Rechnungsvorschläge“ zeigt je Auftrag die zusammengefassten fälligen Intervalle mit Debitor, Leistung und Betrag. Datum ist der aktuelle Tag in Europe/Berlin. Geplante, pausierte und bereits in Bearbeitung befindliche Termine stehen getrennt. Ohne Debitorennummer zuerst das Konto ergänzen.
4. „Entwurf erstellen“ übernimmt die Positionen, den Zeitraum und die aktuelle Rechnungsanschrift. Vorschau prüfen, dann festschreiben. Erst jetzt wird die nächste Periode freigegeben. Rückstände werden in einem Vorschlag gebündelt. Es gibt keine automatische Festschreibung und keinen Versand.
5. Nach dem Verwerfen wird ab dem unveränderten Beginn neu gerechnet. Ein Storno einer bereits ausgestellten Serienrechnung dreht die Serie nicht zurück. Eine erforderliche Ersatzrechnung separat mit Bezug erstellen. Pausieren verschiebt keine Daten; beim Fortsetzen werden offene Termine nachgeholt. Beenden ist endgültig. Bei geänderten Preisen oder Rhythmus die alte Serie beenden und einen neuen Auftrag mit eindeutigem Anschlussdatum erstellen.

## Artikelversionen

Die Einrichtung legt orderdesk_artikel_historie an. Die erste erfasste Fassung eines Artikels erhält Version 1. Dieser Ausgangsstand dokumentiert den Zeitpunkt der Übernahme, nicht die ursprüngliche Anlage. Altpositionen bleiben unverändert, ohne nachträgliche Zuordnung durch Preis- oder Textvergleich.

- Unter Artikel und Leistungen zeigt „Historie“ je Artikel frühere und neue Feldwerte, Zeitpunkt (Berlin) und Benutzer-ID bei Änderungen aus orderDesk. Technische Änderungen und Importe ohne Benutzer-ID erscheinen als System / Übernahme.
- Nummer, Bezeichnung, Einheit, Nettopreis, Steuer, Nebenkosten, Firmenfreigaben und Aktivstatus werden versioniert. Speichern ohne Änderung erzeugt keine neue Version. „Aktiv: Nein“ nimmt den Artikel aus der Auswahl, ohne Vorgänge zu verändern. Reaktivieren ist möglich.
- Neue Positionen verwenden den aktuellen aktiven Stand. Nach einer zwischenzeitlichen Änderung die Ansicht neu laden und den Artikel erneut auswählen. Abweichende Entwurfswerte bleiben positionsbezogen. Die Herkunft wird als Artikelnummer und Version angezeigt.
- Angebot, Auftrag, Teil- und Serienrechnungen behalten die übernommenen Werte auch bei späterer Preisänderung oder Deaktivierung. Die Historie wird beim bestätigten Gesamtreset mit gelöscht.

## Kunden, Artikel und Belege

1. Debitoren → Debitor anlegen: Firma, Straße und Hausnummer, PLZ, Ort, Land, Zahlungsziel, optional E-Mail und USt-ID. Ein Ansprechpartner wird nicht benötigt. Kontakte mit Vorname, Nachname, Kontaktdaten, Position, Funktion und Anrede in der Kundenakte ergänzen. Die neue Kundennummer bleibt nach der Anlage fest.
2. Artikel und Leistungen: Nummer, Bezeichnung, Einheit, Nettoeinzelpreis und Steuersatz pflegen. Neue Belegpositionen können auch frei erfasst werden.
3. In der Firmenakte ein Angebot anlegen, festschreiben und daraus einen Auftrag erzeugen. Alternativ Auftrag oder Rechnung direkt anlegen. Der Leistungszeitraum und die Fälligkeit gehören nur zur Rechnung. Übersichten und Vorschläge zeigen Netto. Im Zahlungsverkehr und Mahnwesen zählt die offene Bruttoforderung.
4. Position erfassen oder aus Artikelstamm übernehmen. Preise netto, maximal sechs Nachkommastellen, Rabatt/Zuschlag und USt in Prozent, keine Tausendertrennzeichen. Netto je Zeile auf Cent, dann USt je Steuersatz gerundet. Bei 0 % Hinweis eintragen. Keine automatische Übernahme spezieller alter Preisformeln.
5. PDF-Vorschau prüfen und festschreiben. Im offenen Auftrag „Rechnung erstellen“ wählen. Offene Mengen sind voreingestellt, 0 verschiebt eine Position. Den Leistungszeitraum ergänzen. Pro Auftrag ist nur ein Rechnungsentwurf gleichzeitig zulässig. Prüfung bei Abschluss: Mengen, Ursprung, Einheit, Preise, Rabatt und Steuer. Nach vollständiger Abrechnung erhält der Auftrag den Status „Abgerechnet“. Weitere Einzelrechnungen sind bis zum ausdrücklichen Abschluss möglich. Mehrmengen müssen vor der Festschreibung bestätigt werden. Teilrechnungen werden je Rechnung gerundet; Rundungsdifferenzen bei Aufteilung prüfen. Keine kumulative Abschlags- oder Schlussrechnung. Regelaufträge werden vollständig pro Periode abgerechnet.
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

### Browserzugriff und direkte Datenbankverbindung

Die gewohnte HTTPS-Adresse der Saltcorn-Instanz verwenden. Für den Import sind weder eine Proxy-IP noch besondere Weiterleitungsheader erforderlich. Bei internem HTTP setzt orderDesk einen zufälligen, sitzungsgebundenen Browser-Marker (Secure, HttpOnly, SameSite=Strict) ohne Zugangsdaten und lädt die Seite einmal neu. Cookies für die Saltcorn-Seite zulassen. POST-Formulare setzen einen normalen Browser mit HTTPS-Origin voraus. Die Prüfung ergänzt die Saltcorn-Anmeldung und den CSRF-Schutz. Sie ist keine serverseitige Prüfung der TLS-Terminierung und verschlüsselt keine internen Netzwerkstrecken. Saltcorn-Backend und Verbindung zum Proxy müssen im geschützten Netz bleiben.

Nur die tatsächliche MariaDB-IP in der Importmaske eingeben. Saltcorn verbindet sich selbst direkt mit dieser IP, ohne Datenbankzugriff durch den Browser oder HTTP-Proxy. Die TLS-Auswahl betrifft ausschließlich diese Datenbankverbindung.

### Import im Browser (empfohlen)

1. Datenbank sichern. Für den gemeinsamen Import IB mit ID 1, GC mit ID 2 und EU mit ID 3 aktiv einrichten. Eine konsistente MariaDB-Offline-Kopie mit allen drei Belegkreisen verwenden. Alle drei Zielmandanten müssen frei von operativen Kunden, Artikeln und Belegen sein. Keine parallele Bearbeitung, keinen Reset und keinen Neustart während der Übernahme ausführen. Saltcorn für den Import mit genau einem Worker starten (SALTCORN_NWORKERS=1), ohne weitere Replikate. Der eingelesene Bestand muss in dessen Arbeitsspeicher passen.
2. Als Saltcorn-Administrator über Einrichtung → FreeFaktura-Import öffnen oder /orderdesk/status → FreeFaktura-Import öffnen nach /orderdesk/import wechseln. Kein zusätzliches npm install, kein PostgreSQL-Kennwort und keine JSON-Datei erforderlich. Bestehende Saltcorn-Verbindung als Ziel. HTTPS verwenden, lokaler Test über Loopback möglich. Keine Formularinhalte protokollieren.
3. „Alle drei: IB → 1, GC → 2, EU → 3“ oder einen einzelnen Zielmandanten auswählen. IP-Adresse der MariaDB-Kopie, Port (Vorgabe 3306), Datenbankname, Benutzer und Kennwort für einen reinen SELECT-Zugang eingeben. Die Datenbank muss aus dem Saltcorn-Prozess bzw. Container erreichbar sein. TLS ist voreingestellt. Ein vertrauenswürdiges Serverzertifikat verwenden, ohne TLS nur in einem isolierten, geschützten Netz testen. Die Quelle wird in einer schreibgeschützten Transaktion gelesen. Das Plugin speichert die Zugangsdaten nicht in Konfiguration, Datenbank, Dateien oder URLs.
4. „Verbindung prüfen und Daten einlesen“ starten. Die Tabellen werden sofort im Hintergrund eingelesen, der Status aktualisiert sich jede Sekunde. Nach dem Einlesen schließt die Verbindung. Die Vorschau liegt nur im Arbeitsspeicher des laufenden Workers. Nach 60 Minuten ohne Bedienung, beim Verwerfen oder nach der endgültigen Übernahme wird der eingelesene Bestand freigegeben. Bei einem Neustart geht die Vorschau verloren. Die Seite kann in derselben Sitzung erneut geöffnet werden.
5. Für IB, GC und EU sind USER_ID und die Belegarten bereits voreingestellt. Beispiele kontrollieren. Änderungen mit „Auswahl speichern“ bestätigen. Nur offene Kontakte erscheinen zuerst. Bei Personen die Firma aus der Liste über Name oder IT-Hau-Kundennummer wählen. Vor dem Blättern „Diese Seite speichern“ verwenden. „Auslassen“ erzeugt keinen operativen Kontakt. Belege dazu benötigen eine begründete Ausnahme. Einzelkorrekturen verwenden die technische Quell-ID des Debitors.
6. „Gespeicherte Zuordnung prüfen“ führt lib/import.js im Hintergrund mit Rollback aus. Fehler korrigieren, erneut prüfen. Technische PostgreSQL-Sequenzen können weiterlaufen. Nach erfolgreichem Probelauf Summen und Zielmandant kontrollieren. Nur gespeicherte Eingaben zählen. Jede gespeicherte Änderung entzieht die Freigabe.
7. Sicherung bestätigen, IMPORTIEREN eingeben und „Jetzt endgültig importieren“ wählen. Die Übernahme verwendet denselben eingelesenen Bestand. Nach Abschluss Ergebnis und Belege prüfen. Bei einem Verbindungsabbruch den Status und den Zielbestand prüfen, nicht blind neu starten. Historische Originalwerte bleiben erhalten. Zahlungsstatus und Aufträge getrennt prüfen. Für besondere Zuordnungen, die nicht über die Oberfläche abbildbar sind, steht die CLI zur Verfügung.

### Fortschritt im Docker-Betrieb

Während des Laufs fragt die Seite den Stand jede Sekunde ab. Es wird nur die Statusanzeige aktualisiert. „Status aktualisieren“ fragt sofort nach. „Seite neu laden“ und F5 öffnen denselben Lauf ohne erneuten Start. Der aktuelle Schritt steht vorn. Frühere Schritte sind aufklappbar. Das Schrittprotokoll enthält Uhrzeit, Dauer, verfügbare Zähler und Status. Nach dem Lauf lässt es sich in derselben Sitzung als Text herunterladen. Vor dem Verwerfen oder Neustart sichern. Wenn die Verbindung ausfällt, bleibt der letzte bekannte Stand markiert. Die Abfrage wird wiederholt. Ein Verbindungsfehler allein bestätigt weder Abbruch noch Erfolg. Nach 30 Sekunden ohne Fortschritt bei erreichbarem Server wird auf eine mögliche längere Abfrage hingewiesen.

Während des Verbindungsaufbaus zeigt ein bewegter Balken die laufende Phase ohne Prozentwert. Der Import ermittelt zuerst die Zeilenzahlen im selben Datenbankstand. Beim Einlesen meldet er alle 250 Zeilen und am Tabellenende den Stand. Der obere Balken zählt Zeilen über alle Tabellen, der untere nur die aktuelle Tabelle. Zwischen zwei Abfragen können mehrere Schritte fertig werden. Fehlende optionale Tabellen werden vermerkt. Probelauf und Übernahme zählen die Verarbeitungsschritte über alle gewählten Mandanten. Der aktuelle Abschnitt zeigt zusätzlich seinen eigenen Zähler. Belege und ihre Verknüpfungen zählen getrennt. Prozentwerte sind keine Zeitprognose. Erst nach Abschluss der Prüfung und des Rollbacks beziehungsweise nach dem Speichern werden 100 % angezeigt.

Die Checkliste verlinkt offene Zuordnungen. Jeden Abschnitt separat speichern. Der Ergänzungslauf für Positionspläne zeigt Mandanten und geprüfte Aufträge getrennt. Beim Kommandozeilenimport gehen Fortschrittsmeldungen an stderr und das JSON-Ergebnis an stdout.

„Vorschau bereit“ bedeutet, dass noch keine Daten übernommen wurden. „Gespeicherten Stand laden“ öffnet die letzte gespeicherte Zuordnung, nicht die MariaDB-Verbindung. Zum erneuten Einlesen die Vorschau bewusst verwerfen. Der Probelauf endet mit Rollback; nur „Jetzt endgültig importieren“ nach Freigabe schreibt dauerhaft.

Den Lauf in derselben Admin-Sitzung auf demselben Worker öffnen. Eine abgelaufene Vorschau oder ein Container-Neustart lässt sich nicht durch F5 rückgängig machen. Bei unbekanntem Lauf zuerst den Zielbestand prüfen und keinen zweiten Import anstoßen.

### Verbindungsfehler beim Einlesen

Unter /orderdesk/import werden die betroffene Phase und der Treibercode angezeigt. „Zurück zur Verbindung“ öffnet das Formular erneut. Die HTTPS-Verbindung des Browsers und die Datenbankverbindung sind unabhängig voneinander.

- HANDSHAKE_NO_SSL_SUPPORT: Der erreichte MariaDB-Server bietet kein TLS an. Nur bei einer Offline-Kopie im isolierten, geschützten Netz die Option „MariaDB über TLS mit Zertifikatsprüfung verbinden“ abwählen. Das deaktiviert die Verschlüsselung dieser Datenbankverbindung vollständig. Andernfalls einen TLS-fähigen Datenbankzugang verwenden.
- HANDSHAKE_SSL_ERROR: Zertifikatskette, Gültigkeit und Zertifikatsname für die Datenbank-IP prüfen. Keine automatische Abschaltung der Zertifikatsprüfung.
- ER_ACCESS_DENIED_ERROR: Anmeldung und für das Lesekonto freigegebenen Saltcorn-Host prüfen. ER_DBACCESS_DENIED_ERROR betrifft die Datenbank, ER_TABLEACCESS_DENIED_ERROR die genannte Tabelle.
- ECONNREFUSED oder ETIMEDOUT: Datenbank-IP, MariaDB-Port und Erreichbarkeit aus der Saltcorn-Instanz prüfen. Nicht die IP des HTTPS-Reverse-Proxys als Datenbank eingeben.

Zur Rückmeldung genügen Fehlercode und Phase. Keine Zugangsdaten oder vollständigen Serverprotokolle weitergeben.

### Automatische Zuordnung prüfen

Die feste Zuordnung ist IB → Mandant 1, GC → Mandant 2 und EU → Mandant 3. Die Auswahl „Alle drei“ steht nur bei drei eingerichteten, aktiven Ziel-IDs zur Verfügung. Der gemeinsame Lauf verarbeitet alle Belegkreise in einer Transaktion und gleicht die Gesamtzahlen für Belege, Positionen und Zahlungen ab. Ein Fehler führt zum Rollback aller drei Mandanten. Bei Einzelwahl wird nur der zugehörige Belegkreis importiert. Es ist keine vorgelagerte Aufteilung der Datenbank erforderlich. Kreisfremde Vorgänger bleiben als PARENT_ID im archivierten Originalkopf, ohne operativen Verweis über Mandantengrenzen hinweg.

Privatpersonen ohne Firma werden auch ohne eigenen Beleg als eigenständige Debitoren übernommen. Bei Master-Verknüpfungen bleiben Personennummern beim Ansprechpartner. Kontakte ohne Personennamen mit Master erhalten ersatzweise den Firmen- oder Suchnamen. Unbenannte, nicht zugeordnete Kontakte ohne Belege werden gesperrt beim Archivkonto geführt. Die Kategorie „abgeschlossen“ oder ISACTIVE = 0 setzt den jeweiligen Datensatz auf inaktiv. „laufend“, „anfrage“ und „Netzbetreiber“ bleiben bei ISACTIVE = 1 aktiv. Die gesamte Historie bleibt sichtbar.

Historische Adressen: Eine begründete manuelle Belegausnahme hat Vorrang. Danach wird BILL_TO gegen die Firmen einschließlich inaktiver Datensätze geprüft. Bei abweichender Firma müssen die hinterlegte Straße und PLZ, soweit vorhanden, zur historischen Adresse passen. Ohne eindeutigen Beleg für eine andere Firma gilt die Master-Firma beziehungsweise das eigene Konto. Die Zahl dieser Rückgriffe wird angezeigt. Der Originalkopf bleibt erhalten. Belege ohne gültigen Kontaktverweis gehen an „Historischer Datenbestand – ungeklärt“ (ARCHIV-IT-HAU). Dieses technische Konto ist inaktiv und für Mahnungen gesperrt. Es ist kein reguläres Buchhaltungskonto.

Für denselben Kontakt und dieselbe Anschrift können mehrere Belege gemeinsam mit der damaligen IT-Hau-Kundennummer bestätigt werden. Bei Abweichungen zuerst einzelne Belege per Quell-ID und Grund korrigieren. Einzelfallentscheidungen haben Vorrang. Die CLI gibt historischeVorschlaege und historischePrueffaelle zur Kontrolle aus und berechnet sie vor dem Lauf neu. Für Privatkunden unter kunden das Feld art auf „Privatkunde“ setzen und name angeben.

Kontakte bleiben je Zielmandant zugeordnet. Der gemeinsame Import legt jeden Quellartikel einmal an und hinterlegt die Firmenfreigaben am Artikel. Die Debitorennummer ist mandantenübergreifend gleich, z. B. 901547 → 11547. Firmen und Personen teilen den Nummernkreis. USER_ID ist nicht zwingend eindeutig. Die technischen IDs steuern die Verknüpfung. Doppelte Artikel- und Belegnummern bleiben unverändert. quellid kennzeichnet den Quelldatensatz. Zusätzliche Vorkommen derselben Nummer erhalten intern eine dublettenid. Es wird keine neue Rechnungsnummer vergeben. Für die Leseberechtigung auch TBL_CONTACT_CATEGORY berücksichtigen.

Die Kontaktprüfung nutzt den Master-Pfad bis zur Firma, eindeutig typisierte Beziehungen sowie eine übereinstimmende Firma mit Straße, PLZ und Ort. Nicht typisierte Beziehungen sind allein kein Beleg für ein Beschäftigungsverhältnis. Bei eigenem Firmenfeld ohne nachweisbaren übergeordneten Firmenstamm wird der Datensatz im IB/GC/EU-Profil als eigener Firmenstamm vorgeschlagen. Konflikte, Zyklen und doppelte Kontonummern sind zu prüfen.

„Alle“ zeigt auch die automatischen Zuordnungen und ihren Grund. „Zuordnungsanalyse herunterladen“ erstellt eine JSON-Auswertung aus dem eingelesenen Bestand: Summen nach Kategorie, Beziehungsrichtung und Belegart sowie Belegungs- und Eindeutigkeitszahlen möglicher Nummernfelder. Vor Weitergabe die Kategorie- und Typbezeichnungen prüfen. Keine Kontaktnamen, Einzelnummern, Anschriften, Kennwörter oder Belegtexte aus den Datensätzen. Kein Probelauf für diese Analyse erforderlich.

### Alternative: Kommandozeile

Nur gegen eine konsistente MariaDB-Offline-Kopie mit Lesekonto ausführen. Für den Import den vollständigen Pluginordner auf den Importrechner kopieren und dort im Verzeichnis saltcorn-orderdesk arbeiten. Nur in dieser Kopie die beiden Datenbanktreiber installieren. Die Mandanten-ID steht in Einrichtung → FreeFaktura-Erstimport. Verbindungen über die lokal geschützten Umgebungsvariablen ORDERDESK_MARIA_URL und ORDERDESK_PG_URL setzen. Keine Kennwörter in die Zuordnungsdatei schreiben. Die Ausgabe enthält interne IDs und muss geschützt werden.

```sh
npm ci --include=dev --ignore-scripts
node lib/import.js --hilfe
umask 077
node lib/import.js > zuordnung.json
# Zuordnung fachlich ergänzen. Erst Probelauf, dann auf freigegebener Testkopie:
node lib/import.js zuordnung.json
node lib/import.js zuordnung.json --uebernehmen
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
  "typen":{"1":{"ziel":"Auftrag"},"2":{"ziel":"Rechnung"},"3":{"ziel":"Angebot"}},
  "nummernfeld":"MANUELL",
  "belegnummern":{"701":"RE-2018-0001"},
  "artikelnummernfeld":"MANUELL",
  "artikelnummern":{"31":"A-100"},
  "artikelsteuer":{"31":19}
}
```

- mandant als Zahl 1, 2 oder 3 für den einzelnen Zielmandanten setzen. Für den gemeinsamen IB/GC/EU-Lauf im JSON "mandant": "alle" verwenden. Die Ziel-IDs sind fest vorgegeben. belegkreis im erzeugten Plan leer lassen. Vor der Übernahme stets den Probelauf durchführen.
- Für 90xxxx wird im Import immer die 1xxxx-Regel verwendet. Eine abweichende manuelle Nummer stoppt den Import. debitorAusKundennummer für andere Nummernkreise auf false lassen, außer wenn eine 1:1-Übernahme ausdrücklich gewollt ist. Nummern als JSON-Zeichenfolgen angeben.
- Die Schlüssel unter kunden sind die technischen Kontakt-IDs der bestätigten Kundenkonten. nummer ist die bisherige Kundennummer (Kimai / Facility) als Text. Ein Firmenname aus COMPANY oder der Zuordnung ist erforderlich. Weitere optionale Felder: name, anschrift, email und ziel. Eine Firma nur einmal definieren.
- Jede übrige Kontakt-ID muss unter kontakte ausdrücklich entschieden werden. kunde ist die technische ID der zugehörigen Firma. nummer ist die alte Personennummer, nicht das neue Konto. Optional anrede, titel, briefanrede, abteilung, position, funktion, email, telefon und mobil zuordnen. TITLE, SALUTATION und eindeutige Anredetexte aus GENDER werden vorbelegt. Automatisch werden nur eindeutig typisierte Einzelwerte aus CONTACT_PHONE übernommen. Bei mehreren Treffern oder unbekannten Typen die Zuordnung ergänzen; Rohwerte bleiben im Archivfeld alt erhalten. nurArchiv belässt den Kontakt außerhalb des operativen Imports; betroffene Belege benötigen dann eine bestätigte Ausnahme.
- kontakte_pruefen enthält Kontakt-ID, Master-ID und Kategorie-ID. beziehungen enthält Parent, Related und Typ-ID. Das sind Prüfhilfen, keine automatisch freigegebenen Zuordnungen. ausnahmen hat je Altbeleg-ID Vorrang, etwa bei Firmenwechsel. Fehlende Konten oder unklare Bezüge stoppen den Lauf.
- Für jede verwendete Belegart ziel festlegen. Historische Aufträge mit dem Ziel Auftrag erscheinen in der Auftragsliste, andere Arten unter Rechnungen. Alle sind gesperrt. Nummernfelder ID, USER_ID oder MATCHCODE nur verwenden, wenn an Originalen bestätigt. Bei MANUELL Nummern je ID liefern. Bei Bedarf Einzelüberschreibungen angeben. Historische Nummern müssen je Zielart eindeutig sein.
- Beträge, Positionen, Merkmale, Texte, Zuschläge, Zahlungen und Vorgänger werden mit Originalwerten übernommen. Kommunikationsrohdaten und Positionsmerkmale stehen im jeweiligen alt-Feld. Fremde Dateien werden nicht kopiert. Die Originaldatenbank und das Originalarchiv bleiben erforderlich. Keine automatische Übernahme alter offener Posten in aktive Mahnläufe oder alter Aufträge zur Abrechnung.

## Abnahme vor einem Echtbetrieb

Zeilen, Zuordnungen, Beträge und Originaldokumente nach der Übernahme abgleichen. Offene Altforderungen bis zur abgestimmten Überleitung im Altsystem nachhalten. Nur ein führendes System je Rechnung.

Im Quellpaket laufen mit node --test --test-concurrency=1 test/*.test.js die Rechentests. Für die Integrationsprüfungen ORDERDESK_TEST_URL ausschließlich auf eine leere PostgreSQL-Testdatenbank mit installierten orderdesk_-Tabellen setzen. Die Tests laufen mit synthetischen Daten und Rollback. Zusätzlich in der eigenen Testumgebung Rechte, Beleglayout, Nummernwechsel, gleichzeitige Bedienung, Wiederherstellung und SMB testen.

Nicht enthalten sind kumulative Schlussrechnungen, automatischer Versand, Bankabruf, unbeaufsichtigte Serienläufe und unveränderbare externe Langzeitarchivierung. Die eingebauten Sperren sind Anwendungsregeln, keine Zertifizierung. Vor Produktivfreigabe Pflichtangaben, Steuerfälle, Archivierung, Berechtigungen und benötigte Ausgabeformate fachlich abnehmen.
