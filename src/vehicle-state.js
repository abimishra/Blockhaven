export const VEHICLE_LIMIT = 4;
export const VEHICLE_COLORS = ['#d58050', '#6e9fa8', '#b6b16b', '#a88baa'];
export const VEHICLE_TYPES = {
  rover: { name: 'Rover', halfWidth: 0.66, halfLength: 1.06, height: 2.1, speed: 7, acceleration: 5, steering: 1.6 },
  buggy: { name: 'Trail Buggy', halfWidth: 0.5, halfLength: 0.82, height: 1.45, speed: 9, acceleration: 6, steering: 1.9 },
  truck: { name: 'Delivery Truck', halfWidth: 0.8, halfLength: 1.5, height: 2.6, speed: 5, acceleration: 3, steering: 1.1 },
};
// Rowboats share the four-vehicle fleet limit and only move while floating on water.
export const BOAT_TYPES = {
  rowboat: { name: 'Rowboat', halfWidth: 0.6, halfLength: 1.1, height: 1.1, speed: 4.5, acceleration: 3, steering: 1.6, boat: true },
};
/** Every saved fleet type: land vehicles plus boats. */
export const VEHICLE_KINDS = { ...VEHICLE_TYPES, ...BOAT_TYPES };

export function restoreVehicles(data = [], world) {
  if (!Array.isArray(data) || data.length > VEHICLE_LIMIT) throw new Error('The world contains an invalid vehicle list.');
  const ids = new Set();
  return data.map(car => {
    const type = car?.type ?? 'rover';
    if (!car || typeof car.id !== 'string' || !car.id || car.id.length > 80 || ids.has(car.id) ||
        ![car.x, car.y, car.z, car.yaw].every(Number.isFinite) ||
        Math.abs(car.x) >= 1_000_000 || Math.abs(car.z) >= 1_000_000 ||
        car.y < 1 || car.y > 43 || Math.abs(car.yaw) > 1e6 || !VEHICLE_COLORS.includes(car.color) ||
        !Object.hasOwn(VEHICLE_KINDS, type) || world && !world.inBounds(Math.floor(car.x), 1, Math.floor(car.z))) throw new Error('The world contains an invalid rover.');
    ids.add(car.id);
    return { id: car.id, x: car.x, y: car.y, z: car.z, yaw: car.yaw, color: car.color, type };
  });
}
