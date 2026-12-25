// Owner A. Host of the height-haze pass (technique 9); bloom (technique 10) joins this chain.
//
// Frame: scene → HDR target (half float, 4× MSAA where supported, with depth texture)
//        → haze/resolve pass (height haze from depth, also the MSAA resolve copy)
//        → OutputPass (ACES tone mapping and sRGB, read from the renderer settings)
// The chain is inactive, and the pipeline renders straight to the canvas as before, while
// `atmosphere` is below medium. Preset low is therefore the classic image.
import * as THREE from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {tierAtLeast} from '../graphics-quality.js';
import type {RealismContext,RealismFrame,RealismShared,RealismTechnique} from './shared.js';

export interface PostChain extends RealismTechnique {
  /** While false the pipeline calls `renderer.render(scene,camera)` itself. May change at
   * runtime (quality change); the pipeline reads it every frame. */
  readonly active:boolean;
  /** Draw the scene through the chain to the default framebuffer.
   * Contract with the pipeline:
   * - `context.camera.layers` already excludes UI_LAYER; do not change camera layers.
   * - `renderer.info.autoReset` is false; do not call `info.reset()`.
   * - Leave `renderer.setRenderTarget(null)` on return. The pipeline then draws UI_LAYER
   *   on top without clearing, so the final pass must write the whole canvas.
   * - Report the number of fullscreen draws of the last frame as
   *   `diagnostics().fullscreenCalls` (budget: 20) so the pipeline can split the counters.
   * - Keep ACES and sRGB: use OutputPass, which reads renderer.toneMapping/outputColorSpace. */
  render(frame:RealismFrame):void;
}

const HAZE_VERTEX='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
const HAZE_FRAGMENT=`uniform sampler2D tColor;uniform sampler2D tDepth;uniform mat4 projectionInverse;uniform mat4 cameraWorld;uniform vec3 cameraPos;
uniform vec3 rfHazeColor;uniform float rfHazeBaseM;uniform float rfHazeFalloffM;uniform float rfHazeDensity;uniform vec3 rfSunDirection;uniform vec3 rfSunColor;uniform float inscatter;uniform vec2 grade;
varying vec2 vUv;
void main(){
  vec4 color=texture2D(tColor,vUv);float depth=texture2D(tDepth,vUv).x;
  if(rfHazeDensity>0.0&&depth<.9999995){
    vec4 view=projectionInverse*vec4(vUv*2.0-1.0,depth*2.0-1.0,1.0);view/=view.w;
    vec3 world=(cameraWorld*view).xyz,ray=world-cameraPos;float distanceM=length(ray);
    // Exponential height haze integrated along the view ray: dense in valleys and over
    // water, thin on summits and when looking down from high above.
    float a=max((cameraPos.y-rfHazeBaseM)/rfHazeFalloffM,-2.0),b=max((world.y-rfHazeBaseM)/rfHazeFalloffM,-2.0),span=b-a;
    float column=abs(span)<.001?exp(-a):(exp(-a)-exp(-b))/span;
    float amount=min(1.0-exp(-rfHazeDensity*distanceM*column),.86);
    float toward=pow(max(dot(ray/max(distanceM,.001),rfSunDirection),0.0),5.0);
    vec3 sunTint=rfSunColor/max(max(rfSunColor.r,rfSunColor.g),max(rfSunColor.b,.001));
    vec3 haze=rfHazeColor*(1.0+inscatter*toward*.9)+sunTint*inscatter*toward*.28;
    color.rgb=mix(color.rgb,haze,amount);
  }
  // Gentle grade in linear HDR before tone mapping: ACES flattens colour, so restore a
  // little saturation and midtone contrast. grade.x = saturation, grade.y = contrast.
  float luma=dot(color.rgb,vec3(.2126,.7152,.0722));
  color.rgb=max(mix(vec3(luma),color.rgb,grade.x),0.0);
  color.rgb=pow(color.rgb/.18,vec3(grade.y))*.18;
  gl_FragColor=color;
}`;

export function createPostChain(context:RealismContext,shared:RealismShared):PostChain {
  const {renderer,scene,camera}=context,uniforms=shared.uniforms;
  let target:THREE.WebGLRenderTarget|null=null,resolved:THREE.WebGLRenderTarget|null=null,output:OutputPass|null=null;
  let width=1,height=1,pixelRatio=1,fullscreenCalls=0,samples=0;
  const hazeMaterial=new THREE.ShaderMaterial({
    uniforms:{tColor:{value:null},tDepth:{value:null},projectionInverse:{value:new THREE.Matrix4()},cameraWorld:{value:new THREE.Matrix4()},cameraPos:{value:new THREE.Vector3()},
      rfHazeColor:uniforms.rfHazeColor,rfHazeBaseM:uniforms.rfHazeBaseM,rfHazeFalloffM:uniforms.rfHazeFalloffM,rfHazeDensity:uniforms.rfHazeDensity,rfSunDirection:uniforms.rfSunDirection,rfSunColor:uniforms.rfSunColor,inscatter:{value:0},grade:{value:new THREE.Vector2(1,1)}},
    vertexShader:HAZE_VERTEX,fragmentShader:HAZE_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false
  }),hazeQuad=new FullScreenQuad(hazeMaterial);
  const wanted=()=>tierAtLeast(shared.quality.atmosphere,'medium');
  const release=()=>{target?.depthTexture?.dispose();target?.dispose();resolved?.dispose();output?.dispose();target=resolved=null;output=null;};
  const build=()=>{
    release();if(!wanted())return;
    // Medium renders the chain at CSS resolution; high follows the canvas pixel ratio.
    const ratio=tierAtLeast(shared.quality.atmosphere,'high')?pixelRatio:Math.min(pixelRatio,1),w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    samples=Math.min(4,renderer.capabilities.maxSamples);
    const depthTexture=new THREE.DepthTexture(w,h);depthTexture.type=THREE.UnsignedIntType;
    target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples,depthBuffer:true,depthTexture});target.texture.name='realism-scene';
    resolved=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:false});resolved.texture.name='realism-resolved';
    output=new OutputPass();output.renderToScreen=true;
  };
  return {
    get active(){return target!==null;},
    resize(nextWidth,nextHeight,nextRatio){if(nextWidth===width&&nextHeight===height&&nextRatio===pixelRatio&&(target!==null)===wanted())return;width=Math.max(1,nextWidth);height=Math.max(1,nextHeight);pixelRatio=nextRatio;build();},
    qualityChanged(){build();},
    sceneReady(){const size=renderer.getSize(new THREE.Vector2());width=Math.max(1,size.x);height=Math.max(1,size.y);pixelRatio=renderer.getPixelRatio();build();},
    render(){
      if(!target||!resolved||!output)return;
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      const hazeUniforms=hazeMaterial.uniforms;hazeUniforms.tColor!.value=target.texture;hazeUniforms.tDepth!.value=target.depthTexture;
      (hazeUniforms.projectionInverse!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);(hazeUniforms.cameraWorld!.value as THREE.Matrix4).copy(camera.matrixWorld);(hazeUniforms.cameraPos!.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld);
      hazeUniforms.inscatter!.value=tierAtLeast(shared.quality.atmosphere,'high')?1:0;
      (hazeUniforms.grade!.value as THREE.Vector2).set(tierAtLeast(shared.quality.atmosphere,'medium')?1.16:1,tierAtLeast(shared.quality.atmosphere,'medium')?1.07:1);
      renderer.setRenderTarget(resolved);hazeQuad.render(renderer);fullscreenCalls=1;
      output.render(renderer,resolved,resolved,0,false);fullscreenCalls+=1;
      renderer.setRenderTarget(null);
    },
    diagnostics:()=>({fullscreenCalls:target?fullscreenCalls:0,samples:target?samples:0,width:target?.width??0,height:target?.height??0}),
    dispose(){release();hazeMaterial.dispose();hazeQuad.dispose();renderer.setRenderTarget(null);}
  };
}
