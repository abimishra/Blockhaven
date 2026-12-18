/**
 * The context button label for what the player is aiming at or standing near,
 * or null when there is nothing to use. Every input may be missing (null/false).
 */
export function contextAction({ drivingId, ridingId, fishingState, blast, bench, bed, chest, waystone, crate, stand, trough, crop, machine, sign, gate, door, villager, butterfly, fishWater, produce, horse, car, farmAnimal } = {}) {
  if (drivingId) return 'Exit vehicle';
  if (ridingId) return 'Dismount';
  if (fishingState === 'biting') return 'Reel in catch!';
  if (fishingState === 'casting') return 'Reel in line';
  if (blast) return 'Preview blast';
  if (bench) return 'Open Crafting Bench';
  if (bed) return 'Rest until morning';
  if (waystone) return 'Use Waystone';
  if (chest) return 'Open storage chest';
  if (crate) return 'Search supply crate';
  if (stand) return 'View farm stand';
  if (trough) return 'Feed at trough';
  if (crop) return 'Tend crop';
  if (machine) return 'Inspect machine';
  if (sign) return 'Edit sign';
  if (gate) return gate.open ? 'Close gate' : 'Open gate';
  if (door) return door.open ? 'Close door' : 'Open door';
  if (villager) return `Trade with ${villager.name}`;
  if (butterfly) return 'Catch butterfly';
  if (fishWater) return 'Cast fishing line';
  if (produce) return `Collect ${produce}`;
  if (horse) return `Ride ${horse.name}`;
  if (car) return car.boat ? 'Row boat' : 'Drive vehicle';
  if (farmAnimal) return farmAnimal.isPet ? `Visit ${farmAnimal.name}` : 'Feed animal';
  return null;
}
