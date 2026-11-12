export const COMPANION_SPECIES = Object.freeze([
  'Wispuff', 'Mosskip', 'Pebblefold', 'Glimmerloom',
  'Drowsprig', 'Cinderibbon', 'Bramblebit', 'Tidejelly',
]);

/** Validate saved companions without retaining caller-owned objects or extra fields. */
export function validateCompanions(records = []) {
  if (!Array.isArray(records) || records.length > 3) throw new TypeError('Save at most three companions.');
  const ids = new Set();
  return Array.from(records, record => {
    if (!record || typeof record !== 'object' || Array.isArray(record) ||
        typeof record.id !== 'string' || !record.id.trim() || record.id.length > 100 ||
        record.id !== record.id.trim() || ids.has(record.id) ||
        !COMPANION_SPECIES.includes(record.species) ||
        !['follow', 'stay'].includes(record.mode) ||
        typeof record.name !== 'string' || !record.name.trim() || record.name.trim().length > 32 ||
        ![record.x, record.y, record.z].every(Number.isFinite) ||
        Math.abs(record.x) > 1e6 || Math.abs(record.z) > 1e6 || record.y < 1 || record.y > 44) {
      throw new TypeError('Invalid companion record.');
    }
    ids.add(record.id);
    return {
      id: record.id, species: record.species, name: record.name.trim(), mode: record.mode,
      x: record.x, y: record.y, z: record.z,
    };
  });
}
