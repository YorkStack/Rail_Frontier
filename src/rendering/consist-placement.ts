/** Where the centre of a rendered consist sits along its path.
 *
 * `originM` is the simulated train position measured from the start of the path, `totalM` the path length.
 * The centre follows the simulation, so a train stopped at a station straddles the stop point instead of
 * hanging behind it. Near a path end the consist may use `runout` metres of straight track that continue
 * past that end (the other half of a platform track). Where less track exists, the whole consist is held
 * back on the rails rather than being telescoped into one point or pushed into the landscape. */
export function consistCentre(originM:number,totalM:number,consistLengthM:number,runoutStartM:number,runoutEndM:number):number {
  const half=consistLengthM/2;let centre=originM;
  if(centre-half<0)centre=Math.max(centre,half-Math.min(half,Math.max(0,runoutStartM)));
  if(centre+half>totalM)centre=Math.min(centre,totalM+Math.min(half,Math.max(0,runoutEndM))-half);
  return centre;
}

/** Signed offsets of each vehicle centre from the consist centre, locomotive first (positive = ahead). */
export function vehicleOffsets(lengthsM:readonly number[],gapM=.6):number[] {
  const total=lengthsM.reduce((sum,length)=>sum+length,0)+gapM*Math.max(0,lengthsM.length-1);let front=total/2;
  return lengthsM.map(length=>{const centre=front-length/2;front-=length+gapM;return centre;});
}
