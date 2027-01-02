export type Rand = () => number;

export function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pick<T>(items: readonly T[], rand: Rand): T {
  return items[Math.floor(rand() * items.length)];
}

/** Draws every item once before repeating, and never the same item twice in a row. */
export function deck<T>(items: readonly T[], rand: Rand): () => T {
  let pile: T[] = [];
  let last: T | undefined;
  return () => {
    if (pile.length === 0) {
      pile = shuffle(items, rand);
      if (pile.length > 1 && pile[pile.length - 1] === last) pile.unshift(pile.pop() as T);
    }
    last = pile.pop() as T;
    return last;
  };
}

/** The answer plus up to `count - 1` distinct distractors, in random order. */
export function withDistractors(answer: string, pool: readonly string[], rand: Rand, count = 4): string[] {
  const others = shuffle([...new Set(pool)].filter((item) => item !== answer), rand).slice(0, count - 1);
  return shuffle([answer, ...others], rand);
}
