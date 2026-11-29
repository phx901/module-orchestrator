# Refactoring Plan: Bundle Kahn-style Logic in `kahn.ts`

## Goal

All logic that follows Kahn's algorithm (topological ordering of the module graph)
lives in **one file**, `src/app/orchestrator/kahn.ts`, and is covered by
`src/app/orchestrator/kahn.spec.ts`.

| Logic | Current location | Target |
|---|---|---|
| `getReadyModules` (+ helpers `getStatus`, `isPending`, `hasAllDependenciesCompleted`) | `src/app/orchestrator/scheduling.ts` | `kahn.ts` |
| `computeDepths` (recursive DFS, no cycle guard, untested) | `src/app/orchestrator/orchestrator-graph/orchestrator-graph.ts` | replaced by `computeLayers` in `kahn.ts` (classic Kahn loop) |
| `buildDependentsMap` (private) | `src/app/orchestrator/scheduling.ts` | exported from `src/app/module/module-utils.ts` (shared) |
| `computeLayout` (one long function) | `orchestrator-graph.ts` | stays there, split into small private functions |

## Out of scope (do NOT change)

- `getDependents` / `collectTransitiveDependents` in `scheduling.ts` (BFS for blocking) keep their logic.
- `src/app/module/graph-validation/cycle-detection.ts` (DFS, builds the cycle path for error messages).
- No in-degree counter in the `Orchestrator` class. Readiness stays derived from module states.
- `orchestrator.ts`: only the import line in Step 2 changes.
- Templates, styles, `PLAN.md`, `README.md`.

## Clean code rules (already applied in all code below)

- One function = one task.
- Function names say exactly what the function does.
- No nested statements (no loop inside a loop, no `if` inside a loop body with more logic). Nested parts are extracted into well-named private functions.
- Only the public API is exported. Everything else is a private (non-exported) function.
- Follow these rules too if you ever have to write or fix code yourself while executing this plan.

## Rules for the implementer

- Execute the steps **in order**. Do not skip a verification.
- Copy code blocks **exactly**. Do not rename, reorder, or "improve" anything.
- "Replace the full content" means: delete everything in the file, then paste the block.
- Run commands from the repository root `C:\Users\mdada\ad901\module-orchestrator`.
- Test command: `npx ng test --no-watch`. Build command: `npx ng build`.
- After **every** step, all tests must pass. If a verification fails, fix only the step you just did. Never change tests to make them pass.
- Do not commit `REFACTORING-KAHN.md`.

---

## Step 0 — Baseline

1. Run `npx ng test --no-watch`.
2. Expected: `Tests 48 passed (48)`.
3. If tests fail before any change: STOP and report to the user.

---

## Step 1 — Move `buildDependentsMap` to `module-utils.ts`

### 1a. Replace the full content of `src/app/module/module-utils.ts` with:

```typescript
import { Module, ModuleId } from './module';

export function indexModulesById(modules: Module[]): Map<ModuleId, Module> {
  return new Map(modules.map((module) => [module.id, module]));
}

export function buildDependentsMap(modules: Module[]): Map<ModuleId, ModuleId[]> {
  const dependents = new Map<ModuleId, ModuleId[]>();
  for (const module of modules) {
    addAsDependentOfEachDependency(module, dependents);
  }
  return dependents;
}

function addAsDependentOfEachDependency(module: Module, dependents: Map<ModuleId, ModuleId[]>): void {
  for (const dependencyId of module.dependsOn) {
    addDependent(dependencyId, module.id, dependents);
  }
}

function addDependent(dependencyId: ModuleId, dependentId: ModuleId, dependents: Map<ModuleId, ModuleId[]>): void {
  dependents.set(dependencyId, [...(dependents.get(dependencyId) ?? []), dependentId]);
}
```

### 1b. Replace the full content of `src/app/module/module-utils.spec.ts` with:

```typescript
import { buildDependentsMap, indexModulesById } from './module-utils';
import { Module } from './module';

describe('indexModulesById', () => {
  it('indexes modules by their id', () => {
    const modules: Module[] = [
      { id: 'a', dependsOn: [], execute: () => undefined as never },
      { id: 'b', dependsOn: ['a'], execute: () => undefined as never },
    ];

    const index = indexModulesById(modules);

    expect(index.get('a')?.id).toBe('a');
    expect(index.get('b')?.id).toBe('b');
  });

  it('returns an empty map for an empty list', () => {
    expect(indexModulesById([]).size).toBe(0);
  });
});

describe('buildDependentsMap', () => {
  it('maps each module to the modules that directly depend on it', () => {
    const modules: Module[] = [
      { id: 'a', dependsOn: [], execute: () => undefined as never },
      { id: 'b', dependsOn: ['a'], execute: () => undefined as never },
      { id: 'c', dependsOn: ['a', 'b'], execute: () => undefined as never },
    ];

    const dependents = buildDependentsMap(modules);

    expect(dependents.get('a')).toEqual(['b', 'c']);
    expect(dependents.get('b')).toEqual(['c']);
    expect(dependents.has('c')).toBe(false);
  });

  it('returns an empty map for an empty list', () => {
    expect(buildDependentsMap([]).size).toBe(0);
  });
});
```

### 1c. Replace the full content of `src/app/orchestrator/scheduling.ts` with:

```typescript
import { ModuleState, ModuleStatus } from '../module/module-state';
import { Module, ModuleId } from '../module/module';
import { buildDependentsMap } from '../module/module-utils';

export function getReadyModules(modules: Module[], states: Map<ModuleId, ModuleState>): ModuleId[] {
  return modules
    .filter((module) => isPending(module, states))
    .filter((module) => hasAllDependenciesCompleted(module, states))
    .map((module) => module.id);
}

export function getDependents(id: ModuleId, modules: Module[]): ModuleId[] {
  const directDependents = buildDependentsMap(modules);
  return collectTransitiveDependents(id, directDependents);
}

function getStatus(id: ModuleId, states: Map<ModuleId, ModuleState>): ModuleStatus | undefined {
  return states.get(id)?.status;
}

function isPending(module: Module, states: Map<ModuleId, ModuleState>): boolean {
  return getStatus(module.id, states) === 'Pending';
}

function hasAllDependenciesCompleted(module: Module, states: Map<ModuleId, ModuleState>): boolean {
  return module.dependsOn.every((dependencyId) => getStatus(dependencyId, states) === 'Completed');
}

function collectTransitiveDependents(startId: ModuleId, directDependents: Map<ModuleId, ModuleId[]>): ModuleId[] {
  const result = new Set<ModuleId>();
  const queue = [...(directDependents.get(startId) ?? [])];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (result.has(current)) {
      continue;
    }
    result.add(current);
    queue.push(...(directDependents.get(current) ?? []));
  }

  return [...result];
}
```

### Verification

- `npx ng test --no-watch` → `Tests 50 passed (50)`.

---

## Step 2 — Move `getReadyModules` into the new file `kahn.ts`

### 2a. Create `src/app/orchestrator/kahn.ts` with exactly this content:

```typescript
import { Module, ModuleId } from '../module/module';
import { ModuleState, ModuleStatus } from '../module/module-state';

/*
 * Kahn's algorithm (topological ordering of the module graph).
 * getReadyModules is the runtime variant used by the Orchestrator: a module is ready
 * when all its dependencies are Completed. Readiness is derived from the module states
 * instead of an in-degree counter.
 */

export function getReadyModules(modules: Module[], states: Map<ModuleId, ModuleState>): ModuleId[] {
  return modules
    .filter((module) => isPending(module, states))
    .filter((module) => hasAllDependenciesCompleted(module, states))
    .map((module) => module.id);
}

function getStatus(id: ModuleId, states: Map<ModuleId, ModuleState>): ModuleStatus | undefined {
  return states.get(id)?.status;
}

function isPending(module: Module, states: Map<ModuleId, ModuleState>): boolean {
  return getStatus(module.id, states) === 'Pending';
}

function hasAllDependenciesCompleted(module: Module, states: Map<ModuleId, ModuleState>): boolean {
  return module.dependsOn.every((dependencyId) => getStatus(dependencyId, states) === 'Completed');
}
```

### 2b. Create `src/app/orchestrator/kahn.spec.ts` with exactly this content:

```typescript
import { of } from 'rxjs';
import { getReadyModules } from './kahn';
import { ModuleState } from '../module/module-state';
import { Module, ModuleId } from '../module/module';
import { Result } from '../module/result';

function makeDef(id: ModuleId, dependsOn: ModuleId[] = []): Module {
  return {
    id,
    dependsOn,
    execute: () => of<Result>({ status: 'ok' }),
  };
}

function makeStates(entries: Record<ModuleId, ModuleState['status']>): Map<ModuleId, ModuleState> {
  return new Map(Object.entries(entries).map(([id, status]) => [id, { status }]));
}

const exampleGraph: Module[] = [
  makeDef('A'),
  makeDef('B', ['A']),
  makeDef('C', ['A']),
  makeDef('D', ['C']),
  makeDef('E', ['B', 'D']),
];

describe('getReadyModules', () => {
  it('returns the root module when nothing has run yet', () => {
    const states = makeStates({ A: 'Pending', B: 'Pending', C: 'Pending', D: 'Pending', E: 'Pending' });
    expect(getReadyModules(exampleGraph, states)).toEqual(['A']);
  });

  it('returns B and C in parallel once A is completed', () => {
    const states = makeStates({ A: 'Completed', B: 'Pending', C: 'Pending', D: 'Pending', E: 'Pending' });
    expect(getReadyModules(exampleGraph, states)).toEqual(['B', 'C']);
  });

  it('does not return E until both B and D are completed', () => {
    const states = makeStates({ A: 'Completed', B: 'Completed', C: 'Completed', D: 'Pending', E: 'Pending' });
    expect(getReadyModules(exampleGraph, states)).toEqual(['D']);
  });

  it('returns E once B and D are both completed', () => {
    const states = makeStates({ A: 'Completed', B: 'Completed', C: 'Completed', D: 'Completed', E: 'Pending' });
    expect(getReadyModules(exampleGraph, states)).toEqual(['E']);
  });

  it('ignores modules that are already running or completed', () => {
    const states = makeStates({ A: 'Completed', B: 'Running', C: 'Completed', D: 'Pending', E: 'Pending' });
    expect(getReadyModules(exampleGraph, states)).toEqual(['D']);
  });
});
```

### 2c. Replace the full content of `src/app/orchestrator/scheduling.ts` with:

```typescript
import { Module, ModuleId } from '../module/module';
import { buildDependentsMap } from '../module/module-utils';

export function getDependents(id: ModuleId, modules: Module[]): ModuleId[] {
  const directDependents = buildDependentsMap(modules);
  return collectTransitiveDependents(id, directDependents);
}

function collectTransitiveDependents(startId: ModuleId, directDependents: Map<ModuleId, ModuleId[]>): ModuleId[] {
  const result = new Set<ModuleId>();
  const queue = [...(directDependents.get(startId) ?? [])];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (result.has(current)) {
      continue;
    }
    result.add(current);
    queue.push(...(directDependents.get(current) ?? []));
  }

  return [...result];
}
```

### 2d. Replace the full content of `src/app/orchestrator/scheduling.spec.ts` with:

```typescript
import { of } from 'rxjs';
import { getDependents } from './scheduling';
import { Module, ModuleId } from '../module/module';
import { Result } from '../module/result';

function makeDef(id: ModuleId, dependsOn: ModuleId[] = []): Module {
  return {
    id,
    dependsOn,
    execute: () => of<Result>({ status: 'ok' }),
  };
}

const exampleGraph: Module[] = [
  makeDef('A'),
  makeDef('B', ['A']),
  makeDef('C', ['A']),
  makeDef('D', ['C']),
  makeDef('E', ['B', 'D']),
];

describe('getDependents', () => {
  it('returns all transitive dependents of the root module', () => {
    expect(getDependents('A', exampleGraph)).toEqual(
      expect.arrayContaining(['B', 'C', 'D', 'E']),
    );
    expect(getDependents('A', exampleGraph)).toHaveLength(4);
  });

  it('returns only E as dependent of D', () => {
    expect(getDependents('D', exampleGraph)).toEqual(['E']);
  });

  it('returns an empty array for a leaf module', () => {
    expect(getDependents('E', exampleGraph)).toEqual([]);
  });
});
```

### 2e. Update the import in `src/app/orchestrator/orchestrator.ts`

Replace this line:

```typescript
import { getDependents, getReadyModules } from './scheduling';
```

with these two lines:

```typescript
import { getReadyModules } from './kahn';
import { getDependents } from './scheduling';
```

Change nothing else in `orchestrator.ts`.

### Verification

- `npx ng test --no-watch` → `Tests 50 passed (50)` (the 5 `getReadyModules` tests moved, none added).

---

## Step 3 — Add `computeLayers` (classic Kahn loop) to `kahn.ts`

### 3a. Replace the full content of `src/app/orchestrator/kahn.ts` with:

```typescript
import { Module, ModuleId } from '../module/module';
import { ModuleState, ModuleStatus } from '../module/module-state';
import { buildDependentsMap, indexModulesById } from '../module/module-utils';

/*
 * Kahn's algorithm (topological ordering of the module graph).
 *
 * - getReadyModules: runtime variant used by the Orchestrator. A module is ready
 *   when all its dependencies are Completed. Readiness is derived from the module
 *   states instead of an in-degree counter.
 * - computeLayers: classic Kahn loop (open dependency counter + FIFO queue) that
 *   groups modules by depth (longest path from a root) for the graph layout.
 *   Modules on or behind a cycle are never resolved and are omitted.
 *   Dependencies on unknown modules are ignored.
 */

interface KahnState {
  modulesById: Map<ModuleId, Module>;
  dependentsById: Map<ModuleId, ModuleId[]>;
  openDependencyCounts: Map<ModuleId, number>;
  queue: Module[];
  depths: Map<ModuleId, number>;
}

export function getReadyModules(modules: Module[], states: Map<ModuleId, ModuleState>): ModuleId[] {
  return modules
    .filter((module) => isPending(module, states))
    .filter((module) => hasAllDependenciesCompleted(module, states))
    .map((module) => module.id);
}

export function computeLayers(modules: Module[]): ModuleId[][] {
  const depths = computeDepths(modules);
  return groupModulesByDepth(modules, depths);
}

function getStatus(id: ModuleId, states: Map<ModuleId, ModuleState>): ModuleStatus | undefined {
  return states.get(id)?.status;
}

function isPending(module: Module, states: Map<ModuleId, ModuleState>): boolean {
  return getStatus(module.id, states) === 'Pending';
}

function hasAllDependenciesCompleted(module: Module, states: Map<ModuleId, ModuleState>): boolean {
  return module.dependsOn.every((dependencyId) => getStatus(dependencyId, states) === 'Completed');
}

function computeDepths(modules: Module[]): Map<ModuleId, number> {
  const state = createKahnState(modules);
  processQueue(state);
  return state.depths;
}

function createKahnState(modules: Module[]): KahnState {
  const modulesById = indexModulesById(modules);
  const openDependencyCounts = countOpenDependencies(modules, modulesById);

  return {
    modulesById,
    dependentsById: buildDependentsMap(modules),
    openDependencyCounts,
    queue: findModulesWithoutOpenDependencies(modules, openDependencyCounts),
    depths: new Map(),
  };
}

function countOpenDependencies(modules: Module[], modulesById: Map<ModuleId, Module>): Map<ModuleId, number> {
  return new Map(modules.map((module) => [module.id, countKnownDependencies(module, modulesById)]));
}

function countKnownDependencies(module: Module, modulesById: Map<ModuleId, Module>): number {
  return module.dependsOn.filter((dependencyId) => modulesById.has(dependencyId)).length;
}

function findModulesWithoutOpenDependencies(modules: Module[], openDependencyCounts: Map<ModuleId, number>): Module[] {
  return modules.filter((module) => openDependencyCounts.get(module.id) === 0);
}

function processQueue(state: KahnState): void {
  while (state.queue.length > 0) {
    processModule(state.queue.shift()!, state);
  }
}

function processModule(module: Module, state: KahnState): void {
  state.depths.set(module.id, calculateDepth(module, state.depths));
  unlockDependents(module.id, state);
}

function calculateDepth(module: Module, depths: Map<ModuleId, number>): number {
  const dependencyDepths = collectDependencyDepths(module, depths);
  if (dependencyDepths.length === 0) return 0;
  return Math.max(...dependencyDepths) + 1;
}

function collectDependencyDepths(module: Module, depths: Map<ModuleId, number>): number[] {
  return module.dependsOn
    .filter((dependencyId) => depths.has(dependencyId))
    .map((dependencyId) => depths.get(dependencyId)!);
}

function unlockDependents(moduleId: ModuleId, state: KahnState): void {
  for (const dependentId of state.dependentsById.get(moduleId) ?? []) {
    unlockDependent(dependentId, state);
  }
}

function unlockDependent(dependentId: ModuleId, state: KahnState): void {
  const openDependencies = decreaseOpenDependencyCount(dependentId, state.openDependencyCounts);
  if (openDependencies === 0) enqueueModule(dependentId, state);
}

function decreaseOpenDependencyCount(moduleId: ModuleId, openDependencyCounts: Map<ModuleId, number>): number {
  const remaining = openDependencyCounts.get(moduleId)! - 1;
  openDependencyCounts.set(moduleId, remaining);
  return remaining;
}

function enqueueModule(moduleId: ModuleId, state: KahnState): void {
  state.queue.push(state.modulesById.get(moduleId)!);
}

function groupModulesByDepth(modules: Module[], depths: Map<ModuleId, number>): ModuleId[][] {
  const layers: ModuleId[][] = [];
  for (const module of findResolvedModules(modules, depths)) {
    addToLayer(layers, depths.get(module.id)!, module.id);
  }
  return layers;
}

function findResolvedModules(modules: Module[], depths: Map<ModuleId, number>): Module[] {
  return modules.filter((module) => depths.has(module.id));
}

function addToLayer(layers: ModuleId[][], depth: number, moduleId: ModuleId): void {
  (layers[depth] ??= []).push(moduleId);
}
```

### 3b. Update the import in `src/app/orchestrator/kahn.spec.ts`

Replace this line:

```typescript
import { getReadyModules } from './kahn';
```

with:

```typescript
import { computeLayers, getReadyModules } from './kahn';
```

### 3c. Append this block at the **end** of `src/app/orchestrator/kahn.spec.ts`:

```typescript
describe('computeLayers', () => {
  it('returns no layers for an empty graph', () => {
    expect(computeLayers([])).toEqual([]);
  });

  it('puts a single module into the first layer', () => {
    expect(computeLayers([makeDef('A')])).toEqual([['A']]);
  });

  it('puts each module of a chain into its own layer', () => {
    const modules = [makeDef('A'), makeDef('B', ['A']), makeDef('C', ['B'])];
    expect(computeLayers(modules)).toEqual([['A'], ['B'], ['C']]);
  });

  it('layers the example graph by longest path', () => {
    expect(computeLayers(exampleGraph)).toEqual([['A'], ['B', 'C'], ['D'], ['E']]);
  });

  it('places the joining module of a diamond exactly once', () => {
    const modules = [makeDef('A'), makeDef('B', ['A']), makeDef('C', ['A']), makeDef('D', ['B', 'C'])];
    expect(computeLayers(modules)).toEqual([['A'], ['B', 'C'], ['D']]);
  });

  it('uses the longest path when a module has dependencies on different depths', () => {
    const modules = [makeDef('A'), makeDef('B', ['A']), makeDef('C', ['A', 'B'])];
    expect(computeLayers(modules)).toEqual([['A'], ['B'], ['C']]);
  });

  it('includes all parts of a disconnected graph', () => {
    const modules = [makeDef('A'), makeDef('B', ['A']), makeDef('X')];
    expect(computeLayers(modules)).toEqual([['A', 'X'], ['B']]);
  });

  it('keeps the registration order within a layer', () => {
    const modules = [makeDef('C'), makeDef('B'), makeDef('A')];
    expect(computeLayers(modules)).toEqual([['C', 'B', 'A']]);
  });

  it('does not depend on the registration order across layers', () => {
    const modules = [makeDef('B', ['A']), makeDef('A')];
    expect(computeLayers(modules)).toEqual([['A'], ['B']]);
  });

  it('omits modules that are part of a cycle', () => {
    const modules = [makeDef('A', ['C']), makeDef('B', ['A']), makeDef('C', ['B'])];
    expect(computeLayers(modules)).toEqual([]);
  });

  it('omits modules that depend on a cycle but keeps independent modules', () => {
    const modules = [makeDef('A', ['B']), makeDef('B', ['A']), makeDef('C', ['A']), makeDef('D')];
    expect(computeLayers(modules)).toEqual([['D']]);
  });

  it('ignores dependencies on unknown modules', () => {
    expect(computeLayers([makeDef('A', ['missing'])])).toEqual([['A']]);
  });
});
```

### Verification

- `npx ng test --no-watch` → `Tests 62 passed (62)`.

---

## Step 4 — Use `computeLayers` in the graph component

Replace the full content of `src/app/orchestrator/orchestrator-graph/orchestrator-graph.ts` with:

```typescript
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Module, ModuleId } from '../../module/module';
import { Orchestrator } from '../orchestrator';
import { ModuleCard } from '../../module/module-card/module-card';
import { computeLayers } from '../kahn';
import { NODE_WIDTH, NODE_HEIGHT, SPACING_X, SPACING_Y } from './graph-constants';
import { EdgeLayout, GraphLayout, NodeLayout } from './graph-layout';

@Component({
  selector: 'app-orchestrator-graph',
  imports: [ModuleCard],
  templateUrl: './orchestrator-graph.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrchestratorGraph {
  private readonly orchestrator = inject(Orchestrator);

  protected readonly states = this.orchestrator.states;
  protected readonly layout = computed(() => computeLayout(this.orchestrator.modules()));

  protected retry(id: ModuleId): void {
    this.orchestrator.retry(id);
  }
}

function computeLayout(modules: Module[]): GraphLayout {
  const layers = computeLayers(modules);
  const positions = positionNodes(layers);
  const nodes = [...positions.values()];

  return {
    nodes,
    edges: createEdges(modules, positions),
    width: calculateWidth(nodes),
    height: calculateHeight(layers),
  };
}

function positionNodes(layers: ModuleId[][]): Map<ModuleId, NodeLayout> {
  const positions = new Map<ModuleId, NodeLayout>();
  layers.forEach((moduleIds, depth) => positionLayer(moduleIds, depth, positions));
  return positions;
}

function positionLayer(moduleIds: ModuleId[], depth: number, positions: Map<ModuleId, NodeLayout>): void {
  moduleIds.forEach((id, index) => positions.set(id, createNodeLayout(id, index, depth)));
}

function createNodeLayout(id: ModuleId, index: number, depth: number): NodeLayout {
  return {
    id,
    x: index * (NODE_WIDTH + SPACING_X),
    y: depth * (NODE_HEIGHT + SPACING_Y),
  };
}

function createEdges(modules: Module[], positions: Map<ModuleId, NodeLayout>): EdgeLayout[] {
  return modules.flatMap((module) => createEdgesToModule(module, positions));
}

function createEdgesToModule(module: Module, positions: Map<ModuleId, NodeLayout>): EdgeLayout[] {
  const to = positions.get(module.id);
  if (!to) return [];
  return findDependencyPositions(module, positions).map((from) => createEdge(from, to));
}

function findDependencyPositions(module: Module, positions: Map<ModuleId, NodeLayout>): NodeLayout[] {
  return module.dependsOn
    .filter((dependencyId) => positions.has(dependencyId))
    .map((dependencyId) => positions.get(dependencyId)!);
}

function createEdge(from: NodeLayout, to: NodeLayout): EdgeLayout {
  return {
    id: `${from.id}->${to.id}`,
    x1: from.x + NODE_WIDTH / 2,
    y1: from.y + NODE_HEIGHT,
    x2: to.x + NODE_WIDTH / 2,
    y2: to.y,
  };
}

function calculateWidth(nodes: NodeLayout[]): number {
  return Math.max(0, ...nodes.map((node) => node.x + NODE_WIDTH));
}

function calculateHeight(layers: ModuleId[][]): number {
  const layerCount = Math.max(layers.length, 1);
  return layerCount * (NODE_HEIGHT + SPACING_Y) - SPACING_Y;
}
```

### Verification

- `npx ng build` → succeeds without errors.
- `npx ng test --no-watch` → `Tests 62 passed (62)`.
- Manual check: `npx ng serve`, open `http://localhost:4200`, click Start. The graph must look exactly as before: A on top, B and C in the second row, D in the third row, E at the bottom, with arrows between them. Stop the server afterwards.

---

## Step 5 — Documentation

Create `docs/kahn-algorithm.md` in **German**, in the same style as `docs/cycle-detection.md`. Sections:

1. `# Kahn-Algorithmus im Modul-Graph` + one intro sentence.
2. `## Die Idee` — modules without open dependencies come first; a finished module "removes" its outgoing edges; modules whose open dependencies drop to 0 come next.
3. `## Zwei Varianten in kahn.ts` — table with two rows:
   - `getReadyModules`: runtime variant in the Orchestrator, readiness derived from module states (`Completed`), no counter, runs asynchronously and in parallel.
   - `computeLayers`: classic loop with counter (open dependencies) + FIFO queue, groups modules by longest path for the graph layout.
4. `## Beispiel` — mermaid `flowchart LR` of the example graph (A→B, A→C, C→D, B→E, D→E) and a step table for `computeLayers` with columns `Schritt | Aus Queue | Offene Abhängigkeiten danach | Queue danach | Tiefe`. Use these rows:

   | Schritt | Aus Queue | Offene Abhängigkeiten danach | Queue danach | Tiefe |
   |---|---|---|---|---|
   | Start | – | A:0, B:1, C:1, D:1, E:2 | `[A]` | – |
   | 1 | A | B:0, C:0, D:1, E:2 | `[B, C]` | A = 0 |
   | 2 | B | C:0, D:1, E:1 | `[C]` | B = 1 |
   | 3 | C | D:0, E:1 | `[D]` | C = 1 |
   | 4 | D | E:0 | `[E]` | D = 2 |
   | 5 | E | – | `[]` | E = 3 |

   Result: `[[A], [B, C], [D], [E]]`.
5. `## Zyklen` — modules on or behind a cycle never reach 0 and are omitted. The cycle error message comes from the DFS in [cycle-detection.md](./cycle-detection.md).

### Verification

- None (documentation only).

---

## Step 6 — Final check

1. `npx ng build` → succeeds.
2. `npx ng test --no-watch` → `Tests 62 passed (62)`.
3. Search the `src` folder for `computeDepths` → found only in `src/app/orchestrator/kahn.ts`.
4. Search the `src` folder for `getReadyModules` → found only in `kahn.ts`, `kahn.spec.ts`, and `orchestrator.ts`.
5. Search the `src` folder for `function buildDependentsMap` → found only in `src/app/module/module-utils.ts`.

---

## Step 7 — Delete this plan

Delete the file `REFACTORING-KAHN.md` in the repository root.
