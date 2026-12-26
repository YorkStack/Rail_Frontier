/**
 * Regenerates src/content/norway-preview-line.ts, the authored line of the Norway preview company.
 * It plans once with the game's own pieces, as "Suggest a route" does: terrain sketch between the
 * platform ends, wish corridor, vertical profile, certificate and live quote (local class).
 * Usage: `npx tsx tools/author-preview-line.ts` compares the options, `-- write` also writes the file.
 */
import {writeFileSync} from 'node:fs';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {createNorwayGameState} from '../src/content/industries.js';
import {norway} from '../src/content/norway.js';
import {previewPlatforms} from '../src/content/norway-preview-line.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {CubicCurve,Vec3} from '../src/domain/model.js';
import {evaluateCorridorAlternatives,type CorridorAlternative} from '../src/rail/corridor-alternatives.js';
import {surveyStationSite} from '../src/rail/station-layout.js';
import {terrainFollowingSketch} from '../src/rail/terrain-sketch.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';

const world=norwayV3WorldGenerator.generate(norway.world),game=new RailFrontierGame(createNorwayGameState(norway),world,{initialSpeed:0}),{local}=trackClasses,{maxGrade,minRadiusM}=local.constraints;
const dispatch=(command:GameCommand)=>{const result=game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});if(!result.ok)throw new Error(result.reason);};
for(const [index,{classId,directionDeg}] of previewPlatforms.entries()){
  const definition=stationDefinition(classId)!,{x,z}=norway.towns[index]!.position,orientationRad=directionDeg*Math.PI/180,site=surveyStationSite(game.terrain,{x,z},orientationRad,definition.platformLengthM);
  dispatch({type:'placeStation',classId,position:{x,z},orientationRad,expectedRevision:game.snapshot().railway.revision,quotedCost:definition.purchaseCost+site.earthworkCost});
}
const state=game.snapshot(),port=(index:number,key:'a'|'b')=>{const layout=state.stations[index]!.layout;if(layout.kind!=='single-platform')throw new Error('No platform');const found=layout.ports.find(item=>item.key===key)!;return {point:state.railway.nodes.find(node=>node.id===found.nodeId)!.position,outward:found.outward};};

function plan(leg:number,via:readonly (readonly [number,number])[]):CorridorAlternative[] {
  const from=port(leg,'b'),to=port(leg+1,'a'),end={x:-to.outward.x,z:-to.outward.z},stops:Vec3[]=[from.point,...via.map(([x,z])=>({x,z,y:world.sample(x,z).elevationM})),to.point],anchors:Vec3[]=[];
  for(let i=1;i<stops.length;i++){
    const sketch=terrainFollowingSketch({from:stops[i-1]!,to:stops[i]!,terrain:game.terrain,maxGrade,minRadiusM,...(i===1?{startDirection:from.outward}:{}),...(i===stops.length-1?{endDirection:end}:{})}),points=sketch?.points??[stops[i-1]!,stops[i]!];
    anchors.push(...(i===1?points:points.slice(1)));
  }
  return evaluateCorridorAlternatives(generateWishCandidates({anchors,terrain:game.terrain,trackClass:local,maxOffsetM:300,tangents:{start:from.outward,end}}),game.terrain,local,true);
}
// Granli to Fjellhavn: both slopes of the hollow near x 6600, z 6350.
const options={sundvikToGranli:plan(0,[]),southWestSlope:plan(1,[]),northEastSlope:plan(1,[[7050,6200]])};
for(const [name,list] of Object.entries(options))for(const item of list)console.log(name,item.id,`${item.lengthM.toFixed(0)} m`,`${(item.cost/1e8).toFixed(2)} M NOK`,`${(item.maxGrade*100).toFixed(1)} %`,`radius ${item.minimumRadiusM.toFixed(0)} m`,`bridge ${item.basis!.bridgeM.toFixed(0)} m`,`tunnel ${item.basis!.tunnelM.toFixed(0)} m`,`cutting ${item.basis!.maxCuttingM.toFixed(1)} m`);
if(process.argv.includes('write')){
  const triple=(p:Vec3)=>`[${[p.x,p.y,p.z].map(value=>Number(value.toFixed(4))).join(',')}]`,section=(name:string,curves:readonly CubicCurve[])=>`\nexport const ${name}:AuthoredSection={start:${triple(curves[0]!.p0)},curves:[\n${curves.map(curve=>`  [${triple(curve.p1)},${triple(curve.p2)},${triple(curve.p3)}]`).join(',\n')}\n]};\n`;
  writeFileSync('src/content/norway-preview-line.ts',`/** The commissioned first line of the Norway preview company, frozen as authored data.
 *
 * Planned once by tools/author-preview-line.ts with the game's own planner; nothing is searched at
 * start-up. Between Granli and Fjellhavn the line rounds the valley hollow on its sunny north-east
 * side and crosses a side valley on one low bridge. The south-west side would be cheaper, but it
 * lies in the shade of the ridge and stays about 20 m higher. tests/norway-preview.test.ts
 * certifies the curves again.
 *
 * Format: the start point, then two control points and the end point per cubic curve, metres. */
type Point=readonly [x:number,y:number,z:number];
export interface AuthoredSection {readonly start:Point;readonly curves:readonly (readonly [Point,Point,Point])[]}

/** Platform directions in degrees. They lie along the valley, so the line leaves each town straight. */
export const previewPlatforms=${`[{classId:'rural-halt',directionDeg:55},{classId:'town-station',directionDeg:54},{classId:'rural-halt',directionDeg:50}]`} as const;
${section('sundvikToGranli',options.sundvikToGranli[0]!.curves)}${section('granliToFjellhavn',options.northEastSlope[0]!.curves)}`);
}
