import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bestStationOrientation,suggestedStationOrientation} from '../src/rail/station-layout.js';
import {Heightfield} from '../src/world/terrain.js';
import {openingWorld,planLikeInterface,shiftedSketch} from './opening-fixture.js';

/** 6 × 6 km at 25 m. */
const land=(height:(x:number,z:number)=>number)=>{const size=241,spacing=25,heights=new Float64Array(size*size);for(let z=0;z<size;z++)for(let x=0;x<size;x++)heights[z*size+x]=height(x*spacing,z*spacing);return new Heightfield(size,size,spacing,heights);};

test('a suggested halt turns toward its partner unless the ground forbids it',()=>{
  const flat=land(()=>20),position={x:3000,z:3000};
  // Compass-like station angles: 0 = +z, 90° = +x.
  assert.ok(Math.abs(suggestedStationOrientation(flat,position,90,{x:5000,z:3000})!-Math.PI/2)<1e-9);
  assert.ok(Math.abs(suggestedStationOrientation(flat,position,90,{x:3000,z:500})!)<1e-9);
  assert.equal(suggestedStationOrientation(flat,position,90,null),bestStationOrientation(flat,position,90));
  // On a steep slope the platform stays along the contour (+z here) although the partner lies up the slope.
  const slope=land(x=>20+x*.2);
  assert.ok(Math.abs(suggestedStationOrientation(slope,position,90,{x:5000,z:3000})!)<1e-9);
});

const tyne=openingWorld('tyne');
for(const shift of [0,60,-150,250])
test(`Tyne & Wear: the line dragged ${shift} m sideways certifies in the drawn corridor`,()=>{
  const plan=planLikeInterface(tyne,shiftedSketch(tyne,shift));
  assert.ok(plan.alternatives.length>0,'a route is found');assert.equal(plan.wide,false,'without the 300 m retry');
  assert.ok(plan.chosen!.cost<300_000_000,`costs ${plan.chosen!.cost/100}`);
});

test('Tyne & Wear: both suggested halts lie within 45° of the line between them',()=>{
  const stations=tyne.state.stations,centre=(index:number)=>tyne.state.railway.nodes.find(node=>node.id===stations[index]!.nodeId)!.position,bearing=Math.atan2(centre(1).z-centre(0).z,centre(1).x-centre(0).x);
  for(const station of stations){if(station.layout.kind!=='single-platform')throw new Error('No platform');const out=station.layout.ports[0]!.outward;assert.ok(Math.abs(Math.cos(Math.atan2(out.z,out.x)-bearing))>Math.cos(Math.PI/4),`${station.id} lies across the line`);}
});
