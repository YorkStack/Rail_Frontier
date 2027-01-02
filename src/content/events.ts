import type {EventCategory,EventKind,EventTypeId,SeverityClass} from '../domain/events.js';
import type {HazardKind} from '../simulation/hazard.js';
import type {WeatherDay} from '../simulation/weather.js';

/** The eight events of wave 1 as data the director and the harness share (`docs/studio/events/SELECTION.md` 2). */
export interface EventDefinition {
  id:EventTypeId;category:EventCategory;kind:EventKind;class:SeverityClass;
  /** Base rate b of the type: tuned with `tools/event-careers.ts` until no type exceeds its share of struck events. */
  base:number;
  hazard:HazardKind|null;
  /** W: 0 while the weather does not enable the type, else 1 to 3. */
  weather:(weather:WeatherDay)=>number;
  /** The type's own lead in days where that is longer than the lead of its class. */
  leadDays:number;
  /** How likely the warning says it is, from the weather of the onset day. Machine types read the condition instead. */
  band:(weather:WeatherDay)=>'likely'|'possible';
  /** The class's range of loss as shares of P30 on normal difficulty. An event whose real cost at a site falls outside it is not admitted there. */
  impact:readonly [number,number];
  /** The default response shuts track. */
  closure:boolean;
  /** The event needs this many trains, so that every response on its card exists. */
  minTrains:number;
  warningActions:readonly string[];responses:readonly string[];defaultResponse:string;
}
type Band='likely'|'possible';
const gale=(weather:WeatherDay)=>weather.spell?.kind==='gale'?(weather.spell.severe?3:1):0;
export const eventDefinitions:Readonly<Record<EventTypeId,EventDefinition>>=Object.freeze({
  // N1. A gale throws a tree across the rails in a forest section.
  tree:{id:'tree',category:'nature',kind:'negative',class:1,base:.06,hazard:'forest',weather:gale,leadDays:1,band:(weather):Band=>weather.spell?.severe?'likely':'possible',impact:[.03,.1],closure:true,minTrains:1,warningActions:['keep','caution'],responses:[],defaultResponse:''},
  // N7. Wind packs an open cutting with snow.
  snowdrift:{id:'snowdrift',category:'nature',kind:'negative',class:1,base:8,hazard:'drift',weather:weather=>weather.snowpack>=2&&weather.spell?.kind==='gale'?(weather.spell.severe||weather.snowpack===4?2.5:1):0,leadDays:2,band:(weather):Band=>weather.spell?.severe||weather.snowpack===4?'likely':'possible',impact:[.05,.1],closure:true,minTrains:1,warningActions:['run','hold','plough'],responses:[],defaultResponse:''},
  // N8. The river rises over a low riverside stretch; nothing is destroyed. A serious event always stops the game with a
  // card, so it is warned only when it is likely: at the river's highest mark, not at every wet week.
  flood:{id:'flood',category:'nature',kind:'negative',class:2,base:1,hazard:'flood',weather:weather=>weather.wetness>=4?1:0,leadDays:5,band:(weather):Band=>weather.wetness>=4?'likely':'possible',impact:[.12,.35],closure:true,minTrains:1,warningActions:[],responses:['transfer','ballast','suspend','raise'],defaultResponse:'transfer'},
  // N5 stage one. A hard-working steam engine, or lightning, sets a dry bank alight.
  grassfire:{id:'grassfire',category:'nature',kind:'negative',class:1,base:6,hazard:'fire',weather:weather=>weather.dryness>=4?2:weather.dryness===3?1:0,leadDays:2,band:(weather):Band=>weather.dryness>=4?'likely':'possible',impact:[.04,.1],closure:true,minTrains:1,warningActions:['carry-on','ease'],responses:['gang','burn-out'],defaultResponse:'gang'},
  // M2. A worn locomotive fails between two stations.
  failed:{id:'failed',category:'machine',kind:'negative',class:2,base:.12,hazard:null,weather:()=>1,leadDays:3,band:():Band=>'likely',impact:[.1,.3],closure:true,minTrains:3,warningActions:['keep','repair','overhaul'],responses:['relief','fetch','hire','wait'],defaultResponse:'hire'},
  // M4. A rail breaks on badly worn track; frost doubles the chance.
  brokenrail:{id:'brokenrail',category:'machine',kind:'negative',class:1,base:1.5,hazard:null,weather:weather=>weather.spell?.kind==='frost'||weather.snowpack>=3?2:1,leadDays:1,band:():Band=>'likely',impact:[.04,.1],closure:false,minTrains:1,warningActions:[],responses:['plate','re-rail'],defaultResponse:'plate'},
  // M14. A duty: every steam boiler is certified for eight years. Scheduled, never rolled.
  boiler:{id:'boiler',category:'machine',kind:'duty',class:0,base:0,hazard:null,weather:()=>1,leadDays:90,band:():Band=>'likely',impact:[.03,.03],closure:false,minTrains:1,warningActions:[],responses:['overhaul','extend','lay-up'],defaultResponse:'extend'},
  // H6. An opportunity: a town holds the district's exhibition and everyone wants to go there.
  exhibition:{id:'exhibition',category:'people',kind:'good',class:0,base:1,hazard:null,weather:()=>1,leadDays:300,band:():Band=>'likely',impact:[0,0],closure:false,minTrains:1,warningActions:[],responses:[],defaultResponse:''}
});
export const NEGATIVE_TYPES=Object.freeze(['tree','snowdrift','flood','grassfire','failed','brokenrail'] as const);
/** Condition factor C of `DIRECTOR.md` 2.2: 1 when new, 1.75 at one half, 2.9 at one fifth. */
export const conditionFactor=(condition:number):number=>1+3*(1-condition)*(1-condition);
/** Standing risk at which a site's badge reads "raised" and "high". */
export const BADGE=Object.freeze({raised:.5,high:1.5});
/** Standing nature risk an ordinary kilometre of line carries, and the weight of a kilometre of track beside a train, for the
 * company's risk index R. Measured on the beginner's networks; see CAREER_RESULTS.md. */
export const RISK_REFERENCE=Object.freeze({naturePerKm:.9,trackPerKm:.15});
/**
 * Figures the cards of the eight events share. A fee is a share of an asset price: the ground cost of the stretch, or the
 * price of the engine. It does not grow with the company's profit, so clearing a tree costs a large company what it costs
 * a small one. What an event costs a company is then a result: the fee plus the revenue its own traffic loses at that place.
 */
export const EVENT_RULES=Object.freeze({
  /** The floor of P30 for sizing: about the first train's forecast, so a young company is not judged against nothing. */
  p30Floor:3_300_000,
  caution:{speedMps:11.1},
  /** Days before the onset on which a speed order from a warning takes effect. */
  orderDays:2,
  /** A day of a repair gang, as a share of what an engine shed costs to build. A contractor's gang costs one and a half times that. */
  gangDayShare:.035,
  tree:{hitChance:.2,hitOutDays:3,hitConditionLoss:.1,stripShare:.03,
    /** Clearing takes a gang one day, the train's own crew a quarter of that; repair of an engine that met the tree, as a share of its price. */
    clearGangDays:1,crewGangDays:.25,hitRepairShare:.02},
  snowdrift:{stuckChance:.4,digDays:2,crawlMps:5.6,crawlDays:2,fenceShare:.02,
    /** Digging out in gang days, and a day of the plough as a share of an engine's price. */
    digGangDays:1.5,ploughShare:.006,
    /** A stuck train's passengers are put up for the night: this share of a day's fares on the line. */
    stuckFares:.5},
  flood:{minDays:3,maxDays:8,fareShare:2/3,walkMps:2.8,afterMps:8.3,slowDays:8,
    /** Carts and boats round the gap per day, repacking by the section's own men, and a ballast train at once, as shares of the stretch's ground cost. */
    feeShare:.006,ownMenShare:.015,ballastShare:.028,raiseShare:.25},
  grassfire:{scorchedMps:11.1,scorchedDays:3,
    /** The gang with the water wagon in gang days; the farmer's claim when it is put out and when it burns out, as shares of the stretch's ground cost. */
    gangDays:1,claimShare:.004,burntClaimShare:.03,firebreakShare:.02,arresterShare:.02},
  failed:{hireDays:3,waitDays:8,mendDays:3,
    /** Days of its own trips the fetching train loses per day of fetching. */
    fetchTrips:2,
    /** Shares of the engine's price: mending after the failure, a running repair beforehand, a hired engine, outside help. */
    repairShare:.04,runningRepairShare:.015,hireShare:.05,waitShare:.01,repairCondition:.5,refundAfterDays:2},
  brokenrail:{plateShare:.1,
    /** Re-railing one edge: its share of the renewal price. */
    rerailShare:.05,spotMps:5.6,
    /** Days the plated spot stays slow: 60 as designed, fewer where 60 would cost more than a minor event may. */
    spotDays:60,spotDaysMilder:25,spotDaysMildest:8,engineLoss:.1},
  exhibition:{days:35,factor:3,leadShortDays:50,cooldownDays:5_400,leftBehindShare:.3,after:{factor:.05,days:360}}
});
