import type { OperationsState } from './operations.js';
import type { CareerState, OrdersState } from './career.js';
/** Canonical simulation coordinates: metres, right handed, X east, Y up, Z south. */
export interface Vec3 { x: number; y: number; z: number }
export type EntityKind = 'node' | 'edge' | 'station' | 'train' | 'route' | 'town' | 'industry' | 'company' | 'transaction' | 'loan';
export type Id<K extends EntityKind> = `${K}:${number}`;
export type Money = number; // Integer minor currency units; validate at boundaries.
export type Speed = 0 | 1 | 2 | 4 | 8;
export interface CubicCurve { p0: Vec3; p1: Vec3; p2: Vec3; p3: Vec3 }
/** `turnout` marks a built turnout: trains may pass it only along a smooth leg, never from one leg into the other. */
export interface RailNode { id: Id<'node'>; position: Vec3; turnout?: true|undefined }
export interface RailEdge {
  id: Id<'edge'>; from: Id<'node'>; to: Id<'node'>;
  curve: CubicCurve; speedLimitMps: number; ownerId: Id<'company'>;
  /** Passing-loop tracks: the running direction trains keep to (from→to is `forward`). */
  preferred?: 'forward'|'reverse'|undefined;
}
export interface RailGraph { nodes: RailNode[]; edges: RailEdge[]; revision: number }
export interface Traversal { edgeId: Id<'edge'>; reverse: boolean }
export interface MotionState { path: Traversal[]; leg: number; distanceM: number; arrived: boolean }
export interface Train {
  id: Id<'train'>; routeId: Id<'route'> | null; locomotiveId: string;
  vehicleIds: string[]; motion: MotionState; speedMps: number;
  phase: 'idle' | 'running' | 'dwelling' | 'blocked'; dwellTicks: number;
  cargo: CargoLot[];
}
export type CargoKind = 'passengers' | 'mail' | 'timber' | 'lumber' | 'coal' | 'ore' | 'steel' | 'oil' | 'materials';
export interface CargoLot { kind: CargoKind; quantity: number; destinationId: Id<'station'>; originId: Id<'station'>; loadedTick: number; distanceM: number }
export interface StationPort {
  key:'a'|'b';nodeId:Id<'node'>;outward:{x:number;z:number};trackClassId:'local';gaugeM:1.435;attachmentCapacity:1;
}
export type StationLayout=
  | {kind:'legacy-node';version:1}
  | {kind:'single-platform';version:1;orientationRad:number;stopNodeId:Id<'node'>;ports:[StationPort,StationPort];internalEdgeIds:[Id<'edge'>,Id<'edge'>];pad:{center:Vec3;lengthM:number;widthM:number;maxReliefM:number};
     /** Platform tracks beyond the first, in building order. */
     tracks?:StationTrack[]|undefined;
     /** The one freight facility of the station. */
     freight?:StationFreight|null|undefined}
  /** The loading point of a private siding: it serves one works and nothing else. `edgeIds` are the loading track from
   * its throat to the buffer stop, where trains stop; `seat` is where the works stood when the track was laid beside it. */
  | {kind:'works-siding';version:1;industryId:Id<'industry'>;stopNodeId:Id<'node'>;throatNodeId:Id<'node'>;edgeIds:Id<'edge'>[];usableLengthM:number;turnoutNodeId:Id<'node'>|null;seat:{x:number;z:number;yaw:number};builtYear:number};
/** A further platform track beside the first. `edgeIds` run from throat to throat (or to the buffer
 * stop of a bay); `bay` names the port side on which a bay track joins the line. */
export interface StationTrack {index:2|3|4;stopNodeId:Id<'node'>;edgeIds:Id<'edge'>[];offsetM:number;bay:null|'a'|'b';builtYear:number;constructionCost:Money}
export interface StationFreight {kind:'goods-shed'|'freight-yard';side:1|-1;builtYear:number;constructionCost:Money}
export interface Station { id: Id<'station'>; nodeId: Id<'node'>; townId: Id<'town'> | null; classId: string; storage: CargoLot[]; layout:StationLayout; constructionCost:Money }
export interface Route { id: Id<'route'>; stops: Id<'station'>[]; mode: 'shuttle' | 'loop' }
export interface Town { id: Id<'town'>; name: string; position: Vec3; population: number }
export interface Industry { id: Id<'industry'>; definitionId: string; position: Vec3; inventory: Partial<Record<CargoKind, number>> }
export interface Transaction { id: Id<'transaction'>; tick: number; category: 'construction' | 'vehicle' | 'passenger' | 'mail' | 'freight' | 'maintenance' | 'grant' | 'loan-draw' | 'loan-repayment' | 'interest' | 'commission' | 'deposit'; amount: Money; entityId: string; description: string }
/** A running bank loan. Money is in minor units; instalments fall due every 30 economic days, in every calendar. */
export interface Loan {
  id: Id<'loan'>; kind: 'project' | 'founder';
  /** Amount paid out, remaining principal, interest charged but not yet paid, and the overdue part of what is owed. */
  principal: Money; balance: Money; interestDue: Money; arrears: Money;
  /** Yearly rate in basis points, fixed for the whole term; a period costs a twelfth of it. The term counts 30-day periods. */
  rateBp: number; termMonths: number; instalment: Money;
  startTick: number; firstDueMonth: number; monthsPaid: number; missedInRow: number; rescue: boolean;
  /** The financed line, for display. */
  stationIds: Id<'station'>[];
}
export interface BankState { loans: Loan[]; loansRepaid: number; lastMissedMonth: number | null; onTimeStreak: number; founderLoanUsed: boolean }
export const emptyBank = (): BankState => ({ loans: [], loansRepaid: 0, lastMissedMonth: null, onTimeStreak: 0, founderLoanUsed: false });
export interface WorldDefinition { seed: number; widthM: number; depthM: number; cellM: number; generatorVersion: number; biomeId: string }
export interface CampaignDefinition {
  id: string; version: number; title: string; startingYear: number; startingCash: Money;
  world: WorldDefinition; towns: Town[];
  objectives: { id: string; type: 'connectTowns' | 'deliverPassengers' | 'deliverFreight' | 'operatingProfit' | 'completeBuildings' | 'townPhase'; target: number }[];
}
export type TutorialStage='station-one'|'station-two'|'track-planned'|'track-built'|'train-bought'|'service-started'|'first-revenue';
export interface LearningState {
  lessonId:'norway-first-railway';version:1;status:'active'|'complete'|'dismissed';completedStages:TutorialStage[];
  bound:{stationIds:Id<'station'>[];trainId:Id<'train'>|null;routeId:Id<'route'>|null};
  baseline:{passengersDelivered:number;ledgerEntries:number};
}
export interface GameState {
  operations:OperationsState;
  tick: number; startingYear:number;/** Length of this company's year in economic days, fixed when it is founded. */daysPerYear:360|60; nextEntityId: number; rngState: number; campaignId: string; campaignVersion: number;
  world: WorldDefinition; railway: RailGraph; stations: Station[]; trains: Train[];
  routes: Route[]; towns: Town[]; industries: Industry[];
  company: { id: Id<'company'>; cash: Money; openingCash: Money; ledger: Transaction[]; bank: BankState };
  objectiveProgress: Record<string, number>;learning:LearningState|null;
  /** Career mode: rank, service record and board; and its order book. Both null in free play and in saves from before careers. */
  career:CareerState|null;orders:OrdersState|null;
}
export function allocateId<K extends EntityKind>(state: Pick<GameState, 'nextEntityId'>, kind: K): Id<K> {
  if (!Number.isSafeInteger(state.nextEntityId) || state.nextEntityId < 1 || state.nextEntityId >= Number.MAX_SAFE_INTEGER) throw new Error('Invalid ID counter');
  return `${kind}:${state.nextEntityId++}`;
}
