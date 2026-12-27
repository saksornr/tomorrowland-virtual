// Use one deflection for the main pass and the sun's depth pass. The
// sling is pinned at both ends. Its low seaward edge supports the feet.
export const hammockVertex=`
  uniform float reclining;
  float hammockSag(vec3 p){
    vec2 d=p.xz+vec2(17.51,13.435);
    float edge=1.-smoothstep(.123,.358,abs(d.x));
    float weight=(1.-smoothstep(.034,.137,abs(d.x-.31*d.y)))*
                 (1.-smoothstep(.041,.106,abs(d.y-.057)));
    return .048*edge*smoothstep(.023,.144,-d.y)+.029*reclining*weight;
  }
`;

// The existing art and irradiance fields store amplitudes. The BRDF works
// in linear energy. Convert back once before compositing with the show.
export const brdf=`
  const float invPi=.31830988618;
  vec3 fresnelSchlick(vec3 f0,float cosine){
    float x=1.-sat(cosine);
    return f0+(1.-f0)*x*x*x*x*x;
  }
  // Trowbridge-Reitz distribution, height-correlated Smith visibility.
  // Integrate the cosine here so the grazing limit remains well behaved.
  vec3 ggx(vec3 n,vec3 v,vec3 l,vec3 f0,float roughness){
    float nl=sat(dot(n,l)),nv=max(.002,sat(dot(n,v)));
    vec3 halfVector=normalize(l+v);
    float nh=sat(dot(n,halfVector));
    float a=roughness*roughness,a2=a*a;
    float f=nh*nh*(a2-1.)+1.;
    float D=a2*invPi/max(.000001,f*f);
    float gv=nl*sqrt(nv*nv*(1.-a2)+a2);
    float gl=nv*sqrt(nl*nl*(1.-a2)+a2);
    float visibility=.5/max(.00001,gv+gl);
    return fresnelSchlick(f0,dot(l,halfVector))*min(16.,nl*D*visibility);
  }
  // Use the surface gradient in world units. This works on both sides of
  // a leaf, across mirrored UVs and on relief meshes without tangents.
  vec3 emboss(vec3 p,vec3 n,float height){
    vec3 dx=dFdx(p),dy=dFdy(p);
    vec3 u=cross(dy,n),v=cross(n,dx);
    float area=dot(dx,u);
    vec3 slope=u*dFdx(height)+v*dFdy(height);
    float bound=max(abs(area),length(slope)*1.87);
    return normalize(n-sign(area)*slope/max(.00000001,bound));
  }
  // Widen the lobe where geometric and texture normals vary faster than
  // the pixel grid. This tames specular crawl on wires and gilded edges.
  float filterRoughness(vec3 n,float roughness){
    vec3 dx=dFdx(n),dy=dFdy(n);
    float variance=min(.133,.114*(dot(dx,dx)+dot(dy,dy)));
    #ifdef GPU
      return clamp(sqrt(roughness*roughness+variance),.032,1.);
    #else
      return clamp(sqrt(roughness*roughness+variance),.195,1.);
    #endif
  }

`;
export const materialShader=brdf+`
  // Capture the broad environment lobe from increasingly coarse mips. The
  // traced field supplies local occluders and the radiance of nearby lamps.
  vec3 environment(vec3 r,float roughness){
    float az=atan(r.x,-r.z)*.63661977+.5;
    float alt=asin(clamp(r.y,-1.,1.));
    vec2 uv=vec2(az,.128+max(.0,alt)*.81);
    float lod=2.+6.6*roughness;
    vec3 noon=textureLod(dayMap,uv,lod).rgb;
    vec3 dusk=textureLod(duskMap,uv,lod).rgb;
    vec3 gold=mix(vec3(1.,.546,.214),vec3(.409,.34,.508),smoothstep(.03,.41,alt));
    dusk=mix(dusk,mix(gold,dusk*.18,cue),theater);
    vec3 sky=mix(noon,dusk,night);
    vec3 ground=mix(vec3(.265,.21,.163),vec3(.119,.087,.153),night);
    return mix(ground,sky,smoothstep(-.34,.117,r.y));
  }
  vec3 reflectedLight(vec3 p,vec3 normal,vec3 r,float roughness,float limit,bool roundLamp){
    vec3 sky=environment(r,roughness);
    if(rt<.5)return sky;
    vec3 start=p+(normal*1.43+r*.42)/rtOrigin.w;
    vec3 hit=sceneRay(start,r,limit,false);
    vec3 local=glossyLight(hit,start,r,sky);
    float blur=roughness*roughness*smoothstep(.17,5.,hit.y);
    float weight=1.-.67*blur;
    if(roundLamp&&hit.x>.5){
      // A lamp occupies only part of its voxel. Give the bright core a
      // round footprint about the ray, fading into the wider sky lobe.
      vec3 cell=fract((start-rtOrigin.xyz+r*hit.y)*rtOrigin.w)-.5;
      vec3 offset=cell-r*dot(cell,r);
      float hot=smoothstep(.62,1.27,max(local.r,max(local.g,local.b)));
      float core=1.-smoothstep(.0,.41,dot(offset,offset));
      weight*=mix(1.,core*(1.-roughness),hot);
    }
    return mix(sky,local,weight);
  }
`;
