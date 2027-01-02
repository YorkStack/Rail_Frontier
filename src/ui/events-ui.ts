import type {CommandResult,GameCommand} from '../application/ports.js';
import {DIFFICULTIES,type Difficulty,type EventRecord} from '../domain/events.js';
import type {GameState,Id,Speed,Vec3} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {currentYear} from '../simulation/calendar.js';
import {sitePosition} from '../simulation/events.js';
import {bandOf,dayOf,sectionOf,trainCondition,wearRuns} from '../simulation/wear.js';
import {chronicleText,eventCard,eventTitle,stripLines,weatherLine,type EventCardModel,type EventFormat} from './event-texts.js';
import type {PreferenceStorage} from './preferences.js';

export interface EventsUiHost extends EventFormat {
  state():Readonly<GameState>;
  /** Changes when another company is loaded or founded. */
  session():object;
  dispatch(command:GameCommand):CommandResult;
  speed():Speed;setSpeed(speed:Speed):void;
  /** Flies the camera to a place, or follows a train. */
  showPlace(position:Vec3|null,trainId:string|null):void;
  project(position:Vec3):{x:number;y:number;visible:boolean};
  /** A menu, a dialog or another card is in front: nothing opens by itself. */
  busy():boolean;
  selectTrain(id:string):void;
  /** True while a company of the player's own runs (not in the menu, not in a lesson). */
  playing():boolean;
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K]=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);node.append(...children);return node;};
const difficultyKey='rail-frontier:event-difficulty:v1';
/** New games start on gentle unless the player chose otherwise in the menu. */
export function readDifficulty(storage:PreferenceStorage|null):Difficulty {try{const raw=storage?.getItem(difficultyKey);return DIFFICULTIES.includes(raw as Difficulty)?raw as Difficulty:'gentle';}catch{return 'gentle';}}
export function writeDifficulty(storage:PreferenceStorage|null,value:Difficulty):void {try{storage?.setItem(difficultyKey,value);}catch{/* private mode: the choice lasts for this visit */}}

interface Note {id:string;text:string;show:()=>void}

/** Event cards, the strip of running events, markers at the sites, the weather line, the chronicle and the difficulty
 * setting. The simulation never pauses itself: this module stops the clock while a card that needs an answer is open. */
export function createEventsUi(host:EventsUiHost,app:HTMLElement,storage:PreferenceStorage|null) {
  const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
  const mutable=()=>host.state() as GameState;
  // ---- card -------------------------------------------------------------------------------------------
  const card=make('aside',{id:'event-card',role:'dialog','aria-labelledby':'event-card-title','aria-describedby':'event-card-lead','data-no-translate':'',hidden:''},
    make('p',{class:'event-eyebrow'}),make('h2',{id:'event-card-title'}),make('p',{id:'event-card-lead'}),make('p',{id:'event-card-why'}),make('dl',{id:'event-card-figures'}),
    make('p',{id:'event-card-prompt'}),make('div',{id:'event-card-choices'}),make('p',{id:'event-card-default'}),make('p',{id:'event-card-done'}),
    make('footer',{},make('p',{id:'event-card-error',role:'alert',hidden:''}),make('div',{id:'event-card-actions'},make('button',{type:'button',id:'event-card-show'}),make('button',{type:'button',id:'event-card-close'})),make('p',{id:'event-card-paused'})));
  const strip=make('aside',{id:'event-strip','data-no-translate':'',hidden:''}),markers=make('div',{id:'event-markers','data-no-translate':''});
  app.append(card,strip,markers);
  let session:object|null=null,openId:string|null=null,resume:Speed|null=null,cardKey='',stripKey='';
  /** Records whose card has opened by itself once, and warnings already met. */
  let presented=new Set<string>(),seen=new Set<string>();
  const notes:Note[]=[],bands=new Map<string,string>();
  const record=(id:string|null)=>id?host.state().operations.events.records.find(item=>item.id===id):undefined;
  const put=(node:Element,text:string|null)=>{node.textContent=text??'';(node as HTMLElement).hidden=!text;};

  const mark=()=>{document.body.classList.toggle('event-card-open',!card.hidden);document.body.classList.toggle('event-card-aside',!card.hidden&&card.classList.contains('aside'));};
  function close(restore=true):void {
    if(card.hidden)return;card.hidden=true;mark();openId=null;cardKey='';
    if(restore&&resume!==null&&host.speed()===0)host.setSpeed(resume);resume=null;
  }
  function open(id:string,byItself:boolean):void {
    if(openId!==id){if(card.hidden&&host.speed()!==0){resume=host.speed();host.setSpeed(0);}else if(card.hidden)resume=null;}
    openId=id;cardKey='';card.hidden=false;mark();renderCard();
    if(!byItself||document.activeElement===document.body||document.activeElement?.id==='world')(card.querySelector<HTMLButtonElement>('#event-card-choices button:not(:disabled)')??el('#event-card-close')).focus();
  }
  function answer(model:EventCardModel,choiceId:string,subjectId?:string):void {
    const command:GameCommand=model.kind==='warning'?{type:'prepareEvent',eventId:model.id,actionId:choiceId}:subjectId?{type:'answerEvent',eventId:model.id,choiceId,subjectId}:{type:'answerEvent',eventId:model.id,choiceId};
    const result=host.dispatch(command),error=el('#event-card-error');
    if(!result.ok){put(error,translate('event.refused',{reason:translateSource(result.reason)}));return;}
    error.hidden=true;cardKey='';stripKey='';
    const after=record(model.id);
    // An answered card has done its work: the game goes on, the strip keeps the line.
    if(!after||!after.needsDecision)close();else renderCard();
    render();
  }
  function renderCard():void {
    const item=record(openId);if(!item){close();return;}
    const state=mutable(),model=eventCard(state,item,host),key=JSON.stringify([model,document.documentElement.lang,resume]);if(key===cardKey)return;cardKey=key;
    card.dataset.kind=model.kind;card.dataset.type=item.type;
    put(card.querySelector('.event-eyebrow')!,model.eyebrow);put(el('#event-card-title'),model.title);put(el('#event-card-lead'),model.lead);put(el('#event-card-why'),model.why);
    const figures=el('#event-card-figures');figures.replaceChildren(...model.figures.flatMap(figure=>[make('dt',{},figure.label),make('dd',{},figure.value)]));figures.hidden=model.figures.length===0;
    put(el('#event-card-prompt'),model.prompt);
    const choices=el('#event-card-choices'),focused=document.activeElement instanceof HTMLElement&&choices.contains(document.activeElement)?document.activeElement.dataset.choice:undefined;
    const button=(choice:EventCardModel['choices'][number])=>{const node=make('button',{type:'button','data-choice':choice.id+(choice.subjectId?':'+choice.subjectId:'')},make('span',{},choice.label));if(choice.reason)node.append(make('small',{},choice.reason));node.disabled=choice.disabled;node.onclick=()=>answer(model,choice.id,choice.subjectId);return node;};
    choices.replaceChildren(...model.choices.map(button),...model.rows.map(row=>make('section',{class:'event-row'},make('h3',{},row.title),...(row.decided?[make('p',{class:'event-row-done'},row.decided)]:row.choices.map(button)))));
    choices.hidden=model.choices.length===0&&model.rows.length===0;
    if(focused)choices.querySelector<HTMLButtonElement>(`[data-choice="${CSS.escape(focused)}"]`)?.focus();
    put(el('#event-card-default'),model.defaultLine);put(el('#event-card-done'),model.done);
    put(el('#event-card-show'),translate('event.show-place'));
    put(el('#event-card-close'),translate(model.decision?'event.later':model.kind==='announcement'?'event.ok':'event.close'));
    put(el('#event-card-paused'),resume!==null?translate('event.paused'):null);
  }
  const place=(item:Pick<EventRecord,'siteKind'|'siteIds'>)=>{const state=mutable();host.showPlace(sitePosition(state,item),item.siteKind==='train'&&state.trains.some(train=>train.id===item.siteIds[0])?item.siteIds[0]!:null);};
  el('#event-card-show').onclick=()=>{const item=record(openId);if(!item)return;card.classList.add('aside');mark();place(item);};
  el('#event-card-close').onclick=()=>{close();el('#world')?.focus();};
  card.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();el('#world')?.focus();}});

  // ---- strip, notes and markers ---------------------------------------------------------------------
  function renderStrip():void {
    const state=mutable(),off=state.operations.events.difficulty==='off'&&state.operations.events.records.length===0,lines=off||!host.playing()?[]:stripLines(state,host),shownNotes=off||!host.playing()?[]:notes.slice(0,2);
    const key=JSON.stringify([lines,shownNotes.map(note=>note.id+note.text),openId,document.documentElement.lang]);if(key===stripKey)return;stripKey=key;
    strip.hidden=lines.length===0&&shownNotes.length===0;strip.setAttribute('aria-label',translate('event.strip.label'));
    strip.replaceChildren(...lines.map(line=>{const node=make('button',{type:'button',class:'event-line','data-tone':line.tone,'data-event':line.recordId,'aria-pressed':String(openId===line.recordId)},make('i',{'aria-hidden':'true'}),make('span',{},line.text));node.onclick=()=>{card.classList.remove('aside');open(line.recordId,false);};return node;}),
      ...shownNotes.map(note=>{const show=make('button',{type:'button',class:'event-note-show'},translate('condition.note.show')),shut=make('button',{type:'button',class:'event-note-close square','aria-label':translate('condition.note.close')},'×');show.onclick=()=>{note.show();drop(note.id);};shut.onclick=()=>drop(note.id);return make('div',{class:'event-note',role:'status'},make('span',{},note.text),show,shut);}));
  }
  const drop=(id:string)=>{const index=notes.findIndex(note=>note.id===id);if(index>=0)notes.splice(index,1);stripKey='';renderStrip();};
  const chips=new Map<string,HTMLButtonElement>();
  /** A sign at each site, at most three: it names the event and opens its card. Called every frame. */
  function frame():void {
    const state=mutable(),records=host.playing()?state.operations.events.records.filter(item=>item.kind==='negative'||item.type==='exhibition').slice(0,3):[];
    for(const [id,chip] of chips)if(!records.some(item=>item.id===id)){chip.remove();chips.delete(id);}
    for(const item of records){
      let chip=chips.get(item.id);if(!chip){chip=make('button',{type:'button',class:'event-marker','data-event':item.id});chip.onclick=()=>{card.classList.remove('aside');open(item.id,false);};markers.append(chip);chips.set(item.id,chip);}
      const text=item.state==='pending'&&item.kind==='negative'?translate('event.marker.warning',{title:eventTitle(item)}):eventTitle(item);if(chip.textContent!==text)chip.textContent=text;chip.dataset.tone=item.needsDecision?'decide':item.state==='pending'?'warning':item.kind==='good'?'good':'active';
      const position=sitePosition(state,item),p=position?host.project(position):{visible:false,x:0,y:0};chip.hidden=!p.visible||host.busy();chip.style.transform=`translate(${Math.round(p.x)}px,${Math.round(p.y)}px) translate(-50%,-100%)`;
    }
    // While a card waits for its answer the clock stands, whatever set it going; any other card may be read with the game running.
    if(!card.hidden&&host.speed()!==0){const shown=record(openId);if(shown?.needsDecision){resume=host.speed();host.setSpeed(0);cardKey='';}else if(resume!==null){resume=null;cardKey='';}}
    // A card that waits stops the clock in the same frame it appears, also in the middle of fast-forward.
    if(host.playing()&&session===host.session()){const waiting=state.operations.events.records.find(item=>item.needsDecision&&!presented.has(item.id));if(waiting&&!host.busy()){presented.add(waiting.id);card.classList.remove('aside');open(waiting.id,true);}}
  }

  // ---- condition: one note per asset and band ---------------------------------------------------------
  const order=['good','worn','poor','bad'];let trackKey='';
  function watchBands(state:GameState,announce:boolean):void {
    const met=(key:string,band:string,note:()=>Note)=>{const before=bands.get(key);bands.set(key,band);if(announce&&before!==undefined&&order.indexOf(band)>order.indexOf(before)&&!notes.some(item=>item.id===key))notes.push(note());};
    for(const train of state.trains){const service=state.operations.trainServices[train.id];if(!service)continue;const band=bandOf(trainCondition(service));met(`train:${train.id}`,band,()=>({id:`train:${train.id}`,text:translate('condition.note.train',{train:host.trainLabel(train.id),line:translate(`condition.train.${band}`)}),show:()=>host.selectTrain(train.id)}));}
    // Track ages at the day boundary and changes by command: the sections are looked at once per day and revision.
    const key=`${dayOf(state)}|${state.railway.revision}|${state.operations.events.revision}|${state.operations.lastCommandSequence}`;if(key===trackKey)return;trackKey=key;
    const done=new Set<string>();
    for(const edge of state.railway.edges){if(done.has(edge.id))continue;const section=sectionOf(state,edge.id);if(section.length===0)continue;for(const id of section)done.add(id);
      const worst=Math.min(...section.map(id=>{const wear=state.operations.wear.edges[id];return wear?Math.min(wear.condition,...wear.structures):1;})),band=bandOf(worst),key=`track:${section[0]}`;
      // Worn track changes nothing for the trains, so only orange and red are worth a note.
      met(key,band==='worn'?'good':band,()=>({id:key,text:translate('condition.note.track',{site:sectionName(state,section),line:translate(`condition.track.${band}`)}),show:()=>host.showPlace(midpoint(state,section[0]!),null)}));}
  }
  const midpoint=(state:GameState,edgeId:string):Vec3|null=>{const curve=state.railway.edges.find(item=>item.id===edgeId)?.curve;return curve?{x:(curve.p0.x+curve.p3.x)/2,y:(curve.p0.y+curve.p3.y)/2,z:(curve.p0.z+curve.p3.z)/2}:null;};
  function sectionName(state:GameState,section:readonly Id<'edge'>[]):string {
    const nodes=new Set(section.flatMap(id=>{const edge=state.railway.edges.find(item=>item.id===id);return edge?[edge.from,edge.to]:[];}));
    const names=state.stations.filter(station=>station.layout.kind==='single-platform'&&station.layout.ports.some(port=>nodes.has(port.nodeId))).map(station=>host.stationName(station.id));
    return names.length?names.slice(0,2).join('–'):translate('condition.section.plain');
  }

  // ---- weather line, where the date is ----------------------------------------------------------------
  const weather=make('p',{id:'weather-line','data-no-translate':'',hidden:''},make('span',{class:'weather-bars','aria-hidden':'true'},make('i'),make('i'),make('i')),make('span',{class:'weather-text'}));
  el('.clock-calendar').after(weather);let weatherKeyText='';
  function renderWeather(state:GameState):void {
    // Weather matters once there is a railway it can reach; a landscape study has none.
    const shown=host.playing()&&wearRuns(state)&&state.railway.edges.length>0;if(weather.hidden===shown)weather.hidden=!shown;if(!shown)return;
    const key=`${dayOf(state)}|${document.documentElement.lang}`;if(key===weatherKeyText)return;weatherKeyText=key;
    const line=weatherLine(state);weather.querySelector('.weather-text')!.textContent=line.text;weather.dataset.level=line.level;
    weather.title=line.bars.map(bar=>translate('weather.level',{name:bar.name,level:String(bar.level)})).join(' · ');
    weather.querySelectorAll<HTMLElement>('.weather-bars i').forEach((bar,index)=>{bar.style.setProperty('--level',String(line.bars[index]!.level/4));});
  }

  // ---- chronicle in the company report -----------------------------------------------------------------
  const chronicle=make('div',{id:'chronicle','data-no-translate':''});el('#company-report').closest('.office-section')!.append(chronicle);let chronicleKey='';
  function renderChronicle(state:GameState):void {
    if(el('#operations-panel').hidden)return;
    const entries=state.operations.events.chronicle,key=`${entries.length}|${entries.at(-1)?.id}|${document.documentElement.lang}|${state.operations.events.difficulty}`;if(key===chronicleKey)return;chronicleKey=key;
    const rows=[...entries].reverse().sort((a,b)=>Number(b.struck)-Number(a.struck)).slice(0,12).map(entry=>{
      const text=chronicleText(entry,host),row=make('div',{class:'chronicle-row','data-struck':String(entry.struck)},make('small',{},text.date),make('strong',{},text.title),make('span',{},[text.text,text.extra].filter(Boolean).join(' ')));
      if(entry.position){const show=make('button',{type:'button',class:'link'},translate('event.show-place')),at=entry.position;show.onclick=()=>host.showPlace(at,null);row.append(show);}
      return row;});
    chronicle.hidden=state.operations.events.difficulty==='off'&&entries.length===0;
    chronicle.replaceChildren(make('p',{class:'office-heading'},translate('chronicle.heading')),...(rows.length?rows:[make('p',{class:'chronicle-empty'},translate('chronicle.empty'))]));
  }

  // ---- difficulty: in the new-game choices and in the settings ------------------------------------------
  const options=()=>DIFFICULTIES.map(value=>{const option=make('option',{value},translate(`difficulty.${value}`));return option;});
  const newGame=make('label',{id:'event-difficulty-choice',for:'event-difficulty','data-no-translate':''},make('span'),make('select',{id:'event-difficulty'}),make('small'));
  el('#year-length-choice').after(newGame);
  const setting=make('label',{class:'setting-row',id:'event-difficulty-setting','data-no-translate':''},make('span',{},make('b'),make('small')),make('select',{id:'event-difficulty-running'}));
  el('#menu-settings').append(setting);
  const newSelect=el<HTMLSelectElement>('#event-difficulty'),runSelect=el<HTMLSelectElement>('#event-difficulty-running');let difficultyText='';
  newSelect.onchange=()=>{writeDifficulty(storage,newSelect.value as Difficulty);difficultyText='';renderDifficulty();};
  runSelect.onchange=()=>{const value=runSelect.value as Difficulty;if(host.playing())host.dispatch({type:'setDifficulty',difficulty:value});else writeDifficulty(storage,value);difficultyText='';renderDifficulty();};
  function renderDifficulty():void {
    const state=host.state(),events=state.operations.events,playing=host.playing(),stored=readDifficulty(storage),wanted=playing?events.nextDifficulty??events.difficulty:stored;
    const key=[document.documentElement.lang,playing,stored,events.difficulty,events.nextDifficulty,currentYear(state)].join('|');if(key===difficultyText)return;difficultyText=key;
    for(const select of [newSelect,runSelect]){const value=select===newSelect?stored:wanted;select.replaceChildren(...options());select.value=value;}
    newGame.querySelector('span')!.textContent=translate('difficulty.title');newGame.querySelector('small')!.textContent=translate(`difficulty.${stored}.note`);
    setting.querySelector('b')!.textContent=translate('difficulty.title');
    setting.querySelector('small')!.textContent=[translate(`difficulty.${wanted}.note`),playing?(events.nextDifficulty?translate('difficulty.next-year',{year:String(currentYear(state)+1)}):translate('difficulty.current',{level:translate(`difficulty.${events.difficulty}`)})):translate('difficulty.no-game'),translate('difficulty.help')].join(' ');
  }

  function render():void {
    const state=mutable();
    if(session!==host.session()){session=host.session();close(false);presented=new Set();seen=new Set(state.operations.events.records.map(item=>item.id));notes.length=0;bands.clear();trackKey='';watchBands(state,false);stripKey='';chronicleKey='';weatherKeyText='';difficultyText='';}
    renderDifficulty();
    if(!host.playing()){close(false);renderStrip();renderWeather(state);return;}
    const running=wearRuns(state);
    if(running)watchBands(state,true);
    // A new warning must not be run past: fast-forward drops to normal speed; a serious one opens its card.
    for(const item of state.operations.events.records){if(seen.has(item.id))continue;seen.add(item.id);if(item.kind!=='negative'||item.state!=='pending')continue;if(item.class>=2&&!host.busy()&&card.hidden){card.classList.remove('aside');open(item.id,true);}else if(host.speed()>1)host.setSpeed(1);}
    if(!card.hidden)renderCard();
    renderStrip();renderWeather(state);renderChronicle(state);
  }
  return {
    sync:render,frame,
    /** True while a card that needs an answer is open: the adviser keeps quiet. */
    deciding:()=>!card.hidden&&Boolean(record(openId)?.needsDecision),
    cardOpen:()=>!card.hidden,
    open:(id:string)=>open(id,false),close:()=>close(),
    /** The difficulty a new company starts with. */
    newGameDifficulty:()=>readDifficulty(storage)
  };
}
