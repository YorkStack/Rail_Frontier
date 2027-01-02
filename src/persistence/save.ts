import { z } from 'zod';
import type {PlanningDraft} from '../rail/planning-draft.js';
import {trackClasses} from '../content/track-classes.js';
import { emptyBank, type GameState } from '../domain/model.js';
import { bankTerms } from '../content/bank.js';
import { compileGraph } from '../rail/graph.js';
import { emptyOperations,initialTownDevelopment,initialTownEconomy } from '../domain/operations.js';
import { CHRONICLE_LIMIT,DIFFICULTIES,EVENT_TYPES,MODIFIER_LIMIT,RECORD_LIMIT,UPKEEP_LEVELS,emptyEvents,emptyWear } from '../domain/events.js';
import { BOILER_TERM_YEARS } from '../content/wear.js';
import { FIRST_SERVICE_POINTS,MAX_ACTIVE_SITES } from '../content/town-growth.js';
import { industryDefinition } from '../content/industries.js';
import { stationDefinition } from '../content/stations.js';
import {WORKS_SIDING_CLASS} from '../content/sidings.js';
import { vehicleDefinition,vehicleInCampaign } from '../content/vehicles.js';
import { currentYear } from '../simulation/calendar.js';
import {compileCurve} from '../rail/geometry.js';
import {RAIL_TO_FORMATION_M,STATION_MAX_RELIEF_M} from '../rail/station-layout.js';

export const SAVE_LIMITS=Object.freeze({
  bytes:20_000_000,nodes:25_000,edges:25_000,stations:5_000,trains:2_000,routes:5_000,towns:5_000,industries:5_000,ledger:160_000,loans:16,
  demand:50_000,reservations:25_000,monthlyAccounts:10_000,objectives:1_000,vehicleIdsPerTrain:128,orderedVehiclesPerTrain:8,pathEdgesPerTrain:25_000,cargoLotsPerEntity:2_048,stopsPerRoute:512,spansPerEdge:2_048,terrainOperations:50_000,earthworkSections:2_048,buildingsPerTown:1_000
});
const record=(value:unknown):Record<string,unknown>|null=>typeof value==='object'&&value!==null&&!Array.isArray(value)?value as Record<string,unknown>:null;
const limitedArray=(owner:Record<string,unknown>|null,key:string,limit:number,label:string):unknown[]=>{
  const value=owner?.[key];if(!Array.isArray(value))return [];if(value.length>limit)throw new Error(`Save exceeds ${label} limit (${limit.toLocaleString('en')})`);return value;
};
const limitedRecord=(owner:Record<string,unknown>|null,key:string,limit:number,label:string):Record<string,unknown>=>{
  const value=record(owner?.[key]);if(!value)return {};if(Object.keys(value).length>limit)throw new Error(`Save exceeds ${label} limit (${limit.toLocaleString('en')})`);return value;
};
function preflightEnvelope(value:unknown):void {
  const planning=record(record(value)?.planning);
  if(planning){const drafts=[planning.current,...limitedArray(planning,'past',30,'draft undo'),...limitedArray(planning,'future',30,'draft redo')];for(const draft of drafts){limitedArray(record(draft),'points',64,'draft point');limitedArray(record(draft),'design',128,'draft curve');}}
  const state=record(record(value)?.state);if(!state)return;
  const railway=record(state.railway),operations=record(state.operations),company=record(state.company);
  limitedArray(railway,'nodes',SAVE_LIMITS.nodes,'rail node');limitedArray(railway,'edges',SAVE_LIMITS.edges,'rail edge');
  const stations=limitedArray(state,'stations',SAVE_LIMITS.stations,'station');
  const trains=limitedArray(state,'trains',SAVE_LIMITS.trains,'train');
  const routes=limitedArray(state,'routes',SAVE_LIMITS.routes,'route');
  limitedArray(state,'towns',SAVE_LIMITS.towns,'town');limitedArray(state,'industries',SAVE_LIMITS.industries,'industry');
  limitedArray(company,'ledger',SAVE_LIMITS.ledger,'ledger entry');limitedArray(record(company?.bank),'loans',SAVE_LIMITS.loans,'loan');limitedArray(operations,'demand',SAVE_LIMITS.demand,'demand record');limitedArray(operations,'reservations',SAVE_LIMITS.reservations,'reservation');limitedArray(operations,'monthlyAccounts',SAVE_LIMITS.monthlyAccounts,'monthly account');limitedArray(operations,'completedObjectives',SAVE_LIMITS.objectives,'completed objective');
  limitedRecord(operations,'trainServices',SAVE_LIMITS.trains,'train service');limitedRecord(operations,'infrastructure',SAVE_LIMITS.edges,'infrastructure record');limitedRecord(operations,'industryCycleTicks',SAVE_LIMITS.industries,'industry cycle');limitedRecord(operations,'townEconomy',SAVE_LIMITS.towns,'town economy');for(const item of Object.values(limitedRecord(operations,'townDevelopment',SAVE_LIMITS.towns,'town development'))){limitedArray(record(item),'sites',MAX_ACTIVE_SITES,'construction site per town');limitedArray(record(item),'buildings',SAVE_LIMITS.buildingsPerTown,'building per town');}limitedRecord(state,'objectiveProgress',SAVE_LIMITS.objectives,'objective progress');
  for(const item of stations)limitedArray(record(item),'storage',SAVE_LIMITS.cargoLotsPerEntity,'station cargo lot');
  for(const item of trains){const train=record(item);limitedArray(train,'vehicleIds',SAVE_LIMITS.vehicleIdsPerTrain,'vehicles per train');limitedArray(record(train?.motion),'path',SAVE_LIMITS.pathEdgesPerTrain,'path edge per train');limitedArray(train,'cargo',SAVE_LIMITS.cargoLotsPerEntity,'train cargo lot');}
  for(const item of routes)limitedArray(record(item),'stops',SAVE_LIMITS.stopsPerRoute,'route stop');
  for(const item of Object.values(limitedRecord(operations,'infrastructure',SAVE_LIMITS.edges,'infrastructure record')))limitedArray(record(item),'spans',SAVE_LIMITS.spansPerEdge,'engineering span per edge');
  const terrain=record(operations?.terrain);for(const item of limitedArray(terrain,'operations',SAVE_LIMITS.terrainOperations,'terrain operation'))limitedArray(record(item),'sections',SAVE_LIMITS.earthworkSections,'earthwork section');
}

const finite=z.number().finite(), integer=z.number().int().safe(), nonnegative=integer.nonnegative();
const id=<K extends string>(kind:K)=>z.custom<`${K}:${number}`>((v)=>typeof v==='string' && new RegExp(`^${kind}:[1-9][0-9]*$`).test(v) && Number.isSafeInteger(Number(v.split(':')[1])));
const vec=z.strictObject({x:finite,y:finite,z:finite});
const cargoV3=z.strictObject({kind:z.enum(['passengers','timber','lumber']),quantity:nonnegative,destinationId:id('station'),originId:id('station'),loadedTick:nonnegative,distanceM:finite.nonnegative()});
const cargo=z.strictObject({kind:z.enum(['passengers','mail','timber','lumber']),quantity:nonnegative,destinationId:id('station'),originId:id('station'),loadedTick:nonnegative,distanceM:finite.nonnegative()});
const infrastructureV5Schema=z.record(id('edge'),z.strictObject({spans:z.array(z.strictObject({startM:finite.nonnegative(),endM:finite.positive(),kind:z.enum(['ground','bridge','tunnel'])})),constructionCost:nonnegative,maintenancePerDay:nonnegative}));
const infrastructureV6Schema=z.record(id('edge'),z.strictObject({spans:z.array(z.strictObject({startM:finite.nonnegative(),endM:finite.positive(),kind:z.enum(['ground','bridge','tunnel'])})),constructionCost:nonnegative,maintenancePerDay:nonnegative,electrified:z.boolean(),electrificationCost:nonnegative,electrificationMaintenancePerDay:nonnegative}));
const infrastructureSchema=z.record(id('edge'),z.strictObject({spans:z.array(z.strictObject({startM:finite.nonnegative(),endM:finite.positive(),kind:z.enum(['ground','bridge','tunnel','station'])})),constructionCost:nonnegative,maintenancePerDay:nonnegative,electrified:z.boolean(),electrificationCost:nonnegative,electrificationMaintenancePerDay:nonnegative}));
const operationsV2Schema=z.strictObject({
  demand:z.array(z.strictObject({originTownId:id('town'),destinationTownId:id('town'),quantity:nonnegative,generatedTick:nonnegative})),
  trainServices:z.record(id('train'),z.strictObject({nextStopIndex:nonnegative,direction:z.union([z.literal(1),z.literal(-1)]),ageDays:nonnegative,condition:finite.min(0).max(1),distanceM:finite.nonnegative(),revenue:nonnegative,operatingCosts:nonnegative,costRemainder:finite.min(0).lt(1)})),
  reservations:z.array(z.strictObject({edgeId:id('edge'),trainId:id('train')})),
  infrastructure:infrastructureV5Schema,
  industryCycleTicks:z.record(id('industry'),nonnegative),
  delivered:z.strictObject({passengers:nonnegative,timber:nonnegative,lumber:nonnegative}),completedObjectives:z.array(z.string()),
  monthlyAccounts:z.array(z.strictObject({month:nonnegative,revenue:nonnegative,operatingCost:nonnegative,capitalCost:nonnegative})),lastCommandSequence:nonnegative
});
const townEconomySchema=z.record(id('town'),z.strictObject({lumberDemand:nonnegative,lumberDelivered:nonnegative,lumberReceivedToday:nonnegative,mailWaiting:nonnegative,economicActivity:integer.min(0).max(100),connectedDays:nonnegative,growthRemainder:finite.min(0).lt(1),lastPopulationChange:nonnegative}));
const operationsV3Schema=operationsV2Schema.extend({townEconomy:townEconomySchema});
const operationsV5Schema=operationsV3Schema.extend({delivered:z.strictObject({passengers:nonnegative,mail:nonnegative,timber:nonnegative,lumber:nonnegative})});
const operationsV6Schema=operationsV5Schema.extend({infrastructure:infrastructureV6Schema});
const operationsV7Schema=operationsV5Schema.extend({infrastructure:infrastructureSchema});
const boundsSchema=z.strictObject({minX:finite,minZ:finite,maxX:finite,maxZ:finite});
const earthworkSectionSchema=z.strictObject({startM:finite.nonnegative(),endM:finite.positive(),kind:z.enum(['cut','fill','formation']),maxDepthM:finite.nonnegative(),crossSectionAreaM2:finite.nonnegative(),volumeM3:finite.nonnegative()});
const terrainOperationSchema=z.discriminatedUnion('kind',[
  z.strictObject({id:z.string().min(1).max(160),kind:z.literal('station-pad'),version:z.literal(1),sequence:integer.positive(),stationId:id('station'),center:vec,orientationRad:finite,lengthM:finite.positive(),widthM:finite.positive(),targetElevationM:finite,bounds:boundsSchema}),
  z.strictObject({id:z.string().min(1).max(160),kind:z.literal('works-bench'),version:z.literal(1),sequence:integer.positive(),industryId:id('industry'),part:nonnegative.max(3),center:vec,orientationRad:finite,halfXM:finite.positive().max(200),halfZM:finite.positive().max(200),targetElevationM:finite,cutM3:nonnegative,fillM3:nonnegative,bounds:boundsSchema}),
  z.strictObject({id:z.string().min(1).max(160),kind:z.literal('alignment'),version:z.union([z.literal(1),z.literal(2)]),sequence:integer.positive(),sourceId:z.string().min(1).max(80),curve:z.strictObject({p0:vec,p1:vec,p2:vec,p3:vec}),formationWidthM:finite.positive(),shoulderWidthM:finite.positive(),sections:z.array(earthworkSectionSchema),bounds:boundsSchema})
]);
const terrainEngineeringSchema=z.strictObject({revision:nonnegative,patchGeneratorVersion:z.literal(1),operations:z.array(terrainOperationSchema)});
const operationsSchema=operationsV7Schema.extend({terrain:terrainEngineeringSchema});
const stationV6Schema=z.strictObject({id:id('station'),nodeId:id('node'),townId:id('town').nullable(),classId:z.string().min(1),storage:z.array(cargo)});
const stationPortSchema=z.strictObject({key:z.enum(['a','b']),nodeId:id('node'),outward:z.strictObject({x:finite,z:finite}),trackClassId:z.literal('local'),gaugeM:z.literal(1.435),attachmentCapacity:z.literal(1)});
const stationLayoutSchema=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('legacy-node'),version:z.literal(1)}),
  z.strictObject({kind:z.literal('single-platform'),version:z.literal(1),orientationRad:finite,stopNodeId:id('node'),ports:z.tuple([stationPortSchema,stationPortSchema]),internalEdgeIds:z.tuple([id('edge'),id('edge')]),pad:z.strictObject({center:vec,lengthM:finite.positive(),widthM:finite.positive(),maxReliefM:finite.nonnegative()})})
]);
const stationSchema=stationV6Schema.extend({layout:stationLayoutSchema,constructionCost:nonnegative});
const tutorialStageSchema=z.enum(['station-one','station-two','track-planned','track-built','train-bought','service-started','first-revenue']);
const learningSchema=z.strictObject({lessonId:z.literal('norway-first-railway'),version:z.literal(1),status:z.enum(['active','complete','dismissed']),completedStages:z.array(tutorialStageSchema).max(7),bound:z.strictObject({stationIds:z.array(id('station')).max(2),trainId:id('train').nullable(),routeId:id('route').nullable()}),baseline:z.strictObject({passengersDelivered:nonnegative,ledgerEntries:nonnegative})}).nullable();
const stateV6Schema=z.strictObject({
  operations:operationsV6Schema,
  tick:nonnegative,startingYear:integer.positive(),nextEntityId:integer.positive(),rngState:integer.min(0).max(4294967295),campaignId:z.string().min(1),campaignVersion:integer.positive(),
  world:z.strictObject({seed:integer,widthM:finite.positive(),depthM:finite.positive(),cellM:finite.positive(),generatorVersion:integer.positive(),biomeId:z.string().min(1)}),
  railway:z.strictObject({revision:nonnegative,nodes:z.array(z.strictObject({id:id('node'),position:vec})),edges:z.array(z.strictObject({id:id('edge'),from:id('node'),to:id('node'),curve:z.strictObject({p0:vec,p1:vec,p2:vec,p3:vec}),speedLimitMps:finite.positive(),ownerId:id('company')}))}),
  stations:z.array(stationV6Schema),
  trains:z.array(z.strictObject({id:id('train'),routeId:id('route').nullable(),locomotiveId:z.string().min(1),vehicleIds:z.array(z.string().min(1)),motion:z.strictObject({path:z.array(z.strictObject({edgeId:id('edge'),reverse:z.boolean()})),leg:nonnegative,distanceM:finite.nonnegative(),arrived:z.boolean()}),speedMps:finite.nonnegative(),phase:z.enum(['idle','running','dwelling','blocked']),dwellTicks:nonnegative,cargo:z.array(cargo)})),
  routes:z.array(z.strictObject({id:id('route'),stops:z.array(id('station')).min(2),mode:z.enum(['shuttle','loop'])})),
  towns:z.array(z.strictObject({id:id('town'),name:z.string().min(1),position:vec,population:nonnegative})),
  industries:z.array(z.strictObject({id:id('industry'),definitionId:z.string().min(1),position:vec,inventory:z.partialRecord(z.enum(['passengers','mail','timber','lumber']),nonnegative)})),
  company:z.strictObject({id:id('company'),cash:integer,openingCash:integer,ledger:z.array(z.strictObject({id:id('transaction'),tick:nonnegative,category:z.enum(['construction','vehicle','passenger','mail','freight','maintenance']),amount:integer,entityId:z.string(),description:z.string()}))}),
  objectiveProgress:z.record(z.string(),nonnegative)
});
const stateV7Schema=stateV6Schema.extend({operations:operationsV7Schema,stations:z.array(stationSchema)});
const stateV8Schema=stateV7Schema.extend({operations:operationsSchema});
const stateV11Schema=stateV8Schema.extend({learning:learningSchema});
const cargoKindsV12=z.enum(['passengers','mail','timber','lumber','coal','ore','steel','oil']);
const cargoV12=cargo.extend({kind:cargoKindsV12});
const companySchema=stateV6Schema.shape.company;
const stateV12Schema=stateV11Schema.extend({
 company:companySchema.extend({ledger:z.array(companySchema.shape.ledger.element.extend({category:z.enum([...companySchema.shape.ledger.element.shape.category.options,'grant'])}))}),
 stations:z.array(stationSchema.extend({storage:z.array(cargoV12)})),
 trains:z.array(stateV6Schema.shape.trains.element.extend({cargo:z.array(cargoV12)})),
 industries:z.array(stateV6Schema.shape.industries.element.extend({inventory:z.partialRecord(cargoKindsV12,nonnegative)})),
 operations:operationsSchema.extend({delivered:operationsV5Schema.shape.delivered.extend({coal:nonnegative.optional(),ore:nonnegative.optional(),steel:nonnegative.optional(),oil:nonnegative.optional()})})
});
const cargoKinds=z.enum([...cargoKindsV12.options,'materials']),regionalCargo=cargo.extend({kind:cargoKinds});
const siteSchema=z.strictObject({ordinal:nonnegative,slot:nonnegative,stage:z.union([z.literal(0),z.literal(1),z.literal(2)]),quarterDays:nonnegative,supplied:z.boolean(),year:nonnegative,replaces:z.boolean()});
const townDevelopmentSchema=z.record(id('town'),z.strictObject({
  growthPoints:nonnegative,materialStock:nonnegative,materialReceived:nonnegative,satisfaction:integer.min(0).max(1000),boardedToday:nonnegative,phase:z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4)]),
  sites:z.array(siteSchema),buildings:z.array(z.strictObject({ordinal:nonnegative,slot:nonnegative,year:nonnegative,generation:nonnegative}))
}));
const stateSchema=stateV12Schema.extend({
 daysPerYear:z.union([z.literal(360),z.literal(60)]),
 stations:z.array(stationSchema.extend({storage:z.array(regionalCargo)})),
 trains:z.array(stateV6Schema.shape.trains.element.extend({cargo:z.array(regionalCargo)})),
 industries:z.array(stateV6Schema.shape.industries.element.extend({inventory:z.partialRecord(cargoKinds,nonnegative)})),
 operations:stateV12Schema.shape.operations.extend({townDevelopment:townDevelopmentSchema,delivered:stateV12Schema.shape.operations.shape.delivered.extend({materials:nonnegative.optional()})})
});
// Schema 14: the bank. `stateSchema` above is the schema-13 state; `bankedStateSchema` is the current one.
const loanSchema=z.strictObject({id:id('loan'),kind:z.enum(['project','founder']),principal:integer.positive(),balance:nonnegative,interestDue:nonnegative,arrears:nonnegative,rateBp:integer.min(1).max(5_000),termMonths:integer.min(1).max(2_400),instalment:integer.positive(),startTick:nonnegative,firstDueMonth:nonnegative,monthsPaid:nonnegative,missedInRow:nonnegative,rescue:z.boolean(),stationIds:z.array(id('station')).max(8)});
const bankSchema=z.strictObject({loans:z.array(loanSchema).max(SAVE_LIMITS.loans),loansRepaid:nonnegative,lastMissedMonth:nonnegative.nullable(),onTimeStreak:nonnegative,founderLoanUsed:z.boolean()});
const companyV13Schema=stateSchema.shape.company;
const bankedStateSchema=stateSchema.extend({company:companyV13Schema.extend({bank:bankSchema,ledger:z.array(companyV13Schema.shape.ledger.element.extend({category:z.enum([...companyV13Schema.shape.ledger.element.shape.category.options,'loan-draw','loan-repayment','interest'])}))})});
// Schema 15: turnouts, passing loops and block occupancy. `bankedStateSchema` stays the schema-14 state.
const trainHoldSchema=z.strictObject({reason:z.enum(['line','platform','loop']),stationId:id('station').nullable(),loopKey:z.string().min(1).max(80).nullable(),otherTrainId:id('train').nullable()});
const networkSchema=z.strictObject({version:z.literal(1),
  turnouts:z.record(id('node'),z.strictObject({template:z.enum(['T190','T300']),hand:z.enum(['left','right']),builtYear:integer,constructionCost:nonnegative})),
  loops:z.array(z.strictObject({key:z.string().min(1).max(80),nodeA:id('node'),nodeB:id('node'),usableLengthM:finite.positive(),clearM:finite.positive(),townId:id('town').nullable(),direction:z.enum(['n','ne','e','se','s','sw','w','nw'])})).max(2_000)});
const lineStatsSchema=z.record(id('route'),z.strictObject({day:nonnegative,heldTicks:z.array(nonnegative).length(30)}));
const railwayV14=bankedStateSchema.shape.railway,operationsV14=bankedStateSchema.shape.operations;
const networkedStateSchema=bankedStateSchema.extend({
  railway:railwayV14.extend({nodes:z.array(railwayV14.shape.nodes.element.extend({turnout:z.literal(true).optional()})),edges:z.array(railwayV14.shape.edges.element.extend({preferred:z.enum(['forward','reverse']).optional()}))}),
  operations:operationsV14.extend({network:networkSchema,lineStats:lineStatsSchema,
    trainServices:z.record(id('train'),operationsV14.shape.trainServices.valueType.extend({hold:trainHoldSchema.nullable().optional(),waitingSinceTick:nonnegative.nullable().optional(),passUntilLeg:nonnegative.nullable().optional()}))})
});
const stateV5Schema=stateV6Schema.extend({operations:operationsV5Schema});
const stateV4Schema=stateV5Schema.omit({startingYear:true});
const stateV3Schema=stateV4Schema.extend({
  operations:operationsV3Schema,
  stations:z.array(z.strictObject({id:id('station'),nodeId:id('node'),townId:id('town').nullable(),classId:z.string().min(1),storage:z.array(cargoV3)})),
  trains:z.array(z.strictObject({id:id('train'),routeId:id('route').nullable(),locomotiveId:z.string().min(1),vehicleIds:z.array(z.string().min(1)),motion:z.strictObject({path:z.array(z.strictObject({edgeId:id('edge'),reverse:z.boolean()})),leg:nonnegative,distanceM:finite.nonnegative(),arrived:z.boolean()}),speedMps:finite.nonnegative(),phase:z.enum(['idle','running','dwelling','blocked']),dwellTicks:nonnegative,cargo:z.array(cargoV3)})),
  industries:z.array(z.strictObject({id:id('industry'),definitionId:z.string().min(1),position:vec,inventory:z.partialRecord(z.enum(['passengers','timber','lumber']),nonnegative)})),
  company:z.strictObject({id:id('company'),cash:integer,openingCash:integer,ledger:z.array(z.strictObject({id:id('transaction'),tick:nonnegative,category:z.enum(['construction','vehicle','passenger','freight','maintenance']),amount:integer,entityId:z.string(),description:z.string()}))})
});
const stateV2Schema=stateV3Schema.extend({operations:operationsV2Schema});
const draftCurve=z.strictObject({p0:vec,p1:vec,p2:vec,p3:vec});
const draftSchema=z.strictObject({points:z.array(vec).max(64),complete:z.boolean(),trackClassId:z.string().refine(id=>Object.hasOwn(trackClasses,id)),design:z.array(draftCurve).min(1).max(128).nullable()}).superRefine((draft,ctx)=>{
  if(draft.complete&&draft.points.length<2)ctx.addIssue({code:'custom',message:'A complete draft needs endpoints'});
  if(draft.design){
    const same=(a:{x:number;y:number;z:number}|undefined,b:{x:number;y:number;z:number}|undefined)=>a&&b&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.001;
    if(!draft.complete||!same(draft.points[0],draft.design[0]?.p0)||!same(draft.points.at(-1),draft.design.at(-1)?.p3))ctx.addIssue({code:'custom',message:'Draft design endpoints differ from sketch'});
    for(let i=1;i<draft.design.length;i++)if(!same(draft.design[i-1]!.p3,draft.design[i]!.p0))ctx.addIssue({code:'custom',message:'Draft design is disconnected'});
  }
});
const planningSchema=z.strictObject({version:z.literal(1),current:draftSchema,past:z.array(draftSchema).max(30),future:z.array(draftSchema).max(30)}).nullable();
const versionNineEnvelope=z.strictObject({schemaVersion:z.literal(9),gameVersion:z.literal('0.9.0'),state:stateV11Schema});
const versionTenEnvelope=z.strictObject({schemaVersion:z.literal(10),gameVersion:z.literal('0.10.0'),state:stateV11Schema,planning:planningSchema});
const versionElevenEnvelope=versionTenEnvelope.extend({schemaVersion:z.literal(11),gameVersion:z.literal('0.11.0')});
const versionTwelveEnvelope=versionElevenEnvelope.extend({schemaVersion:z.literal(12),gameVersion:z.literal('0.12.0'),state:stateV12Schema});
const envelope=versionTwelveEnvelope.extend({schemaVersion:z.literal(13),gameVersion:z.literal('0.13.0'),state:stateSchema});
const bankedEnvelope=envelope.extend({schemaVersion:z.literal(14),gameVersion:z.literal('0.14.0'),state:bankedStateSchema});
const networkedEnvelope=bankedEnvelope.extend({schemaVersion:z.literal(15),gameVersion:z.literal('0.15.0'),state:networkedStateSchema});
// Schema 16: station tracks and freight facility, station counters, dismissed advice, level crossings.
const stationTrackSchema=z.strictObject({index:z.union([z.literal(2),z.literal(3),z.literal(4)]),stopNodeId:id('node'),edgeIds:z.array(id('edge')).min(2).max(64),offsetM:finite,bay:z.enum(['a','b']).nullable(),builtYear:integer,constructionCost:nonnegative});
const stationFreightSchema=z.strictObject({kind:z.enum(['goods-shed','freight-yard']),side:z.union([z.literal(1),z.literal(-1)]),builtYear:integer,constructionCost:nonnegative});
const stationV15=networkedStateSchema.shape.stations.element,layoutV15=stationV15.shape.layout,platformV15=layoutV15.options[1],operationsV15=networkedStateSchema.shape.operations;
const stationStatsSchema=z.record(id('station'),z.strictObject({day:nonnegative,platformWaitTicks:z.array(nonnegative).length(10),freightLeftBehind:z.array(nonnegative).length(10),freightHandled:z.array(nonnegative).length(30)}));
const crossingSchema=z.strictObject({key:z.string().min(1).max(80),position:vec,roadHeadingRad:finite,townId:id('town').nullable(),builtYear:integer,constructionCost:nonnegative});
const stationedStateSchema=networkedStateSchema.extend({
  stations:z.array(stationV15.extend({layout:z.discriminatedUnion('kind',[layoutV15.options[0],platformV15.extend({tracks:z.array(stationTrackSchema).max(3).optional(),freight:stationFreightSchema.nullable().optional()})])})),
  operations:operationsV15.extend({stationStats:stationStatsSchema,advice:z.strictObject({dismissedUntilDay:z.record(z.string().min(1).max(120),nonnegative)}),network:operationsV15.shape.network.extend({crossings:z.array(crossingSchema).max(2_000)})})
});
const stationedEnvelope=networkedEnvelope.extend({schemaVersion:z.literal(16),gameVersion:z.literal('0.16.0'),state:stationedStateSchema});
// Schema 17: the loading point of a private siding as a third station layout.
const sidingLayoutSchema=z.strictObject({kind:z.literal('works-siding'),version:z.literal(1),industryId:id('industry'),stopNodeId:id('node'),throatNodeId:id('node'),edgeIds:z.array(id('edge')).min(1).max(16),usableLengthM:finite.positive().max(1_000),turnoutNodeId:id('node').nullable(),seat:z.strictObject({x:finite,z:finite,yaw:finite}),builtYear:integer});
const stationV16=stationedStateSchema.shape.stations.element;
const sidingStateSchema=stationedStateSchema.extend({stations:z.array(stationV16.extend({layout:z.discriminatedUnion('kind',[...stationV16.shape.layout.options,sidingLayoutSchema])}))});
const sidingEnvelope=stationedEnvelope.extend({schemaVersion:z.literal(17),gameVersion:z.literal('0.17.0'),state:sidingStateSchema});
// Schema 18: wagons ordered for a moving train, coupled and paid at its next stop.
const serviceV17=sidingStateSchema.shape.operations.shape.trainServices.valueType;
const orderedStateSchema=sidingStateSchema.extend({operations:sidingStateSchema.shape.operations.extend({trainServices:z.record(id('train'),serviceV17.extend({orderedVehicleIds:z.array(z.string().min(1).max(120)).min(1).max(SAVE_LIMITS.orderedVehiclesPerTrain).optional()}))})});
const orderedEnvelope=sidingEnvelope.extend({schemaVersion:z.literal(18),gameVersion:z.literal('0.18.0'),state:orderedStateSchema});

// Schema 19: wear and condition, the railway works, hazards of the ground, timed modifiers, event records, chronicle, director state and difficulty.
const unit=finite.min(0).max(1),day=nonnegative,eventId=z.string().regex(/^event:[1-9][0-9]*$/).max(40),textKey=z.string().min(1).max(80),u32=integer.min(0).max(4294967295);
const hazardSchema=z.strictObject({version:z.literal(1),lengthM:finite.nonnegative(),groundM:finite.nonnegative(),forestM:finite.nonnegative(),openCutM:finite.nonnegative(),cutDepthM:finite.nonnegative(),lowM:finite.nonnegative(),aboveWaterM:finite.nullable(),fireM:finite.nonnegative(),gradePermille:finite.nonnegative(),minRadiusM:finite.positive(),elevationM:finite});
const edgeWearSchema=z.strictObject({builtDay:day,condition:unit,tonnes:finite.nonnegative(),upkeep:z.enum(UPKEEP_LEVELS),structures:z.array(unit).max(SAVE_LIMITS.spansPerEdge),felledDay:day.optional(),snowFence:z.literal(true).optional(),firebreak:z.literal(true).optional(),raised:z.literal(true).optional()});
const worksSchema=z.strictObject({level:z.literal(1),builtDay:day,constructionCost:nonnegative,stalls:z.array(id('train')).max(8),reliefTrainId:id('train').nullable(),gangBusyUntilDay:day.nullable()});
const wearSchema=z.strictObject({version:z.literal(1),edges:z.record(id('edge'),edgeWearSchema),turnouts:z.record(id('node'),z.strictObject({condition:unit,passes:nonnegative})),hazards:z.record(id('edge'),hazardSchema),works:z.record(id('station'),worksSchema),
  traffic:z.record(id('edge'),finite.nonnegative()),passes:z.record(id('node'),nonnegative),surcharge:z.array(z.strictObject({month:nonnegative,amount:finite.nonnegative()})).max(24),policy:z.strictObject({overhaulAt:z.enum(['worn','poor','never'])})});
const modifierBase={id:integer.positive(),eventId:eventId.nullable(),fromDay:day,untilDay:day.nullable()};
const modifierSchema=z.discriminatedUnion('kind',[
  z.strictObject({...modifierBase,kind:z.literal('town-demand'),townId:id('town'),factor:finite.min(0).max(10)}),
  z.strictObject({...modifierBase,kind:z.literal('edge-speed'),edgeId:id('edge'),speedMps:finite.positive()}),
  z.strictObject({...modifierBase,kind:z.literal('edge-closed'),edgeId:id('edge'),state:z.enum(['closed','out'])}),
  z.strictObject({...modifierBase,kind:z.literal('edge-provisional'),edgeId:id('edge'),speedMps:finite.positive(),fareShare:unit,feePerDay:nonnegative}),
  z.strictObject({...modifierBase,kind:z.literal('train-speed'),trainId:id('train'),speedMps:finite.positive()}),
  z.strictObject({...modifierBase,kind:z.literal('train-force'),trainId:id('train'),factor:finite.min(.1).max(1)})]);
const eventType=z.enum(EVENT_TYPES),eventCategory=z.enum(['nature','machine','people']),eventKind=z.enum(['negative','duty','good']),severity=z.union([z.literal(0),z.literal(1),z.literal(2),z.literal(3),z.literal(4)]),siteKind=z.enum(['edge','train','town','company']);
const siteIds=z.array(z.string().min(1).max(40)).max(64);
const eventRecordSchema=z.strictObject({id:eventId,type:eventType,category:eventCategory,kind:eventKind,class:severity,state:z.enum(['pending','active']),siteKind,siteIds,lineId:id('route').nullable(),warnedDay:day,onsetDay:day,endDay:day.nullable(),
  band:z.enum(['certain','likely','possible']),strikeU:finite.min(0).lt(1),magnitudeU:finite.min(0).lt(1),riskU:finite.min(0).lt(1),p30:nonnegative,plannedImpact:finite.nonnegative(),
  prepared:z.array(textKey).max(8),choice:textKey.nullable(),decisions:z.record(z.string().min(1).max(40),textKey),defaultUsed:z.boolean(),needsDecision:z.boolean(),decideByDay:day.nullable(),costBooked:nonnegative,revenueLost:nonnegative,
  data:z.record(z.string().min(1).max(40),finite),acknowledged:z.literal(true).optional(),factors:z.array(textKey).max(4),weather:textKey.nullable()});
const chronicleSchema=z.strictObject({id:eventId,type:eventType,category:eventCategory,kind:eventKind,class:severity,siteKind,siteIds,siteName:z.string().max(160),year:integer,dayOfYear:integer.positive(),weather:textKey.nullable(),
  warnedDay:day,onsetDay:day,endDay:day,struck:z.boolean(),choice:textKey.nullable(),defaultUsed:z.boolean(),costBooked:nonnegative,revenueLost:nonnegative,alternativeEstimate:nonnegative.nullable(),mitigations:z.array(textKey).max(8),
  titleKey:textKey,textKey,params:z.record(z.string().min(1).max(40),z.union([z.string().max(160),finite])),position:vec.nullable()});
const typeDays=z.partialRecord(eventType,day);
const directorSchema=z.strictObject({budget:finite.min(0).max(10),graceEndedDay:day.nullable(),
  onsets:z.array(z.strictObject({day,class:severity,type:eventType,category:eventCategory,lineId:z.string().max(40).nullable(),struck:z.boolean().nullable(),id:eventId,impact:finite.nonnegative(),siteId:z.string().min(1).max(40),sites:z.array(z.string().min(1).max(40)).max(8).optional()})).max(400),
  typeDay:typeDays,siteDay:z.record(z.string().min(1).max(40),day),lineDay:z.record(z.string().min(1).max(40),day),lastCategories:z.array(eventCategory).max(2),lastType:eventType.nullable(),typeRun:integer.positive().optional(),otherTypeDay:day.optional(),struckType:eventType.optional(),struckRun:integer.positive().optional(),firstNegativeSeen:z.boolean(),firstS1Day:day.nullable(),
  badgeDays:z.record(z.string().min(1).max(60),nonnegative),lastGoodDay:day.nullable(),goodDay:typeDays,p30Marks:z.array(z.strictObject({day,p30:finite.nonnegative()})).max(8),
  counters:z.strictObject({rolls:nonnegative,opened:nonnegative,struck:nonnegative,falseAlarms:nonnegative,vetoBudget:nonnegative,vetoLimits:nonnegative,vetoNoCandidate:nonnegative,lapsed:nonnegative,good:nonnegative})});
const contractSchema=z.strictObject({id:integer.positive(),eventId:eventId.nullable(),cargo:cargoKinds,fromStationId:id('station').nullable(),toStationId:id('station').nullable(),quantity:nonnegative,progress:nonnegative,startDay:day,deadlineDay:day,premium:nonnegative,state:z.enum(['open','met','missed'])});
const eventsSchema=z.strictObject({version:z.literal(1),difficulty:z.enum(DIFFICULTIES),nextDifficulty:z.enum(DIFFICULTIES).nullable(),seed:u32,nextId:integer.positive(),revision:nonnegative,
  records:z.array(eventRecordSchema).max(RECORD_LIMIT),modifiers:z.array(modifierSchema).max(MODIFIER_LIMIT),contracts:z.array(contractSchema).max(64),calendar:z.array(z.strictObject({day,kind:z.enum(['boiler','exhibition']),refId:z.string().min(1).max(40),eventId:eventId.nullable()})).max(256),
  chronicle:z.array(chronicleSchema).max(CHRONICLE_LIMIT),director:directorSchema,pauseOnCards:z.boolean().optional(),takings:z.record(id('route'),z.strictObject({total:nonnegative,days:z.array(nonnegative).max(60)})).optional(),offer:z.literal(true).optional(),enabledDay:day.optional(),gaveUp:z.record(id('town'),nonnegative)});
const serviceV18=orderedStateSchema.shape.operations.shape.trainServices.valueType,ledgerV18=orderedStateSchema.shape.company.shape.ledger.element;
const eventfulStateSchema=orderedStateSchema.extend({
  company:orderedStateSchema.shape.company.extend({ledger:z.array(ledgerV18.extend({category:z.enum([...ledgerV18.shape.category.options,'overhaul','renewal','incident'])}))}),
  operations:orderedStateSchema.shape.operations.extend({wear:wearSchema,events:eventsSchema,
    trainServices:z.record(id('train'),serviceV18.extend({hold:trainHoldSchema.extend({reason:z.enum(['line','platform','loop','closure'])}).nullable().optional(),stockCondition:unit.optional(),status:z.enum(['failed','overhaul','reserve']).optional(),outUntilDay:day.optional(),overhaulOrdered:z.enum(['works','contract']).optional(),boilerOverhaul:z.literal(true).optional(),
      certifiedUntilDay:day.optional(),boilerExtended:z.literal(true).optional(),sparkArrester:z.literal(true).optional(),wearM:finite.nonnegative().optional(),stockWearM:finite.nonnegative().optional(),fareShare:unit.optional()}))})
}) satisfies z.ZodType<GameState>;
const eventfulEnvelope=orderedEnvelope.extend({schemaVersion:z.literal(19),gameVersion:z.literal('0.19.0'),state:eventfulStateSchema});
export interface SaveDocument {state:GameState;planning:PlanningDraft|null}
function validatePlanning(value:unknown,state:GameState):PlanningDraft|null {
 const planning=planningSchema.parse(value);if(!planning)return null;
 for(const draft of [planning.current,...planning.past,...planning.future])for(const p of draft.points)if(p.x<0||p.z<0||p.x>state.world.widthM||p.z>state.world.depthM)throw new Error('Draft point is outside the world');
 return planning;
}
const versionEightEnvelope=z.strictObject({schemaVersion:z.literal(8),gameVersion:z.literal('0.8.0'),state:stateV8Schema});
const versionSevenEnvelope=z.strictObject({schemaVersion:z.literal(7),gameVersion:z.literal('0.7.0'),state:stateV7Schema});
const versionSixEnvelope=z.strictObject({schemaVersion:z.literal(6),gameVersion:z.literal('0.6.0'),state:stateV6Schema});
const versionFiveEnvelope=z.strictObject({schemaVersion:z.literal(5),gameVersion:z.literal('0.5.0'),state:stateV5Schema});
const versionFourEnvelope=z.strictObject({schemaVersion:z.literal(4),gameVersion:z.literal('0.4.0'),state:stateV4Schema});
const versionThreeEnvelope=z.strictObject({schemaVersion:z.literal(3),gameVersion:z.literal('0.3.0'),state:stateV3Schema});
const versionTwoEnvelope=z.strictObject({schemaVersion:z.literal(2),gameVersion:z.literal('0.2.0'),state:stateV2Schema});
const legacyEnvelope=z.strictObject({schemaVersion:z.literal(1),gameVersion:z.literal('0.1.0'),state:stateV3Schema.omit({operations:true})});
export function validateState(value: unknown): GameState {
  const state=eventfulStateSchema.parse(value), geometry=compileGraph(state.railway);
  const entities=[...state.railway.nodes,...state.railway.edges,...state.stations,...state.trains,...state.routes,...state.towns,...state.industries,state.company,...state.company.ledger,...state.company.bank.loans];
  const ids=new Set<string>(entities.map(e=>e.id));
  if(ids.size!==entities.length || entities.some(e=>Number(e.id.split(':')[1])>=state.nextEntityId)) throw new Error('Duplicate ID or stale ID counter');
  const requireRef=(ref:string|null)=>{if(ref!==null&&!ids.has(ref)) throw new Error(`Dangling reference: ${ref}`);};
  for(const station of state.stations) {
    requireRef(station.nodeId);requireRef(station.townId);const definition=stationDefinition(station.classId);if(!definition)throw new Error(`Unknown station class: ${station.classId}`);
    const stored=station.storage.reduce((sum,lot)=>sum+lot.quantity,0);if(!Number.isSafeInteger(stored)||stored>definition.storageCapacity)throw new Error('Station storage exceeds capacity');
    const layout=station.layout!;
    if((layout.kind==='works-siding')!==(station.classId===WORKS_SIDING_CLASS))throw new Error('Loading point and station class disagree');
    if(layout.kind==='works-siding') {
      // One loading point per works; its track runs from the throat to the buffer stop, where trains stop.
      requireRef(layout.industryId);requireRef(layout.stopNodeId);requireRef(layout.throatNodeId);requireRef(layout.turnoutNodeId);layout.edgeIds.forEach(requireRef);
      if(station.nodeId!==layout.stopNodeId||station.townId!==null||station.storage.length>0||layout.throatNodeId===layout.stopNodeId||new Set(layout.edgeIds).size!==layout.edgeIds.length)throw new Error('Invalid loading point');
      if(state.stations.some(other=>other!==station&&other.layout.kind==='works-siding'&&other.layout.industryId===layout.industryId))throw new Error('A works has two loading points');
      let node=layout.throatNodeId;
      for(const edgeId of layout.edgeIds){const edge=state.railway.edges.find(candidate=>candidate.id===edgeId)!;if(edge.from!==node&&edge.to!==node)throw new Error('Loading track is not continuous');node=edge.from===node?edge.to:edge.from;}
      if(node!==layout.stopNodeId||state.railway.edges.filter(edge=>edge.from===node||edge.to===node).length!==1)throw new Error('Loading track does not end at its buffer stop');
    }
    if(layout.kind==='single-platform') {
      requireRef(layout.stopNodeId);layout.ports.forEach(port=>requireRef(port.nodeId));layout.internalEdgeIds.forEach(requireRef);
      if(station.nodeId!==layout.stopNodeId||layout.ports[0].key!=='a'||layout.ports[1].key!=='b'||new Set([layout.stopNodeId,...layout.ports.map(port=>port.nodeId)]).size!==3||new Set(layout.internalEdgeIds).size!==2)throw new Error('Invalid station topology');
      if(layout.orientationRad<0||layout.orientationRad>=Math.PI*2||Math.abs(layout.pad.lengthM-definition.platformLengthM)>.001||layout.pad.maxReliefM>STATION_MAX_RELIEF_M)throw new Error('Invalid station layout');
      const center=state.railway.nodes.find(node=>node.id===layout.stopNodeId)!,ports=layout.ports.map(port=>state.railway.nodes.find(node=>node.id===port.nodeId)!);
      if(Math.hypot(center.position.x-layout.pad.center.x,center.position.y-layout.pad.center.y,center.position.z-layout.pad.center.z)>.001)throw new Error('Station pad is detached from stop node');
      for(const [index,port] of layout.ports.entries()) {
        const magnitude=Math.hypot(port.outward.x,port.outward.z);if(Math.abs(magnitude-1)>.001)throw new Error('Invalid station port tangent');
        const edge=state.railway.edges.find(candidate=>candidate.id===layout.internalEdgeIds[index])!;
        const endpoints=new Set([edge.from,edge.to]);if(!endpoints.has(layout.stopNodeId)||!endpoints.has(port.nodeId))throw new Error('Invalid station internal edge');
        const infrastructure=state.operations.infrastructure[edge.id];if(!infrastructure||infrastructure.spans.some(span=>span.kind!=='station')||infrastructure.constructionCost!==0||infrastructure.maintenancePerDay!==0)throw new Error('Invalid station-owned infrastructure');
        const attachments=state.railway.edges.filter(candidate=>!layout.internalEdgeIds.includes(candidate.id)&&(candidate.from===port.nodeId||candidate.to===port.nodeId));if(attachments.length>port.attachmentCapacity)throw new Error('Station port attachment capacity exceeded');
        if(Math.abs(ports[index]!.position.y-layout.pad.center.y)>.001)throw new Error('Station port is not level');
      }
    }
  }
  for(const edge of state.railway.edges) requireRef(edge.ownerId);
  for(const route of state.routes) route.stops.forEach(requireRef);
  for(const train of state.trains) {
    requireRef(train.routeId);
    if(['norwegian-fjords','middle-rhine','tyne-wear-coast'].includes(state.campaignId)){if([train.locomotiveId,...train.vehicleIds].some(id=>!vehicleInCampaign(id,state.campaignId)))throw new Error('Train contains vehicle content from another region');const definitions=[vehicleDefinition(train.locomotiveId),...train.vehicleIds.map(vehicleDefinition)];if(!definitions[0]||definitions[0].kind!=='locomotive'||definitions.slice(1).some(definition=>!definition||definition.kind!=='wagon'))throw new Error('Train contains unknown vehicle content');if(definitions.some(definition=>definition!.availableYear>currentYear(state)))throw new Error('Train contains vehicle content from a future year');}
    const {motion}=train;
    if(motion.path.length===0) {
      if(train.phase!=='idle'||motion.leg!==0||motion.distanceM!==0) throw new Error('Invalid idle motion');
    } else {
      const current=motion.path[motion.leg];
      if(!current||!geometry.has(current.edgeId)||motion.distanceM>geometry.get(current.edgeId)!.lengthM+1e-6) throw new Error('Invalid train distance');
      let previousEnd:string|undefined;
      for(const leg of motion.path) {
        const edge=state.railway.edges.find(e=>e.id===leg.edgeId); if(!edge) throw new Error('Missing train edge');
        const start=leg.reverse?edge.to:edge.from,end=leg.reverse?edge.from:edge.to;
        if(previousEnd!==undefined&&previousEnd!==start) throw new Error('Disconnected train path'); previousEnd=end;
      }
      if(motion.arrived&&(motion.leg!==motion.path.length-1||Math.abs(motion.distanceM-geometry.get(current.edgeId)!.lengthM)>1e-6)) throw new Error('Invalid arrival');
    }
  }
  for(const lot of [...state.trains.flatMap(t=>t.cargo),...state.stations.flatMap(s=>s.storage)]) {requireRef(lot.originId);requireRef(lot.destinationId);if(lot.loadedTick>state.tick) throw new Error('Cargo timestamp in future');}
  for(const demand of state.operations.demand){requireRef(demand.originTownId);requireRef(demand.destinationTownId);if(demand.originTownId===demand.destinationTownId||demand.generatedTick>state.tick)throw new Error('Invalid demand');}
  const reserved=new Set<string>();
  for(const reservation of state.operations.reservations){requireRef(reservation.edgeId);requireRef(reservation.trainId);if(reserved.has(reservation.edgeId))throw new Error('Conflicting edge reservations');reserved.add(reservation.edgeId);}
  for(const [trainId,service] of Object.entries(state.operations.trainServices)){requireRef(trainId);const train=state.trains.find(t=>t.id===trainId)!;const route=state.routes.find(r=>r.id===train.routeId);if(route&&service.nextStopIndex>=route.stops.length)throw new Error('Invalid service stop');if(service.orderedVehicleIds?.some(vehicleId=>vehicleDefinition(vehicleId)?.kind!=='wagon'||!vehicleInCampaign(vehicleId,state.campaignId)))throw new Error('Ordered wagon is not available');}
  for(const [edgeId,infrastructure] of Object.entries(state.operations.infrastructure)){requireRef(edgeId);let end=0;for(const span of infrastructure.spans){if(Math.abs(span.startM-end)>.001||span.endM<=span.startM)throw new Error('Invalid engineering span');end=span.endM;}const edge=state.railway.edges.find(e=>e.id===edgeId)!;if(Math.abs(end-geometry.get(edge.id)!.lengthM)>.01)throw new Error('Engineering spans must cover entire edge');if(infrastructure.electrified?(infrastructure.electrificationCost<=0||infrastructure.electrificationMaintenancePerDay<=0):(infrastructure.electrificationCost!==0||infrastructure.electrificationMaintenancePerDay!==0))throw new Error('Invalid electrification record');}
  const terrainOperationIds=new Set<string>();let lastTerrainSequence=0;
  for(const operation of state.operations.terrain.operations){if(terrainOperationIds.has(operation.id))throw new Error('Duplicate terrain operation');terrainOperationIds.add(operation.id);if(operation.sequence<lastTerrainSequence||operation.sequence>state.operations.terrain.revision)throw new Error('Invalid terrain operation sequence');lastTerrainSequence=operation.sequence;if(operation.bounds.minX>operation.bounds.maxX||operation.bounds.minZ>operation.bounds.maxZ)throw new Error('Invalid terrain operation bounds');if(operation.kind==='station-pad'){requireRef(operation.stationId);const station=state.stations.find(item=>item.id===operation.stationId);if(!station||station.layout.kind!=='single-platform'||Math.abs(station.layout.pad.center.x-operation.center.x)>.001||Math.abs(station.layout.pad.center.z-operation.center.z)>.001||Math.abs(station.layout.pad.center.y-RAIL_TO_FORMATION_M-operation.targetElevationM)>.001)throw new Error('Invalid station terrain operation');}else if(operation.kind==='works-bench'){if(!state.industries.some(industry=>industry.id===operation.industryId)||Math.abs(operation.center.y-operation.targetElevationM)>.001)throw new Error('Invalid works bench operation');}else{const length=compileCurve(operation.curve).lengthM;let end=0;for(const section of operation.sections){if(section.startM<end-1e-6||section.endM<=section.startM||section.endM>length+.01)throw new Error('Invalid earthwork section');end=section.endM;}}}
  if((state.operations.terrain.operations.length===0)!==(state.operations.terrain.revision===0))throw new Error('Invalid terrain revision');
  for(const industryId of Object.keys(state.operations.industryCycleTicks))requireRef(industryId);
  for(const industry of state.industries) {
    const recipe=industryDefinition(industry.definitionId);if(!recipe)throw new Error(`Unknown industry: ${industry.definitionId}`);
    const progress=state.operations.industryCycleTicks[industry.id];if(progress===undefined||progress>recipe.cycleTicks)throw new Error('Invalid industry cycle');
    const stored=Object.values(industry.inventory).reduce((sum,quantity)=>sum+(quantity??0),0);if(stored>recipe.storageCapacity)throw new Error('Industry storage exceeds capacity');
  }
  const townEconomyIds=Object.keys(state.operations.townEconomy).sort(),townIds=state.towns.map(town=>town.id).sort();if(townEconomyIds.join('|')!==townIds.join('|'))throw new Error('Town economy records must match towns');
  for(const town of state.towns) {
    const economy=state.operations.townEconomy[town.id]!;if(economy.lumberReceivedToday>economy.lumberDelivered)throw new Error('Invalid town economy');
  }
  if(Object.keys(state.operations.townDevelopment).sort().join('|')!==townIds.join('|'))throw new Error('Town development records must match towns');
  for(const {sites,buildings} of Object.values(state.operations.townDevelopment)) {
    const unique=(values:number[])=>new Set(values).size===values.length;
    if(!unique(sites.map(site=>site.ordinal))||!unique(buildings.map(building=>building.ordinal))||sites.some(site=>!site.replaces&&buildings.some(building=>building.ordinal===site.ordinal)))throw new Error('Duplicate town building');
  }
  if(new Set(state.operations.completedObjectives).size!==state.operations.completedObjectives.length)throw new Error('Duplicate objective completion');
  if(state.learning){if(new Set(state.learning.completedStages).size!==state.learning.completedStages.length)throw new Error('Duplicate tutorial stage');if(state.learning.baseline.passengersDelivered>state.operations.delivered.passengers||state.learning.baseline.ledgerEntries>state.company.ledger.length)throw new Error('Invalid tutorial baseline');state.learning.bound.stationIds.forEach(requireRef);requireRef(state.learning.bound.trainId);requireRef(state.learning.bound.routeId);}
  let cash=state.company.openingCash;
  for(const transaction of state.company.ledger) {cash+=transaction.amount;if(!Number.isSafeInteger(cash)||transaction.tick>state.tick) throw new Error('Invalid ledger');}
  if(cash!==state.company.cash) throw new Error('Ledger does not reconcile');
  const {bank}=state.company;
  if(bank.lastMissedMonth!==null&&bank.lastMissedMonth>Math.floor(state.tick/36_000))throw new Error('Invalid bank record');
  if(bank.loans.filter(loan=>loan.kind==='founder').length>(bank.founderLoanUsed?1:0))throw new Error('Invalid founder loan');
  for(const loan of bank.loans) {
    loan.stationIds.forEach(requireRef);
    const owed=loan.balance+loan.interestDue,draws=state.company.ledger.filter(entry=>entry.category==='loan-draw'&&entry.entityId===loan.id);
    if(!Number.isSafeInteger(owed)||owed<=0||loan.balance>loan.principal||owed>Math.floor(loan.principal*bankTerms(state.campaignId).debtCeiling)||loan.arrears>owed||loan.startTick>state.tick)throw new Error('Invalid loan balance');
    if(draws.length!==1||draws[0]!.amount!==loan.principal||draws[0]!.tick!==loan.startTick)throw new Error('Loan does not match its pay-out receipt');
  }
  const nodeDegree=new Map<string,number>();for(const edge of state.railway.edges)for(const nodeId of [edge.from,edge.to])nodeDegree.set(nodeId,(nodeDegree.get(nodeId)??0)+1);
  for(const node of state.railway.nodes)if(node.turnout&&(nodeDegree.get(node.id)??0)<3)throw new Error('Turnout node needs three tracks');
  for(const nodeId of Object.keys(state.operations.network.turnouts)){requireRef(nodeId);if(!state.railway.nodes.find(node=>node.id===nodeId)?.turnout)throw new Error('Turnout record without turnout node');}
  for(const station of state.stations)if(station.layout.kind==='single-platform')for(const track of station.layout.tracks??[]){requireRef(track.stopNodeId);track.edgeIds.forEach(requireRef);}
  for(const stationId of Object.keys(state.operations.stationStats))requireRef(stationId);
  for(const crossing of state.operations.network.crossings)requireRef(crossing.townId);
  const loopKeys=new Set<string>();
  for(const loop of state.operations.network.loops){requireRef(loop.nodeA);requireRef(loop.nodeB);requireRef(loop.townId);if(loop.nodeA===loop.nodeB||loopKeys.has(loop.key)||loop.clearM*2+loop.usableLengthM>1e6)throw new Error('Invalid passing loop');loopKeys.add(loop.key);}
  for(const routeId of Object.keys(state.operations.lineStats))requireRef(routeId);
  for(const [trainId,service] of Object.entries(state.operations.trainServices)){const hold=service.hold;if(hold){requireRef(hold.stationId);requireRef(hold.otherTrainId);if(hold.loopKey!==null&&!loopKeys.has(hold.loopKey))throw new Error(`Unknown loop in hold of ${trainId}`);}if(service.waitingSinceTick!=null&&service.waitingSinceTick>state.tick)throw new Error('Train waits from the future');}
  const {wear,events}=state.operations,today=Math.floor(state.tick/1200);
  for(const [edgeId,item] of Object.entries(wear.edges)){requireRef(edgeId);const spans=state.operations.infrastructure[edgeId as keyof typeof wear.edges]?.spans;if(!spans||spans.length!==item.structures.length||item.builtDay>today||(item.felledDay??0)>today)throw new Error(`Invalid wear record: ${edgeId}`);}
  for(const edgeId of [...Object.keys(wear.hazards),...Object.keys(wear.traffic)])requireRef(edgeId);
  for(const nodeId of [...Object.keys(wear.turnouts),...Object.keys(wear.passes)])requireRef(nodeId);
  const relief=new Set<string>();
  for(const [stationId,works] of Object.entries(wear.works)){requireRef(stationId);works.stalls.forEach(requireRef);requireRef(works.reliefTrainId);if(state.stations.find(station=>station.id===stationId)?.layout.kind!=='single-platform'||works.builtDay>today||new Set(works.stalls).size!==works.stalls.length)throw new Error('Invalid railway works');if(works.reliefTrainId){if(relief.has(works.reliefTrainId)||state.operations.trainServices[works.reliefTrainId]?.status!=='reserve')throw new Error('Invalid relief engine');relief.add(works.reliefTrainId);}}
  const modifierIds=new Set<number>(),recordIds=new Set<string>();
  for(const record of events.records){if(recordIds.has(record.id)||Number(record.id.split(':')[1])>=events.nextId||record.warnedDay>today||record.onsetDay<record.warnedDay||(record.state==='pending'&&record.endDay!==null))throw new Error(`Invalid event record: ${record.id}`);recordIds.add(record.id);if(record.siteKind!=='company')record.siteIds.forEach(requireRef);requireRef(record.lineId);}
  for(const modifier of events.modifiers){if(modifierIds.has(modifier.id)||modifier.id>=events.nextId||(modifier.untilDay!==null&&modifier.untilDay<modifier.fromDay)||(modifier.eventId!==null&&modifier.untilDay===null&&!recordIds.has(modifier.eventId)))throw new Error('Invalid timed modifier');modifierIds.add(modifier.id);requireRef('townId' in modifier?modifier.townId:'edgeId' in modifier?modifier.edgeId:modifier.trainId);}
  for(const contract of events.contracts){requireRef(contract.fromStationId);requireRef(contract.toStationId);if(contract.id>=events.nextId||contract.deadlineDay<contract.startDay)throw new Error('Invalid contract record');}
  const chronicleIds=new Set<string>();for(const entry of events.chronicle){if(chronicleIds.has(entry.id)||recordIds.has(entry.id)||Number(entry.id.split(':')[1])>=events.nextId||entry.endDay>today||entry.onsetDay<entry.warnedDay)throw new Error('Invalid chronicle entry');chronicleIds.add(entry.id);}
  for(const townId of Object.keys(events.gaveUp))requireRef(townId);
  for(const onset of events.director.onsets)if(!recordIds.has(onset.id)&&!chronicleIds.has(onset.id))throw new Error('Director remembers an unknown event');
  return state;
}
const emptyVersionTwoOperations=()=>{const {wear:_w,events:_e,townEconomy:_,townDevelopment:____,terrain:___,network:_____,lineStats:______,stationStats:_______,advice:________,delivered,...previous}=emptyOperations();const {mail:__,...legacyDelivered}=delivered;return {...previous,delivered:legacyDelivered};};
export const migrations=new Map<number,(value:unknown)=>unknown>([
  [1,(value)=>{const legacy=legacyEnvelope.parse(value);return {schemaVersion:2,gameVersion:'0.2.0',state:{...legacy.state,operations:emptyVersionTwoOperations()}};}],
  [2,(value)=>{const previous=versionTwoEnvelope.parse(value);return {schemaVersion:3,gameVersion:'0.3.0',state:{...previous.state,operations:{...previous.state.operations,townEconomy:initialTownEconomy(previous.state.towns)}}};}],
  [3,(value)=>{const previous=versionThreeEnvelope.parse(value);return {schemaVersion:4,gameVersion:'0.4.0',state:{...previous.state,operations:{...previous.state.operations,delivered:{...previous.state.operations.delivered,mail:0}}}};}],
  [4,(value)=>{const previous=versionFourEnvelope.parse(value);return {schemaVersion:5,gameVersion:'0.5.0',state:{...previous.state,startingYear:1900}};}],
  [5,(value)=>{const previous=versionFiveEnvelope.parse(value);return {schemaVersion:6,gameVersion:'0.6.0',state:{...previous.state,operations:{...previous.state.operations,infrastructure:Object.fromEntries(Object.entries(previous.state.operations.infrastructure).map(([edgeId,infrastructure])=>[edgeId,{...infrastructure,electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0}]))}}};}],
  [6,(value)=>{const previous=versionSixEnvelope.parse(value);return {schemaVersion:7,gameVersion:'0.7.0',state:{...previous.state,stations:previous.state.stations.map(station=>({...station,layout:{kind:'legacy-node' as const,version:1 as const},constructionCost:stationDefinition(station.classId)?.purchaseCost??0}))}};}],
  [7,(value)=>{const previous=versionSevenEnvelope.parse(value);return {schemaVersion:8,gameVersion:'0.8.0',state:{...previous.state,operations:{...previous.state.operations,terrain:{revision:0,patchGeneratorVersion:1 as const,operations:[]}}}};}],
  [8,(value)=>{const previous=versionEightEnvelope.parse(value);return {schemaVersion:9,gameVersion:'0.9.0',state:{...previous.state,learning:null}};}],
  [9,(value)=>{const previous=versionNineEnvelope.parse(value);return {...previous,schemaVersion:10,gameVersion:'0.10.0',planning:null};}],
  [10,(value)=>{const previous=versionTenEnvelope.parse(value);for(const operation of previous.state.operations.terrain.operations)if(operation.kind==='station-pad'){if(Math.abs(operation.targetElevationM-operation.center.y)>.001)throw new Error('Invalid legacy station terrain operation');operation.targetElevationM-=RAIL_TO_FORMATION_M;}return {...previous,schemaVersion:11,gameVersion:'0.11.0'};}],
  [11,(value)=>({...versionElevenEnvelope.parse(value),schemaVersion:12,gameVersion:'0.12.0'})],
  [12,(value)=>{
    const previous=versionTwelveEnvelope.parse(value),{operations,towns}=previous.state,townDevelopment=initialTownDevelopment(towns);
    // A town that is served when the save is loaded starts close to its first building site.
    for(const town of towns)if((operations.townEconomy[town.id]?.connectedDays??0)>0)townDevelopment[town.id]!.growthPoints=FIRST_SERVICE_POINTS;
    return {...previous,schemaVersion:13,gameVersion:'0.13.0',state:{...previous.state,daysPerYear:360,operations:{...operations,townDevelopment}}};
  }],
  // The bank: no loans, the neutral credit grade, and a working-capital line derived from the monthly accounts.
  [13,(value)=>{const previous=envelope.parse(value);return {...previous,schemaVersion:14,gameVersion:'0.14.0',state:{...previous.state,company:{...previous.state.company,bank:emptyBank()}}};}],
  // Turnouts and passing loops: an empty network record and empty waiting statistics. Old junction
  // nodes get no turnout mark, so every path that existed stays valid.
  [14,(value)=>{const previous=bankedEnvelope.parse(value);return {...previous,schemaVersion:15,gameVersion:'0.15.0',state:{...previous.state,operations:{...previous.state.operations,network:{version:1,turnouts:{},loops:[]},lineStats:{}}}};}],
  // Station growth and level crossings: empty counters, no dismissed advice, no crossings. Stations keep their single track.
  [15,(value)=>{const previous=networkedEnvelope.parse(value);return {...previous,schemaVersion:16,gameVersion:'0.16.0',state:{...previous.state,operations:{...previous.state.operations,stationStats:{},advice:{dismissedUntilDay:{}},network:{...previous.state.operations.network,crossings:[]}}}};}],
  // Private sidings: nothing to add. No works of an older company has a loading point; every station keeps its layout.
  [16,(value)=>({...stationedEnvelope.parse(value),schemaVersion:17,gameVersion:'0.17.0'})],
  // Ordered wagons: nothing to add. Until now an order lived only in the interface and was gone after loading.
  [17,(value)=>({...sidingEnvelope.parse(value),schemaVersion:18,gameVersion:'0.18.0'})],
  // Wear, works, hazards and events. Every track and turnout starts as new, counted from today, and nothing is pending. Hazards
  // of the ground need the terrain, which a migration does not have: they stay empty here and the game surveys them once when the
  // save is opened. An older company is not put under wear and events silently: both stay off and `offer` asks the interface to
  // put the question. Steam engines get a boiler certificate counted from the day they were bought, at least one year from today.
  [18,(value)=>{
    const previous=orderedEnvelope.parse(value),{state}=previous,today=Math.floor(state.tick/1200),wear=emptyWear();
    for(const [edgeId,item] of Object.entries(state.operations.infrastructure))wear.edges[edgeId as keyof typeof wear.edges]={builtDay:today,condition:1,tonnes:0,upkeep:'standard',structures:item.spans.map(()=>1)};
    for(const nodeId of Object.keys(state.operations.network.turnouts))wear.turnouts[nodeId as keyof typeof wear.turnouts]={condition:1,passes:0};
    const trainServices=Object.fromEntries(Object.entries(state.operations.trainServices).map(([trainId,service])=>{const train=state.trains.find(item=>item.id===trainId),steam=train&&vehicleDefinition(train.locomotiveId)?.traction==='steam';return [trainId,steam?{...service,certifiedUntilDay:Math.max(today+state.daysPerYear,today-service.ageDays+BOILER_TERM_YEARS*state.daysPerYear)}:service];}));
    return {...previous,schemaVersion:19,gameVersion:'0.19.0',state:{...state,operations:{...state.operations,trainServices,wear,events:{...emptyEvents(state.world.seed,'off'),offer:true as const}}}};
  }]
]);
export function serialize(state:GameState,planning:PlanningDraft|null=null):string { return JSON.stringify({schemaVersion:19,gameVersion:'0.19.0',state:validateState(state),planning:validatePlanning(planning,state)}); }
export function deserialize(json:string):GameState {return deserializeDocument(json).state;}
export function deserializeDocument(json:string):SaveDocument {
  if(json.length>SAVE_LIMITS.bytes||new TextEncoder().encode(json).byteLength>SAVE_LIMITS.bytes) throw new Error('Save exceeds 20 MB limit');
  let value:unknown=JSON.parse(json);
  preflightEnvelope(value);
  const header=z.object({schemaVersion:integer.positive()});
  let version=header.parse(value).schemaVersion;
  if(version>19) throw new Error('Save was created by a newer game');
  while(version<19) {const migrate=migrations.get(version);if(!migrate)throw new Error('Missing migration');value=migrate(value);const next=header.parse(value).schemaVersion;if(next!==version+1)throw new Error('Migration must advance exactly one schema version');version=next;}
  const parsed=eventfulEnvelope.parse(value),state=validateState(parsed.state);return {state,planning:validatePlanning(parsed.planning,state)};
}
