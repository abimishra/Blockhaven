import * as THREE from 'three';
import { BLOCKS, FACTORY_RESOURCES, FACTORY_RECIPES, blockBounds, machineDirection, machinePorts } from './blocks.js';
import { restoreFactories, FACTORY_LIMIT, BIN_CAPACITY } from './factory-state.js';

const keyFor = (x, y, z) => `${x},${y},${z}`;
const inputs = () => FACTORY_RECIPES.map(([id]) => id);
const recipes = new Map(FACTORY_RECIPES);
const outputFor = id => recipes.get(id);
const isBelt = machine => ['conveyor', 'corner', 'splitter'].includes(machine.kind);
const totalStock = machine => machine.stock.reduce((sum, [, count]) => sum + count, 0);

export function createFactories(scene, world, saved) {
  const restored = restoreFactories(saved, world);
  const states = new Map(restored.machines.map(record => [keyFor(record.x, record.y, record.z), record]));
  const collected = new Map(restored.collected);
  const geometry = new THREE.BoxGeometry(0.23, 0.23, 0.23);
  const material = new THREE.MeshLambertMaterial();
  const items = new THREE.InstancedMesh(geometry, material, FACTORY_LIMIT);
  items.name = 'Factory cargo'; items.frustumCulled = false; items.count = 0;
  items.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(items);
  let machines = new Map(), powerCells = new Set(), accumulator = 0;
  function refresh() {
    const next = new Map();
    for (const [key, id] of world.edits) {
      const kind = BLOCKS[id]?.machine;
      if (!kind) continue;
      const [x, y, z] = typeof key === 'string' ? key.split(',').map(Number) : [key % 64, Math.floor(key / 4096), Math.floor(key / 64) % 64];
      const cell = keyFor(x, y, z), previous = machines.get(cell);
      if (previous && previous.kind !== kind) states.delete(cell);
      if (!states.has(cell)) states.set(cell, { x, y, z, progress: 0, ready: false, turn: 0, resource: FACTORY_RESOURCES.ironOre, cargo: null, stock: [] });
      next.set(cell, { ...states.get(cell), id, kind });
    }
    if (next.size > FACTORY_LIMIT) throw new Error(`A world can have at most ${FACTORY_LIMIT} factory machines.`);
    machines = next;
    powerCells = new Set();
    const generators = [...machines.values()].filter(machine => machine.kind === 'generator');
    for (const machine of machines.values()) if (generators.some(generator =>
      Math.hypot(generator.x - machine.x, generator.y - machine.y, generator.z - machine.z) <= 8)) powerCells.add(keyFor(machine.x, machine.y, machine.z));
    for (const key of states.keys()) if (!machines.has(key)) states.delete(key);
  }
  refresh();
  function powered(machine) {
    return powerCells.has(keyFor(machine.x, machine.y, machine.z));
  }
  function destinations(machine) {
    const ports = machinePorts(machine.id).outputs;
    return ports.map(([dx, dz], index) => ({ index, next: machines.get(keyFor(machine.x + dx, machine.y, machine.z + dz)) }));
  }
  function accepts(machine, id, source) {
    if (!machine || !powered(machine)) return false;
    if (source && ['corner', 'splitter'].includes(machine.kind) && !machinePorts(machine.id).inputs.some(([dx, dz]) => machine.x + dx === source.x && machine.z + dz === source.z)) return false;
    if (machine.kind === 'storage') return totalStock(machine) < BIN_CAPACITY;
    return !machine.cargo && (isBelt(machine) || machine.kind === 'processor' && outputFor(id) !== undefined);
  }
  function sync() {
    for (const [key, machine] of machines) {
      const { x, y, z, progress, ready, turn, resource, cargo, stock } = machine;
      states.set(key, { x, y, z, progress, ready, turn, resource, cargo: cargo ? { ...cargo } : null, stock: stock.map(entry => [...entry]) });
    }
  }
  function tick() {
    for (const machine of machines.values()) {
      if (!powered(machine)) continue;
      if (machine.kind === 'extractor' && !machine.cargo) {
        machine.progress = Math.min(3, machine.progress + 0.2);
        if (machine.progress >= 3 - 1e-8) {
          machine.cargo = { id: machine.resource, age: 0 }; machine.ready = true; machine.progress = 0;
        }
      } else if (isBelt(machine) && machine.cargo) {
        machine.cargo.age = Math.min(1, machine.cargo.age + 0.25);
        machine.ready = machine.cargo.age >= 1;
      } else if (machine.kind === 'processor' && machine.cargo && !machine.ready) {
        const output = outputFor(machine.cargo.id);
        if (output !== undefined) {
          machine.progress = Math.min(4, machine.progress + 0.2);
          if (machine.progress >= 4 - 1e-8) {
            machine.cargo.id = output; machine.ready = true; machine.progress = 0;
          }
        }
      }
    }
    // Reserve destinations before transferring, so map order cannot move an item multiple cells.
    const transfers = [], reserved = new Set();
    for (const machine of [...machines.values()].sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z)) {
      if (!powered(machine) || !machine.cargo || !machine.ready) continue;
      const choices = destinations(machine);
      if (machine.kind === 'splitter' && machine.turn) choices.reverse();
      const choice = choices.find(({ next }) => accepts(next, machine.cargo.id, machine) && !reserved.has(keyFor(next.x, next.y, next.z)));
      if (!choice) continue;
      const { next, index } = choice;
      reserved.add(keyFor(next.x, next.y, next.z)); transfers.push([machine, next]);
      if (machine.kind === 'splitter') machine.turn = 1 - index;
    }
    for (const [source, destination] of transfers) {
      if (destination.kind === 'storage') {
        const entry = destination.stock.find(([id]) => id === source.cargo.id);
        if (entry) entry[1]++;
        else destination.stock.push([source.cargo.id, 1]);
      } else {
        destination.cargo = { id: source.cargo.id, age: 0 }; destination.ready = false; destination.progress = 0;
      }
      source.cargo = null; source.ready = false; source.progress = 0;
    }
    sync();
  }
  const transform = new THREE.Object3D(), color = new THREE.Color();
  function render() {
    let count = 0;
    for (const machine of machines.values()) {
      if (!machine.cargo) continue;
      const ports = machinePorts(machine.id);
      const age = Math.min(1, machine.cargo.age + (powered(machine) ? accumulator / 0.8 : 0));
      const port = age < 0.5 ? ports.inputs[0] : ports.outputs[machine.kind === 'splitter' ? machine.turn : 0];
      const offset = isBelt(machine) ? Math.abs(age - 0.5) * 0.7 : 0;
      transform.position.set(machine.x + 0.5 + port[0] * offset, machine.y + blockBounds(machine.id).max[1] + 0.16, machine.z + 0.5 + port[1] * offset);
      transform.updateMatrix();
      items.setMatrixAt(count, transform.matrix);
      color.set(BLOCKS[machine.cargo.id].color); items.setColorAt(count, color); count++;
    }
    items.count = count; items.instanceMatrix.needsUpdate = true;
    if (items.instanceColor) items.instanceColor.needsUpdate = true;
  }
  render();
  return {
    refresh() { sync(); refresh(); render(); },
    canAdd() { return machines.size < FACTORY_LIMIT; },
    update(dt) {
      accumulator += Math.min(dt, 0.1);
      while (accumulator >= 0.2 - 1e-8) { tick(); accumulator -= 0.2; }
      render();
    },
    inspect(x, y, z) {
      const machine = machines.get(keyFor(x, y, z));
      if (!machine) return null;
      const active = powered(machine), routes = destinations(machine);
      return {
        ...machine, cargo: machine.cargo && { ...machine.cargo }, stock: machine.stock.map(entry => [...entry]),
        powered: active, capacity: BIN_CAPACITY,
        status: machine.kind === 'generator' ? 'Powers machines within eight blocks'
          : !active ? 'No power: place a generator within eight blocks'
            : machine.kind === 'storage' ? `${totalStock(machine)} / ${BIN_CAPACITY} stored`
              : machine.cargo && machine.ready && !routes.some(({ next }) => accepts(next, machine.cargo.id, machine)) ? 'Output blocked: check facing, connection and destination capacity'
                : machine.kind === 'extractor' ? 'Extracting free creative resources'
                  : machine.kind === 'processor' ? machine.cargo ? 'Processing' : 'Waiting for raw resources'
                    : machine.cargo ? 'Moving cargo' : 'Waiting for cargo',
      };
    },
    setResource(x, y, z, id) {
      const machine = machines.get(keyFor(x, y, z));
      if (!machine || machine.kind !== 'extractor' || !inputs().includes(id)) return { error: 'Choose a valid extractor resource.' };
      machine.resource = id; machine.progress = 0; sync();
      return { changed: true };
    },
    collect(x, y, z) {
      const machine = machines.get(keyFor(x, y, z));
      if (!machine || machine.kind !== 'storage') return { error: 'Aim at a storage bin to collect resources.' };
      if (!machine.stock.length) return { error: 'This storage bin is empty.' };
      const amount = totalStock(machine);
      const currentTotal = [...collected.values()].reduce((sum, count) => sum + count, 0);
      if (currentTotal + amount > 999_999) return { error: 'Your collection is full. Resources remain in the bin.' };
      for (const [id, count] of machine.stock) collected.set(id, (collected.get(id) ?? 0) + count);
      machine.stock = []; sync();
      return { collected: amount };
    },
    collection() { return [...collected].map(entry => [...entry]); },
    snapshot() {
      sync();
      return restoreFactories({ machines: [...states.values()], collected: [...collected] }, world);
    },
    dispose() { scene.remove(items); geometry.dispose(); material.dispose(); },
  };
}
