/**
 * Today's crowd, shared between the game and the night sky: every player who
 * finished today's flake drifts behind the game as a small crystal, a mark
 * left for the next player.
 */

type Listener = (count: number) => void;

let crowd = 0;
const listeners = new Set<Listener>();

export const CROWD_MAX_CRYSTALS = 40;

export const setCrowd = (count: number): void => {
  const next = Math.max(0, Math.floor(count));
  if (next === crowd) return;
  crowd = next;
  for (const listener of listeners) listener(crowd);
};

export const subscribeCrowd = (listener: Listener): (() => void) => {
  listeners.add(listener);
  listener(crowd);
  return () => {
    listeners.delete(listener);
  };
};
