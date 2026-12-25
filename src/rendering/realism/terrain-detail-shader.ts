// Owner C. GLSL of the realistic terrain (tier medium and high). Everything is derived per
// pixel from world position, the interpolated heightfield normal and the forest/rock/urban
// mask. Nothing moves a vertex.
//
// All fetches use textureGrad with the derivatives of the world position, taken once before
// any branch. That keeps mip selection correct inside branches, so rock layers are only paid
// for where there is rock, and it is what stops the detail from shimmering.

export const TERRAIN_DETAIL_PARS=`
uniform float rfTierTerrain;
uniform vec4 rfWorld;
uniform vec3 rfSunDirection;
uniform sampler2D rfTerrainShadowMask;
uniform float rfTerrainShadowStrength;
uniform sampler2D rtNoise;
uniform sampler2D rtRelief;
uniform vec3 rtPal[12];
uniform vec3 rtStrata[5];
uniform vec4 rtAltitude;
uniform vec4 rtFields;
uniform float rtRockiness;
vec3 rtDx,rtDy;
// x, y: two independent noise fields. zw: slope of the first one along world X and Z.
vec4 rtNoiseAt(float sizeM,vec2 turn,vec2 offset){
  mat2 m=mat2(turn.x,-turn.y,turn.y,turn.x);
  vec4 n=textureGrad(rtNoise,m*vTerrainWorld.xz/sizeM+offset,m*rtDx.xz/sizeM,m*rtDy.xz/sizeM);
  return vec4(n.xy,(n.zw*2.0-1.0)*m);
}
// Adds one triplanar rock layer. Returns height and joint opening, accumulates the tilt.
vec2 rtRockLayer(float sizeM,vec3 w,float tiltScale,vec3 shift,inout vec3 tilt){
  vec3 p=(vTerrainWorld+shift)/sizeM,a=rtDx/sizeM,b=rtDy/sizeM;vec2 result=vec2(0.0);
  if(w.x>.02){vec4 s=textureGrad(rtRelief,p.zy,a.zy,b.zy);result+=s.zw*w.x;vec2 t=(s.xy*2.0-1.0)*w.x*tiltScale;tilt-=vec3(0.0,t.y,t.x);}
  if(w.y>.02){vec4 s=textureGrad(rtRelief,p.xz+.37,a.xz,b.xz);result+=s.zw*w.y;vec2 t=(s.xy*2.0-1.0)*w.y*tiltScale;tilt-=vec3(t.x,0.0,t.y);}
  if(w.z>.02){vec4 s=textureGrad(rtRelief,p.xy+.71,a.xy,b.xy);result+=s.zw*w.z;vec2 t=(s.xy*2.0-1.0)*w.z*tiltScale;tilt-=vec3(t.x,t.y,0.0);}
  return result;
}
// Irregular beds from a one-dimensional walk through the noise texture.
vec3 rtStrataColor(float level,float span,out float hardness){
  vec4 bed=textureGrad(rtNoise,vec2(level/310.0,.137),vec2(span/310.0,0.0),vec2(0.0));
  vec4 thin=textureGrad(rtNoise,vec2(level/67.0,.611),vec2(span/67.0,0.0),vec2(0.0));
  float index=clamp((bed.x*.72+thin.x*.28-.2)/.6,0.0,.999)*5.0,base=floor(index),blend=smoothstep(.72,1.0,index-base);
  int i=int(base);hardness=thin.y*.6+bed.y*.4;
  return mix(mix(rtStrata[i],rtStrata[min(i+1,4)],blend),rtPal[5],.42)*(.86+.28*thin.y);
}
// Hedged parcels in offset rows, x = parcel id, y = hedge, z = position across the furrows.
vec3 rtParcel(vec2 p,vec2 sizeM,float pixelM){
  p=mat2(.94,-.342,.342,.94)*p;
  float row=floor(p.y/sizeM.y),shift=terrainHash(vec2(row,3.7))*sizeM.x,wide=sizeM.x*(.7+.6*terrainHash(vec2(row,9.1))),column=floor((p.x+shift)/wide);
  vec2 f=vec2(fract((p.x+shift)/wide)*wide,fract(p.y/sizeM.y)*sizeM.y);
  float border=min(min(f.x,wide-f.x),min(f.y,sizeM.y-f.y)),soft=max(1.2,pixelM);
  return vec3(terrainHash(vec2(column+.5,row+.5)),(1.0-smoothstep(1.6,1.6+soft,border))*clamp(3.0/soft,0.0,1.0),p.y);
}
`;

const SHARED_START=`
  vec3 rtN=normalize(vTerrainNormalWorld);
  float rtDistance=distance(cameraPosition,vTerrainWorld);
  float rtPixel=max(length(rtDx),length(rtDy));
  float rtY=vTerrainWorld.y,rtHigh=step(2.5,rfTierTerrain);
  // Tile sizes share no common multiple and every layer is turned, so the pattern does not repeat visibly.
  vec4 rtA=rtNoiseAt(6100.0,vec2(.883,.469),vec2(.13,.57));
  vec4 rtB=rtNoiseAt(1270.0,vec2(.454,.891),vec2(.71,.29));
  // Each layer returns to its average before single tiles become countable in the distance.
  const vec4 rtFlatNoise=vec4(.5,.5,0.0,0.0);
  vec4 rtC=mix(rtNoiseAt(233.0,vec2(-.588,.809),vec2(.43,.83)),rtFlatNoise,.75*smoothstep(5.0,16.0,rtPixel));
  vec4 rtD=rtFlatNoise,rtE=rtFlatNoise,rtF=rtFlatNoise;
  if(rtPixel<2.2)rtD=mix(rtNoiseAt(59.0,vec2(.978,-.208),vec2(.19,.37))*.55+rtNoiseAt(37.0,vec2(.545,.839),vec2(.77,.11))*.45,rtFlatNoise,smoothstep(.6,2.2,rtPixel));
  if(rtPixel<.30)rtE=mix(rtNoiseAt(5.3,vec2(.743,.669),vec2(.61,.07)),rtFlatNoise,smoothstep(.10,.30,rtPixel));
  if(rtPixel<.06)rtF=mix(rtNoiseAt(1.1,vec2(-.259,.966),vec2(.33,.51)),rtFlatNoise,smoothstep(.02,.06,rtPixel));
  vec3 rtW=pow(abs(rtN),vec3(5.0));rtW/=rtW.x+rtW.y+rtW.z;
  vec3 rtTilt=vec3(0.0);
  float rtGroundRelief=1.0;
`;

const ROCK_RELIEF=`
  float rtRock=smoothstep(.40,.60,rtRaw+(rtC.x-.5)*.42+(rtB.y-.5)*.34+(rtD.y-.5)*.2);
  vec2 rtBig=vec2(.5,1.0),rtMid=vec2(.5,1.0),rtFine=vec2(.5,1.0);
  if(rtRock>.004){
    // The heightfield has one normal per 25 to 80 m cell. These layers carry the relief below that.
    rtBig=rtRockLayer(rtHigh>.5?257.0:171.0,rtW,1.15,vec3(rtB.x*40.0),rtTilt);
    rtMid=mix(rtRockLayer(47.0,rtW,.95,vec3(0.0),rtTilt),vec2(.5,1.0),.7*smoothstep(1.2,5.0,rtPixel));
    if(rtDistance<700.0){
      vec3 rtShift=vec3(0.0);
      // One-step parallax on close rock, high tier only.
      if(rtHigh>.5&&rtDistance<150.0){
        vec3 unused=vec3(0.0);float h=rtRockLayer(8.3,rtW,0.0,vec3(0.0),unused).x;vec3 eye=(cameraPosition-vTerrainWorld)/rtDistance;
        rtShift=(eye-rtN*dot(eye,rtN))/max(.35,dot(eye,rtN))*(h-.5)*.32*(1.0-rtDistance/150.0);
      }
      vec3 rtNear=vec3(0.0);rtFine=rtRockLayer(8.3,rtW,.7,-rtShift,rtNear);
      float rtFade=1.0-smoothstep(350.0,700.0,rtDistance);rtFine=mix(vec2(.5,1.0),rtFine,rtFade);rtTilt+=rtNear*rtFade;
    }
  }
  float rtStreak=.5;
  if(rtRock>.004){
    const vec2 size=vec2(83.0,610.0);float sideways=rtW.x/max(.0001,rtW.x+rtW.z);
    rtStreak=mix(textureGrad(rtNoise,vTerrainWorld.xy/size,rtDx.xy/size,rtDy.xy/size).x,textureGrad(rtNoise,vTerrainWorld.zy/size,rtDx.zy/size,rtDy.zy/size).x,sideways);
    // From far away streaks and joints would merge into one hatching, so only their average stays.
    rtStreak=mix(rtStreak,rtC.y,.85*smoothstep(1.5,7.0,rtPixel));rtBig=mix(rtBig,vec2(rtBig.x*.5+rtB.y*.5,1.0),.7*smoothstep(3.0,10.0,rtPixel));rtTilt*=1.0-.55*smoothstep(3.0,10.0,rtPixel);
  }
`;

const TEMPERATE=`
  float rtRaw=max(vTerrainMask.y,smoothstep(.09,.40,1.0-rtN.y)*1.08)*rtRockiness;
${ROCK_RELIEF}
  // Meadow: three grasses at three scales, then upland heath by altitude.
  float rtForest=smoothstep(.16,.50,vTerrainMask.x+(rtC.y-.5)*.34+(rtB.x-.5)*.26);
  float rtDry=smoothstep(.42,.72,rtB.x*.45+rtC.x*.35+rtA.y*.2),rtLush=smoothstep(.44,.70,rtB.y*.5+rtC.y*.3+rtD.x*.2);
  vec3 rtGround=mix(rtPal[0],rtPal[1],rtDry*.55);rtGround=mix(rtGround,rtPal[2],rtLush*.7);
  float rtHeath=smoothstep(rtAltitude.x,rtAltitude.y,rtY+(rtB.y-.5)*330.0+(rtC.x-.5)*110.0);
  rtGround=mix(rtGround,mix(rtPal[4],rtPal[1],rtC.y*.55),rtHeath*(.45+.5*rtB.x));
  rtGround=mix(rtGround,mix(rtPal[3]*(.66+.68*rtC.x),rtPal[2],clamp(rtD.x*.4+(rtB.y-.4)*.7,0.0,.8)),rtForest*.88);
  // Cultivated parcels where people live, never on slopes, in woods or on rock.
  float rtUrban=vTerrainMask.z,rtFlat=smoothstep(.972,.994,rtN.y)*(1.0-rtRock);
  float rtFarm=max(rtFields.x*smoothstep(.015,.13,rtUrban+(rtC.x-.5)*.09)*(1.0-smoothstep(.55,.75,rtUrban)),rtFields.y*smoothstep(.40,.56,rtA.x*.45+rtB.y*.55)*(1.0-smoothstep(.45,.75,vTerrainMask.x+(rtC.y-.5)*.3))*(1.0-smoothstep(.40,.62,rtUrban)));
  rtFarm*=rtFlat*(1.0-rtHeath)*smoothstep(3.0,7.0,rtY-rfWorld.z)*(1.0-smoothstep(rtFields.w*.35,rtFields.w,rtPixel));
  if(rtFarm>.01){
    vec3 parcel=rtParcel(vTerrainWorld.xz+(rtA.xy-.5)*130.0,rtFields.zw,rtPixel);float id=parcel.x;
    vec3 crop=id<.30?rtPal[2]*1.12:id<.52?rtPal[0]*1.1:id<.72?rtPal[1]*1.12:id<.86?mix(rtPal[1],vec3(.52,.38,.14),.55):mix(rtPal[8],rtPal[3],.25);
    float furrow=sin(parcel.z*1.9)*(1.0-smoothstep(.5,1.5,rtPixel));
    crop*=.92+.16*fract(id*17.0)+furrow*(id>.5?.09:.03)+(rtD.x-.5)*.16;
    rtGround=mix(rtGround,crop,rtFarm*.86);rtGround=mix(rtGround,rtPal[3]*.62,parcel.y*rtFarm*.85);rtGroundRelief=1.0-rtFarm*.7;
  }
  rtGround=mix(rtGround,rtPal[8],smoothstep(.55,.95,rtUrban)*smoothstep(.35,.75,rtC.x*.5+rtD.y*.5)*.5);
  rtGround*=(.76+.48*rtD.x)*(.82+.36*rtE.x)*(.80+.40*rtF.x)*(.86+.28*rtC.x);
  // Scree collects between turf and bare rock.
  float rtScree=smoothstep(.24,.44,rtRaw+(rtD.x-.5)*.3+(rtC.y-.5)*.25)*(1.0-rtRock)*smoothstep(.5,.62,rtN.y);
  rtGround=mix(rtGround,rtPal[7]*(.62+.76*rtE.y),rtScree*.5);
  // Side-lit grain: the slope channels hold the finest octaves and keep close ground crisp.
  rtGround*=clamp(1.0+(rtD.z-rtD.w)*.34+(rtE.z-rtE.w)*.62+(rtF.z-rtF.w)*.62,.35,1.7)*(1.0-.26*smoothstep(.56,.74,rtE.y));
  vec3 rtStone=mix(rtPal[5],rtPal[6],smoothstep(.36,.74,rtB.y*.35+rtStreak*.45+(1.0-rtBig.x)*.35));
  rtStone*=mix(vec3(1.05,1.0,.93),vec3(.94,.99,1.05),rtC.x)*(.56+.42*rtBig.x+.42*rtMid.x)*(.74+.52*rtFine.x)*mix(1.0,rtBig.y*rtMid.y*rtFine.y,.36);
  float rtShade=1.0-clamp(dot(rtN,rfSunDirection)*1.4,0.0,1.0);
  // Moss needs shade, some footing and height below the heath limit.
  float rtMoss=rtHigh*rtRock*smoothstep(.50,.72,rtShade*.42+rtMid.x*.22+rtC.y*.36)*smoothstep(.32,.62,rtN.y+rtTilt.y*.25)*(1.0-smoothstep(rtAltitude.x+150.0,rtAltitude.y+150.0,rtY));
  rtStone=mix(rtStone,rtPal[11]*(.6+.7*rtE.x),rtMoss*.78);
  vec3 rtColor=mix(rtGround,rtStone,rtRock);
  float rtRough=mix(.96,.84,rtRock);
  // Shore: washed gravel on flat banks, then a wet band directly above the water.
  float rtShoreH=rtY-rfWorld.z;
  float rtBeach=(1.0-smoothstep(1.8,4.6,rtShoreH+(rtC.x-.5)*4.0+(rtD.x-.5)*1.6))*(1.0-rtRock*.55);
  rtColor=mix(rtColor,rtPal[9]*(.55+.5*rtE.y+.35*rtD.x),rtBeach*.9);
  float rtWet=1.0-smoothstep(1.2,4.6,rtShoreH+(rtD.y-.5)*2.4+(rtC.y-.5)*2.0);
  rtColor*=1.0-rtWet*.58;rtRough=mix(rtRough,.36,rtWet*.85);
  // Snow: altitude decides, slope sheds it, hollows and shaded faces keep it longer.
  float rtSnowH=rtY-rtAltitude.z+(rtB.x-.5)*250.0+(rtC.y-.5)*120.0+(rtD.x-.5)*36.0+(rtShade-.5)*70.0;
  float rtSnow=smoothstep(-rtAltitude.w,rtAltitude.w,rtSnowH);
  float rtHold=smoothstep(.60,.80,rtN.y+rtTilt.y*.16+(rtMid.x-.5)*-.16+(rtD.y-.5)*.1);
  rtSnow=smoothstep(.34,.66,rtSnow*rtHold+(rtE.x-.5)*.12*rtSnow);
  rtColor=mix(rtColor,rtPal[10]*(.90+.12*rtD.x),rtSnow);rtRough=mix(rtRough,.62,rtSnow);
  rtTilt*=1.0-rtSnow*.72;
`;

const DESERT=`
  float rtSteep=smoothstep(.012,.10,1.0-rtN.y);
  float rtRaw=max(smoothstep(.30,.80,vTerrainMask.y)*.85,rtSteep*1.05);
${ROCK_RELIEF}
  vec3 rtGround=mix(rtPal[0],rtPal[1],smoothstep(.40,.68,rtB.x*.4+rtA.y*.6)*.55);
  rtGround=mix(rtGround,rtPal[3],smoothstep(.46,.72,rtA.x*.55+rtB.y*.3+rtC.x*.15)*.55);
  rtGround=mix(rtGround,rtPal[8],smoothstep(.5,.75,rtC.y*.6+rtD.x*.4)*.5);
  // Dry washes: pale threads along the zero line of the large noise field.
  float rtWash=(1.0-smoothstep(.003,.014+rtPixel*.0003,abs(rtA.y-.5+(rtB.x-.5)*.06)))*smoothstep(.36,.60,rtB.y);
  rtGround=mix(rtGround,rtPal[9]*1.06,rtWash*.5*(1.0-rtSteep));
  // Scrub reads as a grey-green stipple long after single plants have been culled.
  float rtScrub=smoothstep(.03,.30,vTerrainMask.x+(rtB.y-.5)*.2)*smoothstep(.42,.60,rtD.y*.5+rtC.y*.5);
  rtGround=mix(rtGround,rtPal[2],rtScrub*.78*(1.0-rtWash));
  rtGround=mix(rtGround,rtPal[8]*.9,smoothstep(.2,.9,vTerrainMask.z)*(.30+.35*rtC.x));
  rtGround*=(.80+.40*rtD.x)*(.76+.48*rtE.x)*(.72+.56*rtF.x)*(.90+.20*rtC.x);
  float rtLevel=rtY+(rtB.x-.5)*34.0+(rtC.x-.5)*7.0,rtSpan=max(abs(rtDx.y),abs(rtDy.y)),rtHard,rtHardUp;
  vec3 rtStone=rtStrataColor(rtLevel,rtSpan,rtHard);rtStrataColor(rtLevel+3.0,rtSpan,rtHardUp);
  // Hard beds stand out: tilt the surface where hardness changes with height.
  rtTilt.y+=clamp((rtHard-rtHardUp)*7.0,-.7,.7)*rtRock*(1.0-rtW.y);
  rtStone*=(.60+.40*rtBig.x+.40*rtMid.x)*(.80+.40*rtFine.x)*mix(1.0,rtBig.y*rtMid.y*rtFine.y,.36)*(.80+.40*rtHard)*(.74+.52*rtStreak);
  // Desert varnish runs down the faces.
  rtStone=mix(rtStone,rtPal[6],smoothstep(.56,.80,rtStreak)*.5*(1.0-rtW.y));
  // Talus apron: broken stone at the foot of the walls, lighter than the wall.
  float rtTalus=smoothstep(.08,.34,rtRaw+(rtD.x-.5)*.25+(rtC.y-.5)*.2)*(1.0-rtRock);
  rtGround=mix(rtGround,mix(rtPal[7],rtStone,.35)*(.60+.80*rtE.y),rtTalus*.75);
  // Side-lit grain: the slope channels hold the finest octaves and keep close ground crisp.
  rtGround*=clamp(1.0+(rtD.z-rtD.w)*.34+(rtE.z-rtE.w)*.62+(rtF.z-rtF.w)*.62,.35,1.7)*(1.0-.26*smoothstep(.56,.74,rtE.y));
  vec3 rtColor=mix(rtGround,rtStone,rtRock);
  float rtRough=mix(.97,.88,rtRock);
`;

const SHARED_END=`
  // Soft ground relief. Slopes are dimensionless, so far layers keep shading at regional zoom.
  vec2 rtSoft=rtB.zw*.30+rtC.zw*.24+rtD.zw*.17*rtGroundRelief+(rtE.zw*.34+rtF.zw*.34)*rtGroundRelief;
  rtTilt=rtTilt*rtRock-vec3(rtSoft.x,0.0,rtSoft.y)*(1.0-rtRock*.7);
  rtNormalWorld=normalize(rtN+rtTilt-rtN*dot(rtTilt,rtN)*.5);
  rtRoughness=rtRough;
  diffuseColor.rgb=diffuse*rtColor;
`;

export const terrainDetailSurface=(desert:boolean):string=>`
rtDx=dFdx(vTerrainWorld);rtDy=dFdy(vTerrainWorld);
vec3 rtNormalWorld;float rtRoughness;
{
${SHARED_START}${desert?DESERT:TEMPERATE}${SHARED_END}}
`;

/** Baked terrain self-shadow from sun-shadows.ts: R8, one texel per heightfield vertex,
 * 1 = lit, 0 = in the shadow of other terrain. Strength 0 (no mask yet) changes nothing. */
export const TERRAIN_SHADOW_MASK_FRAGMENT=`
if(rfTerrainShadowStrength>0.0){
  vec2 rtMaskUv=(vTerrainWorld.xz/rfWorld.w+.5)/vec2(textureSize(rfTerrainShadowMask,0));
  float rtLit=mix(1.0,texture2D(rfTerrainShadowMask,rtMaskUv).r,rfTerrainShadowStrength);
  reflectedLight.directDiffuse*=rtLit;reflectedLight.directSpecular*=rtLit;
}
`;
