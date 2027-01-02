/** Counter-based randomness for weather and events: a number depends only on seed, day, channel and index, never on how
 * many numbers were drawn before. Nothing the player does can shift it, and a loaded game continues identically. */
const mix=(value:number):number=>{
  let h=value>>>0;
  h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);
  return (h^(h>>>16))>>>0;
};
export function hash32(seed:number,day:number,channel:number,index:number):number {
  let h=mix((seed>>>0)^0x9e3779b9);
  h=mix(h^Math.imul((day|0)+0x7f4a7c15,0x27d4eb2f));
  h=mix(h^Math.imul((channel|0)+0x165667b1,0x9e3779b1));
  return mix(h^Math.imul((index|0)+0x61c88647,0x85ebca77));
}
/** Uniform in [0, 1). */
export const unitHash=(seed:number,day:number,channel:number,index=0):number=>hash32(seed,day,channel,index)/4294967296;
/** The director's channels (`DIRECTOR.md` 2.1), and those the weather and the events add. */
export const CHANNEL=Object.freeze({open:0,candidate:1,magnitude:2,strike:3,good:4,weather:5,risk:6,site:7,goodSite:8});
/** A stable number for a text such as an entity ID. */
export function textHash(text:string):number {
  let h=0x811c9dc5;for(let index=0;index<text.length;index++){h^=text.charCodeAt(index);h=Math.imul(h,0x01000193);}
  return h>>>0;
}
