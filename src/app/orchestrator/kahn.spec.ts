import { of } from 'rxjs';
import { computeLayers, getReadyModules } from './kahn';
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
