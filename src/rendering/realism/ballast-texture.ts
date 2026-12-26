// Owner C. Tileable crushed stone for the ballast bed: thousands of angular stones dropped on
// top of each other. RG = slope, B = height, A = a random number per stone. The number lets
// the shader colour single stones and, at the edge of the bed, leave out whole stones.
import * as THREE from 'three';

export const BALLAST_TEXTURE_SIZE=512;
/** Slope that fills the RG range. The shader decodes with the same number. */
export const BALLAST_SLOPE=2.4;

const generator=(seed:number)=>()=>{seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61);return ((seed^seed>>>14)>>>0)/4294967296;};

export function ballastStoneData():Uint8Array {
  const size=BALLAST_TEXTURE_SIZE,height=new Float32Array(size*size),owner=new Float32Array(size*size),data=new Uint8Array(size*size*4),next=generator(0x5a17),count=4300;
  for(let i=0;i<count;i++){
    // Mostly small stones, a few large ones. Each is a tilted top face cut off by 5 to 7 steep sides.
    const radius=4.6+9.5*next()**2.1,cx=next()*size,cy=next()*size,base=next()*6,topX=(next()-.5)*.95,topY=(next()-.5)*.95,top=base+radius*(.45+next()*.4),id=next(),sides=5+Math.floor(next()*3),turn=next()*6.283,faces:number[]=[];
    for(let s=0;s<sides;s++){const angle=turn+(s+(next()-.5)*.7)/sides*6.283;faces.push(Math.cos(angle),Math.sin(angle),radius*(.68+next()*.5),1.1+next()*1.6);}
    const reach=Math.ceil(radius*1.5);
    for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
      let h=top+dx*topX+dy*topY;for(let f=0;f<faces.length;f+=4)h=Math.min(h,base+(faces[f+2]!-dx*faces[f]!-dy*faces[f+1]!)*faces[f+3]!);
      if(h<=base)continue;
      const index=((Math.round(cy)+dy+size)%size)*size+(Math.round(cx)+dx+size)%size;if(h>height[index]!){height[index]=h;owner[index]=id;}
    }
  }
  let highest=0;for(const value of height)highest=Math.max(highest,value);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=(dx:number,dy:number)=>height[((y+dy+size)%size)*size+(x+dx+size)%size]!,index=y*size+x,encode=(slope:number)=>Math.round(Math.max(0,Math.min(1,.5+slope/BALLAST_SLOPE*.5))*255);
    data[index*4]=encode((at(1,0)-at(-1,0))*.5);data[index*4+1]=encode((at(0,1)-at(0,-1))*.5);data[index*4+2]=Math.round(Math.min(1,height[index]!/(highest*.86))*255);data[index*4+3]=Math.round(owner[index]!*255);
  }
  return data;
}

let cached:Uint8Array|null=null;
export function createBallastTexture():THREE.DataTexture {
  cached??=ballastStoneData();
  const texture=new THREE.DataTexture(cached as Uint8Array<ArrayBuffer>,BALLAST_TEXTURE_SIZE,BALLAST_TEXTURE_SIZE,THREE.RGBAFormat);
  texture.name='ballast-stones';texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=8;texture.colorSpace=THREE.NoColorSpace;texture.needsUpdate=true;
  return texture;
}
