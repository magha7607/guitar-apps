import { formatClock, parseTime, toHHMM } from "./time";
import type { DayPlan, Preferences } from "./types";

/** Minutes after arriving home before cooking starts. */
export const SETTLE_MINUTES = 10;

export interface TimeFit {
  homeTime: string;
  dinnerTime: string;
  settleMin: number;
  readyAt: string;
  windowMin: number;
  fits: boolean;
  startCookBy: string;
  latestStart: string;
  summary: string;
  recipeLine: string;
}

export function cookWindowMinutes(
  homeTime: string,
  dinnerTime: string,
  settleMin = SETTLE_MINUTES,
): number {
  return parseTime(dinnerTime) - parseTime(homeTime) - settleMin;
}

export function recipeFitsWindow(
  totalMin: number,
  homeTime: string,
  dinnerTime: string,
  settleMin = SETTLE_MINUTES,
): boolean {
  const windowMin = cookWindowMinutes(homeTime, dinnerTime, settleMin);
  return windowMin > 0 && totalMin <= windowMin;
}

export function startCookBy(dinnerTime: string, totalMin: number): string {
  return toHHMM(parseTime(dinnerTime) - totalMin);
}

export function explainTimeFit(
  homeTime: string,
  dinnerTime: string,
  recipeTotalMin?: number,
  settleMin = SETTLE_MINUTES,
): TimeFit {
  const windowMin = cookWindowMinutes(homeTime, dinnerTime, settleMin);
  const readyAt = toHHMM(parseTime(homeTime) + settleMin);
  const latestStart = readyAt;
  const fits = recipeTotalMin == null ? windowMin > 0 : recipeFitsWindow(recipeTotalMin, homeTime, dinnerTime, settleMin);
  const start = recipeTotalMin == null ? latestStart : startCookBy(dinnerTime, recipeTotalMin);
  const homeLabel = formatClock(homeTime);
  const dinnerLabel = formatClock(dinnerTime);
  const readyLabel = formatClock(readyAt);
  const startLabel = formatClock(start);

  let summary: string;
  if (windowMin <= 0) {
    summary = `Home at ${homeLabel} leaves no cooking time before dinner at ${dinnerLabel}. Plan a leftover or a no-cook plate.`;
  } else {
    summary = `Home at ${homeLabel}. ${settleMin} min to settle, ready at ${readyLabel}. Dinner at ${dinnerLabel}.`;
  }

  let recipeLine = "";
  if (recipeTotalMin != null) {
    if (fits) {
      recipeLine = `Start cooking by ${startLabel} to eat at ${dinnerLabel}. This meal takes ${recipeTotalMin} min.`;
    } else {
      recipeLine = `This ${recipeTotalMin}-min meal does not fit. You only have ${Math.max(0, windowMin)} min after settling in.`;
    }
  } else if (windowMin > 0) {
    recipeLine = `Start cooking by ${readyLabel} to eat at ${dinnerLabel} if the meal uses the full ${windowMin} min.`;
  }

  return {
    homeTime,
    dinnerTime,
    settleMin,
    readyAt,
    windowMin,
    fits,
    startCookBy: start,
    latestStart,
    summary,
    recipeLine,
  };
}

export function homeTimeForDay(
  weekday: number,
  workDays: number[],
  workHomeTime: string,
  offHomeTime: string,
): string {
  return workDays.includes(weekday) ? workHomeTime : offHomeTime;
}

export const REHEAT_MINUTES = 10;

export interface MealTiming {
  home: string;
  start: string;
  eat: string;
  fits: boolean;
  windowMin: number;
  /** Minutes dinner slips past the chosen time. */
  lateMin: number;
}

/**
 * When to start and eat. A meal that cannot fit starts as soon as you have
 * settled in, and dinner moves later by the shortfall.
 */
export function mealTiming(day: Pick<DayPlan, "weekday" | "leftoverFrom">, totalMin: number, prefs: Preferences): MealTiming {
  const home = homeTimeForDay(day.weekday, prefs.workDays, prefs.workHomeTime, prefs.offHomeTime);
  const windowMin = cookWindowMinutes(home, prefs.dinnerTime);
  const dinner = parseTime(prefs.dinnerTime);
  if (day.leftoverFrom) {
    const eat = Math.max(dinner, parseTime(home) + REHEAT_MINUTES);
    return { home, start: toHHMM(eat - REHEAT_MINUTES), eat: toHHMM(eat), fits: true, windowMin, lateMin: eat - dinner };
  }
  const lateMin = Math.max(0, totalMin - windowMin);
  const eat = dinner + lateMin;
  return { home, start: toHHMM(eat - totalMin), eat: toHHMM(eat), fits: lateMin === 0, windowMin, lateMin };
}
