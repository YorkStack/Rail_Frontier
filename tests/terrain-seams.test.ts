import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createConstructionPractice} from '../src/application/construction-practice.js';
import {RailFrontierGame} from '../src/application/game.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameState} from '../src/domain/model.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {compileCurve,sampleDistance} from '../src/rail/geometry.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {terrainMesh} from '../src/rendering/terrain-mesh.js';
import {norwayBiome} from '../src/world/biome.js';
import {EngineeredTerrain} from '../src/world/engineered-terrain.js';
import {cutHeight,fillHeight} from '../src/world/earthwork-surface.js';

type Lesson='valley'|'inlet'|'ridge'|'highland';
function builtLesson(id:Lesson):{states:GameState[];base:ReturnType<ReturnType<typeof campaignContentRegistry.resolve>['worldGenerator']['generate']>} {
  const state=createConstructionPractice(id),base=campaignContentRegistry.resolve(state).worldGenerator.generate(state.world),game=new RailFrontierGame(state,base);
  const ports=state.stations.map((station,index)=>{if(station.layout.kind!=='single-platform')throw new Error('No platform');const port=station.layout.ports[index===0?1:0]!;return {point:state.railway.nodes.find(node=>node.id===port.nodeId)!.position,outward:port.outward};});
  const choices=evaluateCorridorAlternatives(generateWishCandidates({anchors:ports.map(port=>port.point),terrain:game.terrain,trackClass:trackClasses.local,maxOffsetM:300,tangents:{start:ports[0]!.outward,end:{x:-ports[1]!.outward.x,z:-ports[1]!.outward.z}}}),game.terrain,trackClasses.local,true);
  return {base,states:choices.map(choice=>{const build=new RailFrontierGame(state,base),result=build.dispatch({sequence:state.operations.lastCommandSequence+1,command:{type:'buildAlignment',curves:choice.curves,from:{position:choice.curves[0]!.p0},to:{position:choice.curves.at(-1)!.p3},quotedCost:choice.cost,expectedRevision:state.railway.revision,trackClassId:'local'}});assert.equal(result.ok,true,JSON.stringify(result));return structuredClone(build.snapshot()) as GameState;})};
}
const neighbours=[[1,0],[-1,0],[0,1],[0,-1]] as const;
/** Height difference across every seam between an engineered patch and natural ground. */
function seams(terrain:EngineeredTerrain):{x:number;z:number;nx:number;nz:number;patch:number;ground:number}[] {
  const cells=terrain.affectedCellKeys(),{cellM}=terrain,result:ReturnType<typeof seams>=[];
  for(const key of cells){const [ix,iz]=key.split(':').map(Number) as [number,number];for(const [nx,nz] of neighbours){
    if(cells.has(`${ix+nx}:${iz+nz}`))continue;
    for(let step=0;step<=40;step++){const along=step/40*cellM,x=ix*cellM+(nx?nx>0?cellM:0:along),z=iz*cellM+(nz?nz>0?cellM:0:along);result.push({x,z,nx,nz,patch:terrain.elevationInCell(x,z,ix,iz),ground:terrain.base.sample(x,z).elevationM});}
  }}
  return result;
}

for(const id of ['valley','inlet','ridge','highland'] as const)test(`${id}: earthworks run out into the hillside without a step`,()=>{
  const {states,base}=builtLesson(id);assert.ok(states.length>=2);
  for(const state of states){
    const terrain=new EngineeredTerrain(base,state.operations.terrain),found=seams(terrain);assert.ok(found.length>0);
    assert.ok(state.operations.terrain.operations.every(operation=>operation.kind==='station-pad'||operation.version===2));
    const worst=Math.max(...found.map(seam=>Math.abs(seam.patch-seam.ground)));assert.ok(worst<.001,`${id}: step of ${worst.toFixed(3)} m`);
    for(const edge of state.railway.edges){const track=compileCurve(edge.curve);for(const span of state.operations.infrastructure[edge.id]!.spans)for(let at=span.startM+1;at<span.endM-1;at+=3){
      const rail=sampleDistance(track,at),ground=terrain.sample(rail.x,rail.z).elevationM;
      // The rock face over a portal leans across one surface triangle; the portal opening is cut out of it.
      const portal=state.operations.infrastructure[edge.id]!.spans.some(other=>other.kind==='tunnel'&&at>other.startM-8&&at<other.endM+8);
      if(span.kind==='ground'&&!portal)assert.ok(ground<rail.y-.2,`${id} ${edge.id}: ground ${(ground-rail.y).toFixed(2)} m from the railhead at ${at.toFixed(0)} m`);
      if(span.kind==='tunnel'&&at>span.startM+10&&at<span.endM-10)assert.ok(ground>rail.y+8,`${id} ${edge.id}: tunnel uncovered at ${at.toFixed(0)} m`);
    }}
    assert.deepEqual(deserialize(serialize(state)).operations.terrain,state.operations.terrain);
  }
});

test('slopes are never steeper than their profile and natural ground inside them is untouched',()=>{
  assert.equal(cutHeight(0),0);assert.equal(fillHeight(0),0);assert.equal(cutHeight(5),5);assert.equal(fillHeight(9),6);
  for(let x=0;x<48;x+=.5){assert.ok(cutHeight(x+.5)>cutHeight(x)&&fillHeight(x+.5)>fillHeight(x));assert.ok(cutHeight(x+.5)-cutHeight(x)<=1.2501&&fillHeight(x+.5)-fillHeight(x)<=1.2501);}
});

test('earthworks of an older save keep their surface; rock faces close its steps on screen',()=>{
  const {states,base}=builtLesson('highland'),state=structuredClone(states[0]!);
  for(const operation of state.operations.terrain.operations)if(operation.kind==='alignment')operation.version=1;
  const saved=deserialize(serialize(state));assert.deepEqual(saved.operations.terrain,state.operations.terrain);
  const terrain=new EngineeredTerrain(base,saved.operations.terrain),mesh=terrainMesh(terrain,norwayBiome);mesh.updateMatrixWorld(true);(mesh.material as THREE.Material).side=THREE.FrontSide;
  const steps=seams(terrain).filter(seam=>Math.abs(seam.patch-seam.ground)>1);assert.ok(steps.length>0,'fixture has steps');
  let checked=0;for(let index=0;index<steps.length;index+=Math.ceil(steps.length/60)){
    const {x,z,nx,nz,patch,ground}=steps[index]!,out=patch>ground?1:-1,ray=new THREE.Raycaster(new THREE.Vector3(x+nx*out*.02+nz*.013,(patch+ground)/2,z+nz*out*.02+nx*.013),new THREE.Vector3(-nx*out,0,-nz*out),0,.05);
    if(Math.abs((x+nz*.013)%terrain.cellM)>.1||Math.abs((z+nx*.013)%terrain.cellM)>.1){assert.ok(ray.intersectObject(mesh).length>0,`open step at ${x.toFixed(1)}, ${z.toFixed(1)}`);checked++;}
  }
  assert.ok(checked>20);
  // The drawn triangles and the surveyed surface agree on both sides of the border.
  for(const seam of seams(terrain).filter((_,index)=>index%97===0))for(const side of [-1,1]){
    const x=seam.x+seam.nx*side*.7+seam.nz*.31,z=seam.z+seam.nz*side*.7+seam.nx*.31,hit=new THREE.Raycaster(new THREE.Vector3(x,3000,z),new THREE.Vector3(0,-1,0)).intersectObject(mesh)[0];
    assert.ok(hit&&Math.abs(hit.point.y-terrain.sample(x,z).elevationM)<.001);
  }
  mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();
});
