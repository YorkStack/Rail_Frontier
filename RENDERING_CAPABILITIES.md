# Rendering capability matrix

Selected engine: Three.js 0.186.0, MIT. “Astra Engine” in the initial directive was clarified by the user to mean the Astra coding model. Evidence comes from the installed implementation and the running browser study, not an assumed API.

| Feature | Classification | Actual evidence |
|---|---|---|
| Scene / mesh / material / lights | Supported | Scene, BufferGeometry, MeshStandardMaterial, HemisphereLight and DirectionalLight in running study |
| Procedural terrain and track | Supported with custom generation | src/rendering meshes; same triangle surface as simulation |
| glTF / GLB | Supported | GLTFLoader.loadAsync imports both actual Blender GLBs; marker/bounds/normals checks |
| Coordinate conversion | Supported | Y-up, −Z forward, identity scale and correct attachment nodes |
| Instancing | Supported | Material-merged 8 km detail quadrants, sampled distant canopy, 20k-tree/2k-building/99-proxy stress scene |
| LOD / hysteresis | Supported | LOD.addLevel at 180 m with .15 hysteresis; close/far browser checks |
| Camera / damping / input | Supported with application policy | OrbitControls, zoom/pan/orbit/tilt, WASD, focus/follow/regional, terrain clearance |
| Picking | Supported | Raycaster terrain hits agree within 0.001 m (measured max ~0.00000742 m) |
| Water / waterfall | Requires custom implementation | ShaderMaterial animated water and surface-following waterfall strip proven |
| Shadows / color pipeline | Supported | Camera-following 2,048² PCF sun shadows, ACES tone mapping, sRGB output |
| Sky, time of day and haze | Supported with custom implementation | `realism/atmosphere.ts`: per-campaign time of day from `CampaignPresentation.atmosphere` (never saved), analytic sky dome with sun disc and drifting clouds, sun and hemisphere colours derived from it. `realism/post-chain.ts`: exponential height haze reconstructed from a depth texture, drawn into a half-float target with 4× MSAA (`capabilities.maxSamples`), then `OutputPass` for ACES and sRGB. Graphics tier low keeps FogExp2 and the flat background unchanged |
| Emissive and bloom | Supported | `realism/emissive.ts`: glass materials (name contains `glass`, for example `RF_Glass`, `RF_Station_Glass`) glow by the presentation's `windowGlow`, about two thirds of the buildings lit by a stable hash, coach windows always; `*Lamp*` and `*Headlight*` meshes get their own lit material. Compact bloom inside the post chain (bright pass, two separable blurs, additive composite; threshold 1.05 in linear HDR), eight fullscreen draws in total. Off at tier low and at noon |
| Visual animation clock | Supported | Water, waterfall and clouds run on wall-clock time while the simulation is paused; frozen for `prefers-reduced-motion`; `?visual-clock=sim` for reproducible test frames |
| Asset normals / materials | Supported | Finite imported normal buffers, 12 manifest textures and material bindings; close views inspected |
| Animation / audio | Partially validated | Time-uniform animation and graph motion proven; skeletal clips/audio not needed/tested |
| Frustum culling / spatial | Supported for Norway scene | 8 km detailed quadrants plus hysteretic global distant-canopy representation |
| Physics / rail graph / economy | Requires custom implementation | Pure simulation owns these; no generic rigid-body engine selected |
| Persistence / UI | Requires custom implementation | IndexedDB backend and DOM study UI implemented outside renderer |
| Browser compatibility | Partially validated | Chrome 153 headless integration plus Codex in-app browser on local Mac; other browser/device profiles pending |
| WebGPU | Unsupported by selected adapter | Current adapter intentionally uses WebGLRenderer/WebGL2 |
| Resource lifecycle | Supported | Replacement returns to baseline; full disposal removes geometry and explicitly releases WebGL context |

Inspected installed source: three/src/renderers/WebGLRenderer.js, three/src/objects/LOD.js, three/examples/jsm/loaders/GLTFLoader.js. Reference documentation: [Three.js API](https://threejs.org/docs/), [glTF loader](https://threejs.org/docs/#GLTFLoader), [OrbitControls](https://threejs.org/docs/#OrbitControls). Installed code and tests take precedence over website wording.
