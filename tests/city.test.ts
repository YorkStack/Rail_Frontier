import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialState } from '../src/content/norway.js';
import { advanceTownEconomies,connectedTowns } from '../src/simulation/city.js';
import { dailyMailDemand,TOWN_MATERIAL_STORE } from '../src/domain/operations.js';
import type { CubicCurve,GameState,Vec3 } from '../src/domain/model.js';

const line=(a:Vec3,b:Vec3):CubicCurve=>({p0:a,p1:{x:(2*a.x+b.x)/3,y:(2*a.y+b.y)/3,z:(2*a.z+b.z)/3},p2:{x:(a.x+2*b.x)/3,y:(a.y+2*b.y)/3,z:(a.z+2*b.z)/3},p3:b});
function connectedState():GameState {
  const state=createInitialState(),a=state.towns[0]!.position,b=state.towns[1]!.position;
  state.railway={revision:1,nodes:[{id:'node:5',position:a},{id:'node:6',position:b}],edges:[{id:'edge:7',from:'node:5',to:'node:6',curve:line(a,b),speedLimitMps:20,ownerId:'company:1'}]};
  state.stations=[{id:'station:8',nodeId:'node:5',townId:'town:2',classId:'rural-halt',storage:[],layout:{kind:'legacy-node',version:1},constructionCost:2_500_000},{id:'station:9',nodeId:'node:6',townId:'town:3',classId:'town-station',storage:[],layout:{kind:'legacy-node',version:1},constructionCost:7_500_000}];state.routes=[{id:'route:10',stops:['station:8','station:9'],mode:'shuttle'}];state.trains=[{id:'train:11',routeId:'route:10',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach'],motion:{path:[],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'idle',dwellTicks:0,cargo:[]}];state.nextEntityId=12;return state;
}

test('unserved towns keep a bounded material order and mail stock without growing',()=>{
  const state=createInitialState(),town=state.towns[0]!,economy=state.operations.townEconomy[town.id]!,population=town.population;
  for(let day=0;day<60;day++)advanceTownEconomies(state);
  assert.equal(town.population,population);assert.equal(economy.economicActivity,35);assert.equal(economy.connectedDays,0);
  assert.equal(economy.lumberDemand,TOWN_MATERIAL_STORE);assert.equal(economy.mailWaiting,dailyMailDemand(population)*7);
  assert.deepEqual(state.operations.townDevelopment[town.id],{growthPoints:0,materialStock:0,materialReceived:0,satisfaction:0,boardedToday:0,phase:2,sites:[],buildings:[]});
});

test('service and building material raise activity and produce deterministic growth',()=>{
  const unassigned=connectedState();unassigned.trains=[];assert.equal(connectedTowns(unassigned).size,0);
  const a=connectedState(),town=a.towns[0]!,economy=a.operations.townEconomy[town.id]!,development=a.operations.townDevelopment[town.id]!;development.materialStock=40;development.materialReceived=40;
  const b=structuredClone(a);assert.deepEqual([...connectedTowns(a)].sort(),['town:2','town:3']);
  for(let day=0;day<8;day++){advanceTownEconomies(a);advanceTownEconomies(b);}
  assert.deepEqual(a,b);assert.equal(economy.economicActivity,80);assert.equal(economy.connectedDays,8);assert.ok(economy.growthRemainder>0);assert.ok(town.population>1800);
  assert.equal(development.sites.length,1);assert.equal(development.sites[0]!.supplied,true);
});
