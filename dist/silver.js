// The silver outfit has a dark satin lining with rows of silver settings.
// Keep each stone in cloth coordinates. Its flash follows the view and
// the stage rather than changing its colour randomly between frames.
export const silverShader=`
  void silver(float kind,vec3 p,vec3 world,vec2 uv,vec3 V,inout vec3 N,
              inout vec3 base,inout float micro,inout float rough,
              inout vec3 f0,out float sparkle){
    sparkle=0.;
    if(kind==45.){
      float grain=noise((p.xy+p.z)*vec2(411.,693.));
      base=vec3(.112,.099,.128)*(.73+.51*grain);
      f0=vec3(.051);
      rough=.399;
      micro=.000047*(grain-.5);
      return;
    }
    if(kind==38.||kind==39.||kind==44.||kind==46.){
      bool shorts=kind==39.;
      float hem=1.-smoothstep(.0027,.0044,uv.x);
      float line=1.-smoothstep(.00034,.00082,abs(uv.x-.0054));
      float a=atan(p.x,-p.z+.004);
      float h=p.y+(kind==46.?-.011*uv.y:0.)+(shorts?.027:.011)*cos(2.*a);
      // Stagger the embroidery on the bias. The footprint filter rolls
      // subpixel crystals into a continuous silver-thread reflection.
      vec2 st=vec2(a*31.19,h*292.);
      st.x+=.223*st.y;
      float footprint=length(fwidth(st));
      float sharp=1.-smoothstep(.62,2.21,footprint);
      st.x+=.5*mod(floor(st.y),2.);
      vec2 cell=floor(st);
      vec2 q=fract(st)-.5;
      float seed=hash(cell);
      float spin=hash(cell.yx+7.37)*6.283;
      float r=max(abs(q.x),abs(q.y))*.34+.66*length(q);
      float size=.38+.057*sin(9.42*seed);
      float width=clamp(.32*footprint,.04,.19);
      float disc=1.-smoothstep(size-width,size+width,r);
      float scale=1.-smoothstep(.14,.38,abs(r-.17));
      float fill=mix(.544,disc,sharp);
      float bead=smoothstep(.162,.28,seed)*fill;
      float lace=.5+.5*cos(22.*a+sin(h*124.)*4.);
      float dust=noise((p.xy+p.z*.37)*327.);
      if(kind==46.){
        lace=.5+.5*cos(33.*uv.y+.73*cos(a*4.));
        bead*=.637+.32*lace;
      }
      float edge=max(line,hem);
      vec3 lining=shorts?vec3(.292,.257,.326):vec3(.457,.427,.489);
      vec3 silver=mix(vec3(.653,.659,.73),vec3(.971,.892,.841),seed);
      vec3 dye=mix(lining,silver,bead*.879+.094*lace);
      base=mix(dye,vec3(.828,.773,.707),edge*.782)*(.844+.242*dust);
      if(shorts){
        base*=vec3(.535,.521,.617);
        bead*=.37;
      }
      rough=mix(.534,.27,bead*.86+.121*hem);
      f0=mix(vec3(.054),vec3(.348,.385,.413),.72*bead+.23*edge);
      micro=.00005*dust+.00014*line+.000177*sharp*disc*(.76+.24*scale);
      sparkle=sharp*disc*step(.666,seed)*(.431+.56*scale);
      vec3 T=normalize(cross(N,abs(N.y)<.98?vec3(0.,1.,0.):vec3(1.,0.,0.)));
      vec3 B=cross(T,N);
      vec3 tilt=cos(spin)*T+sin(spin)*B;
      N=normalize(N+(tilt*(.07+.48*seed)+.278*(q.x*T+q.y*B))*sharp*disc);
    }else{
      // Flat crown facets and a cooler, darkened pavilion give the
      // pendants alternating lit and reflected faces when they swing.
      bool stone=kind==42.||kind==43.||kind==47.;
      if(stone){
        vec3 facet=cross(dFdx(world),dFdy(world));
        if(dot(facet,facet)>1.e-23){
          float direction=sign(dot(N,normalize(facet)));
          N=normalize(N+.91*direction*normalize(facet));
        }
      }
      float edge=pow(1.-sat(abs(dot(N,V))),2.);
      base=stone?mix(vec3(.625,.824,.963),vec3(.884,.69,.962),edge):
                 vec3(.694,.696,.711);
      f0=stone?vec3(.248,.364,.411):vec3(.578,.573,.579);
      if(kind==47.){
        base=mix(vec3(.017,.128,.844),vec3(.088,.653,1.),edge);
        f0=vec3(.047,.177,.513);
      }
      rough=stone?.178:.257;
      sparkle=stone?.98:.41;
    }
  }
  vec3 reflection(vec3 N,vec3 V,vec3 light,vec3 lamp,vec3 beam,
                  float glitter,float shade){
    vec3 R=reflect(-V,N);
    float height=smoothstep(-.23,.249,R.y);
    vec3 environment=mix(vec3(.051,.024,.037),vec3(.157,.208,.296),height);
    float horizon=exp2(-14.*abs(R.y-.07));
    environment+=.331*horizon*beam;
    float stage=pow(sat(dot(R,light)),54.);
    float lampPost=pow(sat(dot(R,normalize(vec3(.716,.428,-.521)))),97.);
    vec3 star=lamp*stage+vec3(.871,.976,1.)*lampPost;
    return (1.-.54*shade)*(environment+glitter*star*1.67);
  }
`;
