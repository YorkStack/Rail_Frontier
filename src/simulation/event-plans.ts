import {CLASS_LIMITS,DIFFICULTY} from '../content/director.js';
import {EVENT_RULES,eventDefinitions} from '../content/events.js';
import type {Difficulty,EventTypeId} from '../domain/events.js';
import type {Money} from '../domain/model.js';

/**
 * What each event costs and what can be done about it, as plain figures. The game applies a chosen course to its state, the
 * cards show the same figures, and the harness sums them over thousands of careers: one source, so a card cannot promise
 * what the ledger does not book. Costs are sized from the impact the director committed (a share of P30) and from asset
 * prices, never from absolute sums.
 */
export interface EventContext {
  type:EventTypeId;difficulty:Difficulty;class:1|2|3|4;
  /** Operating profit per 30 days and liquid means the event was sized against, and the committed impact as a share of P30. */
  p30:Money;liquid:Money;impact:number;magnitudeU:number;
  /** Share of the company's traffic that crosses the site. Above `SOLE_LINE_SHARE` the site counts as the only line. */
  share:number;
  /** What the site's ground cost to build; for a failed train, the price of its locomotive. */
  siteCost:Money;
  /** Days until the gang is there, whether it is the works' own, and the contractor's factor on materials. */
  gang:{days:number;byWorks:boolean;costFactor:number};
  /** Days until a relief engine clears the section; null without one in reach. */
  reliefDays:number|null;
  trains:number;sparse:boolean;
  /** The chance the warning named, and days until the nearest train of the company's own could fetch a failed one. */
  strikeChance:number;fetchDays:number;
  /** Share of the traffic over the site that is passengers and mail; only they can be taken round a gap. */
  passengerShare:number;
}
export interface Course {
  id:string;stage:'warning'|'onset';available:boolean;
  /** Booked as an incident cost when the course takes effect; `capital` is a lasting improvement, booked as renewal. */
  cost:Money;capital:Money;
  /** A warning action may put a speed order on the site until the onset, and may lower the chance that it strikes. */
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
const blank=(id:string,stage:Course['stage']):Course=>({id,stage,available:true,cost:0,capital:0,preSlowMps:null,strikeFactor:1,closedDays:0,provisional:null,slowDays:0,slowMps:0,risk:null,trainOutDays:0,flags:[],estimate:0,estimateStruck:0});
/** Revenue a course loses once the event has struck, its stated risk left out. */
export function lostRevenue(course:Course,context:Pick<EventContext,'share'|'p30'>&{passengerShare?:number}):number {
  const day=context.share*context.p30/30,slow=course.flags.includes('spot')?SPOT_LOSS:slowLoss(course.slowMps);
  return (course.closedDays+(course.provisional?course.provisional.days*(1-course.provisional.fareShare*(context.passengerShare??1)):0)+course.slowDays*slow)*day+(course.provisional?course.provisional.days*course.provisional.feePerDay:0);
}
/** What the stated risk of a course adds when it comes true. */
export const riskLoss=(course:Course,context:Pick<EventContext,'share'|'p30'|'trains'>):number=>course.risk?course.risk.cost+(course.risk.closedDays+course.risk.slowDays*slowLoss(course.slowMps||EVENT_RULES.snowdrift.crawlMps))*context.share*context.p30/30+course.risk.trainOutDays*context.p30/30/Math.max(1,context.trains):0;
/** A speed order before the onset is paid whether the event strikes or not. Caution in the forest covers every forest section. */
export const preLoss=(course:Course,context:Pick<EventContext,'share'|'p30'|'type'>):number=>course.preSlowMps===null?0:PRE_DAYS*slowLoss(course.preSlowMps)*context.p30/30*(context.type==='tree'?Math.min(1,context.share*2):context.share)+(course.flags.includes('held')?context.share*context.p30/30:0);
const PRE_DAYS=2;

/** Every course of an event in this context. The default of each stage is the definition's; see `defaultCourse`. */
export function courses(context:EventContext):Course[] {
  const {type,p30,share,siteCost,gang,magnitudeU}=context,rules=EVENT_RULES,day=share*p30/30,companyDay=p30/30,sole=share>SOLE_LINE_SHARE,limits=CLASS_LIMITS[context.class];
  const soleDays=DIFFICULTY[context.difficulty==='off'?'normal':context.difficulty].soleLineDays,shut=(days:number)=>Math.max(0,Math.min(days,limits.blockDays,sole?soleDays:Infinity));
  const budget=context.impact*p30,cash=limits.cash*Math.max(0,context.liquid),money=(value:number)=>Math.round(Math.max(0,Math.min(cash,value)));
  // A warning course is paid for in part before the onset and in part only if the event strikes; an onset course has struck.
  const finish=(list:Course[]):Course[]=>list.map(course=>{const after=course.cost+course.capital+lostRevenue(course,context)+(course.risk?course.risk.chance*riskLoss(course,context):0);const ahead=course.stage==='warning'?preLoss(course,context)+(course.flags.includes('paid-ahead')?course.cost:0):0,then=after-(course.stage==='warning'&&course.flags.includes('paid-ahead')?course.cost:0);return {...course,estimate:Math.round(course.stage==='warning'?ahead+context.strikeChance*course.strikeFactor*then:after),estimateStruck:Math.round(ahead+then)};});
  switch(type) {
    case 'tree': {
      // Keep the timetable: the first train finds the tree. Caution: trains creep through every forest section and stop short of it.
      const keep=blank('keep','warning'),caution=blank('caution','warning'),hit=rules.tree;
      keep.closedDays=shut(1);keep.slowDays=keep.closedDays?0:1;keep.slowMps=rules.caution.speedMps;
      const base=keep.closedDays*day+keep.slowDays*slowLoss(keep.slowMps)*day,outDays=budget-base>=hit.hitOutDays*companyDay/Math.max(1,context.trains)?hit.hitOutDays:1;
      keep.risk={chance:hit.hitChance,closedDays:0,slowDays:0,cost:0,trainOutDays:outDays,conditionLoss:hit.hitConditionLoss};
      // The gang clears the tree: cheap from a works in reach, dear from a contractor. Under caution the crew does it.
      const rest=budget-base-outDays*companyDay/Math.max(1,context.trains);
      keep.cost=money(rest*(gang.byWorks?hit.gangShare.works:1));
      caution.preSlowMps=rules.caution.speedMps;caution.slowDays=1;caution.slowMps=rules.caution.speedMps;caution.cost=money(rest*hit.crewShare);
      return finish([keep,caution]);
    }
    case 'snowdrift': {
      const run=blank('run','warning'),hold=blank('hold','warning'),plough=blank('plough','warning'),snow=rules.snowdrift,deep=context.class>=2?2:1;
      // Run and hope: if the drift is there, the line is dug out; at the stated chance a train sits in it and its passengers are put up for the night.
      run.closedDays=shut(deep);run.slowDays=deep;run.slowMps=snow.crawlMps;
      const extra=Math.max(0,shut(snow.digDays*deep)-run.closedDays),base=(run.closedDays+run.slowDays*slowLoss(snow.crawlMps))*day,worst=(extra+snow.crawlDays*slowLoss(snow.crawlMps))*day+companyDay/Math.max(1,context.trains);
      const rest=budget-base-worst;
      run.risk={chance:snow.stuckChance,closedDays:extra,slowDays:snow.crawlDays,cost:money(rest*snow.stuckShare),trainOutDays:1,conditionLoss:0};run.cost=money(rest*(1-snow.stuckShare)*(gang.byWorks?snow.gangShare.works:1));
      // Hold: the line is shut for the blizzard whether it drifts or not, nobody is stuck, and it is dug out behind the storm.
      hold.flags=['held'];hold.closedDays=sole?0:Math.min(1,shut(1));hold.slowDays=deep;hold.slowMps=snow.crawlMps;hold.cost=money(rest*snow.holdShare);
      // The plough lives at the works: it runs ahead of the first train for a fee, and the line never shuts.
      plough.available=gang.byWorks;plough.flags=['paid-ahead'];plough.slowDays=deep;plough.slowMps=snow.crawlMps;plough.cost=money(budget*snow.ploughShare);
      return finish([run,hold,plough]);
    }
    case 'flood': {
      const water=rules.flood,transfer=blank('transfer','onset'),ballast=blank('ballast','onset'),suspend=blank('suspend','onset'),raise=blank('raise','onset'),kept=water.fareShare*context.passengerShare;
      // The water stands three to eight days; where that alone would cost more than the class allows, it is a shorter flood.
      let days=Math.round(water.minDays+magnitudeU*(water.maxDays-water.minDays));
      const slowly=water.slowDays*slowLoss(water.afterMps)*day;
      while(days>water.minDays&&days*(1-kept)*day+slowly>budget*.6)days--;
      // Passengers are taken round the gap for a daily fee and two thirds of their fares are kept. When the water has
      // fallen the ballast must be repacked: by the section's own men, slowly, or by a ballast train at once, which is
      // cheap from a works in reach and dear from a contractor.
      const feePerDay=money(budget*water.feeShare/days),rest=budget-days*(1-kept)*day-days*feePerDay-slowly,across={days,fareShare:water.fareShare,feePerDay,speedMps:water.walkMps};
      transfer.provisional=across;transfer.slowDays=water.slowDays;transfer.slowMps=water.afterMps;transfer.cost=money(rest*water.ownMenShare);
      ballast.provisional=across;ballast.slowDays=1;ballast.slowMps=water.afterMps;ballast.cost=money(rest*(gang.byWorks?water.ballastShare.works:1));
      // Suspending costs no fee and carries nobody. On the only line it is not offered.
      suspend.available=!sole;suspend.closedDays=Math.min(days,limits.blockDays);suspend.slowDays=water.slowDays+Math.max(0,days-limits.blockDays);suspend.slowMps=water.afterMps;suspend.cost=transfer.cost;
      // Raise the stretch while the men are there: dearer, and the water does not come back to it.
      raise.provisional=across;raise.slowDays=water.slowDays;raise.slowMps=water.afterMps;raise.cost=transfer.cost;raise.capital=Math.round(siteCost*water.raiseShare);raise.flags=['raise'];
      return finish([transfer,ballast,suspend,raise]);
    }
    case 'grassfire': {
      const fire=rules.grassfire,carry=blank('carry-on','warning'),ease=blank('ease','warning'),send=blank('gang','onset'),burn=blank('burn-out','onset'),shutFor=shut(1);
      ease.preSlowMps=rules.caution.speedMps;ease.strikeFactor=.5;
      // The gang with the water wagon puts it out: cheap from a works in reach, dear from a contractor. Left alone it burns
      // out, the farmer's claim is larger, and the sleepers stay scorched until a gang has been.
      const rest=budget-shutFor*day-slowLoss(fire.scorchedMps)*day;
      send.closedDays=shutFor;send.slowDays=1;send.slowMps=fire.scorchedMps;send.cost=money(rest*(gang.byWorks?fire.gangShare.works:1));
      burn.closedDays=shutFor;burn.slowDays=Math.min(limits.slowDays,fire.scorchedDays+Math.min(2,Math.max(0,gang.days-1)));burn.slowMps=rules.brokenrail.spotMps;burn.cost=money(rest*fire.burnShare);
      return finish([carry,ease,send,burn]);
    }
    case 'failed': {
      const fail=rules.failed,keep=blank('keep','warning'),repair=blank('repair','warning'),relief=blank('relief','onset'),fetch=blank('fetch','onset'),hire=blank('hire','onset'),wait=blank('wait','onset');
      repair.flags=['paid-ahead'];repair.cost=money(budget*fail.runningRepairShare);repair.strikeFactor=3/7;
      const trainDay=companyDay/Math.max(1,context.trains),mend=money(Math.min(siteCost*fail.repairShare,budget*.25)),common=(course:Course,days:number,cost:number)=>{course.closedDays=shut(days);course.trainOutDays=course.closedDays+fail.mendDays;course.cost=mend+money(cost)+(course.closedDays>fail.refundAfterDays?money(day*.5):0);course.flags=['repair'];};
      // Own relief engine, a train of one's own that loses its trips, a hired engine within three days, or cheap outside help in eight.
      relief.available=context.reliefDays!==null;common(relief,context.reliefDays??fail.hireDays,0);
      fetch.available=context.trains>=eventDefinitions.failed.minTrains;common(fetch,context.fetchDays,context.fetchDays*fail.fetchTrips*trainDay);
      common(hire,fail.hireDays,budget-fail.hireDays*day-mend-fail.mendDays*trainDay);
      wait.available=!sole;wait.closedDays=Math.min(fail.waitDays,limits.blockDays*2);wait.trainOutDays=wait.closedDays+fail.mendDays;wait.cost=mend+money(budget*fail.waitShare)+money(day*.5);wait.flags=['repair'];
      return finish([keep,repair,relief,fetch,hire,wait]);
    }
    case 'brokenrail': {
      const rail=rules.brokenrail,plate=blank('plate','onset'),rerail=blank('re-rail','onset'),price=Math.round(siteCost*.15*gang.costFactor),found=context.sparse?shut(Math.min(1,gang.days)):0;
      // Plate it: cheap, and a 20 km/h spot stays for 60 days. Re-rail: the edge is as new, at its share of the renewal price.
      plate.flags=['spot'];plate.closedDays=found;plate.slowDays=rail.spotDays;plate.slowMps=rail.spotMps;plate.cost=money(Math.max(price*rail.plateShare,(budget-found*day-rail.spotDays*SPOT_LOSS*day)*rail.plateDamage));
      rerail.closedDays=sole?found:Math.max(found,1);rerail.slowDays=sole?2:0;rerail.slowMps=rail.spotMps;rerail.capital=price;rerail.flags=['re-rail','spot'];
      return finish([plate,rerail]);
    }
    default:return [];
  }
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
