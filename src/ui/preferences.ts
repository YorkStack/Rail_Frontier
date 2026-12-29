import {resolveLanguage,setCurrencyDisplay,type CurrencyDisplay,type Language} from '../i18n/index.js';
import {defaultGraphicsPreset,graphicsPresets,isGraphicsPresetId,resolveGraphicsQuality,type GraphicsQuality} from '../rendering/graphics-quality.js';
export const uiScales=[1,1.25,1.5] as const;
export type UiScale=typeof uiScales[number];
export type UiLanguage=Language;
export interface PresentationPreferences {uiScale:UiScale;language:UiLanguage;currency:CurrencyDisplay}
export interface PreferenceStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}

const key='rail-frontier:presentation:v1';
const languageFrom=resolveLanguage;
const scaleFrom=(value:unknown):UiScale=>uiScales.includes(value as UiScale)?value as UiScale:1;

export function readPresentationPreferences(storage:PreferenceStorage|null,browserLanguage:string):PresentationPreferences {
  const defaults:PresentationPreferences={uiScale:1,language:languageFrom(browserLanguage),currency:'regional'};
  if(!storage)return defaults;
  try {
    const raw=storage.getItem(key);if(!raw)return defaults;const parsed=JSON.parse(raw) as {uiScale?:unknown;language?:unknown;currency?:unknown};
    return {uiScale:scaleFrom(parsed.uiScale),language:typeof parsed.language==='string'?resolveLanguage(parsed.language):defaults.language,currency:parsed.currency==='euro'?'euro':'regional'};
  } catch{return defaults;}
}

export function writePresentationPreferences(storage:PreferenceStorage|null,preferences:PresentationPreferences):boolean {
  if(!storage)return false;try{storage.setItem(key,JSON.stringify(preferences));return true;}catch{return false;}
}

export function applyPresentationPreferences(root:HTMLElement,preferences:PresentationPreferences):void {
  setCurrencyDisplay(preferences.currency);root.style.setProperty('--ui-scale',String(preferences.uiScale));root.lang=preferences.language;root.dataset.uiScale=String(preferences.uiScale);
}


const graphicsKey='rail-frontier:graphics:v1';
/** Graphics quality is a device preference: it lives beside the UI scale in localStorage
 * and never enters a save. Unknown or missing values resolve to the default preset. */
export function readGraphicsQuality(storage:PreferenceStorage|null):GraphicsQuality {
  if(!storage)return graphicsPresets[defaultGraphicsPreset];
  try {const raw=storage.getItem(graphicsKey);return raw?resolveGraphicsQuality(JSON.parse(raw)):graphicsPresets[defaultGraphicsPreset];}
  catch{return graphicsPresets[defaultGraphicsPreset];}
}
export function writeGraphicsQuality(storage:PreferenceStorage|null,quality:GraphicsQuality):boolean {
  if(!storage)return false;try{storage.setItem(graphicsKey,JSON.stringify(quality));return true;}catch{return false;}
}
/** `?gfx=low|medium|high` overrides the stored preference for one page load without
 * writing it back. Browser tests use it to pin a tier. */
export function graphicsQualityFromQuery(search:string,stored:GraphicsQuality):GraphicsQuality {
  const requested=new URLSearchParams(search).get('gfx');return isGraphicsPresetId(requested)?graphicsPresets[requested]:stored;
}
