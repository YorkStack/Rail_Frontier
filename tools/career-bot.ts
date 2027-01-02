/**
 * A scripted competent player for a career on the Norwegian fjords: builds what the game suggests, buys the trains the
 * adviser names, and takes the cheapest offer of every round. Shared by tools/probe-career.ts and the career tests.
 */
import {firstNetwork} from '../tests/first-network-fixture.js';
import type {GameCommand} from '../src/application/ports.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {trackClasses} from '../src/content/track-classes.js';
import {availableVehicles,vehicleDefinition} from '../src/content/vehicles.js';
import {industryDefinition} from '../src/content/industries.js';
import {industryCoverage} from '../src/simulation/coverage.js';
import type {DifficultyId,OrderOffer} from '../src/domain/career.js';
import type {GameState,Id,Vec3} from '../src/domain/model.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {RailNetwork} from '../src/rail/graph.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {advise,freightChances,type Opportunity} from '../src/simulation/advisor.js';
import {boardGate,experience,foundCareer,nextGate,periodProfit,profitGate} from '../src/simulation/career.js';
import {passingLoopProposal} from '../src/simulation/dispatch-stats.js';
import {acceptRefusal,exposureOf} from '../src/simulation/orders.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {clearOptions} from '../src/ui/branch-planning.js';
import {freightServicePlan,quickServicePlan,runQuickService} from '../src/ui/quick-service.js';
import {suggestRoute,suggestSketch} from '../src/ui/suggest-route.js';

export interface BotRow {day:number;rank:number;cash:number;experience:number;profit30:number|null;nextGate:number;trains:number;kept:number;failed:number;running:string|null}
export interface BotResult {difficulty:DifficultyId;rows:BotRow[];promotions:{rank:number;day:number;/** Average of the last three periods, the figure the gate reads. */profit30:number|null;/** The last full period alone: what the company earns at that day. */latest30:number|null;gate:number}[];events:string[];kept:number;failed:number;abandoned:number;state:GameState}
export interface BotOptions {
  /** Cash in minor units the bot keeps back when it buys on the adviser's word. */
  reserve?:number;
  /** Days between two purchases on the adviser's word. */
  investEvery?:number;
  /** Takes offers from the order book. */
  commissions?:boolean;
  log?:(line:string)=>void;
}

/** A career company on the Norwegian map with nothing built, and the hands to build with. */
export function careerCompany(difficulty:DifficultyId) {
  const world=firstNetwork('norway','suggested',0,'none',state=>{foundCareer(state,difficulty);}),{game}=world,step=createSimulationSystems();
  const dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  const state=()=>game.snapshot() as GameState;
  /** Runs the simulation for whole economic days without publishing a snapshot per tick. */
  const run=(days:number)=>{const next=structuredClone(game.snapshot()) as GameState;for(let tick=0;tick<days*1200;tick++){next.tick++;step(next);}game.replaceState(next);};
  const townIndex=(townId:Id<'town'>)=>state().towns.findIndex(town=>town.id===townId);
  const hasStation=(townId:Id<'town'>)=>state().stations.some(station=>station.townId===townId);
  const train=(pair:readonly Id<'station'>[]=[])=>{const plan=quickServicePlan(state(),pair);return plan.kind==='ready'&&runQuickService(plan,dispatch).ok;};
  /** The opening every blind player built: halts at the first two towns, the suggested line, the recommended train. */
  const open=()=>{world.placeStation(0);world.placeStation(1);if(!world.buildLine())throw new Error('The first line could not be planned');if(!train())throw new Error('The first train could not be started');};
  /** A line between the stations of two towns with the planner held to a gentler gradient than the class asks. */
  const gentleLine=(fromTown:Id<'town'>,toTown:Id<'town'>,maxGrade:number,ceiling:number):boolean=>{
    const current=state(),suggestion=suggestRoute(current);if(!suggestion)return false;
    const towns=[suggestion.from.stationId,suggestion.to.stationId].map(id=>current.stations.find(station=>station.id===id)?.townId);if(!towns.includes(fromTown)||!towns.includes(toTown))return false;
    const gentle={...trackClasses.local,constraints:{...trackClasses.local.constraints,maxGrade}},sketch=suggestSketch(current,game.terrain,suggestion,gentle.constraints);
    const ports=current.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),outward=(point:Vec3)=>ports.find(port=>{const node=current.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;
    for(const points of [sketch.points,...(sketch.fallback?[sketch.fallback()]:[])])for(const wide of [false,true]) {
      const a=outward(points[0]!),b=outward(points.at(-1)!),window=hydrateTerrainWindow(captureTerrainWindow(game.terrain,points,wide?1400:850));
      const candidates=generateWishCandidates({anchors:points,tangents:{start:a,end:{x:-b.x,z:-b.z}},terrain:window,trackClass:gentle,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
      const fitting=clearOptions(evaluateCorridorAlternatives(candidates,game.terrain,gentle,true),current).filter(item=>item.maxGrade<=maxGrade+1e-6&&item.cost<=ceiling).sort((x,y)=>x.cost-y.cost)[0];
      if(!fitting)continue;
      return dispatch({type:'buildAlignment',curves:fitting.curves,from:{position:fitting.curves[0]!.p0},to:{position:fitting.curves.at(-1)!.p3},quotedCost:fitting.cost,expectedRevision:current.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION}).ok;
    }
    return false;
  };
  return {game,world,dispatch,state,run,townIndex,hasStation,train,open,gentleLine};
}
export type CareerCompany=ReturnType<typeof careerCompany>;
/** P₀ as measured: the opening alone, operating profit per 30 days over days 30 to 150 (the first month holds the empty approach). */
export function measureFirstLine():{first30:number;steady30:number} {
  const company=careerCompany('level'),profit=()=>{const accounts=company.state().operations.monthlyAccounts;return accounts.reduce((sum,account)=>sum+account.revenue-account.operatingCost,0);};
  company.open();company.run(30);const first30=profit();company.run(120);return {first30,steady30:Math.round((profit()-first30)/4)};
}

/** Acts on one piece of the adviser's advice the way its button would. True when something was bought or built. */
function follow(company:CareerCompany,item:Opportunity):boolean {
  const {dispatch,state,world,game}=company,action=item.action;
  switch(action.type) {
    case 'plan-line':{
      if(action.needsStation){world.placeStation(company.townIndex(action.needsStation));}
      else if(action.stationAt)return false;
      return world.buildLine();
    }
    case 'buy-train':{
      if(action.wagonId===null)return company.train(action.stationIds);
      const offer=freightServicePlan(state(),action.stationIds[0],action.stationIds[1],action.wagonId,null,action.wagons??2);
      return offer!==null&&offer.kind==='ready'&&runQuickService(offer,dispatch).ok;
    }
    case 'extend-train':return dispatch({type:'extendTrain',trainId:action.trainId,vehicleIds:[action.vehicleId]}).ok||dispatch({type:'orderWagon',trainId:action.trainId,vehicleId:action.vehicleId}).ok;
    case 'build-loop':{
      const proposal=passingLoopProposal(state(),game.terrain,action.routeId);if('reason' in proposal)return false;
      return dispatch({type:'buildPassingLoop',edgeId:proposal.edgeId,edgeDistanceM:proposal.edgeDistanceM,side:proposal.side,usableLengthM:proposal.usableLengthM,expectedRevision:state().railway.revision,quotedCost:proposal.cost,rulesVersion:ENGINEERING_RULES_VERSION}).ok;
    }
    default:return false;
  }
}

export function careerBot(difficulty:DifficultyId,days:number,options:BotOptions={}):BotResult {
  const reserve=options.reserve??20_000_000,investEvery=options.investEvery??30,log=options.log??(()=>{}),company=careerCompany(difficulty),{state,dispatch}=company;
  const rows:BotRow[]=[],events:string[]=[],promotions:BotResult['promotions']=[],note=(text:string)=>{const line=`day ${Math.floor(state().tick/1200)}: ${text}`;events.push(line);log(line);};
  company.open();note(`opening built, cash ${Math.round(state().company.cash/100)}`);
  let rank=0,lastInvestment=0,lastBoost=0,loggedRound=0;const STEP=5,skipped=new Set<string>();
  for(let day=STEP;day<=days;day+=STEP) {
    company.run(STEP);
    const now=state(),career=now.career!,orders=now.orders!;
    if(career.rank>rank){for(let reached=rank+1;reached<=career.rank;reached++)promotions.push({rank:reached,day:career.promotions[reached-1]!,profit30:periodProfit(career,reached===1?1:3),latest30:periodProfit(career,1),gate:reached===1?0:profitGate(now,reached as 2|3)});rank=career.rank;note(`promoted to R${rank}`);if(career.certificate!==null)dispatch({type:'putAwayCertificate'});}
    if(orders.offers.length&&orders.round!==loggedRound){loggedRound=orders.round;note(`round ${orders.round}: ${orders.offers.map(offer=>`${describe(offer)}${achievable(now,offer)?'':' [not for this bot]'}`).join(' | ')}`);}
    // The cheapest offer the company may take, once per round.
    if(options.commissions!==false&&!orders.active&&orders.offers.length) {
      const open=orders.offers.filter(offer=>acceptRefusal(now,offer)==='none'&&achievable(now,offer)).sort((a,b)=>exposureOf(a)-exposureOf(b)||a.index-b.index)[0];
      if(open){const result=dispatch({type:'acceptCommission',round:open.round,index:open.index});note(`accepts ${describe(open)}: ${result.ok?'signed':result.reason}`);}
    }
    // What the running commission needs before anything else.
    const active=state().orders!.active;
    if(active) {
      const objective=active.objective;
      if(objective.type==='deliver'&&objective.cargo!=='passengers'&&objective.cargo!=='mail') {
        const chance=freightChances(state(),new RailNetwork(state().railway)).find(item=>item.kind===objective.cargo);
        if(chance&&chance.cost+reserve/2<=state().company.cash){const offer=freightServicePlan(state(),chance.from.id,chance.to.id,chance.wagonId,null,chance.consist.vehicleIds.length);if(offer?.kind==='ready'&&runQuickService(offer,dispatch).ok)note(`buys a goods train for ${objective.cargo}`);}
        // No train runs from the works to the town named: a through goods train between the two.
        const current=state(),works=current.industries.find(industry=>(industryDefinition(industry.definitionId)?.outputs[objective.cargo]??0)>0),from=works&&industryCoverage(current).get(works.id),to=current.stations.find(station=>station.townId===objective.townId)?.id,wagon=availableVehicles(current.startingYear,'wagon',current.campaignId).find(item=>(item.capacity[objective.cargo]??0)>0);
        if(from&&to&&from!==to&&wagon&&!current.routes.some(route=>route.stops.includes(from)&&route.stops.includes(to)&&current.trains.some(train=>train.routeId===route.id&&train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity[objective.cargo]??0)>0)))){const offer=freightServicePlan(current,from,to,wagon.id,null,4);if(offer?.kind==='ready'&&offer.cost+reserve/2<=current.company.cash&&runQuickService(offer,dispatch).ok)note(`buys a through goods train for ${objective.cargo}`);}
      }
      // Behind the pace the terms ask for: one more wagon or coach on a train that carries the cargo there, or a second goods train.
      if(objective.type==='deliver') {
        const elapsed=day-active.acceptedDay,needed=objective.quantity/active.durationDays;
        if(elapsed>=10&&active.progress/elapsed<needed*1.1&&day-lastBoost>=15&&state().company.cash>reserve) {
          const current=state(),carriers=current.trains.filter(train=>train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity[objective.cargo]??0)>0)&&current.routes.find(route=>route.id===train.routeId)?.stops.some(stop=>current.stations.find(station=>station.id===stop)?.townId===objective.townId)).sort((a,b)=>a.vehicleIds.length-b.vehicleIds.length);
          let done=false;
          for(const train of carriers){const vehicleId=train.vehicleIds.find(id=>(vehicleDefinition(id)?.capacity[objective.cargo]??0)>0)!;if(dispatch({type:'extendTrain',trainId:train.id,vehicleIds:[vehicleId]}).ok||dispatch({type:'orderWagon',trainId:train.id,vehicleId}).ok){done=true;note(`adds a ${vehicleId} for the commission`);break;}}
          const goods=carriers.find(train=>!train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity.passengers??0)>0)),route=goods&&current.routes.find(item=>item.id===goods.routeId);
          if(!done&&goods&&route&&carriers.filter(train=>train.routeId===route.id).length<3){const offer=freightServicePlan(current,route.stops[0]!,route.stops[1]!,goods.vehicleIds[0]!,null,goods.vehicleIds.length);if(offer?.kind==='ready'&&offer.cost+reserve<=current.company.cash&&runQuickService({...offer,trainId:null,routeId:route.id},dispatch).ok){done=true;note('buys a second goods train for the commission');}}
          if(done)lastBoost=day;
        }
      }
      if(objective.type==='connect'||objective.type==='line') {
        const townId=objective.type==='connect'?objective.townId:objective.toTownId,joined=state().routes.some(route=>route.stops.some(stop=>state().stations.find(station=>station.id===stop)?.townId===townId));
        if(!joined) {
          if(!company.hasStation(townId)){company.world.placeStation(company.townIndex(townId));note('places the station the commission asks for');}
          const built=objective.type==='line'?company.gentleLine(objective.fromTownId,objective.toTownId,objective.maxGradePermille/1000,objective.costCeiling):company.world.buildLine();
          if(built){note(`builds the line for the commission, cash ${Math.round(state().company.cash/100)}`);if(company.train())note('starts a train on it');}
          else if(!skipped.has(`line:${active.round}`)){skipped.add(`line:${active.round}`);note('finds no line within the terms');}
        } else if(!state().trains.some(train=>state().routes.find(route=>route.id===train.routeId)?.stops.some(stop=>state().stations.find(station=>station.id===stop)?.townId===townId))&&company.train())note('starts a train on the new line');
      }
    }
    // One purchase on the adviser's word at a time, with a reserve left in the till.
    if(day-lastInvestment>=investEvery) {
      const advice=advise(state(),company.game.terrain,8).filter(item=>!item.warning&&item.cost>0&&item.cost+reserve<=state().company.cash&&!skipped.has(item.id));
      for(const item of advice){const before=state().company.cash;if(follow(company,item)){lastInvestment=day;note(`${item.kind} (${item.action.type}) for ${Math.round((before-state().company.cash)/100)}, cash ${Math.round(state().company.cash/100)}`);break;}skipped.add(item.id);}
    }
    if(day%30===0){const current=state(),record=current.career!,history=current.orders!.history;rows.push({day,rank:record.rank,cash:Math.round(current.company.cash/100),experience:experience(record),profit30:periodProfit(record,Math.min(3,record.marks.length-1)||1),nextGate:Math.round((nextGate(current)?.conditions.find(item=>item.id==='profit')?.target??boardGate(current))/100),trains:current.trains.length,kept:history.filter(item=>item.status==='kept').length,failed:history.filter(item=>item.status!=='kept').length,running:current.orders!.active?.templateId??null});}
  }
  const final=state(),history=final.orders!.history;
  for(const item of history)events.push(`commission ${item.templateId} (${item.riskClass}) accepted day ${item.acceptedDay}, ${item.status} day ${item.closedDay}, ${item.objective.type==='line'?'':`${item.progress} of ${item.objective.quantity} (today ${item.baseline}, reach ${item.reach}), `}paid ${Math.round(item.paid/100)}`);
  return {difficulty,rows,promotions,events,kept:history.filter(item=>item.status==='kept').length,failed:history.filter(item=>item.status==='failed').length,abandoned:history.filter(item=>item.status==='abandoned').length,state:final};
}
/** The bot's own judgement: a first flow sized by the catalogue, or at most half again what it carries today. */
function achievable(state:GameState,offer:OrderOffer):boolean {
  const objective=offer.objective;if(objective.type!=='deliver')return true;
  // A wager is taken only with the works' store nearly full, which is how it can be won.
  if(offer.riskClass==='W')return state.industries.some(industry=>(industry.inventory[objective.cargo]??0)>=400);
  return offer.baseline===0||objective.quantity<=offer.baseline*1.35;
}
const describe=(offer:OrderOffer):string=>{const objective=offer.objective;return `${offer.templateId} (${offer.riskClass}, ${objective.type==='deliver'?`${objective.quantity} ${objective.cargo}`:objective.type==='connect'?`connect, ${objective.quantity} travellers`:`line under ${objective.maxGradePermille}‰ and ${Math.round(objective.costCeiling/100)}`} in ${offer.durationDays} d, deposit ${Math.round(offer.deposit/100)}, reward ${Math.round(offer.reward/100)}, penalty ${Math.round(offer.penalty/100)})`;};
