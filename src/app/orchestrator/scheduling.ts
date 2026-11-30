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
