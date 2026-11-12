export const VEHICLE_LIMIT = 4;
export const VEHICLE_COLORS = ['#d58050', '#6e9fa8', '#b6b16b', '#a88baa'];

export function restoreVehicles(data = [], world) {
  if (!Array.isArray(data) || data.length > VEHICLE_LIMIT) throw new Error('The world contains an invalid vehicle list.');
  const ids = new Set();
  return data.map(car => {
    if (!car || typeof car.id !== 'string' || !car.id || car.id.length > 80 || ids.has(car.id) ||
        ![car.x, car.y, car.z, car.yaw].every(Number.isFinite) ||
        Math.abs(car.x) >= 1_000_000 || Math.abs(car.z) >= 1_000_000 ||
        car.y < 1 || car.y > 43 || Math.abs(car.yaw) > 1e6 || !VEHICLE_COLORS.includes(car.color) ||
        world && !world.inBounds(Math.floor(car.x), 1, Math.floor(car.z))) throw new Error('The world contains an invalid rover.');
    ids.add(car.id);
    return { id: car.id, x: car.x, y: car.y, z: car.z, yaw: car.yaw, color: car.color };
  });
}
