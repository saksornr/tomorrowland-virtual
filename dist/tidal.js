// Pure shader functions. The surface pass and the island BVH use the same
// positions, colours and animation clock, including rays that miss the screen.
const tidalGeometry=`
  vec3 tidalAxis(){return vec3(sin(-.34),0.,cos(-.34));}
  vec3 tidalCenter(){return vec3(13.35,2.532,-.05)+tidalAxis()*.40;}
`;
export const tidalShader=tidalGeometry+`
  vec2 tidalPlane(vec3 p){
    vec3 axis=tidalAxis();
    return vec2(dot(p,vec3(axis.z,0.,-axis.x)),p.y);
  }
  // The baked RGB already includes the blue LEDs. Only vary the excess
  // blue energy, preserving warm lanterns and occlusion in the static bake.
  vec3 tidalReturn(vec3 p,vec3 incoming,float time,float phase,float dark){
    vec3 delta=p-tidalCenter();
    float d2=dot(delta,delta);
    if(d2>24.||dark<.01)return incoming;
    float spill=max(0.,incoming.b-incoming.r);
    if(spill<=.001)return incoming;
    float wave=sin(length(tidalPlane(delta))*9.3-time*.56-phase*.26);
    float weight=(1.-smoothstep(9.,24.,d2))*dark*spill;
    return incoming+weight*vec3(.26-.23*wave,.68+.26*wave,1.12+.43*wave);
  }
  // Moving caustics from the lens skim the low stones at the stage apron.
  // Keep the same projection on an off-screen reflection hit.
  vec3 tidalFloor(vec3 p,float access,float time,float phase,float dark){
    vec3 delta=p-tidalCenter();
    float d2=dot(delta,delta);
    if(d2>28.||dark<.01)return vec3(0.);
    vec3 axis=tidalAxis();
    float across=tidalPlane(delta).x;
    float along=dot(delta,axis);
    float reach=(1.-smoothstep(12.,28.,d2))*smoothstep(.5,1.65,along);
    float clock=time*.56+phase*.26;
    float x=6.8*across+.76*sin(9.2*along-clock);
    float z=8.7*along+1.36*sin(5.8*across+clock);
    float fold=sin(x+.78*clock)+sin(z-.94*clock);
    float ridge=1./(1.+43.*fold*fold);
    float pulse=.5+.5*cos(along*4.65-clock);
    return vec3(.048,.416,.659)*reach*access*dark*(.28+.48*ridge+.34*pulse);
  }
  // A glass float with a compass rose engraved on the inside. The raised
  // shell and the moving water behind it shift at different rates with view.
  vec3 tidalPearl(vec3 rel,vec3 through,float facing,float time,float phase,float thump){
    vec3 axis=tidalAxis();
    float path=clamp((dot(rel,axis)+.16)/max(.18,-dot(through,axis)),0.,1.4);
    vec2 uv=tidalPlane(rel)/.793;
    vec2 bed=tidalPlane(rel+path*through);
    float r=length(uv);
    float a=atan(uv.x,uv.y+.00001);
    float tide=time*.38+phase*.065;
    float caustic=sin(18.*bed.x+sin(12.*bed.y+tide)+tide)+
                  sin(16.*bed.y+sin(14.*bed.x-tide)-tide);
    float foam=1./(1.+24.*caustic*caustic);
    float swell=sin(8.*a-5.*r+tide)*.5+.5;
    vec3 sea=mix(vec3(.018,.063,.213),vec3(.024,.619,.848),
                 .16+.57*swell+.26*foam);
    sea*=.51+.42*cos(28.*r-2.*tide+1.7*swell);
    sea+=vec3(.069,.54,.69)*foam*.48;
    // Two opposed sets of eight ribs, capped in gold. Fade the spokes
    // toward the central pearl before their angular spacing gets too small.
    float petal=cos(8.*a+.29*sin(tide));
    float seam=abs(abs(r-.55)-(.18+.125*petal));
    float inlay=1.-smoothstep(.004,.022,seam);
    float leaf=1.-smoothstep(.0,.15,seam);
    float spokes=pow(max(0.,cos(32.*a+3.*sin(8.*a)+tide)),5.)*smoothstep(.27,.58,r);
    float halo=exp(-55.*abs(r-.875))+exp(-62.*abs(r-.211));
    vec3 gold=vec3(1.77,.87,.21);
    vec3 c=sea+vec3(.082,.561,.694)*(leaf+.58*spokes);
    c+=gold*(inlay*(.67+.34*swell)+halo*.89);
    c+=vec3(.22,.923,1.24)*pow(1.-facing,2.)*.83;
    float glint=exp(-r*r*63.)*(1.42+.68*thump);
    c+=vec3(.95,1.13,1.16)*glint;
    return c*exp(-vec3(.34,.146,.068)*path);
  }

  // Shallow wavefronts climb from the pearl across the curved LED blades.
  vec3 tidalBlade(vec3 p,vec3 accent,float seq,float time,float phase,float thump){
    vec2 uv=tidalPlane(p-tidalCenter());
    float tide=time*.56+phase*.26;
    float angle=atan(uv.x,uv.y+.0001);
    float crest=length(uv)*9.3-tide+1.6*cos(6.*angle+tide*.32)+seq*.54;
    float ripple=sin(crest+.56*sin(crest*1.7+angle*5.));
    float sheen=pow(.5+.5*cos(crest*2.1+seq),9.);
    float edge=pow(.5+.5*cos(crest*.49+.24*sin(8.*angle)),14.);
    vec3 blue=mix(vec3(.019,.052,.211),accent,.41+.35*ripple);
    return blue+vec3(.09,.72,.85)*sheen*(.51+.32*thump)+vec3(1.18,.71,.26)*edge*.74;
  }
`;

// Fade through the same pool of light on the near, middle and distant
// guest rigs. The upward bounce cools cloth while lanterns still warm faces.
export const tidalGuests=tidalGeometry+`
  // The pearl lights opposite shoulders on opposite sides of the apron.
  vec3 tidalEdge(vec3 p,float wash){
    vec3 axis=normalize(vec3(.862,.253,-.476));
    if(wash<=0.)return axis;
    vec3 source=tidalCenter()-p;
    source.y=max(.25,source.y);
    return normalize(mix(axis,normalize(source),wash));
  }
  float tidalWash(vec3 p){
    vec2 d=p.xz-vec2(12.39,2.66);
    float d2=dot(d,d);
    if(d2>=13.7||night<=0.)return 0.;
    return night*(1.-theater)*(1.-smoothstep(3.3,13.7,d2))*
           (.84+.16*sin(3.1*p.x+2.7*p.z-t*.56-phase*.26));
  }
`;
