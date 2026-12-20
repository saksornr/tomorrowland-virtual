// The renderer's working palette is square-root encoded. The film curve
// expects linear radiance and returns a display-ready value. Keeping the
// same curve in the direct path prevents an exposure jump in Auto mode.
export const filmShader=`
  vec3 developFilm(vec3 light){
    const vec3 luma=vec3(.2126,.7152,.0722);
    light=max(light,vec3(0.));
    float y=dot(light,luma);
    vec3 balance=mix(vec3(.991,1.016,1.036),vec3(1.026,1.,.983),night);
    vec3 x=light*balance*(.793+.075*night);
    // Gentle toe, nearly linear mids, then a long highlight shoulder.
    // Keep some common-channel gain so gels don't instantly go white.
    vec3 curve=x*(2.51*x+.075)/(x*(2.43*x+.59)+.14);
    float peak=max(x.r,max(x.g,x.b));
    vec3 linked=x*(2.51*peak+.075)/(peak*(2.43*peak+.59)+.14);
    vec3 c=sqrt(mix(curve,linked,.22*smoothstep(.241,1.6,peak)));
    c=mix(vec3(dot(c,luma)),c,.941-.083*smoothstep(.85,2.91,y));
    // A small cool black level holds shadow detail in unlit scenery.
    c+=vec3(.011,.021,.034)*(1.-smoothstep(.0,.159,y));
    return clamp(c,0.,1.);
  }
`;
