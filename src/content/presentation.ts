import type {BiomeDefinition} from '../world/profiles.js';
import type {Vec3} from '../domain/model.js';

export interface CameraPreset {
  readonly targetXZ:Readonly<{x:number;z:number}>;
  readonly offset:Readonly<Vec3>;
}

/** Visual content selected with a campaign save; simulation state stays renderer-agnostic. */
export interface CampaignPresentation {
  readonly id:string;
  readonly rendererId:string;
  readonly assetManifestUrl:string|null;
  readonly assetRoles:Readonly<{station?:string;bridgeSpan?:string;tunnelPortal?:string}>;
  readonly biome:Readonly<BiomeDefinition>;
  readonly cameraPresets:Readonly<Record<string,CameraPreset>>;
  readonly entryCameraId:string;
  readonly cameraSweep:readonly string[];
  /** Optional time of day and haze. Presentation content only: never part of a save.
   * Sun azimuth is a compass bearing (0 = north/−Z, 90 = east/+X). Omitted values fall
   * back to the biome lighting; an omitted block keeps the classic midday look. */
  readonly atmosphere?:Readonly<{
    timeOfDay:'day'|'golden-hour'|'dusk';sunAzimuthDeg:number;sunElevationDeg:number;
    sunColor?:string;sunIntensity?:number;skyColor?:string;groundColor?:string;hazeColor?:string;
    hazeBaseM?:number;hazeFalloffM?:number;windowGlow?:number;
    /** Sky dome colours. Horizon doubles as the distance-fog colour. */
    zenithColor?:string;horizonColor?:string;
    /** Colour seen below the horizon past the map edge (distant sea or land under haze). */
    distantGroundColor?:string;
    /** Height haze per metre at `hazeBaseM` (typical 0.0001 to 0.0006). */
    hazeDensity?:number;
    /** Multiplier on the classic distance fog density, 1 = unchanged. */
    distanceFogScale?:number;
    /** Hemisphere fill intensity (classic 2.1) and cloud cover 0..1. */
    fillIntensity?:number;cloudCover?:number;
  }>;
  readonly proceduralScenery:'norway-fallback'|'southwest-study'|'rhine'|'tyne';
}
