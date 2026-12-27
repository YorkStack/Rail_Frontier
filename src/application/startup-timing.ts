/** Phase timings of a session start or switch, for the loading indicator's diagnostics and the tests.
 * Each phase also becomes a `performance.measure` named `rf:<phase>`, so a browser profile shows them. */
export interface PhaseTiming {name:string;ms:number}
let phases:PhaseTiming[]=[];
const now=():number=>typeof performance==='undefined'?Date.now():performance.now();
export function resetPhaseTimings():void {phases=[];}
export function phaseTimings():PhaseTiming[] {return phases.map(phase=>({...phase}));}
function record(name:string,started:number):void {
  const ms=now()-started,existing=phases.find(phase=>phase.name===name);if(existing)existing.ms+=ms;else phases.push({name,ms});
  if(typeof performance!=='undefined'&&typeof performance.measure==='function'){try{performance.measure(`rf:${name}`,{start:started,duration:ms});}catch{/* older engines without the options form */}}
}
/** Runs `work` and adds its duration to phase `name`; repeated names accumulate. With `since`, the phase began at that `performance.now()` value (for spans that contain awaits). */
export function timed<T>(name:string,work:()=>T,since?:number):T {const started=since??now();try{return work();}finally{record(name,started);}}
export async function timedAsync<T>(name:string,work:()=>Promise<T>):Promise<T> {const started=now();try{return await work();}finally{record(name,started);}}
