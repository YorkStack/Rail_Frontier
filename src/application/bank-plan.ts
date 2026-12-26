import {stationDefinition} from '../content/stations.js';
import type {GameState,Id,Money,Station} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';
import {stationHasExternalConnection} from '../rail/station-layout.js';
import {calendarOf} from '../simulation/calendar.js';
import {consistFigures,forecastShuttle,paybackMonths,recommendedConsist,shortestPlatformM,type Consist,type ShuttleForecast} from '../simulation/forecast.js';
import {validateCommand,type CommandContext} from './commands.js';
import {constructionCommandHandlers} from './construction.js';
import type {GameCommand} from './ports.js';
import {purchaseTrainHandler} from './trains.js';

export type PlanBuild=Extract<GameCommand,{type:'buildTrack'|'buildAlignment'}>;
export interface PlanTrain {locomotiveId:string;vehicleIds:string[];stationId:Id<'station'>;stops:[Id<'station'>,Id<'station'>]}
/** What the player wants to pay for: a certified line, or a train for an existing line. */
export interface PurchasePlan {build:PlanBuild|null;train:PlanTrain|null}

export interface PlanFigures {
  /** Price of the track in the plan, as the build command will charge it. */
  buildCost:Money;
  /** Price of the train: the one in the plan, or the recommended one a new line still needs. */
  trainCost:Money;
  /** Still to be paid: track plus train. */
  cost:Money;
  /** Stations of this line that are built and paid already. They count as the player's own share. */
  paidShare:Money;
  /** Whole price of the project: `cost` plus `paidShare`. */
  projectCost:Money;
  /** The two stops the forecast is for; empty when the plan joins no two stations. */
  stationIds:Id<'station'>[];
  consist:Consist|null;
  forecast:ShuttleForecast|null;
  /** Daily upkeep the plan adds. */
  upkeepPerDay:Money;
  /** Cautious result of the plan per calendar month; negative when it only costs upkeep. */
  monthlyProfit:Money;
  /** Monthly running cost and upkeep of the plan. */
  monthlyCost:Money;
  /** Months until the project has earned back its whole price, or null. */
  paybackMonths:number|null;
}

/** More than any purchase costs, so the trial copy never fails for lack of money. */
const TRIAL_FUNDS=1e14;
const trackUpkeep=(state:Pick<GameState,'operations'>)=>Object.values(state.operations.infrastructure).reduce((sum,item)=>sum+item.maintenancePerDay,0);

/**
 * Prices and forecasts a plan with the game's own build and purchase rules, on a trial copy of the state.
 * The same function serves the planner's forecast line, the bank's offer and the command that pays a loan
 * out, so all three always see the same numbers. Throws with the handler's reason when the plan cannot be built.
 */
export function planFigures(state:Readonly<GameState>,plan:PurchasePlan,context:Readonly<CommandContext>):PlanFigures {
  if(!plan.build&&!plan.train)throw new Error('A plan needs track or a train');
  const trial=structuredClone(state) as GameState;trial.company.cash+=TRIAL_FUNDS;trial.company.openingCash+=TRIAL_FUNDS;
  const spend=(run:()=>void):Money=>{const before=trial.company.cash;run();return before-trial.company.cash;};
  const upkeepBefore=trackUpkeep(trial),networkBefore=plan.build?new RailNetwork(state.railway):null;
  const buildCost=plan.build?spend(()=>{const build=plan.build!;validateCommand(trial,build);if(build.type==='buildAlignment')constructionCommandHandlers.buildAlignment!(trial,build,context);else constructionCommandHandlers.buildTrack!(trial,build,context);}):0;
  let upkeepPerDay=trackUpkeep(trial)-upkeepBefore;
  const network=new RailNetwork(trial.railway),station=(id:Id<'station'>)=>trial.stations.find(item=>item.id===id);
  const fresh=(item:Station)=>{const before=state.stations.find(other=>other.id===item.id);return before!==undefined&&!stationHasExternalConnection(state,before);};
  const stationUpkeep=(stops:readonly Station[])=>stops.filter(fresh).reduce((sum,item)=>sum+(stationDefinition(item.classId)?.maintenancePerDay??0),0);
  let consist:Consist|null=null,trainCost=0,stops:Station[]=[],forecast:ShuttleForecast|null=null;
  if(plan.train) {
    const train=plan.train,[from,to]=train.stops.map(station);if(!from||!to)throw new Error('Unknown route stop');
    consist={locomotiveId:train.locomotiveId,vehicleIds:[...train.vehicleIds]};
    // The trial train is removed again: it must not count as a service that already runs between the stops.
    trainCost=spend(()=>{const command={type:'purchaseTrain' as const,locomotiveId:train.locomotiveId,vehicleIds:train.vehicleIds,stationId:train.stationId};validateCommand(trial,command);purchaseTrainHandler(trial,command,context);trial.trains.pop();});
    stops=[from,to];upkeepPerDay+=consistFigures(consist).maintenancePerDay+stationUpkeep(stops);
    forecast=forecastShuttle(trial,network,{from:from.id,to:to.id,consist,upkeepPerDay});
  } else {
    // A new line: every pair of stations it joins for the first time is a candidate; the best one counts.
    const base=upkeepPerDay;
    for(let i=0;i<trial.stations.length;i++)for(let j=i+1;j<trial.stations.length;j++) {
      const a=trial.stations[i]!,b=trial.stations[j]!;
      if(networkBefore!.findPath(a.nodeId,b.nodeId)||!network.findPath(a.nodeId,b.nodeId))continue;
      const candidate=recommendedConsist(trial,shortestPlatformM([a,b]));if(!candidate)continue;
      const upkeep=base+consistFigures(candidate).maintenancePerDay+stationUpkeep([a,b]),result=forecastShuttle(trial,network,{from:a.id,to:b.id,consist:candidate,upkeepPerDay:upkeep});
      if(result&&(!forecast||result.profit>forecast.profit)){forecast=result;consist=candidate;stops=[a,b];upkeepPerDay=upkeep;}
    }
    if(consist)trainCost=consistFigures(consist).purchaseCost;
  }
  const cost=buildCost+trainCost,paidShare=stops.filter(fresh).reduce((sum,item)=>sum+item.constructionCost,0),projectCost=cost+paidShare;
  const monthlyCost=forecast?.cost??calendarOf(state).daysPerMonth*upkeepPerDay,monthlyProfit=forecast?.profit??-monthlyCost;
  return {buildCost,trainCost,cost,paidShare,projectCost,stationIds:stops.map(item=>item.id),consist,forecast,upkeepPerDay,monthlyProfit,monthlyCost,paybackMonths:paybackMonths(projectCost,monthlyProfit)};
}
