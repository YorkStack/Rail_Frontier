// Streets of the towns: gives every road the surface of its era and places street furniture.
// The mesh itself belongs to FjordRenderer's town group (../settlement-roads.ts); this
// technique knows the date and the graphics tier. It works only when the world changed.
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import {currentYear} from '../../simulation/calendar.js';
import {dressVillageRoads,villageRoadsOf} from '../settlement-roads.js';
import {disposeRoadSurfaces} from '../town/roads-material.js';

export function createRoads(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  let rebuilds=0;
  return {
    worldChanged(state,paths){const group=villageRoadsOf(paths.paths);if(group&&dressVillageRoads(group,{year:currentYear(state)}))rebuilds++;},
    diagnostics:()=>({rebuilds}),
    dispose(){disposeRoadSurfaces();}
  };
}
