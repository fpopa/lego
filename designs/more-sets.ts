/** All boxes but the train and the tracks: 60509 and 60205 stay whole. For LEGO-23. */
export const SETS = [
  { set: '60411-1', count: 2 },
  ...['11036', '60442', '10713', '60304', '11023', '11026', '40904', '11045', '11040', '60455', '11206', '60447', '11198', '10698', '60491', '31010'].map(
    (n) => ({ set: `${n}-1`, count: 1 }),
  ),
];

/** For sketches, which are for looks only: as if there were five of each box. What is finished uses `SETS`. */
export const SKETCH_SETS = SETS.map(({ set, count }) => ({ set, count: count * 5 }));
