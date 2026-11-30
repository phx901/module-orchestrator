# Kahn-Algorithmus im Modul-Graph

Der Kahn-Algorithmus ordnet die Module des Modul-Graphen topologisch – er
bestimmt, in welcher Reihenfolge Module laufen können und wie tief sie im
Graphen liegen.

## Die Idee

Module ohne offene Abhängigkeiten kommen zuerst. Ein fertiges Modul "entfernt"
seine ausgehenden Kanten: Alle Module, die von ihm abhängen, haben danach eine
offene Abhängigkeit weniger. Sobald die offenen Abhängigkeiten eines Moduls auf
0 fallen, ist es an der Reihe.

## Zwei Varianten in kahn.ts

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

Module auf oder hinter einem Zyklus erreichen nie 0 offene Abhängigkeiten und
werden weggelassen. Die Zyklus-Fehlermeldung kommt aus der Tiefensuche in
[cycle-detection.md](./cycle-detection.md).
