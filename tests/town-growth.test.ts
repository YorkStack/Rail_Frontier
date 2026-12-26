import test from 'node:test';
import assert from 'node:assert/strict';
import {createNorwayGameState} from '../src/content/industries.js';
import {FIRST_SERVICE_POINTS,GROWTH_POINTS_PER_SITE,RESIDENTS_PER_BUILDING,RESIDENTS_PER_REPLACEMENT,townPlan} from '../src/content/town-growth.js';
import type {GameState,Id} from '../src/domain/model.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {chooseCalendar} from '../src/simulation/calendar.js';
import {evaluateObjectives} from '../src/simulation/objectives.js';
import {advanceTownDevelopment,completedBuildings,siteProgress,townBuildings,waitingSites} from '../src/simulation/town-development.js';
import {townNeeds} from '../src/simulation/town-needs.js';
import {settlementEra} from '../src/world/settlement-era.js';

const TOWN='town:3' as Id<'town'>,served=new Set<Id<'town'>>([TOWN]),townOf=(state:GameState)=>state.operations.townDevelopment[TOWN]!,settlementOf=(state:GameState)=>state.towns.find(item=>item.id===TOWN)!;
const days=(state:GameState,count:number,each?:(day:number)=>void)=>{for(let day=1;day<=count;day++){advanceTownDevelopment(state,served);each?.(day);}};
const refill=(state:GameState)=>{const town=townOf(state);town.materialReceived+=120-town.materialStock;town.materialStock=120;};
/** Sundvik and Granli joined by one line with a passenger train. */
function line():GameState {
  const state=createNorwayGameState(),a=state.towns[0]!.position,b=state.towns[1]!.position,third=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
  state.railway={revision:1,nodes:[{id:'node:50',position:a},{id:'node:51',position:b}],edges:[{id:'edge:52',from:'node:50',to:'node:51',curve:{p0:a,p1:third(1/3),p2:third(2/3),p3:b},speedLimitMps:20,ownerId:'company:1'}]};
  state.stations=(['node:50','node:51'] as const).map((nodeId,i)=>({id:`station:${53+i}` as const,nodeId,townId:i?'town:3' as const:'town:2' as const,classId:'rural-halt',storage:[],layout:{kind:'legacy-node' as const,version:1 as const},constructionCost:2_500_000}));
  state.routes=[{id:'route:55',stops:['station:53','station:54'],mode:'shuttle'}];
  state.trains=[{id:'train:56',routeId:'route:55',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach'],motion:{path:[{edgeId:'edge:52',reverse:false}],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'running',dwellTicks:0,cargo:[]}];
  state.operations.trainServices['train:56']={nextStopIndex:1,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};state.nextEntityId=57;return state;
}

test('first service brings a site within days; a supplied building takes 18 days, an unsupplied one 72',()=>{
  for(const [supplied,duration] of [[true,18],[false,72]] as const){
    const state=createNorwayGameState(),town=townOf(state);let opened=0,finished=0;
    days(state,100,day=>{if(supplied)refill(state);if(!opened&&town.sites.length)opened=day;if(!finished&&town.buildings.length)finished=day;});
    assert.ok(opened>0&&opened<=8,`site opened on day ${opened}`);assert.equal(finished-opened,duration);
    assert.deepEqual(town.buildings[0],{ordinal:15,slot:15,year:1900,generation:0});
  }
});
test('material is taken once per stage, stalls are visible and a late delivery restores full speed',()=>{
  const state=createNorwayGameState(),town=townOf(state);town.growthPoints=GROWTH_POINTS_PER_SITE;days(state,1);
  assert.deepEqual(siteProgress(town.sites[0]!),{step:'staked',progress:0,waiting:true});assert.equal(waitingSites(town),1);
  days(state,4);assert.equal(town.sites[0]!.quarterDays,4);assert.equal(siteProgress(town.sites[0]!).step,'foundation');
  town.materialStock=10;town.materialReceived=10;days(state,5);assert.equal(town.materialStock,0);assert.equal(town.sites[0]!.stage,1);assert.equal(town.sites[0]!.supplied,false);
  town.materialStock=30;days(state,12);assert.equal(town.materialStock,0);assert.equal(town.buildings.length,1);
});
test('an unserved town finishes its sites but opens no new one, and 500 points are granted only once',()=>{
  const state=createNorwayGameState(),town=townOf(state);days(state,1);assert.ok(town.growthPoints>=FIRST_SERVICE_POINTS);
  days(state,10);const sites=town.sites.length;assert.ok(sites>0);
  for(let day=0;day<100;day++)advanceTownDevelopment(state,new Set());assert.equal(town.sites.length,0);assert.equal(town.buildings.length,sites);
  const points=town.growthPoints;days(state,1);assert.ok(town.growthPoints<=points+55);
});
test('residents equal natural growth plus finished buildings; phases rise and never fall',()=>{
  const state=createNorwayGameState(),town=townOf(state);let moved=0;
  assert.equal(town.phase,1);days(state,400,()=>{refill(state);moved+=state.operations.townEconomy[TOWN]!.lastPopulationChange;});
  assert.equal(settlementOf(state).population,1250+moved);assert.ok(moved>town.buildings.length*RESIDENTS_PER_BUILDING);assert.equal(town.phase,2);
  settlementOf(state).population=900;days(state,1);assert.equal(town.phase,2);
  evaluateObjectives(state);assert.equal(state.objectiveProgress['town-buildings'],completedBuildings(state,town));assert.equal(state.objectiveProgress['town-phase'],1);assert.ok(state.operations.completedObjectives.includes('town-buildings'));
});
test('Sundvik is supplied by its own sawmill without income once a station covers both',()=>{
  const state=line(),sawmill=state.industries.find(item=>item.definitionId==='sawmill')!;sawmill.inventory.lumber=20;const cash=state.company.cash;
  advanceTownDevelopment(state,new Set());assert.equal(state.operations.townDevelopment['town:2']!.materialStock,4);advanceTownDevelopment(state,new Set());
  assert.equal(state.operations.townDevelopment['town:2']!.materialStock,6);assert.equal(state.operations.townDevelopment['town:3']!.materialStock,0);assert.equal(sawmill.inventory.lumber,14,'the railway keeps a full day of output');assert.equal(state.operations.townEconomy['town:2']!.lumberDemand,114);assert.equal(state.company.cash,cash);
});
test('a full town renews old buildings of earlier eras, spares protected ones and respects the yearly limit',()=>{
  const state=createNorwayGameState(),town=townOf(state),plan=townPlan(state.world.biomeId);
  town.buildings=Array.from({length:plan.buildingCap-plan.startingBuildings},(_,i)=>({ordinal:plan.startingBuildings+i,slot:plan.startingBuildings+i,year:1901,generation:0}));
  days(state,200,()=>refill(state));assert.equal(town.sites.length,0,'nothing is due while the first era lasts');assert.equal(town.growthPoints,GROWTH_POINTS_PER_SITE);
  state.startingYear=1945;const before=townBuildings(state,TOWN,town),population=settlementOf(state).population;
  days(state,1,()=>refill(state));const site=town.sites[0]!;assert.equal(site.replaces,true);assert.equal(site.slot,before.find(item=>item.ordinal===site.ordinal)!.slot);assert.deepEqual(siteProgress(site),{step:'demolition',progress:0,waiting:false});
  days(state,3,()=>refill(state));assert.equal(siteProgress(site).step,'foundation');days(state,355,()=>refill(state));
  const after=townBuildings(state,TOWN,town),renewed=after.filter(item=>item.year===1945);assert.equal(after.length,plan.buildingCap);assert.equal(renewed.length,3);assert.ok(renewed.every(item=>item.generation===1&&!before.find(old=>old.ordinal===item.ordinal)!.protected));
  assert.ok(settlementOf(state).population>=population+3*RESIDENTS_PER_REPLACEMENT);
});
test('growth is deterministic and continues identically after loading in the middle of a stage',()=>{
  const run=()=>{const state=createNorwayGameState();days(state,37,day=>{if(day%5===0)refill(state);});return state;},a=run();assert.deepEqual(a,run());
  const loaded=deserialize(serialize(a));assert.ok(townOf(loaded).sites.length>0);days(a,90);days(loaded,90);assert.deepEqual(loaded,a);
});
test('in a 60-day year a supplied town passes through all four eras and stays small in the save',()=>{
  const state=chooseCalendar(createNorwayGameState(),60),town=townOf(state);days(state,60*100,()=>{state.tick+=1200;refill(state);});
  const eras=new Set(townBuildings(state,TOWN,town).map(building=>settlementEra(building.year)));assert.deepEqual([...eras].sort(),['modern','motor','steam','transition']);
  assert.equal(townBuildings(state,TOWN,town).length,townPlan(state.world.biomeId).buildingCap);assert.ok(JSON.stringify(town).length<6_000);
});
test('town needs name open demand per pair, material balance and the current limit without changing the state',()=>{
  const state=line(),need=(id:string)=>townNeeds(state).find(item=>item.townId===id)!,before=JSON.stringify(state),granli=need('town:3');
  assert.equal(granli.served,true);assert.equal(granli.stationId,'station:54');assert.deepEqual(granli.passengers,[{destinationTownId:'town:2',waiting:14,perDay:14,served:true},{destinationTownId:'town:4',waiting:17,perDay:17,served:false}]);
  assert.deepEqual(granli.mail,{waiting:84,perDay:12});assert.deepEqual(granli.material,{kind:'lumber',neededBySites:0,stored:0,capacity:120,accepts:120,waitingSites:0,localSupply:false});
  assert.equal(granli.growth.limit,null);assert.equal(need('town:2').material.localSupply,true);assert.equal(need('town:4').growth.limit,'no-service');assert.equal(need('town:4').growth.daysToNextSite,null);assert.equal(JSON.stringify(state),before);
  townOf(state).sites=[{ordinal:15,slot:15,stage:0,quarterDays:3,supplied:true,year:1900,replaces:false},{ordinal:16,slot:16,stage:1,quarterDays:3,supplied:false,year:1900,replaces:false}];
  assert.equal(need('town:3').material.neededBySites,60);assert.equal(need('town:3').growth.limit,'no-material');
  townOf(state).sites=[];state.operations.demand.find(item=>item.originTownId===TOWN&&item.destinationTownId==='town:2')!.quantity=56;assert.equal(need('town:3').growth.limit,'train-full');
  const plan=townPlan(state.world.biomeId);townOf(state).buildings=Array.from({length:plan.buildingCap-plan.startingBuildings},(_,i)=>({ordinal:plan.startingBuildings+i,slot:plan.startingBuildings+i,year:1901,generation:0}));assert.equal(need('town:3').growth.limit,'at-cap');
});
