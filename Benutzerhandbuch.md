# Auftragsverwaltung | Benutzerhandbuch

orderDesk 1.0.0 · Stand 31.12.2026 · Für Sachbearbeitung und Buchhaltung

**Wo fange ich an?** Für einen neuen Vorgang öffnen Sie die Debitorenakte. Gibt es bereits ein Angebot oder einen Auftrag, öffnen Sie stattdessen diesen Beleg und erzeugen daraus den Folgebeleg. So bleibt die Kette nachvollziehbar und eine Leistung wird nicht versehentlich doppelt berechnet.

## Belegansicht in Version 1.0.0

Unter der Überschrift stehen Beleganschrift, Betreff und Belegdaten in einem hellgrünen Feld. Die Anschrift stammt aus dem Beleg. Der verlinkte Debitor öffnet die aktuelle Akte.

- Gelb: Entwurf, offen, teilbezahlt oder zu prüfen.
- Blau: festgeschrieben, erstellt oder laufende Frist. „Fest“ bedeutet nicht automatisch bezahlt.
- Grün: beispielsweise beauftragt, abgerechnet, bezahlt oder versandt.
- Rot: beispielsweise storniert, gesperrt oder abgelehnt. Grau kennzeichnet weitere Zustände wie Archiv.
- Das blaue Kennzeichen „Import“ zeigt die Herkunft aus dem Altbestand, unabhängig vom Status. Bei neuen Belegen bleibt die Spalte leer.

## Einrichtung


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


## Häufige Arbeitsschritte

- **Aktuelle Debitoren:** Neu angelegte oder zuletzt verwendete Debitoren stehen oben. Öffnen Sie die Beleggeschichte. Die Beleggeschichte beginnt mit dem jüngsten Beleg. Öffnen Sie die zugehörige Datei direkt in der Spalte „Datei“. Entwürfe ohne gespeicherte Datei bleiben in derselben Liste. Ein Kontroll-PDF ist kein importiertes Original.
- **Folgebeleg:** Prüfen Sie die einzeln aufgeführten Positionen. Beim Auftrag sehen Sie die Angebotsmenge. Für die Rechnung vergleichen Sie die beauftragte, bereits abgerechnete und noch offene Menge. Tragen Sie unter „Jetzt abrechnen“ nur die Menge der aktuellen Rechnung ein. Mit 0 lassen Sie die Zeile aus.
- **Mehrmenge:** Bei 5 beauftragten und 2 bereits abgerechneten Stunden sind 3 offen. Tragen Sie 4 ein, warnt orderDesk vor 1 zusätzlichen Stunde. Prüfen und bestätigen Sie die Abweichung vor dem Festschreiben. Der Auftrag ändert sich nicht. Turnusvorschläge behalten ihre eigene Periodenprüfung.
- **Entwurf wieder öffnen:** Öffnen Sie das verworfene Angebot, den Auftrag oder die Rechnung und wählen Sie „Entwurf reaktivieren“. Bei einem inzwischen geschlossenen Vorgänger oder einem konkurrierenden Entwurf prüfen Sie zuerst die Belegkette. Festgeschriebene und importierte Belege lassen sich so nicht ändern.
- **Druck:** Neue PDF-Ausgaben verwenden schwarze Schrift. Die Spalte für den Leistungstext ist breiter. Vorhandene PDF-Dateien und das gewählte Briefpapier bleiben unverändert.

## Artikel und Leistungen einrichten

Die Liste startet mit aktiven Artikeln. IT-Hau-Artikel finden Sie unter „Inaktiv“. Für bereits gespeicherte Positionen und deren Übernahme in Folgebelege ist keine Aktivierung nötig. Für eine neue Auswahl aus dem Katalog, auch in einem bestehenden Entwurf, aktivieren Sie den passenden Artikel und prüfen die Firmenfreigabe. Im Artikelstamm können Sie eine Einheit auswählen oder einen eigenen Begriff eingeben.

1. Als Administrator „Artikel aus CSV importieren“ öffnen und die Vorlage herunterladen. Speichern Sie die Datei als UTF-8 mit Semikolon, höchstens 500 KB und 2.000 Datenzeilen.
2. Füllen Sie Nummer, Name, Einheit, Preis (netto) und Steuer (Prozent) aus. Verwenden Sie für Dezimalpreise mit Komma das Semikolon als Feldtrenner. Beispiel:

```csv
Nummer;Name;Einheit;Preis;Steuer;NK;Firmen;GueltigAb;Langtext;Aktiv
BER-100;Beratung;Std.;125,50;19;Nein;IBV|GC;01.01.2027;Fachberatung;Ja
```

3. Trennen Sie Firmenkürzel mit | oder lassen Sie das Feld leer und markieren Sie die Firmen im Dialog. Ohne Angabe gilt Aktiv = Ja und NK = Nein.
4. Wählen Sie die Datei und klicken Sie auf „Artikel importieren“. Der Import legt ausschließlich neue Artikel an. Bei Fehlern wird keine Zeile übernommen. Korrigieren Sie den gemeldeten Datensatz und laden Sie die vollständige Datei erneut hoch.

## Debitoren, Ansprechpartner und Rechnungsadresse

1. **Debitoren:** Suchen Sie nach Firmenname, Kundennummer oder Debitorennummer. Jeder Debitor hat eine gemeinsame Akte. Die Beleggeschichte nennt je Dokument den Aussteller und zeigt nur freigegebene Firmen. Unter „Beleg anlegen“ wählen Sie den gewünschten Aussteller über die Schaltfläche mit Firmenkürzel.
2. **Debitor bearbeiten:** Bei Firmen genügt der Firmenname. Anrede, Titel, Vorname und Nachname sind nur bei Privatkunden sichtbar. Für Firmen erfassen Sie die Personen unter „Ansprechpartner“. Eine dort gepflegte Briefanrede lässt sich im Beleg übernehmen.
3. **Rechnungsanschrift:** Standard ist die Stammanschrift. Wählen Sie „Abweichende Rechnungsanschrift“ z. B. für eine zentrale Buchhaltung. Geben Sie Straße, PLZ, Ort und Land an. Ein leerer Rechnungsname übernimmt beim Speichern den Stammnamen. Zur Rückkehr zur normalen Anschrift „Stammanschrift“ wählen und speichern.
4. **Kontrolle:** Diese Adressen gehören zum gemeinsamen Debitor. Angebot und Auftrag verwenden die Stammanschrift, neue Rechnungen einschließlich Serienentwürfen die Rechnungsanschrift. Prüfen Sie schon vorhandene Entwürfe separat. Bei elektronischen Rechnungen müssen Druckanschrift und strukturierte Adresse übereinstimmen.

### Nummern, Kommunikation und Anrede

- **Kunden- und Personennummer:** orderDesk vergibt beim Speichern die nächste freie Nummer in einer gemeinsamen Folge. Beispiel: Firma 905447, Ansprechpartner 905448, nächster Debitor 905449. Die separate Buchhaltungsnummer der ersten Firma lautet 15447. Die Nummern sind nicht frei einzugeben.
- **E-Mail:** Tragen Sie am Debitor die Kommunikations-E-Mail für Angebote und die Rechnungs-E-Mail für Rechnungen ein. Fehlt die Rechnungs-E-Mail, nutzt die Rechnung die Kommunikationsadresse. Die Eingabe löst keinen Versand aus.
- **Person:** Wählen Sie Anrede und Titel und prüfen Sie den Vorschlag unter „Briefanrede“. Mit „Eigene Briefanrede“ können Sie abweichen. Telefon und Mobilnummer gehören zur Person, zum Beispiel +49 7121 12345-0. Bei einem Eingabefehler korrigieren Sie das genannte Feld.
- **Beleg:** „Für neue Dokumente vorauswählen“ legt bei diesem Aussteller eine Person als Vorschlag fest. Beim Anlegen können Sie eine andere Person oder „Keine persönliche Anrede“ wählen. Im Entwurf ist die Auswahl auch unter „Kopf bearbeiten“ möglich. Spätere Änderungen der Person verändern den gespeicherten Belegtext nicht.

### Rabatt/Zuschlag

Geben Sie den Prozentsatz ohne Prozentzeichen ein. Bei 100,00 EUR Netto-Einzelpreis ergeben -10 einen Preis von 90,00 EUR, +10 oder 10 einen Preis von 110,00 EUR. Mit 0 bleibt der Preis unverändert. Die Menge wird mit dem angepassten Preis multipliziert. Für markierte Leistungen berechnen sich die Nebenkosten aus diesem Positionswert vor Umsatzsteuer.

## Artikel und Optionen im Angebot

1. **Artikel und Leistungen → Bearbeiten:** Artikelbezeichnung und Langtext getrennt erfassen. Bei „Änderungen ab“ den ersten Geltungstag im Kalender wählen. Beispiel: 100 EUR bis 31.12.2026 und 110 EUR ab 01.01.2027. Speichern Sie die Änderung mit Beginn 01.01.2027. Die Liste zeigt den gespeicherten Stand mit Datum. In „Historie“ sind ältere Fassungen sichtbar.
2. **Aus Artikelstamm:** Maßgeblich ist das Belegdatum bei der Auswahl, nicht der Tag der Eingabe. Bei mehreren Fassungen mit gleichem Beginn gilt die zuletzt gespeicherte. Bestehende Positionen ändern sich nicht. Nach Änderung des Belegdatums bei Bedarf eine Position neu auswählen.
3. **Langtext:** Der Artikel-Langtext bleibt der Position zugeordnet. Nur das Angebot druckt ihn. Für zusätzliche Hinweise „Text …“ an der Leistung verwenden. Neue Notizen sind intern. „Mitdrucken“ gibt den Text aus, „Nur intern“ blendet ihn wieder aus.
4. **Nummern:** Leistungen und Bedarfspositionen erhalten automatisch eine Nummer. Überschriften und Texte brauchen keine. In Folgebelegen bleiben die Nummern bestehen. Eine Teilrechnung darf etwa Position 1 und 3 enthalten.
5. **Bedarf:** Im Angebot die Positionsart „Bedarfsposition“ wählen. Menge und Einzelpreis sind sichtbar, der Gesamtpreis ist 0,00 EUR. Im Auftragsentwurf die Position verbindlich übernehmen oder als Bedarf belassen.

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

## Druckhintergrund und Altbelege

1. Unter „Einrichtung → Firmen“ als Administrator den Aussteller öffnen und „Bearbeiten“ wählen. „Druckhintergrund“ erlaubt nur „Blanko (ohne Hintergrund)“ oder eine PDF aus „Dateien → orderdesk/“. Bei „Neu auswählen“ die bisherige Einstellung ersetzen. Für GC beispielsweise gc_bg_briefbogen.pdf auswählen.
2. Speichern. Bei PDF „Druckhintergrund prüfen“ öffnen. Anschließend einen Entwurf in der Vorschau kontrollieren. Bei Blanko entfallen Logo und Hintergrundgrafik, nicht die Absenderangaben. Wird die PDF ausgetauscht, gilt die aktuelle Datei für die nächste Festschreibung. Bei fehlender oder ungeeigneter Vorlage die Datei wiederherstellen oder eine andere Einstellung speichern. Bereits festgeschriebene PDFs bleiben unverändert.
3. Importierte Belege behalten ihre historischen Angaben. „Import-Dokument als PDF“ liefert einen Kontrollauszug, keine Neuausstellung mit aktuellem Briefpapier.

## Vom Angebot zur Rechnung

1. Im offenen Angebot „Auftrag aus Angebot erstellen“ wählen. Die ausstellende Firma bleibt fest. Im Auftragsentwurf unter „Kopf bearbeiten“ Einleitung oder Hinweis ändern. Um einen Text zu entfernen, das Feld vollständig leeren und speichern. Die beiden Firmentexte lassen sich für diesen Beleg ebenfalls leeren. Der Ursprungsbeleg bleibt erhalten.
2. Nach Festschreibung „Rechnung erstellen“ öffnen. Bei Bedarf steht die Menge auf 0. So entfällt die Zeile in dieser Rechnung. Bei tatsächlichem Aufwand etwa 1,5 Stunden eintragen. Bei 100,00 EUR je Stunde ergeben sich 150,00 EUR netto vor Rabatt und NK.
3. Rabatt/Zuschlag je Leistung in % erfassen und NK mit Ja oder Nein festlegen. Der gemeinsame Satz steht unter „Nebenkosten festlegen“. Bei 375,00 EUR und Eingabe -10 für 10 % Rabatt verbleiben 337,50 EUR. Die Zeile „Nebenkosten 5 % aus 337,50 EUR“ weist 16,88 EUR unter der Netto-Honorarsumme aus. Ohne Nebenkosten 0 % wählen.
4. Vor der Freigabe beide Seiten der PDF-Vorschau prüfen. Eine Fortsetzung ist keine weitere Leistung. Bei falschen Registerdaten oder Ansprechpartnern die Administration informieren. Im Verlauf kennzeichnet das Kürzel aus dem Benutzerkonto die bearbeitende Person.

## Wenn sich ein Entwurf nicht festschreiben lässt

Unter „Vor der Festschreibung prüfen“ stehen die betroffenen Kopffelder. Nach der Korrektur speichern und die Vorschau erneut öffnen.

- **Empfänger fehlt:** Im Entwurf „Kopf bearbeiten“ öffnen und die Anschrift unter „Empfänger“ eintragen. Eine Änderung am Debitor überschreibt bestehende Beleganschriften nicht.
- **Datum in der Zukunft:** Datum kontrollieren. Ist es beabsichtigt, den Entwurf bis zu diesem Tag stehen lassen.
- **Fälligkeit oder Leistungszeitraum:** „Fällig am“ darf nicht vor dem Rechnungsdatum liegen. Für einen einzelnen Leistungstag bei „Von“ und „Bis“ dasselbe Datum wählen.
- **Firmenname fehlt:** In der Einrichtung den Namen der ausstellenden Firma ergänzen. Den Druckhintergrund nur bei einem entsprechenden Hinweis prüfen.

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

## Turnuspositionen einzeln prüfen

Im Import ist die Regelmenge bereits die Summe pro Rechnungsintervall. Eine Überwachungsregel mit 3 Einheiten für 3 Monate entspricht rechnerisch 1 Einheit monatlich, nicht 3 je Monat. Bei dieser Regel können Sie vor der Aktivierung zwischen monatlicher, quartalsweiser, halbjährlicher und jährlicher Abrechnung wählen. Die historische Rechnung bleibt unverändert.

Die Spalte „Abgleich“ markiert unklare Zuordnungen, fehlende Leistungszeiträume, Lücken, Überschneidungen und Mengenabweichungen. Das letzte importierte Rechnungsdatum der Firma ist keine Vollständigkeitsbestätigung. Gleichen Sie spätere Rechnungen ab, auch wenn die letzte Menge passt. Die Bestätigung dokumentiert den ersten offenen Tag je Position und wird protokolliert. Bereits aktivierte Pläne werden nicht rückwirkend umgestellt.

Unter Aufträge → Positionsplan prüfen die aufklappbare Rechnungshistorie je Leistung öffnen. Belegnummer, Datum, Menge, Preis und den Zeitraum im Rechnungstext vergleichen. Eine Jahresrechnung kann mehrere Quartale zusammenfassen. Fehlende Hinweise bedeuten nicht, dass noch eine Rechnung zu stellen ist.

Nur noch laufende Positionen markieren und je Auswahl den ersten offenen Periodenbeginn angeben. Auch externe Rechnungen, Stornos, Gutschriften und spätere Geschäftsjahre prüfen. Ohne gesicherten Anschlusszeitraum die Regel nicht aktivieren. Die Einzelaktivierung allein erstellt keine Rechnung. Den Entwurf unter Rechnungsvorschläge prüfen, bevor er festgeschrieben wird.

## Bestellnummer und Zahlung unterscheiden

- **Externe Referenz / Bestellnummer:** Im Rechnungsentwurf unter „Kopf bearbeiten“ eintragen. Die Referenz erscheint im PDF und als Bestellreferenz der E-Rechnung. Sie ersetzt nicht die Käuferreferenz oder Leitweg-ID.
- **Buchungsreferenz:** Beim Zahlungseingang die eindeutige Bankumsatz-ID oder eine eindeutige Kontoauszugs- und Zeilennummer verwenden. Dieselbe Referenz wird auf derselben Rechnung nicht zweimal angenommen. Bei zwei Teilzahlungen zwei verschiedene Referenzen verwenden.
- **Offene Posten:** Suchen Sie nach Rechnung, Debitor, Bestellnummer, Facility oder Projekt. Die Liste zieht Zahlungen und verrechnete Gutschriften ab. „Überfällig“ bedeutet nicht automatisch „mahnfähig“. Unklare Zahlungskennzeichen separat unter „Import: Zahlung prüfen“ klären.

## Bestehende Faktura-Vorgänge fortführen

- **Mahnen:** Unter „Offene Posten“ eine offene oder teilbezahlte Importrechnung öffnen. In „Mahnwesen freigeben“ ursprüngliche Fälligkeit, Empfänger, Rest, letzte Mahnstufe und gegebenenfalls letzte Frist mit dem Original abgleichen. Stufe 0 bedeutet kein Schreiben, 1 Zahlungserinnerung, 2 erste Mahnung, 3 zweite Mahnung, 4 letzte Mahnung. Erst nach Freigabe greift das normale Mahnwesen mit Sperren und Fristen. Der Versand bleibt manuell.
- **Wiederholungen:** Unter „Aufträge → Import: Intervalle prüfen“ den Auftrag öffnen. Vergleichen Sie die Regel je Artikel mit der letzten verknüpften Rechnung und allen späteren Rechnungen. Die Faktura-Angabe ist kein Beweis für einen laufenden Vertrag. Drei Einheiten je Quartal und zwölf Einheiten je Jahresrechnung können dieselbe Leistung betreffen. Bei Abweichungen nicht ungeprüft aktivieren.
- **Freigabe:** „Positionsplan prüfen“ öffnen, nur laufende Positionen markieren und je Position den ersten noch offenen Periodenbeginn wählen. Alle gewünschten Positionen zusammen bestätigen. Gesperrte oder beendete Leistungen nicht erneut abrechnen. „Rechnungsvorschläge“ zeigt jeweils die nächste Gruppe mit gleichem Beginn und Turnus. Erst das Festschreiben schaltet zur nächsten Gruppe weiter. Die Serie kann pausiert oder beendet werden.
- **Zuordnung:** Die frühere Kennung 2008-17 bleibt als vollständige Projektnummer erhalten, auch auf späteren Rechnungen. Aus dem Matchcode 0157-21 wird die Facility-Nr. [0157], aus EU26-012 die Projektnummer EU26-012. Der ursprüngliche Betreff bleibt erhalten.

## Debitorenliste lesen

Suchen Sie nach Kundennummer, Name, PLZ, Ort oder E-Mail. Nummer und Name öffnen die Akte. „Kontakte“ zählt Ansprechpartner aus den zugänglichen Firmen, denselben importierten Kontakt nur einmal. AN steht für Angebote, AU für Aufträge, Re für Rechnungen und MA für Mahnungen. Entwürfe und verworfene Belege zählen nicht mit.

„Ja“ unter Mahnsperre öffnet die betroffenen Firmen mit dem jeweiligen Grund. „Nein“ bedeutet, dass in den sichtbaren Debitorenakten keine Sperre gesetzt ist. Einzelne Rechnungen können trotzdem gesperrt sein.

## Der Weg eines Vorgangs

| Ausgangspunkt | Aktion | Ergebnis |
|---|---|---|
| Debitoren | Beim passenden Aussteller „Angebot“ wählen | Entwurf mit Empfänger |
| Offenes Angebot | „Auftrag aus Angebot erstellen“ | Auftrag derselben Firma |
| Offener Auftrag | „Rechnung erstellen“ | Entwurf mit noch offenen Mengen |
| Regelauftrag | Rechnungsvorschläge → „Entwurf erstellen“ | Rechnung für die nächste fällige Periode |
| Rechnungsentwurf | Prüfen und „Festschreiben“ | Verbindliche Rechnung mit Nummer und Fälligkeit |
| Gestellte Rechnung | Zahlung erfassen oder Gutschrift verrechnen | Offener Betrag sinkt |
| Offener Rest nach Fristablauf | Mahnwesen → Rechnung öffnen | Zahlungserinnerung oder nächste Mahnstufe |

**Kurzweg:** Ohne Angebot können Sie in der Debitorenakte direkt einen Auftrag anlegen. Eine Direktrechnung ist ebenfalls möglich, rechnet aber keinen vorhandenen Auftrag ab. Wenn ein Auftrag besteht, nutzen Sie deshalb dessen Schaltfläche „Rechnung erstellen“.

„KD-Nr.“ ist die Kundennummer. Beim Anlegen und Bearbeiten stehen Nummern, Art und Status oben. Prüfen Sie darunter die Rechnungsanschrift, Person und Kontakt sowie die Abrechnung. Bei der Mahnsperre ist die betroffene Firma angegeben.

## Orientierung und Datumswahl

Öffnen Sie das Saltcorn-Menü **Auftragsverwaltung**. Dort finden Sie Debitoren, Angebote, Aufträge, Rechnungsvorschläge, Rechnungen, Mahnwesen, Artikel und Leistungen sowie für Administratoren die Einrichtung.

- **Suchen:** Beim Laden der Liste können Sie direkt tippen. Bestätigen Sie den Suchtext mit der Eingabetaste oder „Suchen“. Das Auswahlfeld direkt dahinter filtert sofort und übernimmt auch einen gerade eingegebenen Suchtext. „Alle Status“ entfernt nur die Statuseinschränkung. Bei Debitoren und Artikeln wählen Sie Aktiv oder Inaktiv, bei offenen Posten den Mahnstatus und in Beleglisten den Belegstatus.
- **Im Beleg:** „Bezug“ zeigt die Vorgänger, „Folgebelege“ die daraus entstandenen Belege. Über die Belegnummer öffnen Sie den Vorgang, über „Datei“ die jeweilige Ausgabe. Der Kundenname führt zur Akte. Bei mehreren Dokumentstatus können Sie im Abschnitt „Dokumente“ die Einträge nach Status filtern.
- **Eingaben:** Ein roter Stern markiert Pflichtfelder. Klicken Sie auf ein Datumsfeld, um den Kalender zu öffnen. „Heute“ setzt den aktuellen Berliner Kalendertag. Bei optionalen Feldern entfernt „Leeren“ die Begrenzung.
- **Datum:** 05.01.2027 bedeutet 5. Januar 2027. Neue Pflichtdaten sind mit heute vorbelegt. Gespeicherte Daten, errechnete Fälligkeiten und Serienperioden haben Vorrang. Ein unbefristeter Auftrag benötigt kein Enddatum.

## Beleggeschichte und offene Beträge

**Offen im Auftrag:** Sind von 5 Stunden bereits 6 abgerechnet, zeigt die Position −1 Stunde. Bei einem Netto-Einzelpreis von 100,00 EUR sind das −100,00 EUR vor Nebenkosten und Umsatzsteuer. Der Betrag berücksichtigt den Positionsrabatt oder Zuschlag. „Abgerechnete Mengen“ steht oberhalb von „Aktionen“. Hier sehen Sie auch Mindermengen, vollständig abgerechnete Positionen und abgerechneten Bedarf. Für die nächste Teilrechnung ist 0 vorbelegt. Die Übermenge erzeugt keine automatische Gutschrift.

**Offen beim Debitor:** In der Debitorenakte zeigt die Tabelle „Aussteller“ in der Spalte „Offen“ den noch ausstehenden Bruttobetrag je Firma. Zahlungen und verrechnete Gutschriften mindern den Betrag. Entwürfe, stornierte Rechnungen und ungeklärte Importzahlungen zählen nicht dazu.

Unter „Beleggeschichte“ stehen Dokumententyp und Belegdatum in eigenen Spalten. Wählen Sie zum Beispiel nacheinander GC, Rechnung und Fest. Jede Auswahl aktualisiert die Liste sofort und behält die anderen Filter bei. Die drei Filter wirken zusammen und ändern weder den offenen Betrag noch die Firmenzuordnung. „Fest“ bezeichnet den Belegstatus, nicht den Zahlungseingang. „Filter zurücksetzen“ zeigt wieder alle freigegebenen Belege dieses Debitors.

## Debitor und Aussteller unterscheiden

**Beispiel:** Die Mustertechnik GmbH ist Ihre Kundin und erhält die Rechnung. IBV ist Ihre eigene Firma und stellt die Rechnung aus. Die gemeinsame Kundenakte ist nicht auf IBV beschränkt, der einzelne Beleg dagegen schon.

1. Unter **Debitoren** zuerst nach dem Namen oder der Kundennummer suchen. Erst wenn die Suche keinen passenden Treffer liefert, „Debitor anlegen“ wählen.
2. Firma oder Privatkunde festlegen. Namen, Anschrift, Kundennummer und Zahlungsziel prüfen. Bei einer Firma den Ansprechpartner getrennt erfassen. Er kann die Briefanrede liefern, ohne die Firma als Empfängerin zu ersetzen.
3. In der Akte die Debitorennummer für die Buchhaltung kontrollieren. Beispiel: Zur Kundennummer 901547 gehört die Debitorennummer 11547. Sie gilt firmenübergreifend. In der Liste genügt die Kundennummer.
4. Rechnungsformat und gegebenenfalls Käuferreferenz bzw. Leitweg-ID prüfen. Bei inaktiven Kunden zuerst den Status klären, nicht einfach eine zweite Akte anlegen.
5. Unter **Beleg anlegen** die Zeile des richtigen Ausstellers wählen. Ein IBV-Angebot kann nur zu einem IBV-Auftrag führen. Bei falscher Firma den Entwurf verwerfen und in der richtigen Zeile neu beginnen.

## Angebot erfassen und entscheiden

1. Bei IBV „Angebot“ wählen, Betreff „Wartung Dezember“ und Belegdatum prüfen, dann „Entwurf anlegen“.
2. Mit **Kopf bearbeiten** Anschrift, Anrede, Einleitung, Bearbeiter und Zeichen prüfen. Ein Leistungszeitraum ist hier noch nicht erforderlich.
3. Zwei Stunden Wartung zu je 100,00 EUR netto und 19 % Steuer erfassen. Ohne Rabatt oder Nebenkosten ergeben sich 200,00 EUR netto, 38,00 EUR Steuer und 238,00 EUR brutto.
4. Überschriften gliedern die Leistungen. Eine Textposition gehört unter die zugehörige Leistung und benötigt weder Menge noch Einheit oder Preis. Entscheiden Sie, ob der Text gedruckt wird oder intern bleibt. Mit den Pfeilen ändern Sie die Reihenfolge. Prüfen Sie das Ergebnis in der Vorschau.
5. **Festschreiben** und „Verbindlich festschreiben“ wählen. Erst jetzt wird die endgültige Nummer vergeben. Das Dokument öffnen und dem Kunden übermitteln.
6. Bei Zusage „Auftrag aus Angebot erstellen“ wählen, den neuen Entwurf prüfen und festschreiben. Gibt es schon einen Folgeauftrag, „Auftrag öffnen“ verwenden. Bei Absage stattdessen „Angebot ablehnen“ wählen und Datum sowie Person dokumentieren.

**Artikel fehlt?** Unter „Artikel und Leistungen“ prüfen, ob der Artikel aktiv und für IBV freigegeben ist. Ein Artikel wird einmal angelegt und für die gewünschten Firmen freigegeben. Spätere Preisänderungen im Stamm ändern bereits übernommene Positionen nicht rückwirkend.

### Bearbeitung eines importierten Angebots

**Fehlende Position:** Im Auftragsentwurf „Positionen aus Angebot ergänzen“ öffnen. Im Rechnungsentwurf „Positionen aus Auftrag ergänzen / Angebot“ verwenden. Die Auswahl holt zugehörige Textzeilen mit. Eine nur angebotene Leistung erst nach Auftragsklärung als Nachtrag bestätigen. Eine ganz neue Leistung in einer auftragsbezogenen Einzelrechnung ausdrücklich als Zusatzleistung bestätigen.

**Auftrag stornieren:** Zuerst offene Rechnungsentwürfe verwerfen und gestellte Teilrechnungen klären. Den offenen Einzelauftrag mit Begründung stornieren. Gibt es keinen weiteren aktiven Auftrag, erneut das ursprüngliche Angebot öffnen und daraus einen neuen Auftrag erstellen.

Bei einer Leistung finden Sie „Ändern“, „Text …“ und „Entfernen“ vor den Pfeilen zum Verschieben. Eine mit „Bedarfsposition · nicht summiert“ gekennzeichnete Leistung wird mit Menge, Einheit und Einzelpreis angezeigt. Sie erhöht die Angebotssumme nicht und wird nicht automatisch berechnet.

Wenn die Überarbeitung bereits vor Version 0.20.2 begonnen wurde, prüfen Sie „Optionale Positionen übernehmen“. Vergleichen Sie die angezeigte Liste mit dem Original. „Fehlende Positionen ergänzen“ fügt diese Optionen dem Entwurf hinzu, ohne bestehende Positionen zu ersetzen. Auch zuvor bewusst entfernte Optionen können in dieser Liste erscheinen. Prüfen Sie anschließend Reihenfolge, Einzelpreise und Druckvorschau.

## Auftrag abrechnen

### Einmalige Leistung oder Teilrechnung

1. Unter **Aufträge** den offenen Auftrag auswählen und „Rechnung erstellen“ öffnen. Die noch abrechenbaren Mengen sind vorbelegt.
2. Für die vollständige Wartung beide Stunden übernehmen. Wollen Sie erst eine Stunde berechnen, tragen Sie 1 ein. Eine 0 lässt eine ganze Position für später offen.
3. Den tatsächlichen Leistungszeitraum wählen. Für einen Einsatz am 01.12.2026 stellen Sie „Von“ und „Bis“ auf 01.12.2026. Für mehrere Tage wählen Sie beispielsweise 01.12.2026 bis 03.12.2026. Das Ende darf nicht vor dem Beginn liegen.
4. Den Entwurf öffnen und prüfen. Existiert schon ein Rechnungsentwurf, bearbeiten Sie diesen weiter. Vor einer weiteren Teilrechnung zunächst den bisherigen Entwurf abschließen oder verwerfen.

**Weitere Rechnung:** Auch bei Status „Abgerechnet“ können Sie über „Rechnung erstellen“ weitere Leistungen der Auftragspositionen abrechnen. Geben Sie nur die zusätzliche Menge ein. Prüfen Sie die Warnung und bestätigen Sie die Mehrmenge vor dem Festschreiben. Nach dem Abschluss sind keine weiteren Rechnungen aus diesem Auftrag möglich.

„Auftrag abschließen“ beendet einen Vorgang bewusst, etwa wenn Restleistungen entfallen. Prüfen Sie vorher alle offenen Mengen. Erfassen Sie Datum und Person. Ein Abschluss beendet auch einen laufenden Turnus, ersetzt aber keine Rechnung und keinen Zahlungseingang.

### Wiederkehrende Leistung

1. Den Turnus im Angebot oder Auftragsentwurf je Leistung einstellen. Bei einem bereits offenen Auftrag ohne Positionsplan und ohne reguläre Abrechnung „Regelauftrag einrichten · je Position“ wählen.
2. Pro Leistung den ersten noch nicht berechneten Zeitraum angeben. Beispiel: 01.01.2027, Intervall 1, Zeitraum Monate. Einmalige Leistungen auf 0 lassen.
3. Bei einem bereits festgeschriebenen Auftrag „Aktivieren“ wählen. Bei übernommenen Aufträgen frühere Rechnungen vorab abgleichen.
4. Unter **Rechnungsvorschläge → Fällige Vorschläge und Übergangsentwürfe** den Vorschlag für 01.01.2027 bis 31.01.2027 prüfen. „Entwurf erstellen“ oder bei vorhandenem Entwurf „Entwurf öffnen“ wählen.
5. Die Periode folgt dem Turnus. Sie wird nicht frei überschrieben. Nach dem Festschreiben rückt die nächste Periode nach. Vorschläge werden nicht automatisch versandt.

## Rechnung prüfen, festschreiben und versenden

Die PDF-Schriften werden je Firma eingerichtet. Vorhandene Dokumente behalten ihr bisheriges Druckbild.

**Belegdatum, Leistung und Fälligkeit sind verschiedene Angaben.** Im Beispiel findet die Wartung am 01.12.2026 statt. Bei einem Rechnungsdatum vom 02.12.2026 und 14 Tagen Zahlungsziel ist der 16.12.2026 die Fälligkeit. Wenn Sie das Belegdatum im Entwurf ändern, kontrollieren Sie auch „Fällig am“.

1. Firma, Debitor, Empfänger, Leistungstag, Mengen, Netto, Steuer, Nebenkosten und Brutto vergleichen. Frühere Leistungsangaben wie „Dezember“ anhand des Auftrags im Kalender konkretisieren.
2. „Interne Druckvorschau“ oder bei reiner XRechnung den XML-Entwurf prüfen. Bei PDF auf Anschrift im Brieffenster, Briefbogen und Zusatztexte achten.
3. Festschreiben und unter **Dokumente** die endgültige Datei öffnen. Das für den Kunden vorgesehene Dokument über den vereinbarten Weg verschicken, nicht die Vorschau. Festschreiben allein ist kein Versandnachweis.

## Zahlungen und Korrekturen

Öffnen Sie **Rechnungen → gewünschte Rechnung → Zahlungen und Mahnen**. Vergleichen Sie vor jeder Buchung den Bankbeleg und die vorhandenen Einträge.

| Vorgang im Beispiel | Veränderung | Noch offen |
|---|---:|---:|
| Rechnung | 238,00 EUR | 238,00 EUR |
| Teilzahlung am 10.12.2026 | −100,00 EUR | 138,00 EUR |
| Gutschrift über 20,00 EUR netto zuzüglich 19 % Steuer | −23,80 EUR | 114,20 EUR |
| Spätere Restzahlung | −114,20 EUR | 0,00 EUR |

- **Bankzahlung:** „Zahlung erfassen“ wählen. Bruttobetrag, tatsächliches Zahlungsdatum und Buchungsreferenz eintragen. Bei Teilzahlung nur den eingegangenen Betrag buchen.
- **Preisminderung:** Auf der betroffenen Rechnung „Gutschrift erstellen“ wählen. Grund und positiven Nettobetrag beim richtigen Steuersatz eintragen, Vorschau des Rests prüfen und „Gutschrift festschreiben und verrechnen“ wählen. Die Gutschrift mindert sofort den offenen Betrag. Sie ist als Verrechnung gekennzeichnet, kein Bankeingang. Nicht nochmals als Zahlung buchen.
- **Fehlbuchung:** „Zahlung ausgleichen“ nur für eine tatsächlich falsch zugeordnete Zahlung verwenden. Eine richtige Zahlung nicht aufheben, um eine Stornosperre zu umgehen.
- **Ersatzrechnung:** „Bearbeiten“ an einer gestellten Rechnung erzeugt einen Ersatzentwurf. Das Original bleibt gültig. Bei der Sperrmeldung „Ursprungsrechnung öffnen“ wählen. Nur bei einem gewollten vollständigen Ersatz einer unbeglichenen Rechnung darf die Buchhaltung das Original stornieren, begründen und den Gegenbeleg erstellen. Danach zum Ersatzentwurf zurückkehren und erneut prüfen. Bei Importbelegen zuerst im Ursprungssystem klären. Ein externes Storno gibt den Ersatzentwurf nicht automatisch frei.

## Vom offenen Rest zur Mahnung

Im Beispiel ist die letzte Zahlung noch nicht eingegangen. Nach Teilzahlung und Gutschrift dürfen nur **114,20 EUR** angemahnt werden. Sind inzwischen auch diese eingegangen, buchen Sie die Restzahlung und erstellen kein Schreiben.

1. **Mahnwesen → Vorschläge** öffnen. Firma, Rechnung, Fälligkeit und aktuellen Rest prüfen. Vor dem Versand noch nicht erfasste Bankeingänge und Reklamationen klären.
2. Bei strittiger Forderung in der Rechnung „Mahnsperre“ mit Grund setzen. Zum Aufheben den Grund leeren und speichern. Auch eine Sperre im Debitorenstamm verhindert den Vorschlag.
3. Bei Fälligkeit am 16.12.2026 und drei Karenztagen erscheint die Zahlungserinnerung frühestens am 19.12.2026. Maßgeblich ist die Einstellung der jeweiligen Firma.
4. Rechnung öffnen und „Zahlungserinnerung erstellen“ wählen. Unter „Dokumente“ Empfänger, Restbetrag und neue Frist kontrollieren. Schreiben manuell versenden.
5. Noch am selben Tag **Versand bestätigen** wählen, tatsächlichen Versandweg und Nachweis eintragen und „Als versandt verbuchen“ wählen. Erst die Bestätigung setzt die Mahnstufe fort. Ist ein unversandtes Schreiben veraltet, verwerfen und mit aktuellem Saldo neu erstellen.
6. Nach Ablauf der jeweiligen Frist den Saldo erneut prüfen. Auf die Erinnerung folgen 1. Mahnung, 2. Mahnung und letzte Mahnung. Danach ist eine Einzelfallprüfung vorgesehen.

**Beispiel für die Standardfristen:** 3, 10, 10, 14, 7 bedeutet drei Karenztage und anschließend vier Zahlungsfristen in Tagen. Eine am 19.12.2026 erstellte und versandte Erinnerung mit zehn Tagen Frist läuft bis einschließlich 29.12.2026. Die erste Mahnung kommt frühestens am 30.12.2026 infrage.

## Meldung „Ausstelleranschrift einzeln erfassen“

Diese Meldung betrifft den Absender im Fensterbrief, nicht die Adresse des Kunden. Der Hinweisdialog zeigt die nächsten Schritte. Als Administrator können Sie die Einrichtung der betroffenen Firma direkt öffnen.

1. Auftragsverwaltung → Einrichtung → Firmen (Mandanten) wählen. Die Firma des Belegs öffnen, dann „Bearbeiten“ wählen.
2. Straße und Hausnummer, PLZ und Ort getrennt eintragen. Die bisherige Gesamtanschrift reicht nicht. Speichern.
3. Zum Beleg zurückkehren und die interne Druckvorschau prüfen. Erst danach festschreiben. Ohne Administrationsrechte die Firma und die Meldung an die Administration weitergeben.

„Zurück zur Eingabe“ schließt den Hinweis eines Formulars, ohne die Eingaben zu löschen. Bei einem Versionskonflikt oder unklarer Bestätigung vor dem erneuten Speichern den Verlauf prüfen.

## Wenn eine Aktion fehlt

| Beobachtung | Nächster Schritt |
|---|---|
| Firma oder Schaltfläche fehlt | Firmenrolle und zeitliche Gültigkeit durch die Administration prüfen lassen. |
| Kein Festschreiben möglich | Pflichtfelder, abrechenbare Leistung, Nebenkostensatz, Debitorennummer und Ausstellerprofil prüfen. Bei Ersatzentwürfen das Popup beachten. |
| Kein Rechnungsvorschlag | Start, letzten Termin, Pause und vorhandenen Entwurf prüfen. Ein importierter Intervallhinweis aktiviert keine Serie. |
| Keine Mahnung | Rest, Fälligkeit, Karenz, letzte Frist, Sperren und bereits erzeugte Schreiben prüfen. Importierte Archivbelege sind ausgeschlossen. |
| „Daten geändert“ | Seite neu laden und unter „Verlauf“ prüfen, was bereits gespeichert wurde. Eine Zahlung nicht blind wiederholen. |

## Zuständigkeiten und Einrichtung

„Lesen“ dient der Einsicht. „Stammdaten“ pflegt Kunden und Artikel, „Erfassung“ bearbeitet Belege. „Bearbeitung“ kombiniert beide Aufgaben. „Buchhaltung“ übernimmt zusätzlich Zahlungen, Gutschriften, Stornos und Mahnwesen. Die Rechte gelten für die jeweils freigegebenen Firmen.

Vor dem ersten echten Beleg prüft die Administration unter **Einrichtung** je Firma das Ausstellerprofil, Bankdaten, Briefbogen, Rollen, Mahnfristen sowie „Nummernkreise und feste Texte“. Texte können vor den Positionen oder nach den Beträgen erscheinen. Prüfen Sie Änderungen zuerst in einem Entwurf.

**Achtung:** Der Testreset ist keine Korrekturfunktion. Er löscht firmenübergreifend auch Stammdaten, Belege und Zahlungen. Für einen einzelnen fehlerhaften Entwurf verwenden Sie „Entwurf verwerfen“.
