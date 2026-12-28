import {ContentRegistry} from '../content/registry.js';
import {previewStationAccess,type StationAccessRequest,type StationAccessPreview} from '../application/station-access-preview.js';
import {EngineeredTerrain} from '../world/engineered-terrain.js';
import {suggestStation} from '../ui/suggest-station.js';
import {trackClasses} from '../content/track-classes.js';
import type {GameState} from '../domain/model.js';
import type {SuggestedStationSite} from '../rail/station-layout.js';

/** Where should the station of this town stand? Slower than a frame allows, so it is asked here. */
export interface StationSuggestRequest {kind:'suggest';requestId:number;state:GameState;townIndex:number;platformLengthM:number}
const context=self as unknown as {onmessage:((event:MessageEvent<StationAccessRequest|StationSuggestRequest>)=>void)|null;postMessage(value:{result:StationAccessPreview}|{site:SuggestedStationSite|null}|{requestId:number;error:string}):void};
context.onmessage=event=>{const request=event.data;try{
  const base=new ContentRegistry().resolve(request.state).worldGenerator.generate(request.state.world);
  if('kind' in request){
    const {state}=request,at=(index:number)=>{const station=state.stations.find(item=>item.townId===state.towns[index]!.id);return station?state.railway.nodes.find(node=>node.id===station.nodeId)?.position??null:null;};
    context.postMessage({site:suggestStation(new EngineeredTerrain(base,state.operations.terrain),state.towns,request.townIndex,request.platformLengthM,trackClasses.local.constraints,at)});
  }else context.postMessage({result:previewStationAccess(request,base)});
}catch(error){context.postMessage({requestId:request.requestId,error:error instanceof Error?error.message:String(error)});}};
