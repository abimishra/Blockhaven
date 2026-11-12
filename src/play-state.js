export function restorePlayState(data) {
  if (data === undefined) return { time: 0 };
  if (!data || typeof data !== 'object' || !Number.isFinite(data.time) || data.time < 0 || data.time >= 1200) throw new Error('The world contains an invalid day clock.');
  return { time: data.time };
}
