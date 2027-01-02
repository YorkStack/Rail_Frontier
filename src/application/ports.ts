import type { CubicCurve, GameState, Id, Speed, Vec3 } from '../domain/model.js';
import type { EngineeringQuote } from '../rail/planner.js';
import type {TrackClassId} from '../content/track-classes.js';
export type RailAnchor={nodeId:Id<'node'>}|{position:Vec3};
/** Command handlers own ID allocation, ownership and price revalidation. */
export type GameCommand =
  | { type:'setSpeed'; speed:Speed }
  | { type:'buildTrack'; curve:CubicCurve; from:RailAnchor; to:RailAnchor; expectedRevision:number; quotedCost:number; trackClassId?:TrackClassId; rulesVersion?:number }
  | { type:'buildAlignment'; curves:CubicCurve[]; from:RailAnchor; to:RailAnchor; expectedRevision:number; quotedCost:number; trackClassId?:TrackClassId; rulesVersion?:number }
  /** One-click passing loop: two turnouts and a second track beside the line, centred at the given point of an edge. */
  | { type:'buildPassingLoop'; edgeId:Id<'edge'>; edgeDistanceM:number; side:1|-1; usableLengthM:number; expectedRevision:number; quotedCost:number; trackClassId?:TrackClassId; rulesVersion?:number }
  | { type:'placeStation'; classId:string; position:{x:number;z:number}; orientationRad:number; expectedRevision:number; quotedCost:number }
  | { type:'buildStation'; nodeId:Id<'node'>; classId:string }
  | { type:'upgradeStation'; stationId:Id<'station'>; classId:string }
  /** A second platform track, or a goods shed, at a station that has a built platform. */
  | { type:'expandStation'; stationId:Id<'station'>; option:'track'|'goods-shed'; expectedRevision:number; quotedCost:number }
  /** A private siding: turnout, branch and loading track to a heavy works, as `sidingProposal` planned them. The last
   * curve is the loading track along the works' rail side; its end becomes a freight stop of that works. */
  | { type:'connectSiding'; industryId:Id<'industry'>; curves:CubicCurve[]; from:RailAnchor; expectedRevision:number; quotedCost:number; rulesVersion?:number }
  /** Sends a suggestion card away for 30 days. */
  | { type:'dismissAdvice'; key:string }
  /** A managed level crossing where a town street meets ground-level track. */
  | { type:'buildLevelCrossing'; position:{x:number;z:number}; roadHeadingRad?:number; expectedRevision:number; quotedCost:number }
  | { type:'purchaseTrain'; locomotiveId:string; vehicleIds:string[]; stationId:Id<'station'> }
  | { type:'createRoute'; stops:Id<'station'>[]; mode:'shuttle'|'loop' }
  | { type:'electrifyRoute'; routeId:Id<'route'> }
  | { type:'assignRoute'; trainId:Id<'train'>; routeId:Id<'route'> }
  | { type:'extendTrain'; trainId:Id<'train'>; vehicleIds:string[] }
  /** Orders a wagon for a moving train; the simulation couples and charges it at the next stop. */
  | { type:'orderWagon'; trainId:Id<'train'>; vehicleId:string }
  | { type:'claimStarterAid' }
  /** Signs the bank's offer and makes the planned purchase in the same step; see application/bank.ts. */
  | { type:'acceptLoan'; plan:import('./bank-plan.js').PurchasePlan; amount:number; termMonths:number; expectedInstalment:number }
  | { type:'repayLoan'; loanId:Id<'loan'>; amount:number }
  | { type:'dismissTutorial' }
  /** Events on or off and how hard. At the founding it applies at once, later from the next calendar year. */
  | { type:'setDifficulty'; difficulty:import('../domain/events.js').Difficulty }
  /** Upkeep level of the whole section (station to station) that contains the edge. */
  | { type:'setUpkeepLevel'; edgeId:Id<'edge'>; level:import('../domain/events.js').UpkeepLevel }
  /** Company rule: order an overhaul by itself when a train reaches this band. */
  | { type:'setOverhaulPolicy'; overhaulAt:'worn'|'poor'|'never' }
  /** Orders an overhaul; the train goes in at its next stop (at the works: its next stop at the works station). `cancel` withdraws the order. */
  | { type:'overhaulTrain'; trainId:Id<'train'>; by:'works'|'contract'|'cancel'; expectedCost:number }
  /** Renews the track of the section that contains the edge: shut while the gang works, or under traffic for 40 % more. */
  | { type:'renewSection'; edgeId:Id<'edge'>; mode:'closed'|'traffic'; expectedCost:number }
  /** Builds a railway works (engine shed, level 1) at a station with a platform. */
  | { type:'buildWorks'; stationId:Id<'station'>; quotedCost:number }
  /** Holds a locomotive in reserve at a works as its relief engine, or releases it with `trainId: null`. */
  | { type:'assignReliefEngine'; stationId:Id<'station'>; trainId:Id<'train'>|null }
  /** A lasting measure against one hazard on the section that contains the edge, or a spark arrester on one steam engine. */
  | { type:'buyMeasure'; measure:'felled-strip'|'snow-fence'|'firebreak'|'raise'; edgeId:Id<'edge'>; expectedCost:number }
  | { type:'buyMeasure'; measure:'spark-arrester'; trainId:Id<'train'>; expectedCost:number }
  /** Sets a warning card aside without an action: the clock runs again and the warning's default stands. */
  | { type:'acknowledgeEvent'; eventId:string }
  /** Whether decision cards stop the clock. With `pause: false` a card's default waits three days instead of one. */
  | { type:'setEventPause'; pause:boolean }
  /** An action on a warning card. */
  | { type:'prepareEvent'; eventId:string; actionId:string }
  /** A response on the card of a running event; `subjectId` names the engine on the boiler card. */
  | { type:'answerEvent'; eventId:string; choiceId:string; subjectId?:string };
export interface CommandEnvelope {sequence:number;command:GameCommand}
export type CommandResult={ok:true;createdIds:string[]}|{ok:false;reason:string};
export interface GameApplication {
  dispatch(command:CommandEnvelope):CommandResult;
  snapshot():Readonly<GameState>;
  previewTrack(curve:CubicCurve):EngineeringQuote;
}
/** What a save holds, for the list: which region, when in the game, and the cash. */
export interface SaveSummary {campaignId:string;tick:number;startingYear:number;daysPerYear:360|60;cash:number}
export interface SaveStore {
  /** `summary` is missing on slots written before it existed. */
  list():Promise<{id:string;name:string;modifiedAt:string;summary?:SaveSummary|undefined}[]>;
  write(id:string,name:string,json:string,summary?:SaveSummary):Promise<void>;
  read(id:string):Promise<string>;
  remove(id:string):Promise<void>;
  estimate?():Promise<{usageBytes:number|null;quotaBytes:number|null}>;
}
export type WorldSelection=
  | {kind:'town';id:Id<'town'>}
  | {kind:'industry';id:Id<'industry'>}
  | {kind:'station';id:Id<'station'>}
  | {kind:'train';id:Id<'train'>};
export type MapOverlay='none'|'catchment'|'industry'|'traffic'|'condition';
/** Three.js adapter boundary. Renderer state never enters saves. */
export interface WorldRenderer {
  update(previous:Readonly<GameState>,current:Readonly<GameState>,alpha:number):void;
  pick(screenX:number,screenY:number):Vec3|null;
  pickEntity(screenX:number,screenY:number):WorldSelection|null;
  setSelection(selection:WorldSelection|null,state:Readonly<GameState>):void;
  setOverlay(overlay:MapOverlay,state:Readonly<GameState>):void;
  focus(position:Vec3):void;
  entry():void;
  dispose():void;
}
