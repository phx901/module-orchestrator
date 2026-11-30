import { Module, ModuleId } from '../module/module';
import { ModuleState, ModuleStatus } from '../module/module-state';
import { buildDependentsMap, indexModulesById } from '../module/module-utils';

interface KahnState {
  modulesById: Map<ModuleId, Module>;
  dependentsById: Map<ModuleId, ModuleId[]>;
  openDependencyCounts: Map<ModuleId, number>;
  queue: Module[];
  depths: Map<ModuleId, number>;
}

/** Runtime variant: returns the modules whose dependencies are all Completed. */
export function getReadyModules(modules: Module[], states: Map<ModuleId, ModuleState>): ModuleId[] {
  return modules
    .filter((module) => isPending(module, states))
    .filter((module) => hasAllDependenciesCompleted(module, states))
    .map((module) => module.id);
}

/** Classic Kahn loop: groups modules by depth (longest path from a root) for the graph layout. */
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
