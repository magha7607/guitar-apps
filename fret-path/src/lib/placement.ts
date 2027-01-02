import type { Lesson } from "./exercises";

export const PLACEMENT_PASS = 10;
export const PLACEMENT_SIZE = 12;

/** Placeholder the lesson player fills with fresh questions each time it opens. */
export const PLACEMENT_LESSON: Lesson = { id: "placement", title: "Placement check", exercises: [], mode: "placement" };
