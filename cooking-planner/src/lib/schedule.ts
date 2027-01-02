import { formatClock, parseTime, toHHMM } from "./time";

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
      recipeLine = `This ${recipeTotalMin}-min meal needs more than the ${Math.max(0, windowMin)} min you have after settling in.`;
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

export interface MealTimes {
  home: string;
  start: string;
  eat: string;
  minutes: number;
  late: boolean;
}

/** Real clock times for one meal. A meal that cannot fit starts after settling in and ends later. */
export function mealTimes(homeTime: string, dinnerTime: string, minutes: number): MealTimes {
  const ready = parseTime(homeTime) + SETTLE_MINUTES;
  const ideal = parseTime(dinnerTime) - minutes;
  const late = ideal < ready;
  const start = late ? ready : ideal;
  return { home: homeTime, start: toHHMM(start), eat: toHHMM(start + minutes), minutes, late };
}
