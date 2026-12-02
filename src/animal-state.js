// Farm animals are separate from creature companions: companions keep their own
// three-per-world limit, while befriended farm animals (pets) have this limit.
export const PET_LIMIT = 6;
export const PET_NAME_LIMIT = 32;
export const ANIMAL_SPECIES = Object.freeze({
  puffwool: { name: 'Puffwool', trait: 'Woolly cloud-grazer — nibbles clover and hums', speed: 0.7, radius: 0.45, height: 1.2 },
  clucklet: { name: 'Clucklet', trait: 'Speckled ground bird — pecks for seeds and chirps', speed: 1.1, radius: 0.3, height: 0.8 },
  dapplemoo: { name: 'Dapplemoo', trait: 'Gentle dappled grazer — moos softly at sunset', speed: 0.5, radius: 0.5, height: 1.5 },
  snufflet: { name: 'Snufflet', trait: 'Round little snuffler — roots for acorns', speed: 0.9, radius: 0.35, height: 0.8 },
  breezemane: { name: 'Breezemane', trait: 'Breezy runner — loves a gentle gallop with a friend', speed: 1, radius: 0.5, height: 1.9, rideable: true },
});
// Befriended animals offer one bundle at a time after this much active play.
export const PRODUCE = Object.freeze({
  wool: { name: 'Puff Wool', species: 'puffwool', seconds: 90, yield: 1 },
  egg: { name: 'Speckled Eggs', species: 'clucklet', seconds: 45, yield: 2 },
  milk: { name: 'Dapple Milk', species: 'dapplemoo', seconds: 60, yield: 1 },
});
export const produceFor = species => Object.entries(PRODUCE).find(([, p]) => p.species === species)?.[0] ?? null;
export const HORSE = Object.freeze({
  halfWidth: 0.42, halfLength: 0.82, height: 2.6, rider: 1.05,
  gallop: 8, reverse: 2, acceleration: 6, steering: 2.4,
});

/** Remove control characters and extra spaces; returns '' when unusable. */
export function cleanPetName(name) {
  if (typeof name !== 'string') return '';
  const cleaned = name.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length <= PET_NAME_LIMIT ? cleaned : '';
}

/** Validate saved pets without retaining caller-owned objects or extra fields. */
export function restorePets(records = [], world) {
  if (!Array.isArray(records) || records.length > PET_LIMIT) throw new Error('The world contains an invalid farm animal list.');
  const ids = new Set();
  return records.map(record => {
    if (!record || typeof record !== 'object' || Array.isArray(record) ||
        typeof record.id !== 'string' || !record.id || record.id.length > 100 || record.id !== record.id.trim() || ids.has(record.id) ||
        !Object.hasOwn(ANIMAL_SPECIES, record.species) || !['follow', 'stay'].includes(record.mode) ||
        !cleanPetName(record.name) || cleanPetName(record.name) !== record.name ||
        ![record.x, record.y, record.z, record.yaw].every(Number.isFinite) ||
        Math.abs(record.x) >= 1e6 || Math.abs(record.z) >= 1e6 || record.y < 1 || record.y > 44 || Math.abs(record.yaw) > 1e6 ||
        world && !world.inBounds(Math.floor(record.x), 1, Math.floor(record.z))) throw new Error('The world contains an invalid farm animal.');
    const kind = produceFor(record.species), produce = record.produce ?? 0;
    if (!Number.isFinite(produce) || produce < 0 || produce > (kind ? PRODUCE[kind].seconds : 0)) throw new Error('The world contains an invalid farm animal.');
    ids.add(record.id);
    return { id: record.id, species: record.species, name: record.name, mode: record.mode, x: record.x, y: record.y, z: record.z, yaw: record.yaw, produce };
  });
}

export function restoreRiding(ridingId = null, pets = []) {
  if (ridingId === null) return null;
  if (typeof ridingId !== 'string' || !pets.some(pet => pet.id === ridingId && ANIMAL_SPECIES[pet.species].rideable)) throw new Error('The saved rider does not belong to a befriended horse.');
  return ridingId;
}
