import {z} from 'zod';
import {commendationIds} from '../content/career.js';
import type {CareerState,OrdersState} from '../domain/career.js';
import type {GameState} from '../domain/model.js';

/** The career and order-book blocks of a save. Self-contained, so the schema step that adds them can be renumbered. */
const finite=z.number().finite(),integer=z.number().int().safe(),nonnegative=integer.nonnegative();
const id=<K extends string>(kind:K)=>z.custom<`${K}:${number}`>(value=>typeof value==='string'&&new RegExp(`^${kind}:[1-9][0-9]*$`).test(value)&&Number.isSafeInteger(Number(value.split(':')[1])));
const cargoKind=z.enum(['passengers','mail','timber','lumber','coal','ore','steel','oil','materials']);
export const CAREER_LIMITS=Object.freeze({record:400,marks:13,lines:200,sittings:12,history:40,offers:3,deliveryKeys:200});

const boardTarget=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('profit'),value:integer}),
  z.strictObject({kind:z.literal('commissions'),value:nonnegative}),
  z.strictObject({kind:z.literal('waiting'),value:nonnegative.max(100)})
]);
export const careerSchema=z.strictObject({
  version:z.literal(1),difficulty:z.enum(['level','rolling']),rank:z.union([z.literal(0),z.literal(1),z.literal(2),z.literal(3)]),
  promotions:z.array(nonnegative).max(3),certificate:z.union([z.literal(0),z.literal(1),z.literal(2),z.literal(3)]).nullable(),
  record:z.array(z.strictObject({kind:z.enum(['commendation','commission']),id:z.string().min(1).max(80),day:nonnegative,weight:integer.min(1).max(3)})).max(CAREER_LIMITS.record),
  marks:z.array(z.strictObject({day:nonnegative,revenue:integer,operatingCost:integer,interest:integer,heldTicks:nonnegative,trainTicks:nonnegative})).max(CAREER_LIMITS.marks),
  heldTicks:nonnegative,trainTicks:nonnegative,goodsUnits:nonnegative,loopPasses:nonnegative,loopWaiting:z.array(id('train')).max(2_000),
  busyDays:z.record(id('route'),nonnegative),
  lines:z.array(z.strictObject({day:nonnegative,stationIds:z.tuple([id('station'),id('station')]),cost:nonnegative,estimate:nonnegative,lengthM:finite.nonnegative(),judged:z.boolean()})).max(CAREER_LIMITS.lines),
  sittings:z.array(z.strictObject({day:nonnegative,grade:z.enum(['A','B','C','D']),profit30:integer,gate:integer,kept:nonnegative,failed:nonnegative,waitingPercent:nonnegative.max(100),target:boardTarget})).max(CAREER_LIMITS.sittings)
}) satisfies z.ZodType<CareerState>;

const objective=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('deliver'),cargo:cargoKind,townId:id('town'),quantity:integer.positive()}),
  z.strictObject({type:z.literal('connect'),townId:id('town'),quantity:integer.positive()}),
  z.strictObject({type:z.literal('line'),fromTownId:id('town'),toTownId:id('town'),maxGradePermille:finite.positive().max(100),costCeiling:integer.positive(),subsidyPercent:integer.min(1).max(100)})
]);
const offerShape={
  templateId:z.string().min(1).max(40),round:integer.positive(),index:nonnegative.max(2),riskClass:z.enum(['B','C','W']),objective,durationDays:integer.min(20).max(3_600),
  deposit:nonnegative,reward:nonnegative,penalty:nonnegative,baseline:nonnegative,reach:nonnegative,band:z.enum(['low','medium','high']),expiresDay:nonnegative
};
const offer=z.strictObject(offerShape);
const commission=z.strictObject({...offerShape,acceptedDay:nonnegative,acceptedTick:nonnegative,deadlineDay:nonnegative,progress:nonnegative,status:z.enum(['running','kept','failed','abandoned']),closedDay:nonnegative.nullable(),
  entityBaseline:integer.positive(),paid:nonnegative,holdback:z.strictObject({amount:integer.positive(),releaseDay:nonnegative,traffic:nonnegative,needed:nonnegative}).nullable()});
export const ordersSchema=z.strictObject({
  version:z.literal(1),seed:integer.min(0).max(4294967295),round:nonnegative,offers:z.array(offer).max(CAREER_LIMITS.offers),acceptedRound:integer.positive().nullable(),
  active:commission.nullable(),history:z.array(commission).max(CAREER_LIMITS.history),offered:z.record(z.string().min(1).max(40),nonnegative),
  deliveries:z.record(z.string().min(3).max(60),z.array(nonnegative).length(4)),deliveriesPeriod:nonnegative
}) satisfies z.ZodType<OrdersState>;

/** References and invariants the shapes cannot express. */
export function validateCareerBlocks(state:Pick<GameState,'career'|'orders'|'tick'|'towns'|'stations'|'nextEntityId'>):void {
  const {career,orders}=state,day=Math.floor(state.tick/1200);
  if((career===null)!==(orders===null))throw new Error('Career and order book must exist together');
  if(!career||!orders)return;
  if(career.promotions.length!==career.rank)throw new Error('Rank and promotion record disagree');
  if(career.record.some(entry=>entry.day>day)||career.marks.some(mark=>mark.day>day)||career.sittings.some(sitting=>sitting.day>day))throw new Error('Career record lies in the future');
  const commendations=career.record.filter(entry=>entry.kind==='commendation').map(entry=>entry.id);
  if(new Set(commendations).size!==commendations.length||commendations.some(item=>!(commendationIds as readonly string[]).includes(item)))throw new Error('Invalid commendation record');
  const stations=new Set<string>(state.stations.map(station=>station.id)),towns=new Set<string>(state.towns.map(town=>town.id));
  for(const line of career.lines)if(line.stationIds.some(stationId=>!stations.has(stationId)))throw new Error('Line record names an unknown station');
  const townsOf=(item:{objective:OrdersState['offers'][number]['objective']})=>item.objective.type==='line'?[item.objective.fromTownId,item.objective.toTownId]:[item.objective.townId];
  for(const item of [...orders.offers,...orders.history,...(orders.active?[orders.active]:[])])if(townsOf(item).some(townId=>!towns.has(townId)))throw new Error('Commission names an unknown town');
  if(orders.round>Math.floor(day/60)||orders.offers.some(item=>item.round!==orders.round))throw new Error('Invalid offer round');
  if(orders.active&&(orders.active.status!=='running'||orders.active.acceptedTick>state.tick||orders.active.entityBaseline>state.nextEntityId))throw new Error('Invalid running commission');
  if(orders.history.some(item=>item.status==='running'||item.closedDay===null))throw new Error('Invalid commission history');
}
/** A save from before careers continues as free play: no rank, no locks, no offers. */
export const withoutCareer=<T extends object>(state:T):T&{career:null;orders:null}=>({...state,career:null,orders:null});
