# Kahn-Algorithmus im Modul-Graph

Der Kahn-Algorithmus ordnet die Module des Modul-Graphen topologisch – er
bestimmt, in welcher Reihenfolge Module laufen können und wie tief sie im
Graphen liegen.

## Die Idee

Module ohne offene Abhängigkeiten kommen zuerst. Ein fertiges Modul "entfernt"
seine ausgehenden Kanten: Alle Module, die von ihm abhängen, haben danach eine
offene Abhängigkeit weniger. Sobald die offenen Abhängigkeiten eines Moduls auf
0 fallen, ist es an der Reihe.

## Zwei Varianten

Beide Varianten des Algorithmus leben in `src/app/orchestrator/kahn.ts`.

| Funktion | Variante | Zweck |
|----------|----------|-------|
| `getReadyModules` | Laufzeit-Variante im Orchestrator | Bereitschaft wird aus den Modul-Zuständen abgeleitet (`Completed`), kein Zähler, läuft asynchron und parallel |
| `computeLayers` | Klassische Schleife mit Zähler (offene Abhängigkeiten) + FIFO-Queue | Gruppiert Module nach Tiefe (längster Pfad ab einer Wurzel) für das Graph-Layout |

## Beispiel

Graph: `A → B`, `A → C`, `C → D`, `B → E`, `D → E`.

```mermaid
flowchart LR
    A[A] --> B[B]
    A --> C[C]
    C --> D[D]
    B --> E[E]
    D --> E
```

Durchlauf von `computeLayers`:

| Schritt | Aus Queue | Offene Abhängigkeiten danach | Queue danach | Tiefe |
|---|---|---|---|---|
| Start | – | A:0, B:1, C:1, D:1, E:2 | `[A]` | – |
| 1 | A | B:0, C:0, D:1, E:2 | `[B, C]` | A = 0 |
| 2 | B | C:0, D:1, E:1 | `[C]` | B = 1 |
| 3 | C | D:0, E:1 | `[D]` | C = 1 |
| 4 | D | E:0 | `[E]` | D = 2 |
| 5 | E | – | `[]` | E = 3 |

Ergebnis: `[[A], [B, C], [D], [E]]`.

## Zyklen

Die [Zyklus-Erkennung](./cycle-detection.md) läuft vorher als eigene Prüfung
über die Tiefensuche – `computeLayers` erkennt keine Zyklen, es lässt
betroffene Module einfach weg. Ein Modul wird nur verarbeitet, wenn seine
offenen Abhängigkeiten auf 0 fallen. Bei einem Zyklus passiert das nie. Nur
betroffene Module fehlen – Module, die nicht vom Zyklus abhängen, erscheinen
weiterhin normal.

### Auf einem Zyklus

**Beispiel:** `A → B → C → A`

```mermaid
flowchart LR
    A[A] --> B[B]
    B --> C[C]
    C --> A
```

- A wartet auf C, C wartet auf B, B wartet auf A – jedes Modul hat genau
  1 offene Abhängigkeit.
- Kein Modul hat 0 offene Abhängigkeiten, also kommt nichts in die Queue.
- Ergebnis: `computeLayers` gibt `[]` zurück – alle drei Module fehlen.

### Hinter einem Zyklus

**Beispiel:** `A → B → C → A` (Zyklus) und `D → A` (hängt vom Zyklus ab)

```mermaid
flowchart LR
    A[A] --> B[B]
    B --> C[C]
    C --> A
    D[D] --> A
```

- D hängt von A ab, und A ist im Zyklus – A wird nie verarbeitet.
- D's Zähler bleibt auf 1 stehen, weil A nie verarbeitet wird.
- Ergebnis: D wird ebenfalls weggelassen.
