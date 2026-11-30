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
