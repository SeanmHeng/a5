import { addDays, weekDates, weekdayIndex } from './dates';
import { LocalDate, Mission, PlanVersion, Workout } from './models';

// What is due on each day, once missions can move. Pure: nothing here reads or saves anything.

/** A workout due on one day: a stored mission, or the template's workout before one is made. */
export interface Slot {
  date: LocalDate;
  workout: Workout;
  mission?: Mission;
}

/** Where a workout goes. It keeps the template day it came from, which never changes. */
export interface Placement {
  scheduledDate: LocalDate;
  workout: Workout;
  dueDate: LocalDate;
}

/** A day a workout can go to. `with` is the workout there, which swaps places with it. */
export interface Option {
  date: LocalDate;
  with?: Slot;
}

export interface WeekDay {
  date: LocalDate;
  slot?: Slot;
  /** The workout from this template day was moved to another day. */
  movedTo?: { date: LocalDate; name: string };
  options: Option[];
  /** Why the workout here can't move, when it can't. */
  locked?: string;
}

const scheduled = (missions: Mission[]) => missions.filter((m) => m.scheduledDate !== undefined);

/**
 * The workout due on `date`: the stored mission due then, else the template's workout unless a
 * stored mission already took it to another day. Extra missions are never due.
 */
export function dueOn(
  date: LocalDate,
  template: Workout | null,
  missions: Mission[],
): Slot | undefined {
  const all = scheduled(missions);
  const mission = all.find((m) => m.dueDate === date);
  if (mission) return { date, workout: mission.workout, mission };
  const movedAway = all.some((m) => m.scheduledDate === date);
  return template && !movedAway ? { date, workout: template } : undefined;
}

/**
 * The missions to save as missed: each workout due on a day before `today` that never started. A
 * moved workout is due on its new day only, and rest days produce nothing. `plans` is every split.
 */
export function overdue(
  today: LocalDate,
  trackingStart: LocalDate,
  plans: PlanVersion[],
  missions: Mission[],
): (Mission | Omit<Mission, 'id'>)[] {
  const byDate = [...plans].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const missed: (Mission | Omit<Mission, 'id'>)[] = [];
  for (let date = trackingStart; date < today; date = addDays(date, 1)) {
    const week = byDate.filter((p) => p.effectiveFrom <= date).at(-1)?.week;
    const slot = dueOn(date, week?.[weekdayIndex(date)] ?? null, missions);
    if (!slot) continue;
    if (!slot.mission) {
      missed.push({ scheduledDate: date, dueDate: date, workout: slot.workout, status: 'missed' });
    } else if (slot.mission.status === 'pending') {
      missed.push({ ...slot.mission, status: 'missed' });
    }
  }
  return missed;
}

/** Not started, and not past its due day. */
function canMove({ date, mission }: Slot, today: LocalDate): boolean {
  return date >= today && (!mission || mission.status === 'pending');
}

function reasonLocked(slot: Slot, today: LocalDate): string | undefined {
  const status = slot.mission?.status;
  if (status === 'completed') return 'Completed, so it stays here.';
  if (status === 'active') return 'Started, so it stays here.';
  if (status === 'missed') return 'Missed, so it stays here.';
  if (slot.date < today) return 'This day has passed.';
  return undefined;
}

/** The seven days of `today`'s week, with where each workout can go. */
export function weekOf(
  today: LocalDate,
  week: PlanVersion['week'],
  trackingStart: LocalDate,
  missions: Mission[],
): WeekDay[] {
  const dates = weekDates(today);
  const slots = dates.map((date) =>
    dueOn(date, date >= trackingStart ? (week[weekdayIndex(date)] ?? null) : null, missions),
  );
  return dates.map((date, i) => {
    const slot = slots[i];
    const away = scheduled(missions).find((m) => m.scheduledDate === date && m.dueDate !== date);
    const movedTo = away && { date: away.dueDate, name: away.workout.name };
    if (!slot) return { date, movedTo, options: [] };

    const options = canMove(slot, today)
      ? dates.flatMap((other, j): Option[] => {
          if (j === i || other < today) return [];
          if (!slots[j]) return [{ date: other }];
          return canMove(slots[j], today) ? [{ date: other, with: slots[j] }] : [];
        })
      : [];
    const locked =
      reasonLocked(slot, today) ??
      (options.length
        ? undefined
        : 'No open day left this week, and nothing pending to swap with.');
    return { date, slot, movedTo, options, locked };
  });
}

/** The move, or both halves of a swap. */
export function placementsFor(from: Slot, to: Option): Placement[] {
  const place = (slot: Slot, dueDate: LocalDate): Placement => ({
    scheduledDate: slot.mission?.scheduledDate ?? slot.date,
    workout: slot.workout,
    dueDate,
  });
  return to.with ? [place(from, to.date), place(to.with, from.date)] : [place(from, to.date)];
}
