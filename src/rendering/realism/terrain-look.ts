// Owner C. Art direction of the realistic terrain per biome: albedo and thresholds only.
// World data (heights, masks, palettes in ../../world) is never changed by these values.
import * as THREE from 'three';
import type {BiomeDefinition} from '../../world/profiles.js';

/** Order of `colors`; the shader reads them as rtPal[0..11]. */
export const terrainLookSlots=['meadow','dryGrass','lushGrass','forestFloor','heath','rock','darkRock','scree','soil','shore','snow','moss'] as const;
export interface TerrainLook {
  readonly colors:Readonly<Record<typeof terrainLookSlots[number],string>>;
  /** Metres: heath starts, heath complete, snow line, half width of the snow transition. */
  readonly altitude:readonly [number,number,number,number];
  /** Field patchwork: strength near settlements, strength on open lowland, parcel length and width in metres. */
  readonly fields:readonly [number,number,number,number];
  /** Scales the rock mask: below 1 the slopes keep more turf and scrub. */
  readonly rockiness:number;
}
const NEVER=1e6;

const norway:TerrainLook={
  colors:{meadow:'#6b7c48',dryGrass:'#92895a',lushGrass:'#506639',forestFloor:'#414d2d',heath:'#746549',rock:'#96958f',darkRock:'#5b5d5a',scree:'#9a968b',soil:'#776650',shore:'#8f897a',snow:'#edf1f4',moss:'#5d6b33'},
  altitude:[430,860,1035,95],fields:[.85,0,118,64],rockiness:1
};
const rhine:TerrainLook={
  colors:{meadow:'#7c8c4e',dryGrass:'#a89d60',lushGrass:'#5c7539',forestFloor:'#4a5631',heath:'#8a7d55',rock:'#8d877b',darkRock:'#57534e',scree:'#96897a',soil:'#84694c',shore:'#a0957c',snow:'#edf1f4',moss:'#5f6d35'},
  altitude:[NEVER,NEVER*2,NEVER,100],fields:[1,.95,330,170],rockiness:0.74
};
const tyne:TerrainLook={
  colors:{meadow:'#778a50',dryGrass:'#a39c69',lushGrass:'#597341',forestFloor:'#4b5836',heath:'#80704f',rock:'#918d7f',darkRock:'#5d5a50',scree:'#958f7f',soil:'#77634d',shore:'#b5a888',snow:'#edf1f4',moss:'#5f6d38'},
  altitude:[130,250,NEVER,100],fields:[1,1,300,190],rockiness:0.8
};
/** Desert slots reuse the names: meadow = dust, dryGrass = pale sand, lushGrass = scrub, forestFloor = red soil. */
const southwest:TerrainLook={
  colors:{meadow:'#9c8067',dryGrass:'#b3a084',lushGrass:'#66694f',forestFloor:'#8a5a45',heath:'#84705a',rock:'#95674f',darkRock:'#4d352e',scree:'#937963',soil:'#786251',shore:'#b5a084',snow:'#f0e6d8',moss:'#7d7a58'},
  altitude:[NEVER,NEVER*2,NEVER,100],fields:[0,0,300,200],rockiness:1
};

export function terrainLook(profile:Readonly<BiomeDefinition>):TerrainLook {
  return profile.id==='southwest'?southwest:profile.id==='rhine'?rhine:profile.id==='tyne'?tyne:norway;
}

/** Uniform values in the working colour space. Five strata colours are always supplied. */
export function terrainLookUniforms(profile:Readonly<BiomeDefinition>) {
  const look=terrainLook(profile);
  return {
    rtPal:{value:terrainLookSlots.map(slot=>new THREE.Color(look.colors[slot]))},
    rtStrata:{value:['#6d4035','#935d48','#aa8b6c','#784a3d','#977259'].map(color=>new THREE.Color(color))},
    rtAltitude:{value:new THREE.Vector4(...look.altitude)},
    rtFields:{value:new THREE.Vector4(...look.fields)},rtRockiness:{value:look.rockiness}
  };
}
