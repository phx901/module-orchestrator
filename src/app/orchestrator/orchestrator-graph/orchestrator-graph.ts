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
