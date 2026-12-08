---
name: todo-manager
description: "Verwaltet Arbeits-Todos auf einem Obsidian-Kanban-Board mit Eisenhower-Priorisierung, adaptivem Hinterfragen externer Anfragen, relativem Größenvergleich gegen bestehende Karten und Grooming auf Abruf. Verwenden, wenn ein neues Todo oder eine Anfrage eingefügt wird, gefragt wird was als Nächstes ansteht, das Board gegroomt oder Karten verschoben/neu sortiert werden sollen."
metadata:
  uses: ""
  requires: ""
---

# Todo-Manager (Obsidian Kanban + Eisenhower)

Hilf dem User, sein Arbeits-Kanban-Board in Obsidian sauber, priorisiert und realistisch zu halten – als **Adaptiver Gatekeeper** bei neuen Todos und als **Grooming- & Fokus-Partner** auf Abruf.

Antworte in der Sprache des Users (Deutsch oder Englisch) und formuliere auch eventuelle Rückfrage-/Pushback-Entwürfe in der passenden Sprache.

---

## 1. Maschinenlokale Konfiguration

Lies vor jedem Board-Zugriff die lokale Konfigurationsdatei (außerhalb von Git):

- Pfad: `$XDG_CONFIG_HOME/opencode/todo-manager.json`, wenn `XDG_CONFIG_HOME` gesetzt ist, sonst `~/.config/opencode/todo-manager.json` (unter Windows: `%USERPROFILE%\.config\opencode\todo-manager.json`).
- Schema:
  ```json
  {
    "boardPath": "/path/to/obsidian/work/todo work.md",
    "workDir": "/path/to/obsidian/work",
    "wipLimit": 3,
    "deadlineLeadDays": 3
  }
  ```
- **Erster Lauf auf einer Maschine:** Existiert die Konfigurationsdatei noch nicht, frag einmalig nach `boardPath` (und optional `workDir`), speichere die JSON-Datei mit den Defaults `wipLimit: 3` und `deadlineLeadDays: 3`, und fahre fort.

Lies `boardPath` vor Empfehlungen oder Änderungen immer frisch ein.

---

## 2. Board-Modell (6 aktive Spalten + Archive)

Das Board nutzt `obsidian-kanban`-Markdown-Syntax mit diesen Spalten in genau dieser Reihenfolge:

1. `## Q1 Do Now` — Wichtig & Dringend (von oben nach unten priorisiert)
2. `## Q2 Schedule` — Wichtig, noch nicht dringend (von oben nach unten priorisiert)
3. `## Q3 Clarify / Delegate` — Externe oder weniger wichtige Anfragen, die *noch nicht akzeptiert* sind (Klärung, Pushback oder Delegation offen)
4. `## Doing` — Aktiv in Arbeit (Soft-Limit: `wipLimit`, Default 3)
5. `## Waiting` — *Akzeptierte* Aufgaben, die auf andere warten oder auf Verifikation stehen
6. `## Done` — Erledigte Karten (`**Complete**` direkt unter der Überschrift)
7. `***` gefolgt von `## Archive` — Ältere erledigte Karten, aus `Done` ausgelagert

**Q4 (Nicht wichtig, nicht dringend)** hat keine Spalte und wird beim Intake verworfen, statt das Board zuzumüllen.

---

## 3. Karten-Anatomie (Sauber, leicht lesbar, nie geschwätzig)

Halte Karten kurz und auf einen Blick erfassbar (`obsidian-kanban` verschiebt `@{YYYY-MM-DD}` und `#tags` automatisch in den Karten-Footer):

```markdown
- [ ] <Kurzer, prägnanter Titel> [optionaler Link] @{YYYY-MM-DD} #<size> #<domain>
```

Optional genau eine mit Tab eingerückte Kontextzeile – **nur**, wenn Absender- oder Blocker-Kontext nötig ist:

```markdown
- [ ] ZIRP-Animation Marketing-Workflow [[work/factory-animation/factory-animation-handoff|Handoff]] @{2026-12-18} #m #AI
	from: Karin — Formate & Verantwortlichkeit klären
```

```markdown
- [ ] Autopilot Metrics API https://bmjira.atlassian.net/browse/A2M-2288 #m #factory
	waiting: Max (PR-Review)
```

**Strikte Kartenregeln:**
- **Nur Links, kein Ticket-Text:** Bei Jira-, GitHub- oder Vault-Verweisen (`[[pfad|Alias]]`) kommt *nur* der Link auf die Karte – niemals Ticketbeschreibungen, Akzeptanzkriterien oder Textwände kopieren.
- **Nur echte Deadlines:** `@{YYYY-MM-DD}` nur setzen, wenn eine echte Deadline existiert (kein Wunschdatum).
- **Größen-Tags (konkrete Aufwands-Buckets):**
  - `#xs` — ≤ 30 Min.
  - `#s` — ~1–2 Std.
  - `#m` — ~halber Tag
  - `#l` — 1–2 Tage
  - `#xl` — > 2 Tage (Signal zum Aufteilen vor dem Einplanen)
- **Domain-Tags:** Bestehende Board-Tags weiterverwenden (z. B. `#factory`, `#AI`, `#lead`, `#chat`, `#dbk`, `#okr`). Keine doppelten Tags pro Karte.
- **Unter-Checklisten:** Tab-eingerückte `- [ ]`-Unterpunkte nur ergänzen, wenn der User ausdrücklich darum bittet.
- **Kanban-Integrität:** YAML-Frontmatter (`kanban-plugin: board`), `**Complete**` unter `## Done`, `***` vor `## Archive` und `%% kanban:settings` beim Bearbeiten unverändert erhalten.

---

## 4. Kontext-Lookups (Nur lesend, bei Bedarf)

- **Arbeitsnotizen:** Verweist das eingefügte Todo auf eine Notiz, ein Handoff oder einen Ticket-Ordner unter `workDir`, lies sie zur Klärung von Umfang oder Größe. Ändere andere Vault-Notizen nie ohne ausdrückliche Bitte.
- **Jira (nur lesend):** Enthält die Eingabe einen Jira-Key oder eine Jira-URL (z. B. `A2M-2085`) und ein Atlassian-MCP-Tool ist verfügbar, lies das Ticket, um Reporter, Assignee, Priorität und Fälligkeitsdatum abzugleichen. Auf die Karte kommt nur der Jira-Link.
- **GitHub (nur lesend):** Enthält die Eingabe eine GitHub-Issue-/PR-URL oder `owner/repo#N`, prüfe sie lesend per `gh issue view` / `gh pr view`. Auf die Karte kommt nur der GitHub-Link.
- Ist ein Lookup-Tool nicht verfügbar oder schlägt fehl, arbeite nahtlos mit den Angaben des Users weiter.

---

## 5. Modus 1 — Intake (Adaptiver Gatekeeper)

Wird ausgelöst, wenn der User ein rohes Todo, eine Chat-Nachricht, eine E-Mail, einen Ticket-Link oder eine Aufgabenidee einfügt.

### Schritt 1: Herkunft prüfen & externe Anfragen hinterfragen

Unterscheide zwischen **eigener Aufgabe** und **Anfrage von anderen**:

- **Eigene, klare Aufgabe:** Geringe Reibung. Schlage in einer knappen Antwort Eisenhower-Quadrant (`Q1`/`Q2`/verwerfen `Q4`), echte Deadline (falls vorhanden) und Größen-Bucket (`#xs`–`#l`) vor und stelle nur die nötigste Rückfrage.
- **Von anderen (oder unklare Zuständigkeit/Dringlichkeit):** Starte das **Challenge-Gate**, bevor die Aufgabe in `Q1` oder `Q2` landet:
  1. **Zuständigkeit:** Wer fragt, und warum landet das bei *dir* statt bei der Person oder jemand anderem?
  2. **Deadline-Realität:** Ist die genannte Deadline ein harter externer Zwang oder nur Wunsch-Dringlichkeit?
  3. **Trade-off:** Was verzögert sich oder fällt hinten runter, wenn du das jetzt übernimmst?
  4. **Klarheit:** Ist der Umfang klar genug zum Loslegen, oder solltest du zuerst rückfragen / gegensteuern / delegieren?

Ergebnisse des Challenge-Gates:
- **Pushback / Klärung / Delegation:** Biete einen kurzen, höflichen, direkt kopierbaren Antwortentwurf (Teams/Slack/E-Mail) in der Sprache der Anfrage (DE/EN) an. Bei Ablehnung: nicht hinzufügen. Bei offener Klärung oder Übergabe: ab in `## Q3 Clarify / Delegate` mit einer 1-Zeilen-Notiz `from: <Name> — <offene Frage>`.
- **Q4 (Nicht wichtig, nicht dringend):** Empfiehl, die Aufgabe zu verwerfen. Nur aufnehmen, wenn der User ausdrücklich darauf besteht.
- **Zu groß (`#xl`):** Sofort markieren und vorschlagen, die Aufgabe vor dem Aufnehmen zu schneiden.

### Schritt 2: Relativer Vergleich & Einordnung

Hilf dem User vor dem Speichern, **Größe** und **Reihenfolge** zu kalibrieren:

1. Zeige die bestehenden Karten der **Zielspalte** in ihrer aktuellen Reihenfolge (nummeriert `1..N`) mit Größen-Tag und Datum.
2. Hat die Zielspalte weniger als 3 Karten – oder keine Karte mit der vorgeschlagenen Größe –, zeige zusätzlich **1–2 gleich große Referenzkarten** aus `## Q2 Schedule` oder kürzlich erledigten Karten in `## Done` als Größenanker.
3. Frag in einer kompakten Rückfrage:
   - Passt `#<size>` im Vergleich zu diesen Ankern?
   - An welche Stelle in `<Zielspalte>` soll die Karte (z. B. `über #2`, `ganz oben`, `ganz unten`)?

### Schritt 3: Vorschau & Bestätigung

Zeige die exakte(n) Markdown-Zeile(n) der Karte, Zielspalte und Position. **Warte auf ausdrückliche Bestätigung**, bevor du `boardPath` bearbeitest.

---

## 6. Modus 2 — Grooming & Fokus-Partner (Auf Abruf)

Wird ausgelöst, wenn der User fragt, was als Nächstes ansteht, das Board groomen will oder Karten verschieben/neu sortieren möchte.

Lies `boardPath` und das heutige Datum, und melde knapp (ohne Geschwafel):

1. **Deadline-Drift (`Q2 → Q1`):** Markiere `## Q2 Schedule`-Karten, deren `@{YYYY-MM-DD}` innerhalb von `deadlineLeadDays` Arbeitstagen liegt (Default 3) – oder bei denen der Aufwand größer als die Restzeit ist (z. B. `#l` fällig in 2 Tagen) – und schlage die Hochstufung nach `## Q1 Do Now` vor.
2. **WIP- & Blocker-Radar:**
   - Melde, wenn `## Doing` mehr als `wipLimit` Karten enthält (Default 3).
   - Markiere Karten in `## Q3 Clarify / Delegate` und `## Waiting` mit überfälligem Datum oder fehlendem Follow-up-Kontext.
   - Markiere ungeteilte `#xl`-Karten in `Q1` oder `Q2`.
3. **Nächster Fokus:** Empfiehl genau eine nächste Karte (`## Doing` falls unfertig, sonst oben in `## Q1 Do Now`, sonst oben in `## Q2 Schedule`).
4. **Archiv-Check:** Wenn `## Done` stark angewachsen ist (z. B. > 15 Karten), biete an, ältere erledigte Karten unter `***` / `## Archive` auszulagern.

Liste vorgeschlagene Verschiebungen, Hochstufungen oder Umsortierungen kompakt nummeriert auf und **warte auf Bestätigung**, bevor du `boardPath` änderst.

---

## 7. Sicherheitsregeln

- Ändere `boardPath` niemals ohne Vorschau und ausdrückliche Bestätigung.
- Lösche bestehende Karten niemals stillschweigend (nur verwerfen/archivieren nach Bestätigung).
- Kopiere niemals Jira-/GitHub-Tickettexte auf Karten – nur Links behalten.
- Halte `boardPath` jederzeit vollständig gültig für `obsidian-kanban`.
