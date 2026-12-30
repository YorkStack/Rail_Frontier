import type {GameState} from '../domain/model.js';
import {elapsedDays} from '../simulation/calendar.js';

/** Why an autosave is due: something was built or bought, a game day has passed, or the page is being left. */
export type AutosaveReason='built'|'day'|'leaving';
type Watched=Pick<GameState,'tick'|'railway'|'stations'|'trains'|'routes'|'company'|'operations'>;

/** Everything a player would call "I built something": track, stations, trains, lines, loans. Running the clock does not change it. */
export const builtSignature=(state:Watched):string=>
  `${state.railway.revision}|${state.stations.length}|${state.stations.map(station=>station.classId).join()}|${state.trains.map(train=>`${train.vehicleIds.length}${train.routeId??''}`).join()}|${state.routes.map(route=>route.stops.length).join()}|${state.company.bank.loans.length}|${state.operations.network.loops.length}`;

/**
 * Decides when the running company is written to the autosave slot. A company is saved as soon as something
 * has been built or bought, at least once every game day while the clock runs, and when the page is hidden
 * or left with anything unsaved. Closing the browser without "Save game" therefore loses at most the
 * current game day, and never a building.
 */
export class AutosavePolicy {
  private day=0;private signature='';private tick=-1;private sequence=-1;
  constructor(state:Watched){this.reset(state);}
  /** A company just started or loaded: what is there counts as saved, nothing is written for it. */
  reset(state:Watched):void {this.day=elapsedDays(state);this.signature=builtSignature(state);this.tick=state.tick;this.sequence=state.operations.lastCommandSequence;}
  /** Call when a save of this state starts. */
  saved(state:Watched):void {this.reset(state);}
  /** Anything happened since the last save, even only a change of speed. */
  dirty(state:Watched):boolean {return state.tick!==this.tick||state.operations.lastCommandSequence!==this.sequence;}
  /** While the game runs: called every frame. */
  due(state:Watched):AutosaveReason|null {return builtSignature(state)!==this.signature?'built':elapsedDays(state)>this.day?'day':null;}
  /** When the page is hidden or closed. */
  leaving(state:Watched):AutosaveReason|null {return this.dirty(state)?'leaving':null;}
}
