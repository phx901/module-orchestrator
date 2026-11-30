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
