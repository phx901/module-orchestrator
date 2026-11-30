import { Module, ModuleId } from './module';

export function indexModulesById(modules: Module[]): Map<ModuleId, Module> {
  return new Map(modules.map((module) => [module.id, module]));
}

/** Maps each module id to the ids of all modules that depend on it. */
export function buildDependentsMap(modules: Module[]): Map<ModuleId, ModuleId[]> {
  const map = new Map<ModuleId, ModuleId[]>();

  for (const module of modules) {
    for (const dependencyId of module.dependsOn) {
      const dependentIds = map.get(dependencyId) ?? [];
      map.set(dependencyId, [...dependentIds, module.id]);
    }
  }

  return map;
}
