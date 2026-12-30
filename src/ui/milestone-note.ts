import type {GameState} from '../domain/model.js';
import {elapsedDays} from '../simulation/calendar.js';

/** The note stays this many days after the company was founded, whatever else happens. */
export const FIRST_PASSENGERS_NOTE_DAYS=60;
/**
 * "First passengers delivered" is news for a young company with one train. It goes once the player has
 * opened the tools it points to, bought a second train, or the company is two months old, so it is never
 * still there years later.
 */
export function firstPassengersNote(state:Pick<GameState,'tick'|'trains'|'operations'>,toolsSeen:boolean):boolean {
  return state.operations.delivered.passengers>0&&!toolsSeen&&state.trains.length<=1&&elapsedDays(state)<FIRST_PASSENGERS_NOTE_DAYS;
}
