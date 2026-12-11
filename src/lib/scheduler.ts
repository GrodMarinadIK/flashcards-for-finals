// Thin wrapper around FSRS that works with the JSON form stored in localStorage.
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';
import type { CardState } from './storage';

export const GRADES = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[];

const scheduler = fsrs({ enable_fuzz: true });

function toCard(state: CardState | undefined, now: Date): Card {
  if (!state) return createEmptyCard(now);
  return {
    ...state,
    due: new Date(state.due),
    last_review: state.last_review ? new Date(state.last_review) : undefined,
  } as Card;
}

export function grade(state: CardState | undefined, rating: Grade, now = new Date()): CardState {
  const { card } = scheduler.next(toCard(state, now), now, rating);
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.toISOString(),
  };
}

/** "10m", "3d", "2mo": how far away a card would be scheduled. */
export function interval(state: CardState | undefined, rating: Grade, now = new Date()): string {
  const minutes = (Date.parse(grade(state, rating, now).due) - now.getTime()) / 60000;
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  const days = minutes / 60 / 24;
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}
