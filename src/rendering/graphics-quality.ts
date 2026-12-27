/** Player graphics settings. Pure data: this file must not import Three.js so that
 * preferences, Node tests and the UI can use it. Stored in UI preferences, never in a save. */
export const graphicsTiers=['off','low','medium','high'] as const;
export type GraphicsTier=typeof graphicsTiers[number];
export const graphicsPresetIds=['low','medium','high'] as const;
export type GraphicsPresetId=typeof graphicsPresetIds[number];
export type GraphicsPreset=GraphicsPresetId|'custom';
/** `works`: machinery, cranes, signals and smoke at production sites. Low = static, medium = motion with half the smoke, high = everything.
 * `traffic`: street vehicles and trams in the towns. Low = a few parked vehicles, medium = half the vehicles, high = all. */
export const graphicsTechniques=['terrainDetail','foliageCards','groundCover','shadows','translucency','reflection','water','atmosphere','bloom','works','traffic'] as const;
export type GraphicsTechnique=typeof graphicsTechniques[number];
export type GraphicsQuality=Readonly<{preset:GraphicsPreset}&Record<GraphicsTechnique,GraphicsTier>>;

const preset=(id:GraphicsPresetId,off:readonly GraphicsTechnique[]=[]):GraphicsQuality=>Object.freeze({preset:id,...Object.fromEntries(graphicsTechniques.map(key=>[key,off.includes(key)?'off':id])) as Record<GraphicsTechnique,GraphicsTier>});

/** `low` is the reference image from before the realism work: every technique keeps its
 * previous behaviour, and the three techniques without a previous behaviour are off. */
export const graphicsPresets:Readonly<Record<GraphicsPresetId,GraphicsQuality>>=Object.freeze({
  low:preset('low',['groundCover','reflection','bloom']),
  medium:preset('medium'),
  high:preset('high')
});
export const defaultGraphicsPreset:GraphicsPresetId='high';

export const isGraphicsPresetId=(value:unknown):value is GraphicsPresetId=>graphicsPresetIds.includes(value as GraphicsPresetId);
const isTier=(value:unknown):value is GraphicsTier=>graphicsTiers.includes(value as GraphicsTier);
export function withPreset(id:GraphicsPresetId):GraphicsQuality {return graphicsPresets[id];}

/** Accepts a preset name, a stored quality object or garbage; always returns a complete quality. */
export function resolveGraphicsQuality(raw:unknown,fallback:GraphicsPresetId=defaultGraphicsPreset):GraphicsQuality {
  if(isGraphicsPresetId(raw))return graphicsPresets[raw];
  if(typeof raw!=='object'||raw===null)return graphicsPresets[fallback];
  const record=raw as Record<string,unknown>,base=graphicsPresets[isGraphicsPresetId(record.preset)?record.preset:fallback];
  if(record.preset!=='custom')return base;
  return Object.freeze({preset:'custom' as const,...Object.fromEntries(graphicsTechniques.map(key=>[key,isTier(record[key])?record[key]:base[key]])) as Record<GraphicsTechnique,GraphicsTier>});
}

/** 0 for off, 1/2/3 for low/medium/high. Convenient as a shader uniform. */
export const tierLevel=(tier:GraphicsTier):number=>graphicsTiers.indexOf(tier);
export const tierAtLeast=(tier:GraphicsTier,minimum:GraphicsTier):boolean=>tierLevel(tier)>=tierLevel(minimum);
