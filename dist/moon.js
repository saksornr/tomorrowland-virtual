// A continuous dome coordinates the moon, its track on the water and the
// cool key light on buildings. Project stars from world directions so a
// turn through north never crosses a texture seam.
export const moonShader=`
  vec3 starLayer(vec2 p,float density,float radius){
    vec2 id=floor(p);
    float seed=hash(id);
    vec2 offset=vec2(hash(id+71.),hash(id.yx+167.))*.68+.16;
    vec2 d=fract(p)-offset;
    float width=max(radius,.42*length(fwidth(p)));
    float spot=exp(-dot(d,d)/max(.0001,width*width));
    float weight=radius/width;
    float light=smoothstep(1.-density,1.,seed)*(.87+.13*sin(61.*seed+1.7*t));
    vec3 tint=mix(vec3(.62,.801,1.),vec3(1.,.912,.756),hash(id.yx-42.));
    return tint*(spot*weight*weight*light);
  }
  vec3 moonSky(vec3 ray,float elevation,vec3 hills){
    float up=max(0.,ray.y);
    vec2 chord=ray.xz/(1.+up);
    vec2 drift=vec2(-.009,.004)*t;
    float veil=vapor(ray.xz*vec2(4.61,6.4)/(.176+up)+drift);
    float opacity=smoothstep(.493,.74,veil);
    float zenith=smoothstep(.024,.94,up);
    vec3 sky=mix(vec3(.065,.112,.253),vec3(.013,.018,.064),sqrt(zenith));
    // A faint band of unresolved stars is interrupted by dark dust lanes.
    float band=dot(ray,vec3(-.461,.368,-.806));
    float dust=vapor(chord*21.7+53.);
    float streak=exp(-band*band*43.)*smoothstep(.304,.734,dust);
    sky+=vec3(.093,.062,.097)*streak;
    vec3 stars=starLayer(chord*134.,.031,.081)*.846;
    stars+=starLayer(chord*312.+19.,.047,.129)*(.271+.463*streak);
    float gap=length(ray-moonDirection);
    float halo=exp(-gap*9.4)+1.71*exp(-gap*51.);
    sky+=stars*smoothstep(.056,.207,up)*smoothstep(.019,.054,gap);
    sky+=vec3(.229,.46,.793)*halo*.63;
    // Intersect the sight line with a small spherical disc. Its projected
    // normal keeps the limb and phase independent of camera orientation.
    if(gap<.026){
      vec3 right=normalize(cross(moonDirection,vec3(0.,1.,0.)));
      vec3 top=cross(right,moonDirection);
      vec2 q=vec2(dot(ray,right),dot(ray,top))/.0189;
      float radius=length(q);
      vec3 normal=vec3(q,sqrt(max(.0,1.-dot(q,q))));
      float maria=vapor(q*3.37+vec2(26.,71.));
      float rock=.64+.27*smoothstep(.36,.631,maria)+.18*noise(q*51.);
      float sun=max(0.,dot(normal,vec3(-.493,.189,.849)));
      vec3 moon=vec3(.918,.965,1.)*rock*(.391+1.537*sqrt(sun));
      float edge=max(.012,33./pixels);
      sky=mix(sky,moon,1.-smoothstep(1.-edge,1.+edge,radius));
    }
    vec3 cloud=mix(vec3(.091,.102,.195),vec3(.267,.371,.562),halo);
    sky=mix(sky,cloud,opacity*(.77-.29*halo));
    vec3 horizon=hills*vec3(.217,.264,.453)+vec3(.014,.025,.073);
    return mix(horizon,sky,smoothstep(.022,.147,elevation));
  }
`;
