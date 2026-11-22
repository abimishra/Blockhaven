import { collides } from './world.js';

export class EditHistory {
  constructor(world, limit = 100, blocksCell = () => false) {
    this.world = world;
    this.limit = limit;
    this.blocksCell = blocksCell;
    this.undoStack = [];
    this.redoStack = [];
  }
  run(action) {
    const { result, changes } = this.world.captureEdit(action);
    if (changes.length) {
      this.undoStack.push(changes);
      if (this.undoStack.length > this.limit) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    return result;
  }
  undo(player) { return this.apply(this.undoStack, this.redoStack, 'before', player); }
  redo(player) { return this.apply(this.redoStack, this.undoStack, 'after', player); }
  apply(source, destination, side, player) {
    const changes = source.at(-1);
    if (!changes) return { error: `Nothing to ${side === 'before' ? 'undo' : 'redo'} yet.` };
    const expected = side === 'before' ? 'after' : 'before';
    if (changes.some(change => this.blocksCell(...change.cell, change[side]))) return { error: 'Move the vehicle before restoring blocks here.' };
    if (changes.some(change => this.world.get(...change.cell) !== change[expected] ||
      this.world.getSignText(...change.cell) !== change[`${expected}Text`])) return { error: 'Those blocks have changed. This action cannot be restored safely.' };
    const { result } = this.world.captureEdit(() => {
      for (const change of changes) {
        this.world.set(...change.cell, change[side]);
        if (change[`${side}Text`]) this.world.setSignText(...change.cell, change[`${side}Text`]);
        else if (this.world.getSignText(...change.cell)) this.world.setSignText(...change.cell, '');
      }
      if (collides(this.world, player)) return { error: 'Step away before restoring blocks here.' };
      return { cells: changes.map(change => change.cell) };
    });
    if (!result.error) { source.pop(); destination.push(changes); }
    return result;
  }
}
