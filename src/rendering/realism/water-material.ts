// Owner B. Technique 8: water shading. The geometry stays in FjordRenderer.createWater().
// Step-0 state: the shader below is the previous inline shader, moved here unchanged.
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';
import type {BiomeDefinition} from '../../world/profiles.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

/** Material for the water mesh. Called from FjordRenderer.createWater() once per scene.
 * Keep the uniform named `time`: the renderer writes `material.uniforms.time.value` every
 * frame. Higher tiers should add shared uniform objects from `shared.uniforms` (sun,
 * reflection, haze) and react to tier changes through `shared.subscribe`. */
export function createWaterMaterial(_shared:RealismShared,_profile:Readonly<BiomeDefinition>,_terrain:GridTerrain):THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms:{time:{value:0},deep:{value:new THREE.Color('#173f4a')},light:{value:new THREE.Color('#73999b')},sky:{value:new THREE.Color('#b7c9c7')}},
    vertexShader:'varying vec3 world; void main(){ vec4 p=modelMatrix*vec4(position,1.0); world=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader:`uniform float time; uniform vec3 deep; uniform vec3 light; uniform vec3 sky; varying vec3 world;
        void main(){ float a=world.x*.024+world.z*.039+time*.42,b=world.x*.011-world.z*.027-time*.31;
        vec3 normal=normalize(vec3(cos(a)*.075+cos(b)*.045,1.0,sin(a)*.12-sin(b)*.05));vec3 viewDir=normalize(cameraPosition-world);
        float fresnel=pow(1.0-max(0.0,dot(normal,viewDir)),3.2),spark=pow(max(0.0,dot(normal,normalize(vec3(-.35,.8,.48)))),72.0);
        float variation=.5+.5*sin(world.x*.0047+world.z*.0061+sin(world.z*.0013));vec3 color=mix(deep,light,.11+variation*.08);color=mix(color,sky,fresnel*.42);color+=spark*.18;gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
  });
}

/** Lifecycle for water resources that live outside the material object, such as baked depth
 * and normal DataTextures. `disposeObject` cannot see textures inside ShaderMaterial
 * uniforms, so dispose them here. */
export function createWaterTechnique(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  return {dispose(){}};
}
