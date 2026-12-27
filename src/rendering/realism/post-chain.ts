// Owner A. Technique 10 (bloom, output pass) and the host of the height-haze pass.
//
// Frame: scene → HDR target (half float, 4× MSAA, 2× from a pixel ratio of 1.25, with depth texture)
//        → haze/resolve pass (height haze from depth, also the MSAA resolve copy)
//        → compact bloom: bright pass at 1/4, two separable blurs at 1/4 and 1/8, additive
//          composite onto the resolved target (6 fullscreen draws; UnrealBloomPass needs 13
//          and dropped frames in the camera sweep)
//        → OutputPass (ACES tone mapping and sRGB, read from the renderer settings)
// The chain is inactive, and the pipeline renders straight to the canvas as before, while
// both `atmosphere` and `bloom` are below medium. Preset low is therefore the classic image.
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

const QUAD_VERTEX='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
// Threshold above 1 in linear HDR: lit windows, lamps, the sun disc and sun glitter bloom;
// sunlit snow and pale walls do not.
const BRIGHT_FRAGMENT=`uniform sampler2D tColor;uniform float threshold;varying vec2 vUv;
void main(){vec3 c=texture2D(tColor,vUv).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(min(c,vec3(24.0))*smoothstep(threshold,threshold+.9,l),1.0);}`;
const BLUR_FRAGMENT=`uniform sampler2D tColor;uniform vec2 direction;varying vec2 vUv;
void main(){vec3 c=texture2D(tColor,vUv).rgb*.227027;
c+=(texture2D(tColor,vUv+direction*1.384615).rgb+texture2D(tColor,vUv-direction*1.384615).rgb)*.316216;
c+=(texture2D(tColor,vUv+direction*3.230769).rgb+texture2D(tColor,vUv-direction*3.230769).rgb)*.070270;gl_FragColor=vec4(c,1.0);}`;
const COMPOSITE_FRAGMENT=`uniform sampler2D tNear;uniform sampler2D tWide;uniform float strength;varying vec2 vUv;
void main(){gl_FragColor=vec4((texture2D(tNear,vUv).rgb+texture2D(tWide,vUv).rgb*1.3)*strength,1.0);}`;

export function createPostChain(context:RealismContext,shared:RealismShared):PostChain {
  const {renderer,scene,camera}=context,uniforms=shared.uniforms;
  let target:THREE.WebGLRenderTarget|null=null,resolved:THREE.WebGLRenderTarget|null=null,output:OutputPass|null=null,blur:THREE.WebGLRenderTarget[]=[];
  let width=1,height=1,pixelRatio=1,fullscreenCalls=0,samples=0;
  const hazeMaterial=new THREE.ShaderMaterial({
    uniforms:{tColor:{value:null},tDepth:{value:null},projectionInverse:{value:new THREE.Matrix4()},cameraWorld:{value:new THREE.Matrix4()},cameraPos:{value:new THREE.Vector3()},
      rfHazeColor:uniforms.rfHazeColor,rfHazeBaseM:uniforms.rfHazeBaseM,rfHazeFalloffM:uniforms.rfHazeFalloffM,rfHazeDensity:uniforms.rfHazeDensity,rfSunDirection:uniforms.rfSunDirection,rfSunColor:uniforms.rfSunColor,inscatter:{value:0},grade:{value:new THREE.Vector2(1,1)}},
    vertexShader:HAZE_VERTEX,fragmentShader:HAZE_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false
  }),hazeQuad=new FullScreenQuad(hazeMaterial);
  const pass=(fragmentShader:string,uniformValues:Record<string,{value:unknown}>,additive=false)=>new THREE.ShaderMaterial({uniforms:uniformValues,vertexShader:QUAD_VERTEX,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false,...(additive?{blending:THREE.AdditiveBlending,transparent:true}:{})});
  const brightMaterial=pass(BRIGHT_FRAGMENT,{tColor:{value:null},threshold:{value:1.05}}),blurMaterial=pass(BLUR_FRAGMENT,{tColor:{value:null},direction:{value:new THREE.Vector2()}}),compositeMaterial=pass(COMPOSITE_FRAGMENT,{tNear:{value:null},tWide:{value:null},strength:{value:.3}},true),bloomQuad=new FullScreenQuad(brightMaterial);
  const wanted=()=>tierAtLeast(shared.quality.atmosphere,'medium')||tierAtLeast(shared.quality.bloom,'medium');
  const bloomOn=()=>tierAtLeast(shared.quality.bloom,'medium');
  const release=()=>{target?.depthTexture?.dispose();target?.dispose();resolved?.dispose();output?.dispose();for(const item of blur)item.dispose();target=resolved=null;output=null;blur=[];};
  const build=()=>{
    release();if(!wanted())return;
    // Medium renders the chain at CSS resolution; high follows the canvas pixel ratio.
    const ratio=tierAtLeast(shared.quality.bloom,'high')||tierAtLeast(shared.quality.atmosphere,'high')?pixelRatio:Math.min(pixelRatio,1),w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    // 4× multisampling of the half-float scene target is the largest single item of the frame (27–29 % at preset high). At a
    // pixel ratio of 1.25 and more the pixels are small enough for 2×, which costs half of that.
    samples=Math.min(ratio>=1.25?2:4,renderer.capabilities.maxSamples);
    const depthTexture=new THREE.DepthTexture(w,h);depthTexture.type=THREE.UnsignedIntType;
    target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples,depthBuffer:true,depthTexture});target.texture.name='realism-scene';
    resolved=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:false});resolved.texture.name='realism-resolved';
    // near/nearTemp at a quarter of the chain resolution, wide/wideTemp at an eighth.
    blur=[4,4,8,8].map(divisor=>new THREE.WebGLRenderTarget(Math.max(1,Math.ceil(w/divisor)),Math.max(1,Math.ceil(h/divisor)),{type:THREE.HalfFloatType,depthBuffer:false}));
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
      if(bloomOn()&&blur.length===4){
        const [near,nearTemp,wide,wideTemp]=blur as [THREE.WebGLRenderTarget,THREE.WebGLRenderTarget,THREE.WebGLRenderTarget,THREE.WebGLRenderTarget],draw=(material:THREE.ShaderMaterial,to:THREE.WebGLRenderTarget)=>{bloomQuad.material=material;renderer.setRenderTarget(to);bloomQuad.render(renderer);fullscreenCalls++;};
        const blurInto=(from:THREE.WebGLRenderTarget,to:THREE.WebGLRenderTarget,x:number,y:number)=>{blurMaterial.uniforms.tColor!.value=from.texture;(blurMaterial.uniforms.direction!.value as THREE.Vector2).set(x/to.width,y/to.height);draw(blurMaterial,to);};
        brightMaterial.uniforms.tColor!.value=resolved.texture;draw(brightMaterial,near);
        blurInto(near,nearTemp,1,0);blurInto(nearTemp,near,0,1);blurInto(near,wideTemp,1,0);blurInto(wideTemp,wide,0,1);
        compositeMaterial.uniforms.tNear!.value=near.texture;compositeMaterial.uniforms.tWide!.value=wide.texture;compositeMaterial.uniforms.strength!.value=.2+.3*uniforms.rfWindowGlow.value;
        const autoClear=renderer.autoClear;renderer.autoClear=false;draw(compositeMaterial,resolved);renderer.autoClear=autoClear;
      }
      output.render(renderer,resolved,resolved,0,false);fullscreenCalls+=1;
      renderer.setRenderTarget(null);
    },
    diagnostics:()=>({fullscreenCalls:target?fullscreenCalls:0,samples:target?samples:0,width:target?.width??0,height:target?.height??0,bloom:target!==null&&bloomOn()}),
    dispose(){release();hazeMaterial.dispose();hazeQuad.dispose();brightMaterial.dispose();blurMaterial.dispose();compositeMaterial.dispose();bloomQuad.dispose();renderer.setRenderTarget(null);}
  };
}
