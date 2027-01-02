import {CLASS_LIMITS,DIFFICULTY} from '../content/director.js';
import {EVENT_RULES,eventDefinitions} from '../content/events.js';
import {WORKS} from '../content/wear.js';
import type {Difficulty,EventTypeId} from '../domain/events.js';
import type {Money} from '../domain/model.js';

/**
 * What each event costs and what can be done about it, as plain figures. The game applies a chosen course to its state, the
 * cards show the same figures, and the harness sums them over thousands of careers: one source, so a card cannot promise
 * what the ledger does not book. A fee is a share of an asset price and does not grow with the company's profit. What an
 * event costs is the fee plus the revenue the company's own traffic loses at that place; the director reads that sum and
 * admits the event only where it lies inside the class.
 */
export interface EventContext {
  type:EventTypeId;difficulty:Difficulty;class:1|2|3|4;
  /** Operating profit per 30 days (the measure of the classes), liquid means, and the company's revenue per day. */
  p30:Money;liquid:Money;dayRevenue:Money;
  magnitudeU:number;
  /** Share of the company's traffic that crosses the site. Above `SOLE_LINE_SHARE` the site counts as the only line. */
  share:number;
  /** What the ground of the site's stretch cost to build, and the price of the engine concerned (the failed one, or the line's). */
  siteCost:Money;enginePrice:Money;
  /** Days until the gang is there, whether it is the works' own, and the contractor's factor on the price. */
  gang:{days:number;byWorks:boolean;costFactor:number};
  /** Days until a relief engine clears the section; null without one in reach. */
  reliefDays:number|null;
  trains:number;sparse:boolean;
  /** The chance the warning named, and days until the nearest train of the company's own could fetch a failed one. */
  strikeChance:number;fetchDays:number;
  /** Share of the traffic over the site that is passengers and mail; only they can be taken round a gap. */
  passengerShare:number;
  /** Share of a day's revenue over the line that a speed order costs while it is in force: it follows how much of the
   * line the order covers (all its forest for a gale, the one bank for a fire). */
  orderLoss:number;
  /** How far the event was made milder so that its worst outcome fits its class at this company: 0 as designed, 1 with a
   * lighter stated risk, 2 without that risk and without a full closure. Set by `fitted`. */
  mild?:0|1|2|undefined;
  /** What the lines over the site really took per day in the last 60 days, where that is known. It replaces the share
   * of the company's revenue in every loss the plans count. */
  siteRevenue?:number|undefined;
  /** How many places the weather reaches in this event: each needs its gang, and `siteCost` is their sum. 1 when absent. */
  places?:number|undefined;
  /** The site's length as a share of its line's. A speed order over it lengthens every run by that share times how much
   * slower the order is, and that is what it costs. Without it the flat shares of `slowLoss` are used. */
  lineShare?:number|undefined;
}
export interface Course {
  id:string;stage:'warning'|'onset';available:boolean;
  /** Booked as an incident cost when the course takes effect; `capital` is a lasting improvement, booked as renewal. */
  cost:Money;capital:Money;
  /** A warning action may put a speed order on the line for the two days before the onset, and may lower the chance that it strikes. */
  preSlowMps:number|null;strikeFactor:number;
  closedDays:number;provisional:{days:number;fareShare:number;feePerDay:Money;speedMps:number}|null;slowDays:number;slowMps:number;
  /** The worse outcome the button names: its stated chance, and what it adds. Drawn once, at commitment. */
  risk:{chance:number;closedDays:number;slowDays:number;cost:Money;trainOutDays:number;conditionLoss:number}|null;
  trainOutDays:number;flags:string[];
  /** Expected loss over the next 90 days: costs and lost revenue, the stated risk at its chance. */
  estimate:Money;
  /** The same once the event has struck: what a warning course costs on the occasions that matter. */
  estimateStruck:Money;
}
export const SOLE_LINE_SHARE=.6;
/** Share of a day's revenue over the site that a speed order costs. */
export const slowLoss=(speedMps:number):number=>speedMps<=3?.5:speedMps<=6?.15:speedMps<=9?.1:.06;
/** One slow edge costs a run far less than a speed order over a whole section. */
export const SPOT_LOSS=.025;
type Traffic=Pick<EventContext,'share'|'dayRevenue'|'siteRevenue'|'lineShare'>;
/** Line speed of a local railway, against which a speed order is measured. */
const LINE_MPS=22.2;
/** Share of a day's takings a speed order over the site costs: a run that takes x longer carries x/(1+x) less. */
export const slowShare=(context:Pick<EventContext,'lineShare'>,speedMps:number,spot=false):number=>{if(context.lineShare===undefined||!(speedMps>0))return spot?SPOT_LOSS:slowLoss(speedMps);const longer=context.lineShare*Math.max(0,LINE_MPS/speedMps-1);return longer/(1+longer);};
/** Revenue a day of closure at the site loses. */
export const siteDay=(context:Traffic):number=>context.siteRevenue??context.share*context.dayRevenue;
const blank=(id:string,stage:Course['stage']):Course=>({id,stage,available:true,cost:0,capital:0,preSlowMps:null,strikeFactor:1,closedDays:0,provisional:null,slowDays:0,slowMps:0,risk:null,trainOutDays:0,flags:[],estimate:0,estimateStruck:0});
/** Revenue a course loses once the event has struck, its stated risk left out; the fee for taking passengers round a gap is in it. */
export function lostRevenue(course:Course,context:Traffic&{passengerShare?:number}):number {
  const day=siteDay(context),slow=slowShare(context,course.slowMps,course.flags.includes('spot'));
  return (course.closedDays+(course.provisional?course.provisional.days*(1-course.provisional.fareShare*(context.passengerShare??1)):0)+course.slowDays*slow)*day+(course.provisional?course.provisional.days*course.provisional.feePerDay:0);
}
/** What the stated risk of a course adds when it comes true. */
export const riskLoss=(course:Course,context:Traffic&Pick<EventContext,'trains'>):number=>course.risk?course.risk.cost+(course.risk.closedDays+course.risk.slowDays*slowShare(context,course.slowMps||EVENT_RULES.snowdrift.crawlMps))*siteDay(context)+course.risk.trainOutDays*context.dayRevenue/Math.max(1,context.trains):0;
/** What a warning action costs before the onset, whether the event strikes or not: two days of a speed order, or a day with the trains held. */
export const preLoss=(course:Course,context:Traffic&Pick<EventContext,'orderLoss'>):number=>((course.preSlowMps===null?0:EVENT_RULES.orderDays*context.orderLoss)+(course.flags.includes('held')?1:0))*siteDay(context);

/** Every course of an event in this context. The default of each stage is the definition's; see `defaultCourse`. */
export function courses(context:EventContext):Course[] {
  const {type,share,siteCost,enginePrice,gang,magnitudeU}=context,rules=EVENT_RULES,day=siteDay(context),places=Math.max(1,context.places??1),trainDay=context.dayRevenue/Math.max(1,context.trains),sole=share>SOLE_LINE_SHARE,limits=CLASS_LIMITS[context.class];
  const soleDays=DIFFICULTY[context.difficulty==='off'?'normal':context.difficulty].soleLineDays,shut=(days:number)=>Math.max(0,Math.min(days,limits.blockDays,sole?soleDays:Infinity));
  // How bad this one is: the magnitude drawn at commitment scales the damage between 0.6 and 1.4 of the usual.
  const severity=.6+.8*magnitudeU,mild=context.mild??0,gangDay=WORKS.price*rules.gangDayShare*gang.costFactor*places,cash=limits.cash*Math.max(0,context.liquid),price=(value:number)=>Math.round(Math.max(0,value));
  // The whole of what a course books as an event cost, its stated risk included, stays inside the class's share of liquid means.
  const capped=(course:Course):Course=>{const cost=Math.min(course.cost,Math.round(cash));return {...course,cost,risk:course.risk?{...course.risk,cost:Math.min(course.risk.cost,Math.max(0,Math.round(cash)-cost))}:null,provisional:course.provisional?{...course.provisional,feePerDay:Math.min(course.provisional.feePerDay,Math.floor(Math.max(0,Math.round(cash)-cost)/course.provisional.days))}:null};};
  // A warning course is paid for in part before the onset and in part only if the event strikes; an onset course has struck.
  const finish=(list:Course[]):Course[]=>list.map(capped).map(course=>{const after=course.cost+course.capital+lostRevenue(course,context)+(course.risk?course.risk.chance*riskLoss(course,context):0),ahead=course.stage==='warning'?preLoss(course,context)+(course.flags.includes('paid-ahead')?course.cost:0):0,then=after-(course.stage==='warning'&&course.flags.includes('paid-ahead')?course.cost:0);return {...course,estimate:Math.round(course.stage==='warning'?ahead+context.strikeChance*course.strikeFactor*then:after),estimateStruck:Math.round(ahead+then)};});
  switch(type) {
    case 'tree': {
      // Keep the timetable: the first train finds the tree and a gang clears it. Caution: for two days trains creep through
      // every forest section of the line, stop short of the tree, and the crew clears it.
      const keep=blank('keep','warning'),caution=blank('caution','warning'),tree=rules.tree,near=gang.byWorks&&gang.days<=2;
      // A small tree, or a gang from a works close by, and the line is open the same day: trains pass the place at walking
      // pace meanwhile. A big one without a gang at hand shuts it for the day.
      keep.closedDays=near||mild>=2||severity<1?0:shut(1);keep.slowDays=keep.closedDays?0:1;keep.slowMps=keep.closedDays?0:rules.flood.walkMps;
      keep.cost=price(gangDay*tree.clearGangDays*severity);
      keep.risk=mild>=2?null:{chance:tree.hitChance,closedDays:0,slowDays:0,cost:price(enginePrice*tree.hitRepairShare*(mild?.5:1)),trainOutDays:mild?1:tree.hitOutDays,conditionLoss:tree.hitConditionLoss};
      caution.preSlowMps=rules.caution.speedMps;caution.slowDays=1;caution.slowMps=rules.caution.speedMps;caution.cost=price(gangDay*tree.crewGangDays*severity);
      return finish([keep,caution]);
    }
    case 'snowdrift': {
      const run=blank('run','warning'),hold=blank('hold','warning'),plough=blank('plough','warning'),snow=rules.snowdrift,deep=context.class>=2?2:1,dig=gangDay*snow.digGangDays*severity;
      // Run and hope: if the drift is there, the line is dug out; at the stated chance a train sits in it and its passengers are put up for the night.
      run.closedDays=mild>=2?0:shut(deep);run.slowDays=deep+(mild>=2?1:0);run.slowMps=snow.crawlMps;run.cost=price(dig);
      run.risk=mild>=2?null:{chance:snow.stuckChance,closedDays:mild?0:Math.max(0,shut(snow.digDays*deep)-run.closedDays),slowDays:snow.crawlDays,cost:price(day*snow.stuckFares),trainOutDays:1,conditionLoss:0};
      // Hold: the trains stand for the day of the blizzard whether it drifts or not, nobody is stuck, and half the digging is saved.
      hold.flags=['held'];hold.slowDays=deep;hold.slowMps=snow.crawlMps;hold.cost=price(dig*.5);
      // The plough lives at the works: it runs ahead of the first train for a day's hire, and the line never shuts.
      plough.available=gang.byWorks;plough.flags=['paid-ahead'];plough.slowDays=deep;plough.slowMps=snow.crawlMps;plough.cost=price(enginePrice*snow.ploughShare);
      return finish([run,hold,plough]);
    }
    case 'flood': {
      const water=rules.flood,transfer=blank('transfer','onset'),ballast=blank('ballast','onset'),suspend=blank('suspend','onset'),raise=blank('raise','onset');
      // The water stands three to eight days. Passengers can be taken round the gap by cart and boat for a daily fee, and two
      // thirds of their fares are kept; freight waits. When the water has fallen the ballast is repacked: by the section's
      // own men, slowly, or by a ballast train at once.
      const days=mild>=2?water.minDays:Math.round(water.minDays+magnitudeU*(water.maxDays-water.minDays)*(mild?.4:1)),across={days,fareShare:water.fareShare,feePerDay:price(siteCost*water.feeShare*gang.costFactor),speedMps:water.walkMps},ownMen=price(siteCost*water.ownMenShare);
      transfer.provisional=across;transfer.slowDays=water.slowDays;transfer.slowMps=water.afterMps;transfer.cost=ownMen;
      ballast.provisional=across;ballast.slowDays=1;ballast.slowMps=water.afterMps;ballast.cost=price(siteCost*water.ballastShare*gang.costFactor);
      // Suspending costs no fee and carries nobody. On the only line it is not offered.
      suspend.available=!sole;suspend.closedDays=Math.min(days,limits.blockDays);suspend.slowDays=water.slowDays+Math.max(0,days-limits.blockDays);suspend.slowMps=water.afterMps;suspend.cost=ownMen;
      // Raise the stretch while the men are there: dearer, and the water does not come back to it.
      raise.provisional=across;raise.slowDays=water.slowDays;raise.slowMps=water.afterMps;raise.cost=ownMen;raise.capital=price(siteCost*water.raiseShare);raise.flags=['raise'];
      return finish([transfer,ballast,suspend,raise]);
    }
    case 'grassfire': {
      const fire=rules.grassfire,carry=blank('carry-on','warning'),ease=blank('ease','warning'),send=blank('gang','onset'),burn=blank('burn-out','onset'),shutFor=mild>=2?0:shut(1);
      ease.preSlowMps=rules.caution.speedMps;ease.strikeFactor=.5;
      // The gang with the water wagon puts it out and the claim stays small. Left alone it burns out: no gang to pay, a
      // larger claim from the farmer, and scorched sleepers to creep over until a gang has been.
      send.closedDays=shutFor;send.slowDays=1;send.slowMps=fire.scorchedMps;send.cost=price(gangDay*fire.gangDays+siteCost*fire.claimShare*severity);
      burn.flags=['spot'];burn.closedDays=shutFor;burn.slowDays=Math.min(limits.slowDays,fire.scorchedDays+Math.max(0,gang.days-1));burn.slowMps=rules.brokenrail.spotMps;burn.cost=price(siteCost*fire.burntClaimShare*severity);
      return finish([carry,ease,send,burn]);
    }
    case 'failed': {
      const fail=rules.failed,keep=blank('keep','warning'),repair=blank('repair','warning'),overhaul=blank('overhaul','warning'),relief=blank('relief','onset'),fetch=blank('fetch','onset'),hire=blank('hire','onset'),wait=blank('wait','onset');
      repair.flags=['paid-ahead'];repair.cost=price(enginePrice*fail.runningRepairShare);repair.strikeFactor=3/7;
      // An overhaul ordered now is paid at the usual price when the train goes in; an engine in the works cannot fail on the road.
      overhaul.flags=['overhaul'];overhaul.strikeFactor=0;
      const mend=enginePrice*fail.repairShare,common=(course:Course,days:number,cost:number)=>{course.closedDays=shut(days);course.trainOutDays=course.closedDays+fail.mendDays;course.cost=price(mend+cost+(course.closedDays>fail.refundAfterDays?day*.5:0));course.flags=['repair'];};
      // Own relief engine, a train of one's own that loses its trips, a hired engine within three days, or cheap outside help in eight.
      relief.available=context.reliefDays!==null;common(relief,context.reliefDays??fail.hireDays,0);
      fetch.available=context.trains>=eventDefinitions.failed.minTrains;common(fetch,context.fetchDays,context.fetchDays*fail.fetchTrips*trainDay);
      common(hire,mild>=2?1:mild?2:fail.hireDays,enginePrice*fail.hireShare);
      wait.available=!sole;wait.closedDays=Math.min(fail.waitDays,limits.blockDays*2);wait.trainOutDays=wait.closedDays+fail.mendDays;wait.cost=price(mend+enginePrice*fail.waitShare+day*.5);wait.flags=['repair'];
      return finish([keep,repair,overhaul,relief,fetch,hire,wait]);
    }
    case 'brokenrail': {
      const rail=rules.brokenrail,plate=blank('plate','onset'),rerail=blank('re-rail','onset'),renew=price(siteCost*rail.rerailShare*gang.costFactor),found=context.sparse?shut(Math.min(1,gang.days)):0;
      // Plate it: cheap, and a 20 km/h spot stays for 60 days. Re-rail: the edge is as new, at its share of the renewal price.
      plate.flags=['spot'];plate.closedDays=found;plate.slowDays=mild>=2?rail.spotDaysMildest:mild?rail.spotDaysMilder:rail.spotDays;plate.slowMps=rail.spotMps;plate.cost=price(renew*rail.plateShare);
      rerail.closedDays=sole?found:Math.max(found,1);rerail.slowDays=sole?2:0;rerail.slowMps=rail.spotMps;rerail.capital=renew;rerail.flags=['re-rail','spot'];
      return finish([plate,rerail]);
    }
    default:return [];
  }
}
/** The context in which the event's worst outcome with nobody answering fits its class: as designed if that fits, else
 * with a lighter stated risk, else without a full closure. Null where even that is above the class, or where the event as
 * designed is too small to be one. This is how the director shortens an event at a place where it would weigh too much. */
export function fitted(context:EventContext,floor:number,cap:number):{context:EventContext;impact:number}|null {
  for(const mild of [0,1,2] as const){const tried=mild?{...context,mild}:context,impact=eventImpact(tried);if(impact<floor)return null;if(impact<=cap+1e-9)return {context:tried,impact};}
  return null;
}
/** What the event costs with nobody answering its cards and its stated risk come true, as a share of P30: the figure the
 * director reads. It is a result of the place (fee from its price, revenue from its traffic), not a number handed down. */
export function eventImpact(context:EventContext):number {
  const list=courses(context),warning=defaultCourse(list,context.type,'warning'),onset=defaultCourse(list,context.type,'onset'),struck=onset??warning;
  if(!struck)return 0;
  const ahead=warning?preLoss(warning,context)+(warning.flags.includes('paid-ahead')?warning.cost:0):0;
  return (ahead+(struck===warning&&struck.flags.includes('paid-ahead')?0:struck.cost)+lostRevenue(struck,context)+riskLoss(struck,context))/Math.max(1,context.p30);
}
/** The course that applies when the player does not answer: no action on a warning, the definition's default at the onset. */
export function defaultCourse(list:readonly Course[],type:EventTypeId,stage:Course['stage']):Course|null {
  const staged=list.filter(course=>course.stage===stage&&course.available);if(staged.length===0)return null;
  if(stage==='warning')return staged[0]!;
  return staged.find(course=>course.id===eventDefinitions[type].defaultResponse)??staged[0]!;
}
/** The courses that make the decision of an event: those of its onset card, or of its warning where the onset has none. */
export const decisionCourses=(list:readonly Course[]):Course[]=>{const onset=list.filter(course=>course.stage==='onset'&&course.available);return onset.length?onset:list.filter(course=>course.stage==='warning'&&course.available);};
/** Days the site is shut to all service under a course, its stated risk included. */
export const shutDays=(course:Course,riskStrikes:boolean):number=>course.closedDays+(riskStrikes&&course.risk?course.risk.closedDays:0);
