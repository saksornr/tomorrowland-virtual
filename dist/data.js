export const cameras=[
  {id:'front',name:'Front',icon:'camera'},
  {id:'crowd',name:'Crowd',icon:'person'},
  {id:'wide',name:'Wide',icon:'wide'},
  {id:'aerial',name:'Aerial',icon:'aerial'},
  {id:'pov',name:'POV',icon:'eye',label:'Attendee POV'}
];
export const POV=cameras.findIndex(c=>c.id==='pov');
// Only the MainStage has a playable front-of-house lighting position.
export const DESK=cameras.length;
const mainCameras=[...cameras,{id:'desk',name:'Light desk',icon:'faders'}];
export const cameraList=stage=>stage===0?mainCameras:cameras;

export const stages = [
  {id:'sunspire', name:'MainStage', hue:'#ffc763', icon:'sun', genre:'Progressive house', x:0, z:-7.6, y:2.4, height:5.72, angle:0, track:'Golden Hour', description:'Seven stone faces watch over the crowd at Consciencia. Golden Hour opens with piano chords and builds to a soaring house melody.'},
  {id:'grove', name:'The Grove', hue:'#59efaf', icon:'leaf', genre:'Organic house', x:-12.8, z:-5.25, y:1.38, height:6.1, angle:.29, track:'Understory', description:'A dance floor beneath an old island tree. Warm bass, plucked strings and hand percussion drift through the leaves.'},
  {id:'tidal', name:'Tidal', hue:'#57dbff', icon:'wave', genre:'Melodic dance', x:13.35, z:-.05, y:1.02, height:4.45, angle:-.34, track:'Blue Current', description:'A shell-shaped stage on the eastern shore. Bright synths and rippling arpeggios carry out over the water.'},
  {id:'bloom', name:'Bloom', hue:'#ff85b8', icon:'flower', genre:'Disco house', x:-9.4, z:5.65, y:1.02, height:4.26, angle:.25, track:'Petal Pop', description:'A giant lotus opens onto a garden of pink blossoms. Funky bass lines and bright disco chords keep the garden moving.'},
  {id:'afterglow', name:'Afterglow', hue:'#bf9aff', icon:'gem', genre:'Trance', x:7.56, z:6.64, y:1.02, height:5.02, angle:-.2, track:'Ultraviolet', description:'Violet crystals rise above the south beach. Fast pulses and long, shimmering melodies build to a euphoric finish.'}
];
export {days,sets,time} from './timetable.js';
