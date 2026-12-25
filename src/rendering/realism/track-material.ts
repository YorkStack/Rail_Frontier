// Owner C (terrain detail, track materials). Technique 2, track part.
// Step-0 state: the previous flat materials, created per track edge exactly as before.
import * as THREE from 'three';
import type {RealismShared} from './shared.js';

export interface TrackMaterials {rail:THREE.Material;ballast:THREE.Material;sleeper:THREE.Material;bridge:THREE.Material}

/** Called by createTrack() for every track edge. `shared` is undefined in Node tests and
 * tools. Today each call returns fresh materials that FjordRenderer disposes together with
 * the track group. If you cache materials per `shared` instead, release them in
 * `disposeTrackMaterials` and make sure a disposed material is recreated on next use. */
export function createTrackMaterials(_shared?:RealismShared):TrackMaterials {
  return {
    rail:new THREE.MeshStandardMaterial({color:'#647474',roughness:.5,metalness:.65}),
    ballast:new THREE.MeshStandardMaterial({color:'#827c6e',roughness:1}),
    sleeper:new THREE.MeshStandardMaterial({color:'#4e5145'}),
    bridge:new THREE.MeshStandardMaterial({color:'#3e534f',roughness:.8,metalness:.2})
  };
}

/** Called once when the scene's realism pipeline is disposed. */
export function disposeTrackMaterials(_shared:RealismShared):void {}
