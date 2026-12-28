/** Street vehicles as the traffic planner sees them: size, speed class, years and paint.
 * Pure data (docs/art/STREET_VEHICLES.md is the artist's side of this table). */

export type TrafficKind='handcart'|'cart'|'carriage'|'car'|'bus'|'lorry'|'tram';
/** walk: led or pushed at walking pace · horse: at a trot · motor · tram: electric. */
export type TrafficClass='walk'|'horse'|'motor'|'tram';
export interface TrafficModel {
  readonly id:string;readonly kind:TrafficKind;readonly speed:TrafficClass;
  readonly lengthM:number;readonly widthM:number;
  /** Length of one stride of the legs, metres; 0 for vehicles without legs. */
  readonly strideM:number;
  /** Share among the vehicles of its own period, before the years are applied. */
  readonly share:number;
  /** First year, year of full numbers, year the decline starts, year it is over. */
  readonly years:readonly [number,number,number,number];
  /** A few stay on the road after the decline: share that remains, and the year the last one goes. */
  readonly linger?:readonly [number,number];
  /** Body paint: the colour of the texture first, then the alternatives. */
  readonly colours:readonly string[];
}
const model=(id:string,kind:TrafficKind,speed:TrafficClass,lengthM:number,widthM:number,share:number,years:TrafficModel['years'],colours:string,linger?:TrafficModel['linger'],strideM=0):TrafficModel=>({id,kind,speed,lengthM,widthM,share,years,colours:colours.split(' '),strideM,...(linger?{linger}:{})});
const ALWAYS=-1e4,NEVER=1e4;

export const trafficModels:readonly TrafficModel[]=[
  model('street-cart-1900','cart','walk',5.49,1.68,.45,[ALWAYS,ALWAYS,1918,1934],'#3d5c73 #3d5a4a #7a3b2e',[.2,1962],1.8),
  model('street-carriage-1900','carriage','horse',5.55,1.7,.35,[ALWAYS,ALWAYS,1912,1928],'#541c1f #20303c #2c3a2c #3a3026',[.1,1940],1.8),
  model('street-handcart-1900','handcart','walk',2.61,1.28,.2,[ALWAYS,ALWAYS,1922,1938],'#4c6b54 #7a3b2e #4a5a66',[.12,1955],1.4),
  model('street-car-1930-a','car','motor',3.78,1.58,.32,[1919,1929,1952,1962],'#334c6b #5a2a2a #3c4a3a #7a6a4c',[.1,1974]),
  model('street-car-1930-b','car','motor',3.7,1.58,.28,[1919,1929,1952,1962],'#405e4a #4d5a66 #6b3a2c #8a7b58',[.08,1972]),
  model('street-lorry-1930','lorry','motor',5.78,2.05,.22,[1920,1930,1953,1963],'#733629 #2f4a5c #4a5a38 #5a5a5a',[.1,1972]),
  model('street-bus-1930','bus','motor',7.14,2.6,.18,[1922,1930,1953,1963],'#335745 #7a3b2e #2f4a5c #6b6a48'),
  model('street-car-1960-a','car','motor',4.3,1.7,.32,[1952,1962,1982,1992],'#5c8085 #b9a987 #7d3b34 #8b9474',[.12,2004]),
  model('street-car-1960-b','car','motor',4.48,1.76,.28,[1952,1962,1982,1992],'#b59e73 #6b7f8c #a34f3c #59664f',[.1,2002]),
  model('street-lorry-1960','lorry','motor',6.55,2.48,.22,[1953,1962,1983,1993],'#386b78 #7a3b2e #56683f #b08d4a',[.1,2002]),
  model('street-bus-1960','bus','motor',10.58,2.96,.18,[1954,1963,1983,1992],'#8c3029 #35566b #5d6b45 #8a6a35'),
  model('street-car-1990-a','car','motor',3.83,1.8,.32,[1981,1991,NEVER,NEVER],'#3b5c82 #8a2f2c #d2cec2 #3f5d49'),
  model('street-car-1990-b','car','motor',4.59,1.84,.28,[1981,1991,NEVER,NEVER],'#858c8c #6d2d33 #c9c4b4 #2f4d57'),
  model('street-lorry-1990','lorry','motor',7.81,2.84,.22,[1982,1991,NEVER,NEVER],'#405e8c #8c3b33 #3f6b57 #c9a13f'),
  model('street-bus-1990','bus','motor',11.71,2.88,.18,[1983,1992,NEVER,NEVER],'#3d6b94 #3f6b57 #8c3b33 #c08a3a'),
  model('tram-horse-1900','tram','horse',8.97,2.16,0,[ALWAYS,ALWAYS,1905,1905],'#33546e #7a2f2a #3a5846',undefined,1.8),
  model('tram-electric-1905','tram','tram',8.12,2.28,0,[1905,1905,1932,1932],'#2b5447 #7a2f2a #5f6b3e'),
  model('tram-1930','tram','tram',9.9,2.24,0,[1932,1932,1962,1962],'#853329 #2f4f63 #66703f'),
  model('tram-1960','tram','tram',13.84,2.56,0,[1962,1962,1990,1990],'#4c6e87 #7a3a30 #3f6350'),
  model('tram-1990','tram','tram',26.1,2.41,0,[1990,1990,NEVER,NEVER],'#993d33 #3f6b57 #a07a35 #4a5f86')
];
const byId=new Map(trafficModels.map(item=>[item.id,item]));
export const trafficModel=(id:string):TrafficModel=>{const found=byId.get(id);if(!found)throw new Error(`Unknown street vehicle: ${id}`);return found;};

/** Static pieces of a tram line. `reachM`: the wire hangs this far in front of the mast. */
export const TRAM_FIXTURES=Object.freeze({track:'tram-track-straight',trackLengthM:10,stop:'tram-stop-sign',wireHeightM:5.5,
  poles:[{id:'tram-pole-1905',from:1905,reachM:2.55},{id:'tram-pole-1960',from:1958,reachM:2.85}] as const});
/** Every model the traffic may draw. */
export const trafficAssetIds:readonly string[]=[...trafficModels.map(item=>item.id),TRAM_FIXTURES.track,TRAM_FIXTURES.stop,...TRAM_FIXTURES.poles.map(pole=>pole.id)];

/** How common a model is in a year, 0..1 of its own period's numbers. Periods blend over about ten years. */
export function eraWeight(item:TrafficModel,year:number):number {
  const [first,full,fade,gone]=item.years;if(year<first)return 0;
  if(year<full)return (year-first+1)/(full-first+1);
  if(year<=fade)return 1;
  const rest=item.linger?.[0]??0;
  if(year<gone)return 1-(1-rest)*(year-fade)/(gone-fade);
  return item.linger&&year<=item.linger[1]?rest:0;
}

/** At most `limit` street vehicles a town shows in one year: the commonest of every kind first,
 * then the commonest of what is left. Each comes with its share of the traffic. */
export function trafficMix(year:number,limit=4,prefer:(id:string)=>number=()=>0):{model:TrafficModel;weight:number}[] {
  const all=trafficModels.filter(item=>item.kind!=='tram').map(item=>({model:item,weight:item.share*eraWeight(item,year)})).filter(entry=>entry.weight>.004)
    .sort((a,b)=>b.weight-a.weight||prefer(b.model.id)-prefer(a.model.id)||a.model.id.localeCompare(b.model.id));
  const chosen:typeof all=[];
  for(const entry of all)if(chosen.length<limit&&!chosen.some(other=>other.model.kind===entry.model.kind))chosen.push(entry);
  for(const entry of all)if(chosen.length<limit&&!chosen.includes(entry))chosen.push(entry);
  const total=chosen.reduce((sum,entry)=>sum+entry.weight,0)||1;
  return chosen.map(entry=>({model:entry.model,weight:entry.weight/total})).sort((a,b)=>b.weight-a.weight||a.model.id.localeCompare(b.model.id));
}

/** The tram cars of a year: the current type, and the type before it for six years after a change. */
export function tramModels(year:number):TrafficModel[] {
  const trams=trafficModels.filter(item=>item.kind==='tram'),current=trams.filter(item=>year>=item.years[0]&&year<item.years[3]).at(-1)??trams.at(-1)!;
  const before=trams[trams.indexOf(current)-1];
  return before&&year<current.years[0]+6?[current,before]:[current];
}
/** The mast that carries the wire in a year; none while the tram is drawn by horses. */
export const tramPole=(year:number)=>year<1905?null:TRAM_FIXTURES.poles.filter(pole=>year>=pole.from).at(-1)??TRAM_FIXTURES.poles[0];

/** Metres per second by class and stretch of road. `turn`: a corner at a junction · `loop`: turning round at a dead end. */
export type RoadPace='main'|'lane'|'track'|'turn'|'loop';
const PACE:Readonly<Record<TrafficClass,Readonly<Record<RoadPace,number>>>>={
  walk:{main:1.55,lane:1.45,track:1.4,turn:1.1,loop:.8},
  horse:{main:3,lane:2.6,track:2.4,turn:1.6,loop:.9},
  motor:{main:8.3,lane:5.6,track:4.6,turn:2.6,loop:1.3},
  tram:{main:6.6,lane:5,track:4.4,turn:2.4,loop:1.2}
};
/** Speed of a vehicle on a stretch. Nothing is faster than 30 km/h in town; early motor cars, buses and lorries are slower. */
export function paceOf(item:TrafficModel,pace:RoadPace,year:number,paved:boolean):number {
  let speed=PACE[item.speed][pace];
  if(item.kind==='handcart')speed*=.82;
  if(item.speed==='motor'){if(year<1950)speed*=.78;if(item.kind==='bus'||item.kind==='lorry')speed*=.86;if(!paved)speed=Math.min(speed,5.2);}
  return Math.min(speed,30/3.6);
}
