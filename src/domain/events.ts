import type {CargoKind,Id,Money} from './model.js';

/** Wear, the railway works, hazards and events: the records schema 19 adds. Everything here is saved. */
export const DIFFICULTIES=['off','gentle','normal','harsh'] as const;
export type Difficulty=typeof DIFFICULTIES[number];
export const UPKEEP_LEVELS=['sparse','standard','thorough'] as const;
export type UpkeepLevel=typeof UPKEEP_LEVELS[number];
export type ConditionBand='good'|'worn'|'poor'|'bad';

/** What the ground does to one edge, measured once when it is built (or once on load for older saves). Lengths in metres
 * along the edge's ground spans only; structures are not counted. */
export interface HazardAttributes {
  version:1;lengthM:number;groundM:number;
  /** Ground track with forest beside it (mask above 0.5). */
  forestM:number;
  /** Cutting deeper than 2 m on open ground (forest mask below 0.3), and the deepest cutting of the edge. */
  openCutM:number;cutDepthM:number;
  /** Ground track whose rail lies less than the regional flood bench above the water, and the lowest rail height above it. */
  lowM:number;aboveWaterM:number|null;
  /** Ground track steeper than 1.2 % with grass or forest beside it. */
  fireM:number;
  gradePermille:number;minRadiusM:number;elevationM:number;
}
export interface EdgeWear {
  builtDay:number;
  /** 1 is new, 0 is worn out. */
  condition:number;
  /** Gross tonnes carried since the track was laid or last renewed. */
  tonnes:number;upkeep:UpkeepLevel;
  /** One value per engineering span of the edge, in order; only bridge and tunnel spans age, the others stay 1. */
  structures:number[];
  /** Day a strip was felled beside the forest section; it grows back after `STRIP_LASTS_DAYS`. */
  felledDay?:number|undefined;
  snowFence?:true|undefined;firebreak?:true|undefined;
  /** Raised above the flood bench during a repair. */
  raised?:true|undefined;
}
export interface TurnoutWear {condition:number;passes:number}
/** A level-1 railway works (engine shed) at a station. */
export interface WorksModule {
  level:1;builtDay:number;constructionCost:Money;
  /** Trains under overhaul, one per stall. */
  stalls:Id<'train'>[];
  reliefTrainId:Id<'train'>|null;
  gangBusyUntilDay:number|null;
}
export interface WearState {
  version:1;
  edges:Record<Id<'edge'>,EdgeWear>;turnouts:Record<Id<'node'>,TurnoutWear>;hazards:Record<Id<'edge'>,HazardAttributes>;
  works:Record<Id<'station'>,WorksModule>;
  /** Gross tonnes per edge and passes per turnout since the last day boundary. */
  traffic:Record<Id<'edge'>,number>;passes:Record<Id<'node'>,number>;
  /** What worn stock added to running cost, per accounting month, oldest first, at most 24 months. */
  surcharge:{month:number;amount:number}[];
  /** Company rule: order an overhaul by itself when a train reaches this band. */
  policy:{overhaulAt:'worn'|'poor'|'never'};
}
export const emptyWear=():WearState=>({version:1,edges:{},turnouts:{},hazards:{},works:{},traffic:{},passes:{},surcharge:[],policy:{overhaulAt:'never'}});

export const EVENT_TYPES=['tree','snowdrift','flood','grassfire','failed','brokenrail','boiler','exhibition'] as const;
export type EventTypeId=typeof EVENT_TYPES[number];
export type EventCategory='nature'|'machine'|'people';
export type EventKind='negative'|'duty'|'good';
/** 0 for duties and opportunities, 1 to 4 for misfortunes (`DIRECTOR.md` 2.4). */
export type SeverityClass=0|1|2|3|4;

interface ModifierBase {id:number;eventId:string|null;fromDay:number;/** First day the modifier no longer applies; null until its event ends it. */untilDay:number|null}
export type TimedModifier=ModifierBase&(
  |{kind:'town-demand';townId:Id<'town'>;factor:number}
  |{kind:'edge-speed';edgeId:Id<'edge'>;speedMps:number}
  |{kind:'edge-closed';edgeId:Id<'edge'>;state:'closed'|'out'}
  /** Passengers are taken round the gap: trains pass at walking pace and the company keeps a share of the fares. */
  |{kind:'edge-provisional';edgeId:Id<'edge'>;speedMps:number;fareShare:number;feePerDay:Money}
  |{kind:'train-speed';trainId:Id<'train'>;speedMps:number}
  |{kind:'train-force';trainId:Id<'train'>;factor:number});
export type SpanStateKind='open'|'slowed'|'provisional'|'closed'|'out';
export interface SpanState {kind:SpanStateKind;speedMps:number|null;fareShare:number;untilDay:number|null;eventId:string|null}

export interface ContractRecord {
  id:number;eventId:string|null;cargo:CargoKind;fromStationId:Id<'station'>|null;toStationId:Id<'station'>|null;
  quantity:number;progress:number;startDay:number;deadlineDay:number;premium:Money;state:'open'|'met'|'missed';
}
export interface CalendarEntry {day:number;kind:'boiler'|'exhibition';refId:string;eventId:string|null}

export interface EventRecord {
  id:string;type:EventTypeId;category:EventCategory;kind:EventKind;class:SeverityClass;
  /** pending: warned and committed, not yet struck. active: running. */
  state:'pending'|'active';
  siteKind:'edge'|'train'|'town'|'company';siteIds:string[];lineId:Id<'route'>|null;
  warnedDay:number;onsetDay:number;endDay:number|null;
  /** The likelihood named on the warning, and the three draws fixed when it was committed. */
  band:'certain'|'likely'|'possible';strikeU:number;magnitudeU:number;riskU:number;
  /** Operating profit per 30 days the figures on the card were sized against. */
  p30:Money;
  /** Expected loss with the default response, as a share of `p30`. */
  plannedImpact:number;
  /** Actions taken on the warning card, choice on the onset card, and one decision per subject for cards that list several. */
  prepared:string[];choice:string|null;decisions:Record<string,string>;defaultUsed:boolean;
  /** A card is waiting for an answer; on this day the default applies. */
  needsDecision:boolean;decideByDay:number|null;
  costBooked:Money;revenueLost:Money;
  /** Figures fixed at commitment that cards and effects share (days closed, days slowed, prices). */
  data:Record<string,number>;
  /** The player has seen the warning card and set it aside or acted on it. */
  acknowledged?:true|undefined;
  /** The two largest risk factors, as text keys. */
  factors:string[];
  weather:string|null;
}
export interface ChronicleEntry {
  id:string;type:EventTypeId;category:EventCategory;kind:EventKind;class:SeverityClass;
  siteKind:EventRecord['siteKind'];siteIds:string[];
  /** Names as they were on the day, so later renaming does not rewrite history. */
  siteName:string;year:number;dayOfYear:number;weather:string|null;
  warnedDay:number;onsetDay:number;endDay:number;struck:boolean;choice:string|null;defaultUsed:boolean;
  costBooked:Money;revenueLost:Money;alternativeEstimate:Money|null;mitigations:string[];
  /** Text keys; the interface composes title and text from them and the frozen names. */
  titleKey:string;textKey:string;params:Record<string,string|number>;
  position:{x:number;y:number;z:number}|null;
}
export interface DirectorCounters {rolls:number;opened:number;struck:number;falseAlarms:number;vetoBudget:number;vetoLimits:number;vetoNoCandidate:number;lapsed:number;good:number}
/** Everything the director remembers. It draws no random number from a stream: see `simulation/event-hash.ts`. */
export interface DirectorState {
  /** Trouble budget T, in units of P30. */
  budget:number;
  /** Day the grace period ended; null while the company is in grace. */
  graceEndedDay:number|null;
  /** Onset days of struck and still pending negative events, newest last (the last 400 days are kept). */
  onsets:{day:number;class:SeverityClass;type:EventTypeId;category:EventCategory;lineId:string|null;/** null while pending. */struck:boolean|null;id:string;/** Planned impact as a share of P30. */impact:number;siteId:string;/** Every place of an event that has more than one. */sites?:string[]|undefined}[];
  /** Day each type last struck, each site was last hit, and each line was last hit. */
  typeDay:Partial<Record<EventTypeId,number>>;siteDay:Record<string,number>;lineDay:Record<string,number>;
  /** Category of the last two struck events, newest last. */
  lastCategories:EventCategory[];lastType:EventTypeId|null;
  /** How many warnings running were of `lastType`, and the last day a roll had more than one type to choose from. */
  typeRun?:number|undefined;otherTypeDay?:number|undefined;
  /** The type of the last struck event and how many struck events running were of it. */
  struckType?:EventTypeId|undefined;struckRun?:number|undefined;
  firstNegativeSeen:boolean;firstS1Day:number|null;
  /** Days a site's risk badge has stood at raised or high without a break. */
  badgeDays:Record<string,number>;
  lastGoodDay:number|null;goodDay:Partial<Record<EventTypeId,number>>;
  /** P30 90 days ago, for cutting the budget when the company shrinks. */
  p30Marks:{day:number;p30:number}[];
  counters:DirectorCounters;
}
export const emptyDirector=():DirectorState=>({budget:0,graceEndedDay:null,onsets:[],typeDay:{},siteDay:{},lineDay:{},lastCategories:[],lastType:null,firstNegativeSeen:false,firstS1Day:null,badgeDays:{},lastGoodDay:null,goodDay:{},p30Marks:[],counters:{rolls:0,opened:0,struck:0,falseAlarms:0,vetoBudget:0,vetoLimits:0,vetoNoCandidate:0,lapsed:0,good:0}});
export interface EventsState {
  version:1;difficulty:Difficulty;
  /** A change of difficulty takes effect at the next calendar year. */
  nextDifficulty:Difficulty|null;
  /** Derived once from the world seed. No stream: every draw is a hash of seed, day, channel and index. */
  seed:number;nextId:number;
  /** Counts changes to `modifiers`, so derived speed caps can be cached. */
  revision:number;
  records:EventRecord[];modifiers:TimedModifier[];contracts:ContractRecord[];calendar:CalendarEntry[];chronicle:ChronicleEntry[];
  director:DirectorState;
  /** Decision cards stop the clock unless this is false. */
  pauseOnCards?:boolean|undefined;
  /** An older save has been opened with wear and events off, and the player has not yet been asked whether to switch them on. */
  offer?:true|undefined;
  /** The day wear and events were switched on in a company that ran without them: badges and the grace period count from it. */
  enabledDay?:number|undefined;
  /** Per line: the revenue of its trains when last noted, and what it took on each of the last 60 days, newest first. */
  takings?:Record<Id<'route'>,{total:number;days:number[]}>|undefined;
  /** Passengers who gave up waiting, per town, while an event counts them. */
  gaveUp:Record<Id<'town'>,number>;
}
export const eventSeedFor=(worldSeed:number):number=>(Math.imul(worldSeed>>>0,0x9e3779b1)^0x52464556)>>>0;
export const emptyEvents=(worldSeed=0,difficulty:Difficulty='gentle'):EventsState=>({version:1,difficulty,nextDifficulty:null,seed:eventSeedFor(worldSeed),nextId:1,revision:0,records:[],modifiers:[],contracts:[],calendar:[],chronicle:[],director:emptyDirector(),gaveUp:{}});

export const CHRONICLE_LIMIT=2_000,RECORD_LIMIT=64,MODIFIER_LIMIT=512;
