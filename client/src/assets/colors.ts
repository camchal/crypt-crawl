// Player colors, tuned to sit in the warm "DOS blood" atmosphere while staying
// distinguishable. Still spans red/amber/green/blue so players read apart, but
// desaturated toward the crypt palette instead of bright pastels.
export const COLORS = ["#d13a2a", "#e0913a", "#9aab5a", "#5f97a6", "#c8b090", "#b07a86"];

/** Palette color for a player, indexed by their shared `colorIndex`. */
export const playerColor = (colorIndex: number): string => COLORS[colorIndex % COLORS.length];
