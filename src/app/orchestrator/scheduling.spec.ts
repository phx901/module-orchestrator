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
