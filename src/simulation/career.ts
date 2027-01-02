import type {GameCommand} from '../application/ports.js';
import {BOARD_MEETING_DAYS,BOARD_YEAR_DAYS,DEFAULT_DIFFICULTY,PERIOD_DAYS,TOP_RANK,TOP_RANK_PROFIT,commendationRules,commissionWeight,difficultyLevels,firstLineProfit30,rankGates} from '../content/career.js';
import {vehicleRegion} from '../content/vehicles.js';
import type {BoardGrade,BoardSitting,BoardTarget,CareerMark,CareerState,CommendationId,DifficultyId,OrdersState,Rank,RiskClass} from '../domain/career.js';
import type {CubicCurve,GameState,Id,Money} from '../domain/model.js';
import {LINE_STATS_DAYS,townPhaseFor} from '../domain/operations.js';
import {compileCurve} from '../rail/geometry.js';
import {connectedTowns} from './city.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import {campaignOf,connectedCoveredTowns} from './objectives.js';

/**
 * Career mode in the simulation: the rank, the service record, the counters behind the commendations and the board.
 * Everything runs on economic days, so a company with a short calendar year plays the same career.
 */
const MARKS_KEPT=13,SITTINGS_KEPT=12,LINES_KEPT=200,RECORD_KEPT=400;
const dayOf=(state:Pick<GameState,'tick'>):number=>Math.floor(state.tick/ECONOMY_INTERVAL_TICKS);

export const emptyCareer=(difficulty:DifficultyId=DEFAULT_DIFFICULTY):CareerState=>({version:1,difficulty,rank:0,promotions:[],certificate:null,record:[],marks:[{day:0,revenue:0,operatingCost:0,interest:0,heldTicks:0,trainTicks:0}],heldTicks:0,trainTicks:0,goodsUnits:0,loopPasses:0,loopWaiting:[],busyDays:{},lines:[],sittings:[]});
export const emptyOrders=(seed:number):OrdersState=>({version:1,seed:seed>>>0,round:0,offers:[],acceptedRound:null,active:null,history:[],offered:{},deliveries:{},deliveriesPeriod:0});

/** Turns a new company into a career company. The level sets the starting capital; nothing else is different on day one. */
export function foundCareer<T extends GameState>(state:T,difficulty:DifficultyId=DEFAULT_DIFFICULTY):T {
  if(state.tick!==0||state.company.ledger.length>0)throw new Error('A career starts with a new company');
  const cash=difficultyLevels[difficulty].startingCash[vehicleRegion(state.campaignId)]??null;
  if(cash!==null){state.company.cash=cash;state.company.openingCash=cash;}
  state.career=emptyCareer(difficulty);state.orders=emptyOrders((state.world.seed^0x9e3779b9)>>>0);
  return state;
}

/** The one figure the player reads: entries in the service record, a commission weighing one to three. */
export const experience=(career:Pick<CareerState,'record'>):number=>career.record.reduce((sum,entry)=>sum+entry.weight,0);
export const hasCommendation=(career:Pick<CareerState,'record'>,id:CommendationId):boolean=>career.record.some(entry=>entry.kind==='commendation'&&entry.id===id);
function addEntry(state:GameState,kind:'commendation'|'commission',id:string,weight:number):void {
  const career=state.career;if(!career)return;
  career.record.push({kind,id,day:dayOf(state),weight});if(career.record.length>RECORD_KEPT)career.record.splice(0,career.record.length-RECORD_KEPT);
}
const commend=(state:GameState,id:CommendationId):void=>{if(state.career&&!hasCommendation(state.career,id))addEntry(state,'commendation',id,1);};
/** A kept commission enters the service record with the weight of its class. */
export const recordCommission=(state:GameState,templateId:string,riskClass:RiskClass):void=>addEntry(state,'commission',templateId,commissionWeight[riskClass]);

export const earningTrain=(state:Pick<GameState,'operations'>):boolean=>Object.values(state.operations.trainServices).some(service=>service.revenue>0);
const profitBetween=(from:CareerMark,to:CareerMark):Money=>to.revenue-to.operatingCost-(from.revenue-from.operatingCost);
/** Average operating profit per 30 days over the last `periods` full periods, or null while fewer have passed. */
export function periodProfit(career:Pick<CareerState,'marks'>,periods:number):Money|null {
  const {marks}=career;if(marks.length<periods+1)return null;
  return Math.round(profitBetween(marks[marks.length-1-periods]!,marks.at(-1)!)/periods);
}
/** The profit gate of a rank in money, for this region. */
export const profitGate=(state:Pick<GameState,'campaignId'>,rank:Exclude<Rank,0>):Money=>Math.round(rankGates[rank].profit*firstLineProfit30(state.campaignId));
/** The figure the board holds the year against: the gate of the next rank, at least one first line's profit. */
export function boardGate(state:Pick<GameState,'campaignId'|'career'>):Money {
  const rank=state.career?.rank??0,multiple=rank>=TOP_RANK?TOP_RANK_PROFIT:Math.max(1,rankGates[(rank+1) as Exclude<Rank,0>].profit);
  return Math.round(multiple*firstLineProfit30(state.campaignId));
}

export interface GateStatus {rank:Exclude<Rank,0>;
  conditions:{id:'earning'|'towns'|'period'|'profit'|'experience'|'grade';met:boolean;value:number;target:number}[];
  /** Every condition holds; a rank conferred by the board still waits for its next meeting. */
  met:boolean;sitting:boolean}
/** What stands between the manager and the next rank, with progress. Null at the top rank of this slice. */
export function nextGate(state:Readonly<GameState>):GateStatus|null {
  const career=state.career;if(!career||career.rank>=TOP_RANK)return null;
  const rank=(career.rank+1) as Exclude<Rank,0>,gate=rankGates[rank],conditions:GateStatus['conditions']=[],points=experience(career);
  if(rank===1) {
    const towns=connectedCoveredTowns(state),last=periodProfit(career,1);
    conditions.push({id:'earning',met:earningTrain(state),value:earningTrain(state)?1:0,target:1},{id:'towns',met:towns>=2,value:Math.min(2,towns),target:2},{id:'period',met:last!==null&&last>0,value:last!==null&&last>0?1:0,target:1});
  } else {const target=profitGate(state,rank),profit=periodProfit(career,3);conditions.push({id:'profit',met:profit!==null&&profit>=target,value:profit??periodProfit(career,Math.max(1,career.marks.length-1))??0,target});}
  conditions.push({id:'experience',met:points>=gate.experience,value:Math.min(points,gate.experience),target:gate.experience});
  if(gate.sitting){const good=career.sittings.some(sitting=>sitting.grade==='A'||sitting.grade==='B');conditions.push({id:'grade',met:good,value:good?1:0,target:1});}
  return {rank,conditions,met:conditions.every(condition=>condition.met),sitting:gate.sitting};
}

/** The board's grade from the three things it reads: profit against the gate, commissions kept, and waiting for track. */
export function boardGrade(year:{profit30:Money;gate:Money;kept:number;failed:number;waitingPercent:number}):{grade:BoardGrade;weakest:BoardTarget['kind'];points:{profit:number;commissions:number;waiting:number}} {
  const ratio=year.gate>0?year.profit30/year.gate:1,due=year.kept+year.failed,share=due?year.kept/due:null;
  const points={profit:ratio>=1?3:ratio>=.75?2:ratio>=.5?1:0,commissions:share===null?2:share>=.75?3:share>=.5?2:share>0?1:0,waiting:year.waitingPercent<=10?3:year.waitingPercent<=20?2:year.waitingPercent<=35?1:0};
  const sum=points.profit+points.commissions+points.waiting,graded:BoardGrade=sum>=8?'A':sum>=6?'B':sum>=4?'C':'D';
  // A year that lost money is never better than a C, whatever else went well; nor is a year in which more commissions were broken than kept.
  const grade:BoardGrade=(year.profit30<=0||share!==null&&share<.5)&&(graded==='A'||graded==='B')?'C':graded;
  const order:BoardTarget['kind'][]=['profit','commissions','waiting'],weakest=order.reduce((worst,kind)=>points[kind]<points[worst]?kind:worst);
  return {grade,weakest,points};
}
function sit(state:GameState):void {
  const career=state.career!,day=dayOf(state),marks=career.marks,first=marks[Math.max(0,marks.length-1-BOARD_YEAR_DAYS/PERIOD_DAYS)]!,last=marks.at(-1)!;
  const periods=Math.max(1,(last.day-first.day)/PERIOD_DAYS),profit30=Math.round(profitBetween(first,last)/periods),gate=boardGate(state);
  const closed=(state.orders?.history??[]).filter(item=>item.closedDay!==null&&item.closedDay>day-BOARD_YEAR_DAYS),kept=closed.filter(item=>item.status==='kept').length,failed=closed.length-kept;
  const trainTicks=last.trainTicks-first.trainTicks,waitingPercent=trainTicks>0?Math.min(100,Math.round((last.heldTicks-first.heldTicks)*100/trainTicks)):0;
  const {grade,weakest}=boardGrade({profit30,gate,kept,failed,waitingPercent});
  const target:BoardTarget=weakest==='profit'?{kind:'profit',value:gate}:weakest==='commissions'?{kind:'commissions',value:Math.max(1,failed)}:{kind:'waiting',value:waitingPercent>20?20:10};
  const sitting:BoardSitting={day,grade,profit30,gate,kept,failed,waitingPercent,target};
  career.sittings.push(sitting);if(career.sittings.length>SITTINGS_KEPT)career.sittings.shift();
  if(profitBetween(first,last)-(last.interest-first.interest)>0)commend(state,'first-year-black');
}
/** The board's last graded year, and the one target it set for the next. */
export const lastSitting=(career:Pick<CareerState,'sittings'>):BoardSitting|null=>career.sittings.at(-1)??null;
/** Days until the board meets next; only a meeting at a full year grades. */
export const daysToMeeting=(state:Pick<GameState,'tick'>):number=>BOARD_MEETING_DAYS-dayOf(state)%BOARD_MEETING_DAYS;

function promote(state:GameState,meeting:boolean):void {
  const career=state.career!;
  for(let gate=nextGate(state);gate&&gate.met&&(!gate.sitting||meeting);gate=nextGate(state)){career.rank=gate.rank;career.promotions.push(dayOf(state));career.certificate=gate.rank;}
}

/** Waiting in passing loops is counted tick by tick: a train that stood in a loop and goes on has let another pass. */
export function trackCareer(state:GameState):void {
  const career=state.career;if(!career||(career.loopWaiting.length===0&&state.operations.network.loops.length===0))return;
  const waiting:Id<'train'>[]=[];
  for(const train of state.trains){const hold=state.operations.trainServices[train.id]?.hold;if(hold&&hold.loopKey!==null&&train.speedMps===0)waiting.push(train.id);}
  let changed=waiting.length!==career.loopWaiting.length;
  for(const trainId of career.loopWaiting)if(!waiting.includes(trainId)){career.loopPasses++;changed=true;}
  if(changed)career.loopWaiting=waiting;
}

const heldYesterday=(state:GameState,day:number):number=>Object.values(state.operations.lineStats).reduce((sum,stats)=>{const index=1-(day-stats.day);return sum+(index>=0&&index<LINE_STATS_DAYS?stats.heldTicks[index]??0:0);},0);
const held30=(state:GameState,routeId:Id<'route'>,day:number):number=>{const stats=state.operations.lineStats[routeId];if(!stats)return 0;const shift=Math.max(0,day-stats.day);return stats.heldTicks.slice(0,Math.max(0,LINE_STATS_DAYS-shift)).reduce((sum,value)=>sum+value,0);};

function commendations(state:GameState,atMark:boolean):void {
  const career=state.career!,day=dayOf(state),rules=commendationRules,unit=firstLineProfit30(state.campaignId);
  if(career.goodsUnits>=rules.goodsUnits)commend(state,'first-goods-train');
  if(career.loopPasses>=rules.loopPasses)commend(state,'crossing-place');
  if(Object.values(career.busyDays).some(days=>days>=rules.busy.days))commend(state,'busy-single-line');
  if(state.company.bank.loansRepaid>0&&state.company.bank.lastMissedMonth===null)commend(state,'loan-repaid');
  if(!hasCommendation(career,'region-opened')&&state.towns.length>=2&&connectedCoveredTowns(state)>=state.towns.length)commend(state,'region-opened');
  if(!hasCommendation(career,'town-market')) {
    const campaign=campaignOf(state),served=connectedTowns(state);
    if(state.towns.some(town=>served.has(town.id)&&(state.operations.townDevelopment[town.id]?.phase??1)>townPhaseFor(campaign?.towns.find(item=>item.id===town.id)?.population??town.population)))commend(state,'town-market');
  }
  const yearMarks=BOARD_YEAR_DAYS/PERIOD_DAYS,marks=career.marks;
  if(atMark&&marks.length>yearMarks) {
    const yearly=profitBetween(marks[marks.length-1-yearMarks]!,marks.at(-1)!);
    rules.yield.forEach((multiple,index)=>{if(yearly>=multiple*yearMarks*unit)commend(state,index===0?'yield-1':'yield-2');});
    for(const line of career.lines) {
      if(line.judged||day<line.day+rules.estimate.days)continue;line.judged=true;
      const inTraffic=state.routes.some(route=>line.stationIds.every(stationId=>route.stops.includes(stationId))&&state.trains.some(train=>train.routeId===route.id));
      if(line.lengthM>=rules.estimate.lengthM&&line.estimate>0&&line.cost<=line.estimate*rules.estimate.share&&yearly>0&&inTraffic)commend(state,'below-estimate');
    }
  }
}

/** Once per economic day, after the accounts of the day are closed. */
export function advanceCareer(state:GameState):void {
  const career=state.career;if(!career)return;
  const day=dayOf(state),routed=state.trains.filter(train=>train.routeId!==null);
  career.heldTicks+=heldYesterday(state,day);career.trainTicks+=routed.length*ECONOMY_INTERVAL_TICKS;
  const busy:CareerState['busyDays']={},rules=commendationRules.busy;
  for(const route of state.routes){const trains=routed.filter(train=>train.routeId===route.id).length;if(trains>=rules.trains&&held30(state,route.id,day)<=rules.heldTicksPerTrain30d*trains)busy[route.id]=(career.busyDays[route.id]??0)+1;}
  career.busyDays=busy;
  const atMark=day>0&&day%PERIOD_DAYS===0;
  if(atMark) {
    const accounts=state.operations.monthlyAccounts,interest=state.company.ledger.reduce((sum,entry)=>entry.category==='interest'?sum-entry.amount:sum,0);
    career.marks.push({day,revenue:accounts.reduce((sum,account)=>sum+account.revenue,0),operatingCost:accounts.reduce((sum,account)=>sum+account.operatingCost,0),interest,heldTicks:career.heldTicks,trainTicks:career.trainTicks});
    if(career.marks.length>MARKS_KEPT)career.marks.shift();
  }
  // The board confers a rank on the strength of a year it has already graded, so it promotes before it grades.
  promote(state,day>0&&day%BOARD_MEETING_DAYS===0);
  if(day>0&&day%BOARD_YEAR_DAYS===0)sit(state);
  commendations(state,atMark);
  promote(state,false);
}

/** A train without coaches delivered freight: counted for the first goods train. */
export function noteGoodsDelivery(state:GameState,quantity:number):void {if(state.career)state.career.goodsUnits+=quantity;}

const lengthOf=(curves:readonly CubicCurve[]):number=>curves.reduce((sum,curve)=>sum+compileCurve(curve).lengthM,0);
/** The track a building order lays between the platform ends of two different stations, or null for any other order. */
export function stationLine(state:Pick<GameState,'stations'|'railway'>,command:GameCommand):{stationIds:[Id<'station'>,Id<'station'>];lengthM:number;quotedCost:Money;trackClassId:string}|null {
  const build=command.type==='acceptLoan'?command.plan.build:command.type==='buildAlignment'||command.type==='buildTrack'?command:null;if(!build)return null;
  const curves=build.type==='buildAlignment'?build.curves:[build.curve],ends=[curves[0]!.p0,curves.at(-1)!.p3];
  const stationAt=(point:{x:number;z:number})=>state.stations.find(station=>station.layout.kind==='single-platform'&&station.layout.ports.some(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId);return node!==undefined&&Math.hypot(node.position.x-point.x,node.position.z-point.z)<1;}));
  const from=stationAt(ends[0]!),to=stationAt(ends[1]!);if(!from||!to||from.id===to.id)return null;
  return {stationIds:[from.id,to.id],lengthM:lengthOf(curves),quotedCost:build.quotedCost,trackClassId:build.trackClassId??'local'};
}
/** A line that can still earn "below the estimate": long enough, in a career that does not hold the commendation yet. */
export const wantsEstimate=(state:Pick<GameState,'career'>,line:{lengthM:number}):boolean=>state.career!==null&&!hasCommendation(state.career,'below-estimate')&&line.lengthM>=commendationRules.estimate.lengthM;
/**
 * After a building order: a line laid in one order between two stations is written down. `estimate` is what the planner
 * quoted for its own suggestion between the same two stations before the order (see application/career.ts), or 0 when
 * no such quote was taken; a line without one cannot earn the commendation.
 */
export function noteCareerCommand(state:GameState,command:GameCommand,estimate:Money|null):void {
  const career=state.career,line=career?stationLine(state,command):null;if(!career||!line)return;
  career.lines.push({day:dayOf(state),stationIds:line.stationIds,cost:line.quotedCost,estimate:estimate??0,lengthM:line.lengthM,judged:false});
  if(career.lines.length>LINES_KEPT)career.lines.shift();
}
