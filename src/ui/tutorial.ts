import type {GameCommand} from '../application/ports.js';
import type {GameState,Id,LearningState,TutorialStage} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';

export const FIRST_RAILWAY_LESSON='norway-first-railway' as const;
export const TUTORIAL_STAGES:readonly TutorialStage[]=['station-one','station-two','track-planned','track-built','train-bought','service-started','first-revenue'];

/** The step the player counts. Buying the train and sending it off is one click, so both are step 5. */
const STEPS:Readonly<Record<TutorialStage,number>>={'station-one':1,'station-two':2,'track-planned':3,'track-built':4,'train-bought':5,'service-started':5,'first-revenue':6};

export interface TutorialPrompt {step:number;total:number;stage:TutorialStage;title:string;instruction:string;action:'station'|'track'|'operations'|'observe'}

export function createFirstRailwayLearning(state:Pick<GameState,'operations'|'company'>):LearningState {
  return {lessonId:FIRST_RAILWAY_LESSON,version:1,status:'active',completedStages:[],bound:{stationIds:[],trainId:null,routeId:null},baseline:{passengersDelivered:state.operations.delivered.passengers,ledgerEntries:state.company.ledger.length}};
}

/** The lesson runs between the first two towns of the campaign (Sundvik and Granli). */
export const lessonTownIds=(state:Pick<GameState,'towns'>):Id<'town'>[]=>state.towns.slice(0,2).map(town=>town.id);

/** Town that still needs its lesson station, or null once both are bound. */
export function nextLessonTown(state:Pick<GameState,'towns'|'stations'|'learning'>):Id<'town'>|null {
  const bound=new Set((state.learning?.bound.stationIds??[]).map(id=>state.stations.find(station=>station.id===id)?.townId));
  return lessonTownIds(state).find(id=>!bound.has(id))??null;
}

/** Only a station that really serves a lesson town without a station yet moves the lesson forward. */
export function stationCountsForLesson(state:Pick<GameState,'towns'|'stations'|'learning'>,stationId:Id<'station'>):boolean {
  const learning=state.learning,station=state.stations.find(candidate=>candidate.id===stationId);
  if(!learning||!station||learning.bound.stationIds.length>=2||learning.bound.stationIds.includes(stationId)||station.townId===null)return false;
  if(!lessonTownIds(state).includes(station.townId))return false;
  return !learning.bound.stationIds.some(id=>state.stations.find(candidate=>candidate.id===id)?.townId===station.townId);
}

/** Built stations that the lesson could not use, for example too far from town. They stay harmless. */
export function strayLessonStations(state:Pick<GameState,'stations'|'learning'>):Id<'station'>[] {
  const bound=new Set(state.learning?.bound.stationIds??[]);return state.stations.filter(station=>!bound.has(station.id)).map(station=>station.id);
}

const addStage=(learning:LearningState,stage:TutorialStage)=>{if(!learning.completedStages.includes(stage))learning.completedStages.push(stage);};

export function updateLearningAfterCommand(state:GameState,command:GameCommand,createdIds:readonly string[]):void {
  const learning=state.learning;if(!learning||learning.status!=='active')return;
  if(command.type==='placeStation'||command.type==='buildStation')for(const id of createdIds){if(id.startsWith('station:')&&stationCountsForLesson(state,id as Id<'station'>))learning.bound.stationIds.push(id as Id<'station'>);}
  if(command.type==='purchaseTrain'&&createdIds[0]?.startsWith('train:'))learning.bound.trainId=createdIds[0] as Id<'train'>;
  if(command.type==='createRoute'&&createdIds[0]?.startsWith('route:'))learning.bound.routeId=createdIds[0] as Id<'route'>;
  reconcileLearning(state);
}

export function updateLearningFromSimulation(state:GameState):void {if(state.learning?.status==='active')reconcileLearning(state);}

export function dismissLearning(state:GameState):void {if(state.learning?.status==='active')state.learning.status='dismissed';}

export function reconcileLearning(state:GameState):void {
  const learning=state.learning;if(!learning||learning.status!=='active')return;
  const stations=learning.bound.stationIds.filter(id=>state.stations.some(station=>station.id===id));learning.bound.stationIds=stations;
  if(stations.length>=1)addStage(learning,'station-one');if(stations.length>=2)addStage(learning,'station-two');
  if(stations.length>=2){const [first,second]=stations.map(id=>state.stations.find(station=>station.id===id)!);if(new RailNetwork(state.railway).findPath(first!.nodeId,second!.nodeId)){addStage(learning,'track-planned');addStage(learning,'track-built');}}
  const train=state.trains.find(item=>item.id===learning.bound.trainId);if(train)addStage(learning,'train-bought');
  // Any line the lesson train really runs on counts, so a second hand-made line cannot strand the lesson.
  const route=state.routes.find(item=>item.id===train?.routeId);if(train&&route){learning.bound.routeId=route.id;addStage(learning,'service-started');}
  const newPassengerFare=state.company.ledger.slice(learning.baseline.ledgerEntries).some(entry=>entry.category==='passenger'&&entry.amount>0);
  if(state.operations.delivered.passengers>learning.baseline.passengersDelivered&&newPassengerFare)addStage(learning,'first-revenue');
  learning.completedStages.sort((a,b)=>TUTORIAL_STAGES.indexOf(a)-TUTORIAL_STAGES.indexOf(b));if(learning.completedStages.includes('first-revenue'))learning.status='complete';
}

export function tutorialPrompt(state:Readonly<GameState>,trackDraftReady=false):TutorialPrompt|null {
  const learning=state.learning;if(!learning||learning.status!=='active')return null;
  let stage=TUTORIAL_STAGES.find(candidate=>!learning.completedStages.includes(candidate))??'first-revenue';
  if(stage==='track-planned'&&trackDraftReady)stage='track-built';
  const copy:Record<TutorialStage,Omit<TutorialPrompt,'step'|'total'|'stage'>>={
    'station-one':{title:'Your first station',instruction:'Passengers are waiting here in Sundvik. The gold station is already in a good spot. Click Build station.',action:'station'},
    'station-two':{title:'Somewhere to go',instruction:'Many of them want to travel to Granli. Build the second station there.',action:'station'},
    'track-planned':{title:'Connect the two towns',instruction:'Click Suggest a route, or draw your own: click Sundvik, then Granli.',action:'track'},
    'track-built':{title:'Lay the track',instruction:'The gold line is your route. Drag it if you want to change it. Happy with it? Build it.',action:'track'},
    'train-bought':{title:'Your first train',instruction:'A steam locomotive and two coaches suit this line. Buy the train.',action:'operations'},
    'service-started':{title:'All aboard!',instruction:'The train will run back and forth between Sundvik and Granli. Send it off.',action:'operations'},
    'first-revenue':{title:'The first journey',instruction:'Follow your train to Granli. Passengers pay their fares when they arrive.',action:'observe'}
  };
  return {step:STEPS[stage],total:STEPS['first-revenue'],stage,...copy[stage]};
}
