# Tunnel view

Trains stay visible while they run through a mountain. Code: `src/rendering/tunnel-cover.ts` (pure decisions, unit-tested) and `src/rendering/tunnel-view.ts` (drawing). The button and the status chip are in `src/ui/studio-shell.ts` (`installTunnelView`).

| Mode (button or key T) | What is drawn |
| --- | --- |
| Auto (default) | The tunnel of every underground train within 5.2 km of the camera, and the tunnel a followed train will enter within 170 m. |
| Always | Every tunnel with portal signs, and every underground train. |
| Off | Nothing. |

The choice is stored under `rail-frontier:tunnel-view:v1` in localStorage and is not part of a save.

## How it is drawn

- One mesh holds all tunnels: a dark wash over the terrain, the opened bore, the dashed alignment and the portal signs. The bore opens only around one train (the followed one, otherwise the nearest within 1.1 km). It shows the surfaces that face the camera, so it reads as a section through the rock. Its ribs stand every 9 m and make the speed visible.
- One `BatchedMesh` holds all underground vehicles, each as an outline and as a model. Livery textures are baked into vertex colours, which is why every vehicle type fits in one draw call.
- The terrain itself is not cut. The section is painted over it on `UI_LAYER`, so it works on tier low and needs no second terrain shader.
- Vehicles near a portal are cut at the portal plane in the shader. The real model outside and the image inside meet there. A look into the open tunnel mouth still shows the real, dark tunnel.
- The vehicle shader moves depth in front of the landscape but keeps it affine in w, so a vehicle still hides its own far side.
- Neighbouring tunnel spans on several track edges are joined to one tunnel, which gives the right length and the right portals.

The follow camera now rises before the mountain, keeps at least 9 m above the ground and comes down again behind the tunnel (`followLift`). It eases with the distance travelled, so it behaves the same at every game speed.

## Cost

At most two draw calls while something is shown, none otherwise. `__railProbe.stats().tunnelView` reports the state; `tests/browser/tunnel-view.spec.ts` holds the difference to at most four on tiers low and high.

Pictures: `tunnel-view/1-approaching.jpg` to `6-off.jpg`, lesson 3, tier high, 1440×900.
