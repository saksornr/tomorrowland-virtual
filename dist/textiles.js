// Coordinates stay on the unposed panel. The garment moves the ink, the
// piping and the high-frequency yarn together as the shoulder rotates.
export const clothInputs=(storage)=>`
  ${storage} vec3 trousers;
  ${storage} vec4 dye;
  ${storage} float cut;
`;
export const fabricSurface=`
  uniform sampler2D prints,woven;
  vec2 block(float slot,vec2 st){
    vec2 cell=vec2(mod(slot,4.),3.-floor(slot*.25));
    return (cell+clamp(st,.018,.982))*.25;
  }
  vec3 fabric(vec3 p,float kind,vec2 edge,vec3 tee,vec3 accent,out float bump){
    bool shirt=kind==8.||kind==9.||kind>=31.;
    vec3 paint=shirt?tee:trousers;
    float seam=1.-smoothstep(.003,.009,edge.x);
    bool piping=kind==9.||kind==11.;
    vec2 uv=p.xy+p.z*vec2(.371,.097);
    float creases=noise(uv*vec2(82.,21.)+dye.z);
    float grain=noise(uv*vec2(231.,472.)+dye.z);
    float low=1.-smoothstep(.047,.182,abs(p.y-.547));
    float stress=sin((p.y+.228*p.x)*197.+creases*4.18+dye.z);
    float y=fract((uv.y+.126*uv.x)*496.);
    float thread=sin(y*6.283)*sin(uv.x*1326.);
    float fibre=(grain-.5)+.251*thread*(1.-smoothstep(.27,.61,fwidth(uv.x)*514.));
    if(shirt){
      float rib=0.;
      if(dye.y>=.0){
        vec2 q=p.xy*vec2(4.16,4.32)+p.z*vec2(.459,-.19)+dye.z;
        if(kind==32.||kind==34.)q+=vec2(.161,.052);
        vec2 st=1.-abs(2.*fract(q*.5)-1.);
        vec3 dyeColor=texture2D(woven,block(dye.y,st)).rgb;
        paint=dyeColor*(.764+.211*tee);
      }
      if((dye.y<0.||dye.w>1.5)&&dye.x>=0.&&kind==8.){
        float front=1.-step(.0,p.z);
        float small=abs(dye.w-front)<.5?1.:0.;
        float side=1.-2.*front;
        vec2 st=vec2(side*p.x,p.y-.699)+vec2(.046,-.035)*small;
        st=st*mix(vec2(6.7,6.32),vec2(23.19),small)+.5;
        float border=.5-max(abs(st.x-.5),abs(st.y-.5));
        float blend=smoothstep(.006,.042,border)*smoothstep(.014,.034,abs(p.z));
        vec3 ink=texture2D(prints,block(dye.x,st)).rgb;
        float level=max(ink.x,max(ink.y,ink.z));
        float coverage=smoothstep(.034,.286,level);
        vec3 target=mix(ink,vec3(.081,.093,.137)+ink*.196,smoothstep(.541,.814,dot(paint,vec3(.3,.54,.16))));
        paint=mix(paint,target,blend*coverage*(.923+.112*fibre));
      }
      if(kind==8.||kind==9.){
        float collar=1.-smoothstep(.003,.009,edge.x);
        if(piping)collar=1.;
        float collarY=smoothstep(.603,.707,p.y);
        float contrast=step(.626,fract(dye.z*4.72));
        float trim=mix(.16,.76,contrast)*collar*collarY;
        paint=mix(paint,mix(paint*.514,accent,.42*contrast),trim);
        rib=collar;
        if(cut==7.)rib=1.;
        if(cut==1.||cut==6.){
          float band=1.-smoothstep(.002,.004,abs(edge.x-.008));
          paint=mix(paint,mix(vec3(.838,.83,.739),accent,.42),band*collarY*.89);
        }
      }else{
        float applique=(kind==31.||kind==34.)?1.:0.;
        float border=min(min(edge.x,1.-edge.x),min(edge.y,1.-edge.y));
        seam=1.-smoothstep(.015,.096,border);
        float channel=1.-smoothstep(.006,.032,abs(border-.059));
        if(kind==34.)channel=max(channel,1.-smoothstep(.008,.024,abs(edge.y-.861)));
        paint*=1.-.168*seam*applique;
        paint+=.131*channel*(.446+.554*sin((p.x+p.y)*1764.));
      }
      paint*=1.+rib*.059*sin(3141.*p.x)*(1.-smoothstep(.09,.51,fwidth(p.x)*492.));
      if(dye.w>2.5){
        float band=1.-smoothstep(.0,.002,abs(p.y-.62+.096*abs(p.x))-.011);
        paint=mix(paint,accent,band*.911);
      }
    }else{
      // Double outside seam on the denim and a faded knee.
      float knee=1.-smoothstep(.017,.14,abs(p.y-.291));
      float selvedge=1.-smoothstep(.001,.003,abs(abs(p.z+.003)-.004));
      selvedge*=smoothstep(.054,.084,abs(p.x));
      vec2 st=vec2(abs(p.x)-.056,p.y-.461);
      float pocket=max(abs(st.x)-.028,max(st.y-.038,-st.y-.041+.52*abs(st.x)));
      float back=smoothstep(.021,.045,p.z);
      paint*=1.-.17*(1.-smoothstep(.0,.005,pocket))*back;
      float topstitch=1.-smoothstep(.00051,.0021,abs(abs(pocket+.002)-.002));
      paint+=back*topstitch*(.112+.057*fibre)*vec3(1.,.759,.477);
      paint=paint*(1.+.129*knee+.051*creases)+.083*selvedge;
      paint+=.093*max(.0,fibre)*vec3(.86,.95,1.);
    }
    float stitch=1.-smoothstep(.00045,.0017,abs(edge.x-.0068));
    stitch*=.53+.45*sin((uv.x+uv.y+p.z)*1137.);
    // Narrow valleys where slack material gathers at the waist, under
    // the arms and at the bent knees. Run them across the weave.
    float fold=p.y+.284*abs(p.x)+.568*p.z*p.x;
    float drape=noise(vec2(36.*p.x+19.*p.z,fold*133.)+vec2(dye.z,cut));
    float tension=shirt?low+.62*smoothstep(.061,.133,abs(p.x)):
        1.-smoothstep(.026,.156,abs(p.y-.297));
    float wrinkle=tension*(1.-smoothstep(.098,.461,drape));
    bump=.000029*fibre+.000084*(creases-.5)+.000115*low*stress-.000349*wrinkle;
    if(!piping&&kind<31.){
      paint*=1.-.163*seam;
      paint+=.146*stitch;
      bump+=stitch*.00004;
    }
    return paint*(.928+.151*creases+.135*fibre+.038*low*stress-.127*wrinkle);
  }
`;
export const fabricShader=clothInputs('uniform')+fabricSurface;
