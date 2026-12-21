# Auftragsverwaltung | Benutzerhandbuch

orderDesk 0.20.1 · Stand 21.12.2026 · Für Sachbearbeitung und Buchhaltung

**Wo fange ich an?** Für einen neuen Vorgang öffnen Sie die Debitorenakte. Gibt es bereits ein Angebot oder einen Auftrag, öffnen Sie stattdessen diesen Beleg und erzeugen daraus den Folgebeleg. So bleibt die Kette nachvollziehbar und eine Leistung wird nicht versehentlich doppelt berechnet.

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

## Orientierung und Datumswahl

Öffnen Sie das Saltcorn-Menü **Auftragsverwaltung**. Dort finden Sie Debitoren, Angebote, Aufträge, Rechnungsvorschläge, Rechnungen, Mahnwesen, Artikel und Leistungen sowie für Administratoren die Einrichtung.

- **Suchen:** Geben Sie zum Beispiel Kundennummer, Belegnummer oder Betreff ein. In Angebote, Aufträge und Rechnungen grenzt „Nur Entwürfe“ die Liste ein. „Alle Belege“ hebt diesen Filter auf. Für alle Treffer zusätzlich den Suchbegriff entfernen.
- **Im Beleg:** Mit „Positionen“, „Aktionen“ und „Dokumente“ springen Sie direkt zum gewünschten Abschnitt. Bei gestellten Rechnungen führt „Zahlungen und Mahnen“ zum offenen Betrag. „Bezug“ führt zum Vorgänger, der Kundenname zur Akte.
- **Eingaben:** Ein roter Stern markiert Pflichtfelder. Klicken Sie auf ein Datumsfeld, um den Kalender zu öffnen. „Heute“ setzt den aktuellen Berliner Kalendertag. Bei optionalen Feldern entfernt „Leeren“ die Begrenzung.
- **Datum:** 05.01.2027 bedeutet 5. Januar 2027. Neue Pflichtdaten sind mit heute vorbelegt. Gespeicherte Daten, errechnete Fälligkeiten und Serienperioden haben Vorrang. Ein unbefristeter Auftrag benötigt kein Enddatum.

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

## Auftrag abrechnen

### Einmalige Leistung oder Teilrechnung

1. Unter **Aufträge** den offenen Auftrag auswählen und „Rechnung erstellen“ öffnen. Die noch abrechenbaren Mengen sind vorbelegt.
2. Für die vollständige Wartung beide Stunden übernehmen. Wollen Sie erst eine Stunde berechnen, tragen Sie 1 ein. Eine 0 lässt eine ganze Position für später offen.
3. Den tatsächlichen Leistungszeitraum wählen. Für einen Einsatz am 01.12.2026 stellen Sie „Von“ und „Bis“ auf 01.12.2026. Für mehrere Tage wählen Sie beispielsweise 01.12.2026 bis 03.12.2026. Das Ende darf nicht vor dem Beginn liegen.
4. Den Entwurf öffnen und prüfen. Existiert schon ein Rechnungsentwurf, bearbeiten Sie diesen weiter. Vor einer weiteren Teilrechnung zunächst den bisherigen Entwurf abschließen oder verwerfen.

„Auftrag abschließen“ beendet einen Vorgang bewusst, etwa wenn Restleistungen entfallen. Prüfen Sie vorher alle offenen Mengen. Erfassen Sie Datum und Person. Ein Abschluss beendet auch einen laufenden Turnus, ersetzt aber keine Rechnung und keinen Zahlungseingang.

### Wiederkehrende Leistung

1. Im offenen, noch nicht regulär abgerechneten Auftrag „Regelauftrag einrichten“ wählen. Bei übernommenen Aufträgen zuerst frühere Rechnungen prüfen.
2. Als erste Abrechnung den Beginn der ersten **noch nicht berechneten** Periode wählen. Beispiel: 01.01.2027, alle 1 Monate. Für ein Quartal 3 Monate, für ein Jahr 12 Monate wählen. Der Preis gilt für die volle Periode.
3. Den letzten zulässigen Abrechnungstermin bei unbefristeter Laufzeit frei lassen. „Aktivieren“ wählen.
4. Unter **Rechnungsvorschläge → Jetzt abrechnen** den Vorschlag für 01.01.2027 bis 31.01.2027 prüfen. „Entwurf erstellen“ oder bei vorhandenem Entwurf „Entwurf öffnen“ wählen.
5. Die Periode folgt dem Turnus. Sie wird nicht frei überschrieben. Nach dem Festschreiben rückt die nächste Periode nach. Vorschläge werden nicht automatisch versandt.

## Rechnung prüfen, festschreiben und versenden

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

- **Bankzahlung:** „Zahlung erfassen“ wählen. Bruttobetrag, tatsächliches Zahlungsdatum und eindeutige Referenz eintragen. Bei Teilzahlung nur den eingegangenen Betrag buchen.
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
