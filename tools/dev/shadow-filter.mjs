// node tools/dev/shadow-filter.mjs [chromium|firefox|webkit] [--headed]
// Render the real contact-shadow filter on a known 8 × 8 depth pattern.
// A successful shader compilation alone cannot tell us if the driver
// interpolates comparisons. Check fractional positions along both axes.
import assert from 'node:assert/strict';
import {open} from '../browser.mjs';

const engine=process.argv[2]??'chromium';
const game=await open({engine,page:'mark.svg',headless:!process.argv.includes('--headed')});
try{
  const result=await game.page.evaluate(async()=>{
    const {castShader,castUniforms,castDefines}=await import('./castlight.js');
    const canvas=document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
    const width=canvas.width=39,height=canvas.height=23;
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:false});
    if(!gl)throw Error('WebGL 2 required');
    const manual=!!castDefines(castUniforms(gl)).CAST_TEXELS;
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,8,8);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.GEQUAL);
    for(const parameter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]){
      gl.texParameteri(gl.TEXTURE_2D,parameter,manual?gl.NEAREST:gl.LINEAR);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete depth target');
    const covered=(x,y)=>(x*5+y*3+x*y)%13<5;
    gl.clearDepth(.75);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);gl.clearDepth(.25);
    for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(covered(x,y)){
      gl.scissor(x,y,1,1);gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    const program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,'#version 300 es\n'+source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}');
    attach(gl.FRAGMENT_SHADER,`precision highp float;
      ${manual?'#define CAST_TEXELS 1':''}
      ${castShader}
      out vec4 color;
      void main(){
        vec3 p=vec3((gl_FragCoord.xy/vec2(${width}.,${height}.)-.5)*1.25,0.);
        color=vec4(vec3(nearbyShadow(p,vec3(0.,1.,0.))),1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const location=name=>gl.getUniformLocation(program,name);
    gl.uniform3f(location('castStep'),1/8,0,1);
    gl.uniform3f(location('castAxis'),0,1,0);
    gl.uniformMatrix4fv(location('castMatrix'),false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
    gl.drawArrays(gl.TRIANGLES,0,3);
    const data=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Shadow readback failed');
    // Evaluate the separable tent directly, independently of the shader's
    // pairing of adjacent texels. The sample region excludes the edge fade.
    const weight=distance=>Math.max(0,1-Math.abs(distance)*.5);
    let maxError=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const u=(x+.5)/width*5+1,v=(y+.5)/height*5+1;
      let sum=0;
      for(let j=0;j<8;j++)for(let i=0;i<8;i++)if(covered(i,j))sum+=weight(i-u)*weight(j-v);
      maxError=Math.max(maxError,Math.abs(data[4*(y*width+x)]-Math.round(sum*255/4)));
    }
    return {manual,samples:width*height,maxError};
  });
  console.log(engine,result);
  assert(result.maxError<=1,'Shadow samples should match the reference within one 8-bit level');
}finally{await game.close()}
