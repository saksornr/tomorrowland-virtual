// Graphics settings shared by the renderer, the settings screen and the tests.
// A preset fills in every value. A player's own choices replace single values
// and stay in place until another preset is chosen. This file has no DOM and
// no renderer, so it also runs in Node.
//
// Levels run from 0 (cheapest) to 2 (best). They index the same three-entry
// tables the renderer has always used for quality 0, 1 and 2.
export const levels=['tier','shadows','crowd','reflections','effects','detail'];
export const switches=['dynamic','blur','focus'];
const preset=(tier,rest={})=>Object.freeze({tier,shadows:tier,crowd:tier,reflections:tier,effects:tier,detail:tier,
  dynamic:false,blur:true,focus:true,...rest});
// Stored under tmr.quality. The keys 0, 1 and 2 predate this file.
export const presets=Object.freeze({
  0:preset(0),
  balanced:preset(1,{shadows:0,crowd:0,reflections:0,detail:0}),
  1:preset(1),
  2:preset(2)
});
export const presetIds=['auto','0','balanced','1','2'];
// The rungs Auto can stand on, cheapest first.
export const ladder=['0','balanced','1','2'];

// Use a renderer name when available. Ask for the debug extension only
// on WebGL and ANGLE labels. A hidden name is not evidence of a CPU.
export function softwareGL(gl){
  const name=gl.getParameter(gl.RENDERER);
  const cpu=/swiftshader|llvmpipe|software|lavapipe|softpipe/i;
  if(cpu.test(name))return true;
  if(name&&!/webgl|^angle$/i.test(name))return false;
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  return !!info&&cpu.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
}

// Keep only known keys with allowed values. Stored under tmr.graphics.
export function cleanGraphics(saved){
  const out={};
  for(const key of levels)if(key!=='tier'&&[0,1,2].includes(saved?.[key]))out[key]=saved[key];
  for(const key of switches)if(typeof saved?.[key]==='boolean')out[key]=saved[key];
  return out;
}
// choice   a preset id. Unknown ids behave like Auto.
// custom   the player's own values from cleanGraphics()
// rung     where Auto currently stands on the ladder
export function resolveGraphics(choice='auto',custom={},rung=2){
  const auto=!Object.hasOwn(presets,choice);
  const id=auto?ladder[Math.max(0,Math.min(ladder.length-1,rung))]:String(choice);
  return Object.freeze({...presets[id],...auto?{dynamic:true}:{},...cleanGraphics(custom),preset:id,auto});
}
