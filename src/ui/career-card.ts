import type {CommandResult,GameCommand} from '../application/ports.js';
import {DEFAULT_DIFFICULTY,careerOffered,difficultyLevels,isDifficulty,unlockRank,type UnlockId} from '../content/career.js';
import {vehicleRegion} from '../content/vehicles.js';
import type {BoardSitting,DifficultyId,Rank} from '../domain/career.js';
import type {CampaignDefinition,GameState,Speed} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import {daysToMeeting,experience,foundCareer,lastSitting,nextGate} from '../simulation/career.js';
import {lockOf,unlocked} from '../simulation/career-locks.js';
import {commissionChip,createOrderBook,orderWords} from './order-book.js';
import './career.css';

/** What the career interface needs from the shell. The shell keeps owning state, speed and the menu. */
export interface CareerUiHost {
  state():Readonly<GameState>;
  /** Changes identity whenever another company is loaded or started. */
  session():object;
  speed():Speed;setSpeed(speed:Speed):void;
  dispatch(command:GameCommand):CommandResult;
  toast(message:string):void;money(amount:number):string;
  /** True while the menu covers the game or no company is being played. */
  quiet():boolean;
  /** Starts a new company of the region chosen in the menu, unguided; `careerStart.apply` makes it a career. */
  start():Promise<void>;
  /** The campaign of the region chosen in the menu, for the capital on the level cards. */
  chosenCampaign():CampaignDefinition;
  menuError(error:unknown):void;
}
/** The level picked in the menu, handed to the new company exactly once. */
export const careerStart={
  pending:null as DifficultyId|null,
  apply(candidate:GameState,guided:boolean):void {const level=this.pending;this.pending=null;if(level&&!guided&&careerOffered(candidate.campaignId))foundCareer(candidate,level);}
};

const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}
const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector);
const dayOf=(state:Pick<GameState,'tick'>)=>Math.floor(state.tick/1200);
export const rankName=(rank:number):string=>rank<=3?translate(`career.rank.${rank}`):translate('career.rank.later');
/** What a promotion opens, as the certificate lists it. */
const unlocksOf=(rank:Rank):string[]=>[...(Object.keys(unlockRank) as UnlockId[]).filter(item=>unlockRank[item]===rank),...(rank===1?['loan-2']:rank===3?['loan-3']:[])].map(item=>translate(`career.unlock.${item}`));

export function installCareerUi(host:CareerUiHost):{sync():void} {
  const app=el('#app')!,orderBook=createOrderBook(host);
  // ---- menu: a career beside the guided ride and free play ------------------------------------------
  const start=make('button',{id:'career-game',type:'button','data-no-translate':''},make('span'),make('small')),levelBox=make('label',{id:'career-level-choice',for:'career-level','data-no-translate':''},make('span'),make('select',{id:'career-level'}),make('small'));
  const levelSelect=levelBox.querySelector('select')!;
  for(const id of Object.keys(difficultyLevels) as DifficultyId[])levelSelect.append(make('option',{value:id}));levelSelect.value=DEFAULT_DIFFICULTY;
  el('#free-game')?.after(start);el('#year-length-choice')?.before(levelBox);
  function renderMenu():void {
    const campaign=host.chosenCampaign(),offered=careerOffered(campaign.id);show(start,offered);show(levelBox,offered);if(!offered)return;
    put(start.querySelector('span')!,translate('career.menu.title'));put(start.querySelector('small')!,translate('career.menu.copy'));put(levelBox.querySelector('span')!,translate('difficulty.label'));
    for(const option of levelSelect.options)put(option,translate(`difficulty.${option.value}.name`));
    const level=isDifficulty(levelSelect.value)?levelSelect.value:DEFAULT_DIFFICULTY;
    put(levelBox.querySelector('small')!,translate(`difficulty.${level}.copy`,{capital:host.money(difficultyLevels[level].startingCash[vehicleRegion(campaign.id)]??campaign.startingCash)}));
  }
  levelSelect.onchange=renderMenu;document.querySelectorAll<HTMLInputElement>('input[name=region]').forEach(input=>input.addEventListener('change',renderMenu));
  start.onclick=()=>{const level=isDifficulty(levelSelect.value)?levelSelect.value:DEFAULT_DIFFICULTY;careerStart.pending=level;void host.start().then(()=>{if(host.state().career)host.toast(translate('career.started',{level:translate(`difficulty.${level}.name`)}));}).catch(error=>{careerStart.pending=null;host.menuError(error);});};

  // ---- top bar: the seal and the order chip ---------------------------------------------------------
  const seal=make('button',{id:'career-seal',type:'button','data-no-translate':'','aria-expanded':'false',hidden:''},make('i',{'aria-hidden':'true'}),make('span',{},make('b'),make('small'))),chip=make('button',{id:'order-chip',type:'button','data-no-translate':'',hidden:''});
  el('.session-tools')?.prepend(seal,chip);
  chip.onclick=()=>{if(orderBook.isOpen())orderBook.close();else orderBook.open(chip);};

  // ---- the career card, in the place of the goals box ------------------------------------------------
  const card=make('aside',{id:'career-card',class:'objective-card career-card','aria-labelledby':'career-card-title','data-no-translate':'',hidden:''},
    make('p',{class:'eyebrow'},make('span',{id:'career-card-title'}),make('span',{id:'career-card-level'})),make('h3',{id:'career-rank'}),make('p',{id:'career-experience'}),
    make('p',{class:'career-heading',id:'career-next'}),make('ul',{id:'career-gates'}),make('p',{id:'career-gate-note',hidden:''}),
    make('p',{class:'career-heading',id:'career-board-heading'}),make('p',{id:'career-board'}),make('p',{id:'career-target',hidden:''}),
    make('details',{id:'career-record'},make('summary'),make('ul')),make('button',{type:'button',id:'career-orders'}));
  app.append(card);
  let cardOpen=true;
  seal.onclick=()=>{cardOpen=!cardOpen;render(true);};
  el<HTMLButtonElement>('#career-orders')!.onclick=()=>orderBook.open(el('#career-orders'));

  // ---- certificate: a paused card on promotion --------------------------------------------------------
  const certificate=make('aside',{id:'career-certificate',class:'career-dialog',role:'dialog','aria-modal':'true','aria-labelledby':'career-certificate-title','data-no-translate':'',hidden:''},
    make('p',{class:'quick-eyebrow'}),make('div',{class:'career-seal-large','aria-hidden':'true'}),make('h2',{id:'career-certificate-title'}),make('p',{id:'career-certificate-copy'}),make('p',{id:'career-certificate-day'}),
    make('p',{class:'career-heading',id:'career-certificate-unlocks'}),make('ul',{id:'career-certificate-list'}),make('div',{class:'success-actions'},make('button',{type:'button',class:'gold',id:'career-certificate-action'})));
  app.append(certificate);
  let resume:Speed=1;
  const putAway=()=>{const result=host.dispatch({type:'putAwayCertificate'});if(!result.ok)host.toast(translate(result.reason));certificate.hidden=true;if(host.speed()===0)host.setSpeed(resume);el('#world')?.focus();render(true);};
  el<HTMLButtonElement>('#career-certificate-action')!.onclick=putAway;
  certificate.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();putAway();}else if(event.key==='Tab'){event.preventDefault();el('#career-certificate-action')!.focus();}});

  // ---- the board: a note when it has sat, and its grades in the year report ------------------------------
  const boardNote=make('aside',{id:'board-note',role:'status','data-no-translate':'',hidden:''},make('div',{},make('strong'),make('span')),make('button',{type:'button',id:'board-note-close',class:'square'},'×'));
  app.append(boardNote);el<HTMLButtonElement>('#board-note-close')!.onclick=()=>{boardNote.hidden=true;};
  const boardReport=make('div',{id:'board-report','data-no-translate':'',hidden:''});(el('#year-results')??el('#company-report'))?.after(boardReport);
  const targetText=(sitting:BoardSitting)=>sitting.target.kind==='profit'?translate('career.board.target.profit',{value:host.money(sitting.target.value)}):translate(`career.board.target.${sitting.target.kind}`,{value:sitting.target.value});
  const gradeText=(sitting:BoardSitting)=>translate('career.board.grade',{day:sitting.day,grade:sitting.grade,profit:host.money(sitting.profit30),gate:host.money(sitting.gate),kept:sitting.kept,due:sitting.kept+sitting.failed,waiting:sitting.waitingPercent});

  let session:object|null=null,key='',seen={round:0,record:0,history:0,sittings:0,noteDay:0};
  function news(state:Readonly<GameState>):void {
    const career=state.career!,orders=state.orders!,now={round:orders.offers.length?orders.round:seen.round,record:career.record.length,history:orders.history.length,sittings:career.sittings.length,noteDay:seen.noteDay};
    if(session!==host.session()){session=host.session();seen={...now,round:orders.round,noteDay:0};boardNote.hidden=true;certificate.hidden=true;orderBook.close();cardOpen=true;key='';return;}
    if(now.round>seen.round)host.toast(translate('orders.new',{count:orders.offers.length}));
    for(const item of orders.history.slice(seen.history)){const title=orderWords(state,item,host.money).title;host.toast(item.status==='kept'?translate('orders.toast.kept',{title,amount:host.money(item.paid)}):item.status==='failed'?translate('orders.toast.failed',{title}):translate('orders.toast.abandoned',{title}));}
    for(const entry of career.record.slice(seen.record))if(entry.kind==='commendation')host.toast(translate('career.commendation.toast',{name:translate(`career.commendation.${entry.id}.name`)}));
    const sitting=lastSitting(career);
    if(now.sittings>seen.sittings&&sitting){put(boardNote.querySelector('strong')!,translate('career.board.note',{grade:sitting.grade}));put(boardNote.querySelector('span')!,`${gradeText(sitting)} ${targetText(sitting)}`);el('#board-note-close')!.setAttribute('aria-label',translate('career.board.note.close'));boardNote.hidden=false;now.noteDay=dayOf(state);}
    if(!boardNote.hidden&&dayOf(state)-now.noteDay>45)boardNote.hidden=true;
    seen=now;
  }
  function locks(state:Readonly<GameState>):void {
    for(const option of document.querySelectorAll<HTMLOptionElement>('#station-class option, #track-class option')) {
      const item=lockOf(option.value),locked=item!==null&&!unlocked(state,item);
      // Only a lock set here is lifted here: the shell may disable options for reasons of its own.
      if(locked){if(!option.disabled){option.disabled=true;option.dataset.careerLock='';}}else if(option.dataset.careerLock!==undefined){option.disabled=false;delete option.dataset.careerLock;}
      const title=locked?translate('career.locked.suffix',{rank:rankName(unlockRank[item!])}):'';if((option.getAttribute('title')??'')!==title){if(title)option.setAttribute('title',title);else option.removeAttribute('title');}
    }
  }
  function render(force=false):void {
    const state=host.state(),career=state.career,orders=state.orders,active=Boolean(career&&orders)&&!host.quiet()&&state.learning?.status!=='active';
    document.body.classList.toggle('career-mode',active);
    if(!el('#main-menu')?.hidden)renderMenu();
    locks(state);
    show(seal,active);
    if(!active||!career||!orders){show(card,false);show(chip,false);show(boardReport,false);if(!certificate.hidden)certificate.hidden=true;if(!boardNote.hidden)boardNote.hidden=true;orderBook.close();session=career?session:null;return;}
    news(state);orderBook.sync();
    // The certificate pauses the game until it is put away; it returns after loading a save that still holds it.
    if(career.certificate!==null&&certificate.hidden){resume=host.speed()===0?1:host.speed();if(host.speed()!==0)host.setSpeed(0);const rank=career.certificate;
      put(certificate.querySelector('.quick-eyebrow')!,translate('career.certificate.eyebrow'));put(el('#career-certificate-title')!,rankName(rank));put(el('#career-certificate-copy')!,translate(`career.certificate.copy.${rank}`));put(el('#career-certificate-day')!,translate('career.certificate.day',{day:career.promotions[rank-1]??dayOf(state)}));
      const opened=unlocksOf(rank);show(el('#career-certificate-unlocks')!,opened.length>0);put(el('#career-certificate-unlocks')!,translate('career.certificate.unlocks'));el('#career-certificate-list')!.replaceChildren(...opened.map(item=>make('li',{},item)));
      put(el('#career-certificate-action')!,translate('career.certificate.action'));certificate.dataset.rank=String(rank);certificate.hidden=false;el('#career-certificate-action')!.focus();}
    const points=experience(career),gate=nextGate(state),sitting=lastSitting(career),running=orders.active,offers=orders.offers.length;
    const next=`${cardOpen}|${career.rank}|${points}|${career.record.length}|${career.sittings.length}|${gate?.conditions.map(item=>`${item.met}${item.value}`).join()}|${dayOf(state)}|${running?.templateId??''}|${running?.progress??''}|${offers}|${orders.round}|${document.documentElement.lang}|${state.company.cash>0}`;
    if(!force&&next===key)return;key=next;
    const title=rankName(career.rank);seal.dataset.rank=String(career.rank);put(seal.querySelector('b')!,title);put(seal.querySelector('small')!,translate('career.card.experience',{experience:points}));seal.setAttribute('aria-label',translate('career.seal.label',{rank:title,experience:points}));seal.setAttribute('aria-expanded',String(cardOpen));
    show(chip,Boolean(running)||offers>0);if(running)put(chip,commissionChip(state,running,host.money));else if(offers)put(chip,translate('career.seal.offers',{count:offers}));chip.dataset.kind=running?'running':'offers';
    show(card,cardOpen);
    show(boardReport,career.sittings.length>0);
    if(career.sittings.length)boardReport.replaceChildren(make('p',{class:'office-heading'},translate('career.board.report')),...[...career.sittings].reverse().map(item=>make('p',{class:'board-row','data-grade':item.grade},make('b',{},item.grade),make('span',{},`${gradeText(item)} ${targetText(item)}`))));
    if(!cardOpen)return;
    put(el('#career-card-title')!,translate('career.card.title').toUpperCase());put(el('#career-card-level')!,translate(`difficulty.${career.difficulty}.name`));put(el('#career-rank')!,title);
    put(el('#career-experience')!,translate('career.card.experience',{experience:points}));el('#career-experience')!.title=translate('career.card.experience.help');
    put(el('#career-next')!,gate?translate('career.card.next',{rank:rankName(gate.rank)}):translate('career.card.top'));
    el('#career-gates')!.replaceChildren(...(gate?.conditions??[]).map(item=>{const text=item.id==='profit'?translate('career.gate.profit',{value:host.money(item.value),target:host.money(item.target)}):translate(`career.gate.${item.id}`,{value:item.value,target:item.target});
      return make('li',{'data-met':String(item.met),'data-gate':item.id},make('i',{'aria-hidden':'true'},item.met?'✓':'○'),make('span',{},text),make('small',{class:'visually-hidden'},translate(item.met?'career.gate.done':'career.gate.open')));}));
    const note=el('#career-gate-note')!;show(note,Boolean(gate?.met&&gate.sitting));if(gate?.met&&gate.sitting)put(note,translate('career.gate.meeting',{days:daysToMeeting(state)}));
    put(el('#career-board-heading')!,translate('career.board.heading'));put(el('#career-board')!,sitting?gradeText(sitting):translate('career.board.none'));show(el('#career-target')!,sitting!==null);if(sitting)put(el('#career-target')!,targetText(sitting));
    const record=el('#career-record')!;put(record.querySelector('summary')!,`${translate('career.record.heading')} (${career.record.length})`);
    record.querySelector('ul')!.replaceChildren(...(career.record.length?[...career.record].reverse().map(entry=>{
      const name=entry.kind==='commendation'?translate(`career.commendation.${entry.id}.name`):translate('career.record.commission',{title:translate(`orders.tpl.${entry.id}.title`),weight:entry.weight});
      return make('li',{'data-kind':entry.kind},make('b',{},translate('career.record.entry',{day:entry.day,name})),...(entry.kind==='commendation'?[make('span',{},translate(`career.commendation.${entry.id}.text`))]:[]));}):[make('li',{class:'career-empty'},translate('career.record.empty'))]));
    put(el('#career-orders')!,offers&&!running?`${translate('career.card.orders')} (${offers})`:translate('career.card.orders'));
  }
  window.setInterval(()=>render(),300);
  return {sync:()=>render(true)};
}
