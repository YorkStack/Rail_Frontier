/**
 * Scripted players for a career on the Norwegian fjords. The competent one builds what the game suggests, buys the trains
 * the adviser names, borrows for a line it cannot pay, and takes the cheapest offer of every round it judges within reach.
 * The other profiles are that player with one aim (the wager, the county's line, the year-long contract) or one fault
 * (signs everything and does nothing, wastes money at the start). Shared by tools/probe-career.ts and the career tests.
 */
import {firstNetwork} from '../tests/first-network-fixture.js';
import {planSummary} from '../src/application/bank.js';
import {quoteStationExpansion} from '../src/application/stations.js';
import {planFigures,type PlanBuild,type PurchasePlan} from '../src/application/bank-plan.js';
import type {GameCommand} from '../src/application/ports.js';
import {bankTerms} from '../src/content/bank.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {GOODS_SHED} from '../src/content/station-modules.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import {availableVehicles,vehicleDefinition} from '../src/content/vehicles.js';
import {industryDefinition} from '../src/content/industries.js';
import {industryCoverage} from '../src/simulation/coverage.js';
import type {DifficultyId,OrderOffer,RiskClass} from '../src/domain/career.js';
import type {CargoKind,GameState,Id,Vec3} from '../src/domain/model.js';
import {evaluateCorridorAlternatives,type CorridorAlternative} from '../src/rail/corridor-alternatives.js';
import {RailNetwork} from '../src/rail/graph.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {advise,freightChances,type Opportunity} from '../src/simulation/advisor.js';
import {bankApplicant,defaultLoanRequest,evaluateLoan} from '../src/simulation/bank.js';
import {boardGate,experience,foundCareer,nextGate,periodProfit,profitGate} from '../src/simulation/career.js';
import {passingLoopProposal} from '../src/simulation/dispatch-stats.js';
import {acceptRefusal,exposureOf,liquidMeans} from '../src/simulation/orders.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {clearOptions} from '../src/ui/branch-planning.js';
import {freightServicePlan,quickServicePlan,runQuickService} from '../src/ui/quick-service.js';
import {suggestRoute,suggestSketch} from '../src/ui/suggest-route.js';
import {suggestedLine} from '../src/ui/suggested-line.js';

export type BotProfile='competent'|'wager'|'county-line'|'year-contract'|'signs-all'|'wasteful';
export interface BotRow {day:number;rank:number;cash:number;experience:number;profit30:number|null;nextGate:number;trains:number;kept:number;failed:number;running:string|null}
/** An offer as the bot saw it on the day it was drawn or signed: what it puts at risk, in money and as a share of the liquid means of that day. */
export interface BotOffer {templateId:string;riskClass:RiskClass;atRisk:number;share:number;reward:number}
export interface BotResult {difficulty:DifficultyId;profile:BotProfile;rows:BotRow[];promotions:{rank:number;day:number;/** Average of the last three periods, the figure the gate reads. */profit30:number|null;/** The last full period alone: what the company earns at that day. */latest30:number|null;gate:number}[];events:string[];kept:number;failed:number;abandoned:number;state:GameState;
  lowestCash:{day:number;cash:number};loans:{day:number;amount:number}[];rounds:{round:number;day:number;offers:BotOffer[]}[];signed:(BotOffer&{day:number})[]}
export interface BotOptions {
  profile?:BotProfile;
  /** Cash in minor units the bot keeps back when it buys on the adviser's word. */
  reserve?:number;
  /** Days between two purchases on the adviser's word. */
  investEvery?:number;
  /** Takes offers from the order book. */
  commissions?:boolean;
  /** The wager profile prepares while the wager is on offer. Off for a run that signs at once and only then buys its train. */
  feed?:boolean;
  /** A career saved by an earlier run, to go on from instead of founding a new company. */
  resume?:GameState;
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
  /**
   * Pays for a plan the way a player at the bank's desk would: from cash when that leaves the reserve, otherwise with a
   * loan for what is missing, so that the reserve or the bank's own (whichever is more) stays in the till. The bank may
   * answer with a counter-offer, which is taken. Null when neither works.
   */
  const pay=(plan:PurchasePlan,reserve:number):'cash'|'loan'|null=>{
    const now=state();let figures;try{figures=planFigures(now,plan,{terrain:game.terrain,speed:game.speed});}catch{return null;}
    if(figures.cost+reserve<=now.company.cash)return plan.build&&dispatch(plan.build).ok?'cash':null;
    const terms=bankTerms(now.campaignId),summary=planSummary(figures),applicant=bankApplicant(now),usual=defaultLoanRequest(summary,applicant,terms);
    const wanted=Math.max(usual.amount,terms.minLoan,Math.ceil((figures.cost+reserve-now.company.cash)/terms.loanStep)*terms.loanStep);
    let decision=evaluateLoan(summary,applicant,{amount:wanted,termMonths:usual.termMonths},terms);
    if(decision.kind==='counter')decision=evaluateLoan(summary,applicant,{amount:decision.offer.amount,termMonths:decision.offer.termMonths},terms);
    if(decision.kind!=='offer')return null;
    return dispatch({type:'acceptLoan',plan,amount:decision.offer.amount,termMonths:decision.offer.termMonths,expectedInstalment:decision.offer.instalment}).ok?'loan':null;
  };
  const buildOrder=(chosen:Pick<CorridorAlternative,'curves'|'cost'>):PlanBuild=>({type:'buildAlignment',curves:chosen.curves,from:{position:chosen.curves[0]!.p0},to:{position:chosen.curves.at(-1)!.p3},quotedCost:chosen.cost,expectedRevision:state().railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});
  /** The line the game suggests next, or the one it suggests between two given stations, paid from cash or with a loan. */
  const line=(reserve:number,pair?:readonly [Id<'station'>,Id<'station'>]):'cash'|'loan'|null=>{
    const now=state(),suggestion=pair?null:suggestRoute(now),ids=pair??(suggestion?[suggestion.from.stationId,suggestion.to.stationId] as const:null);if(!ids)return null;
    const chosen=suggestedLine(now,game.terrain,ids);return chosen?pay({build:buildOrder(chosen),train:null},reserve):null;
  };
  /** The station of a town and the nearest station of another town that has track: the two a new line to that town joins. */
  const pairFor=(townId:Id<'town'>):readonly [Id<'station'>,Id<'station'>]|undefined=>{
    const now=state(),target=now.stations.find(station=>station.townId===townId),at=(station:GameState['stations'][number])=>now.railway.nodes.find(node=>node.id===station.nodeId)!.position;if(!target)return undefined;
    const partner=now.stations.filter(station=>station.townId&&station.townId!==townId&&now.routes.some(route=>route.stops.includes(station.id))).sort((a,b)=>Math.hypot(at(a).x-at(target).x,at(a).z-at(target).z)-Math.hypot(at(b).x-at(target).x,at(b).z-at(target).z))[0];
    return partner?[partner.id,target.id]:undefined;
  };
  /** The options the planner finds between the stations of two towns when it is held to a gentler gradient than the class asks, cheapest first. */
  const gentleOptions=(fromTown:Id<'town'>,toTown:Id<'town'>,maxGrade:number):CorridorAlternative[]=>{
    const current=state(),ends=[fromTown,toTown].map(townId=>current.stations.find(station=>station.townId===townId)?.id).filter((id):id is Id<'station'>=>id!==undefined),suggestion=suggestRoute(current,ends);if(!suggestion)return [];
    const towns=[suggestion.from.stationId,suggestion.to.stationId].map(id=>current.stations.find(station=>station.id===id)?.townId);if(!towns.includes(fromTown)||!towns.includes(toTown))return [];
    const gentle={...trackClasses.local,constraints:{...trackClasses.local.constraints,maxGrade}},sketch=suggestSketch(current,game.terrain,suggestion,gentle.constraints);
    const ports=current.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),outward=(point:Vec3)=>ports.find(port=>{const node=current.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;
    for(const points of [sketch.points,...(sketch.fallback?[sketch.fallback()]:[])])for(const wide of [false,true]) {
      const a=outward(points[0]!),b=outward(points.at(-1)!),window=hydrateTerrainWindow(captureTerrainWindow(game.terrain,points,wide?1400:850));
      const candidates=generateWishCandidates({anchors:points,tangents:{start:a,end:{x:-b.x,z:-b.z}},terrain:window,trackClass:gentle,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
      const fitting=clearOptions(evaluateCorridorAlternatives(candidates,game.terrain,gentle,true),current).filter(item=>item.maxGrade<=maxGrade+1e-6).sort((x,y)=>x.cost-y.cost);
      if(fitting.length)return fitting;
    }
    return [];
  };
  /** A line between the stations of two towns no steeper than `maxGrade` and no dearer than `ceiling`, paid from cash or with a loan. */
  const gentleLine=(fromTown:Id<'town'>,toTown:Id<'town'>,maxGrade:number,ceiling:number,reserve=0):'cash'|'loan'|null=>{
    const fitting=gentleOptions(fromTown,toTown,maxGrade).find(item=>item.cost<=ceiling);
    return fitting?pay({build:buildOrder(fitting),train:null},reserve):null;
  };
  return {game,world,dispatch,state,run,townIndex,hasStation,train,open,pay,buildOrder,line,pairFor,gentleOptions,gentleLine};
}
export type CareerCompany=ReturnType<typeof careerCompany>;
/** P₀ as measured: the opening alone, operating profit per 30 days over days 30 to 150 (the first month holds the empty approach). */
export function measureFirstLine():{first30:number;steady30:number} {
  const company=careerCompany('level'),profit=()=>{const accounts=company.state().operations.monthlyAccounts;return accounts.reduce((sum,account)=>sum+account.revenue-account.operatingCost,0);};
  company.open();company.run(30);const first30=profit();company.run(120);return {first30,steady30:Math.round((profit()-first30)/4)};
}

/** Acts on one piece of the adviser's advice the way its button would. True when something was bought or built. */
function follow(company:CareerCompany,item:Opportunity,reserve:number):boolean {
  const {dispatch,state,world,game}=company,action=item.action;
  switch(action.type) {
    case 'plan-line':{
      // The station first, as a player does; then the track tool's price and the bank's answer, again at the next visit if it was no.
      if(action.needsStation){if(!company.hasStation(action.needsStation))world.placeStation(company.townIndex(action.needsStation));}
      else if(action.stationAt)return false;
      // Between the two towns the adviser names, not whatever pair of stations happens to lie nearest.
      const pair=action.townIds.map(townId=>state().stations.find(station=>station.townId===townId)?.id);
      return pair.length===2&&pair[0]!==undefined&&pair[1]!==undefined&&company.line(reserve,[pair[0],pair[1]])!==null;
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
    case 'expand-station':{
      // The second platform track or the goods shed, at the price its card shows; a shed needs the rank that opens it.
      const quote=quoteStationExpansion(state(),game.terrain,action.stationId,action.option);
      return quote.ok&&dispatch({type:'expandStation',stationId:action.stationId,option:action.option,expectedRevision:state().railway.revision,quotedCost:quote.cost}).ok;
    }
    default:return false;
  }
}

/** The commissions a profile plays for, in the order it needs them. Until the last is closed it signs no delivery that would still run at the next round; the wager profile signs no other delivery at all, so that its book is free when the consul asks. */
const aims:Readonly<Record<BotProfile,readonly string[]>>={competent:[],wasteful:[],'signs-all':[],wager:['N09'],'county-line':['N06'],'year-contract':['N03','N10']};
const carries=(train:Pick<GameState['trains'][number],'vehicleIds'>,cargo:CargoKind):boolean=>train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity[cargo]??0)>0);

export function careerBot(difficulty:DifficultyId,days:number,options:BotOptions={}):BotResult {
  const profile=options.profile??'competent',reserve=options.reserve??20_000_000,investEvery=options.investEvery??30,log=options.log??(()=>{}),company=careerCompany(difficulty),{state,dispatch}=company;
  const rows:BotRow[]=[],events:string[]=[],promotions:BotResult['promotions']=[],rounds:BotResult['rounds']=[],signed:BotResult['signed']=[],loans:BotResult['loans']=[],seenLoans=new Set<string>();
  const note=(text:string)=>{const line=`day ${Math.floor(state().tick/1200)}: ${text}`;events.push(line);log(line);};
  const seen=(now:GameState,offer:OrderOffer):BotOffer=>({templateId:offer.templateId,riskClass:offer.riskClass,atRisk:exposureOf(offer),share:exposureOf(offer)/Math.max(1,liquidMeans(now)),reward:offer.reward});
  const paid=(how:'cash'|'loan'|null)=>how==='loan'?' with a loan':'';
  if(options.resume){company.game.replaceState(options.resume);for(const loan of state().company.bank.loans)seenLoans.add(loan.id);}
  else {
    company.open();note(`opening built, cash ${Math.round(state().company.cash/100)}`);
    if(profile==='wasteful')note(`wastes ${Math.round(waste(company)/100)} on the day the first train starts, cash ${Math.round(state().company.cash/100)}`);
  }
  const STEP=5,skipped=new Set<string>(),aim=aims[profile],firstDay=Math.floor(state().tick/1200),cushion=reserve/4;
  let rank=state().career!.rank,lastInvestment=firstDay,lastBoost=firstDay,extraTrainFor=-1,secondTrainFor=-1,loggedRound=state().orders!.round,lowestCash={day:firstDay,cash:state().company.cash};
  const aimOpen=()=>aim.length>0&&!state().orders!.history.some(item=>item.templateId===aim.at(-1));
  for(let day=firstDay+STEP;day<=days;day+=STEP) {
    company.run(STEP);
    const now=state(),career=now.career!,orders=now.orders!;
    if(career.rank>rank){for(let reached=rank+1;reached<=career.rank;reached++)promotions.push({rank:reached,day:career.promotions[reached-1]!,profit30:periodProfit(career,reached===1?1:3),latest30:periodProfit(career,1),gate:reached===1?0:profitGate(now,reached as 2|3)});rank=career.rank;note(`promoted to R${rank}`);if(career.certificate!==null)dispatch({type:'putAwayCertificate'});}
    if(orders.round!==loggedRound){loggedRound=orders.round;rounds.push({round:orders.round,day,offers:orders.offers.map(offer=>seen(now,offer))});note(`stores: ${stores(now)}`);note(`round ${orders.round}: ${orders.offers.map(offer=>`${describe(now,offer)}${achievable(now,offer)?'':' [not for this bot]'}`).join(' | ')||'no offer'}`);}
    if(options.commissions!==false&&!orders.active&&orders.offers.length) {
      const free=orders.offers.filter(offer=>acceptRefusal(now,offer)==='none');
      // Signs-all takes the first offer of the round or none. The others take what they play for, else the cheapest within reach.
      const wanted=aimOpen()?free.find(offer=>aim.includes(offer.templateId)&&ready(company,offer,options.feed!==false,day)):undefined;
      const choice=profile==='signs-all'?free.find(offer=>offer===orders.offers[0]&&day%60===0):wanted??free.filter(offer=>achievable(now,offer)&&!(aimOpen()&&(aim.includes(offer.templateId)||offer.objective.type==='deliver'&&(profile==='wager'||offer.durationDays>60)))).sort((a,b)=>exposureOf(a)-exposureOf(b)||a.index-b.index)[0];
      if(choice){const result=dispatch({type:'acceptCommission',round:choice.round,index:choice.index});note(`accepts ${describe(now,choice)}: ${result.ok?'signed':result.reason}`);if(result.ok)signed.push({...seen(now,choice),day});}
    }
    // The wager is on the table and stays open for 30 days: time to put capacity in place before the terms are signed.
    const stake=profile==='wager'&&!state().orders!.active?state().orders!.offers.find(offer=>offer.templateId==='N09'):undefined;
    if(stake&&stake.objective.type==='deliver'&&options.feed!==false){const done=strengthen(company,stake.objective.cargo,stake.objective.townId,stake.deposit+cushion);if(done)note(`${done} for the wager`);}
    // What the running commission needs before anything else; while it still lacks the train for its cargo the adviser has to wait.
    const active=state().orders!.active;let behind=false;
    if(active&&profile!=='signs-all') {
      const objective=active.objective;
      if(aim.includes(active.templateId)&&objective.type==='deliver'&&options.feed!==false){const done=strengthen(company,objective.cargo,objective.townId,cushion);if(done)note(`${done} for ${active.templateId}`);}
      if(aim.includes(active.templateId)&&day%15===0)note(`${active.templateId}: ${active.progress} of ${objective.type==='line'?'':objective.quantity}, stores: ${stores(state())}`);
      if(objective.type==='deliver'&&objective.cargo!=='passengers'&&objective.cargo!=='mail') {
        const chance=freightChances(state(),new RailNetwork(state().railway)).find(item=>item.kind===objective.cargo);
        if(chance&&chance.cost+reserve/2<=state().company.cash){const offer=freightServicePlan(state(),chance.from.id,chance.to.id,chance.wagonId,null,chance.consist.vehicleIds.length);if(offer?.kind==='ready'&&runQuickService(offer,dispatch).ok)note(`buys a goods train for ${objective.cargo}`);}
        // No train runs from the works to the town named: a through goods train between the two.
        const current=state(),works=current.industries.find(industry=>(industryDefinition(industry.definitionId)?.outputs[objective.cargo]??0)>0),from=works&&industryCoverage(current).get(works.id),to=current.stations.find(station=>station.townId===objective.townId)?.id,wagon=availableVehicles(current.startingYear,'wagon',current.campaignId).find(item=>(item.capacity[objective.cargo]??0)>0);
        if(from&&to&&from!==to&&wagon&&!current.routes.some(route=>route.stops.includes(from)&&route.stops.includes(to)&&current.trains.some(train=>train.routeId===route.id&&carries(train,objective.cargo)))){const offer=freightServicePlan(current,from,to,wagon.id,null,4);behind=true;if(offer?.kind==='ready'&&offer.cost+cushion<=current.company.cash&&runQuickService(offer,dispatch).ok)note(`buys a through goods train for ${objective.cargo}`);}
      }
      // Behind the pace the terms ask for: one more wagon or coach on a train that carries the cargo there, or once a second goods train. Never a third on one line: it only waits.
      if(objective.type==='deliver') {
        const elapsed=day-active.acceptedDay,needed=objective.quantity/active.durationDays,keen=aim.includes(active.templateId);
        if(elapsed>=(keen?5:10)&&active.progress/elapsed<needed*1.1&&day-lastBoost>=(keen?10:15)&&state().company.cash>(keen?reserve/2:reserve)) {
          const current=state(),carriers=current.trains.filter(train=>carries(train,objective.cargo)&&current.routes.find(route=>route.id===train.routeId)?.stops.some(stop=>current.stations.find(station=>station.id===stop)?.townId===objective.townId)).sort((a,b)=>a.vehicleIds.length-b.vehicleIds.length);
          let done=false;
          // Travellers: seats help only while people are left behind, so one more train on the line comes before more coaches.
          if(objective.cargo==='passengers'&&carriers[0]&&extraTrainFor!==active.acceptedDay){const route=current.routes.find(item=>item.id===carriers[0]!.routeId)!,plan=quickServicePlan(current,[route.stops[0]!,route.stops.at(-1)!],null,[route.stops[0]!,route.stops.at(-1)!]);if(plan.kind==='ready'&&plan.cost+reserve<=current.company.cash&&runQuickService(plan,dispatch).ok){done=true;extraTrainFor=active.acceptedDay;note('buys another passenger train for the commission');}}
          if(!done)for(const train of carriers){const vehicleId=train.vehicleIds.find(id=>(vehicleDefinition(id)?.capacity[objective.cargo]??0)>0)!;if(dispatch({type:'extendTrain',trainId:train.id,vehicleIds:[vehicleId]}).ok||dispatch({type:'orderWagon',trainId:train.id,vehicleId}).ok){done=true;note(`adds a ${vehicleId} for the commission`);break;}}
          const goods=carriers.find(train=>!carries(train,'passengers')),route=goods&&current.routes.find(item=>item.id===goods.routeId);
          if(!done&&goods&&route&&carriers.filter(train=>train.routeId===route.id).length<2&&secondTrainFor!==active.acceptedDay){const offer=freightServicePlan(current,route.stops[0]!,route.stops[1]!,goods.vehicleIds[0]!,null,goods.vehicleIds.length);if(offer?.kind==='ready'&&offer.cost+(keen?reserve/2:reserve)<=current.company.cash&&runQuickService({...offer,trainId:null,routeId:route.id},dispatch).ok){done=true;secondTrainFor=active.acceptedDay;note('buys a second goods train for the commission');}}
          if(done)lastBoost=day;
        }
      }
      if(objective.type==='connect'||objective.type==='line') {
        const townId=objective.type==='connect'?objective.townId:objective.toTownId,joined=state().routes.some(route=>route.stops.some(stop=>state().stations.find(station=>station.id===stop)?.townId===townId));
        if(!joined) {
          if(!company.hasStation(townId)){company.world.placeStation(company.townIndex(townId));note('places the station the commission asks for');}
          const built=objective.type==='line'?company.gentleLine(objective.fromTownId,objective.toTownId,objective.maxGradePermille/1000,objective.costCeiling,cushion*2):company.line(cushion*2,company.pairFor(townId));
          if(built){const record=state().career!.lines.at(-1)!;note(`builds the line for the commission${paid(built)}: ${Math.round(record.lengthM)} m for ${Math.round(record.cost/100)}${objective.type==='line'?` against a ceiling of ${Math.round(objective.costCeiling/100)}`:''}, cash ${Math.round(state().company.cash/100)}`);if(company.train())note('starts a train on it');}
          else if(!skipped.has(`line:${active.round}`)){skipped.add(`line:${active.round}`);note(objective.type==='line'&&!company.gentleOptions(objective.fromTownId,objective.toTownId,objective.maxGradePermille/1000).some(item=>item.cost<=objective.costCeiling)?'finds no line within the terms':'cannot pay for the line yet');}
        } else if(!state().trains.some(train=>state().routes.find(route=>route.id===train.routeId)?.stops.some(stop=>state().stations.find(station=>station.id===stop)?.townId===townId))&&company.train())note('starts a train on the new line');
      }
    }
    // One purchase on the adviser's word at a time, with a reserve left in the till. A line may be built on a loan when a third of its estimate is at hand.
    if(day-lastInvestment>=investEvery&&!behind&&!stake&&(profile!=='signs-all'||day<=60)) {
      // A line to another town is tried whatever the adviser's estimate says: the station is placed, the planner prices the line and the bank is asked.
      // The wager profile saves towards the end of its first year: stake, two sheds and a goods train come to about 400,000.
      const saving=profile==='wager'&&aimOpen()&&day>=330?45_000_000:reserve;
      const cash=state().company.cash,advice=advise(state(),company.game.terrain,8).filter(item=>!item.warning&&item.cost>0&&!skipped.has(item.id)&&(item.cost+saving<=cash||item.action.type==='plan-line'&&item.action.stationAt===null&&cash>=saving+10_000_000));
      for(const item of advice){const before=state().company.cash,debt=state().company.bank.loans.length;if(follow(company,item,reserve)){lastInvestment=day;note(`${item.kind} (${item.action.type})${state().company.bank.loans.length>debt?' with a loan':''} for ${Math.round((before-state().company.cash)/100)}, cash ${Math.round(state().company.cash/100)}`);break;}if(item.action.type!=='plan-line')skipped.add(item.id);}
    }
    const after=state();
    for(const loan of after.company.bank.loans)if(!seenLoans.has(loan.id)){seenLoans.add(loan.id);loans.push({day,amount:loan.principal});note(`borrows ${Math.round(loan.principal/100)} (${loan.kind})`);}
    if(after.company.cash<lowestCash.cash)lowestCash={day,cash:after.company.cash};
    if(day%30===0){const record=after.career!,history=after.orders!.history;rows.push({day,rank:record.rank,cash:Math.round(after.company.cash/100),experience:experience(record),profit30:periodProfit(record,Math.min(3,record.marks.length-1)||1),nextGate:Math.round((nextGate(after)?.conditions.find(item=>item.id==='profit')?.target??boardGate(after))/100),trains:after.trains.length,kept:history.filter(item=>item.status==='kept').length,failed:history.filter(item=>item.status!=='kept').length,running:after.orders!.active?.templateId??null});}
  }
  const final=state(),history=final.orders!.history;
  for(const item of history)events.push(`commission ${item.templateId} (${item.riskClass}) accepted day ${item.acceptedDay}, ${item.status} day ${item.closedDay}, ${item.objective.type==='line'?'':`${item.progress} of ${item.objective.quantity} (today ${item.baseline}, reach ${item.reach}), `}at risk ${Math.round(exposureOf(item)/100)}, paid ${Math.round(item.paid/100)}`);
  return {difficulty,profile,rows,promotions,events,kept:history.filter(item=>item.status==='kept').length,failed:history.filter(item=>item.status==='failed').length,abandoned:history.filter(item=>item.status==='abandoned').length,state:final,lowestCash,loans,rounds,signed};
}
/**
 * The bot's own judgement, as a careful player reads the gap in the accept dialog. Freight it does not carry yet: only with
 * a train for it on the way there or the cash for one, and no more than the catalogue's six tenths of the region. More of
 * what it carries: up to a third more with the cash for another train, up to 15 % without, and never above four fifths
 * of what the region yields. Travellers to a town it has not served yet it leaves alone, and so it does the wager.
 */
function achievable(state:GameState,offer:OrderOffer):boolean {
  const objective=offer.objective,TRAIN=30_000_000;if(objective.type!=='deliver')return true;
  // A wager is left to the profile that prepares for it.
  if(offer.riskClass==='W')return false;
  if(offer.baseline===0) {
    if(objective.cargo==='passengers'||objective.cargo==='mail'||objective.quantity>offer.reach*.6)return false;
    const served=state.trains.some(train=>carries(train,objective.cargo)&&state.routes.find(route=>route.id===train.routeId)?.stops.some(stop=>state.stations.find(station=>station.id===stop)?.townId===objective.townId));
    return served||state.company.cash>=TRAIN;
  }
  return objective.quantity<=offer.baseline*(state.company.cash>=TRAIN?1.35:1.15)&&objective.quantity<=offer.reach*.8;
}
/** The stations at the two ends of a freight flow (the works that makes the cargo and the town it goes to) and the goods trains that run between them. */
function flow(state:GameState,cargo:CargoKind,townId:Id<'town'>) {
  const works=state.industries.find(industry=>(industryDefinition(industry.definitionId)?.outputs[cargo]??0)>0),from=works&&industryCoverage(state).get(works.id),to=state.stations.find(station=>station.townId===townId)?.id;
  const ends=[from,to].map(id=>state.stations.find(station=>station.id===id)),route=state.routes.find(item=>from!==undefined&&to!==undefined&&item.stops.includes(from)&&item.stops.includes(to)&&state.trains.some(train=>train.routeId===item.id&&carries(train,cargo)&&!carries(train,'passengers')));
  return {ends,route,carriers:route?state.trains.filter(train=>train.routeId===route.id&&carries(train,cargo)&&!carries(train,'passengers')):[]};
}
/**
 * One step of preparing a freight flow for a big figure, leaving `keep` in the till: a goods shed at each end (a halt
 * loads 80 at a stop, a shed 160), then a second goods train beside the first. Returns what was done, or null.
 */
function strengthen(company:CareerCompany,cargo:CargoKind,townId:Id<'town'>,keep:number):string|null {
  const {state,dispatch}=company,{ends,route,carriers}=flow(state(),cargo,townId);
  for(const station of ends) {
    if(!station||station.layout.kind!=='single-platform'||station.layout.freight||state().company.cash<GOODS_SHED.price+keep)continue;
    if(dispatch({type:'expandStation',stationId:station.id,option:'goods-shed',expectedRevision:state().railway.revision,quotedCost:GOODS_SHED.price}).ok)return `builds a goods shed at ${state().towns.find(town=>town.id===station.townId)?.name??station.id}`;
  }
  const first=carriers[0];
  // No goods train on the flow yet (a wagon on the passenger train does not count): one between the two ends, four wagons long.
  if(!first&&ends[0]&&ends[1]&&ends[0].id!==ends[1].id){const wagon=availableVehicles(state().startingYear,'wagon',state().campaignId).find(item=>(item.capacity[cargo]??0)>0),offer=wagon&&freightServicePlan(state(),ends[0].id,ends[1].id,wagon.id,null,4);if(offer?.kind==='ready'&&offer.cost+keep<=state().company.cash&&runQuickService(offer,dispatch).ok)return `buys a goods train for ${cargo}`;}
  if(first&&route&&carriers.length<2){const offer=freightServicePlan(state(),route.stops[0]!,route.stops[1]!,first.vehicleIds[0]!,null,first.vehicleIds.length);if(offer?.kind==='ready'&&offer.cost+keep<=state().company.cash&&runQuickService({...offer,trainId:null,routeId:route.id},dispatch).ok)return `buys a second goods train for ${cargo}`;}
  return null;
}
/**
 * Whether a profile is prepared for the commission it plays for. The wager is signed once a shed stands at both ends and
 * two goods trains run (measured: sheds alone bring 560 logs in 45 days, with the second train about 980); a run told
 * not to prepare signs at once.
 */
function ready(company:CareerCompany,offer:OrderOffer,prepare:boolean,day:number):boolean {
  const state=company.state(),objective=offer.objective;if(offer.riskClass!=='W'||objective.type!=='deliver'||!prepare)return true;
  const {ends,carriers}=flow(state,objective.cargo,objective.townId);
  void day;return ends.every(station=>station?.layout.kind==='single-platform'&&station.layout.freight)&&carriers.length>=2;
}
/**
 * Money thrown away on the first day, for the wasteful profile: small stations on dear ground far from every town
 * and works, until about half a million is gone. They serve nobody and never see a train. Returns what they cost.
 * (A branch between two of them would cost a million and more on this map, which no beginner could pay.)
 */
function waste(company:CareerCompany):number {
  const {game,dispatch,state}=company,definition=stationDefinition('small-station')!,before=state().company.cash,TARGET=Math.min(50_000_000,before-2_000_000);
  for(const [x,z] of [[9500,3500],[7000,4500],[7000,9000],[6500,3500],[8000,2000],[9000,5500],[9500,4000]] as const) {
    const spent=before-state().company.cash;if(spent>=TARGET*.9)break;
    const position={x,z},orientationRad=suggestedStationOrientation(game.terrain,position,definition.platformLengthM,{x:x+1000,z})??0;
    let price:number;try{price=definition.purchaseCost+surveyStationSite(game.terrain,position,orientationRad,definition.platformLengthM).earthworkCost;}catch{continue;}
    if(spent+price>TARGET*1.1)continue;
    dispatch({type:'placeStation',position,orientationRad,classId:definition.id,expectedRevision:state().railway.revision,quotedCost:price});
  }
  return before-state().company.cash;
}
/** What lies at the works, for the log: a full store is what a wager is won with. */
const stores=(state:GameState):string=>state.industries.map(industry=>`${industry.definitionId} ${Object.entries(industry.inventory).filter(([,quantity])=>quantity>0).map(([kind,quantity])=>`${kind} ${Math.round(quantity)}`).join(', ')||'empty'}`).join('; ');
const describe=(state:GameState,offer:OrderOffer):string=>{const objective=offer.objective;return `${offer.templateId} (${offer.riskClass}, ${objective.type==='deliver'?`${objective.quantity} ${objective.cargo}`:objective.type==='connect'?`connect, ${objective.quantity} travellers`:`line under ${objective.maxGradePermille}‰ and ${Math.round(objective.costCeiling/100)}`} in ${offer.durationDays} d, deposit ${Math.round(offer.deposit/100)}, reward ${Math.round(offer.reward/100)}, penalty ${Math.round(offer.penalty/100)}, at risk ${Math.round(exposureOf(offer)*100/Math.max(1,liquidMeans(state)))} % of means)`;};
