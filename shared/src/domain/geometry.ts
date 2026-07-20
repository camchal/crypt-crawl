/** 2D grid geometry and the cardinal directions, as string-union "enums". */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/**
 * Cardinal direction. We model enums as `as const` objects + a derived union
 * type rather than TS `enum`: the wire value is a readable string, it is
 * tree-shakeable, and it never produces a reverse-mapping object at runtime.
 */
export const Direction = {
  North: "north",
  East: "east",
  South: "south",
  West: "west",
} as const;
export type Direction = (typeof Direction)[keyof typeof Direction];

/** Clockwise order — the index doubles as the rotation state for turning. */
export const DIRECTION_ORDER = [Direction.North, Direction.East, Direction.South, Direction.West] as const;

export const DIRECTION_DELTA: Readonly<Record<Direction, Vec2>> = {
  [Direction.North]: { x: 0, y: -1 },
  [Direction.East]: { x: 1, y: 0 },
  [Direction.South]: { x: 0, y: 1 },
  [Direction.West]: { x: -1, y: 0 },
};

export const directionIndex = (d: Direction): number => DIRECTION_ORDER.indexOf(d);

/** Rotate clockwise by `steps` quarter-turns (negative = counter-clockwise). */
export const rotate = (d: Direction, steps: number): Direction => {
  const n = DIRECTION_ORDER.length;
  return DIRECTION_ORDER[(directionIndex(d) + (steps % n) + n) % n];
};
export const turnLeft = (d: Direction): Direction => rotate(d, -1);
export const turnRight = (d: Direction): Direction => rotate(d, 1);
export const opposite = (d: Direction): Direction => rotate(d, 2);

export const addDelta = (p: Vec2, d: Direction): Vec2 => ({
  x: p.x + DIRECTION_DELTA[d].x,
  y: p.y + DIRECTION_DELTA[d].y,
});

export const vecEquals = (a: Vec2, b: Vec2): boolean => a.x === b.x && a.y === b.y;
