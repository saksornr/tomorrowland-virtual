// Estimated starting tempos for the light rig, never readings of the
// recording. Variable-tempo shows can be re-phased by tapping the beat.
// The player only supplies its elapsed time. No audio samples are read.
const tempos=new Map([
  [120,['Lost Frequencies','GoldFish','Kölsch','John Newman','Henri PFR','DJ Tennis','Maxi Meraki']],
  [124,['ARTBAT','Miss Monique','Agents Of Time','Kevin de Vries','Marsh','Henri Bergmann','YOUNA','CamelPhat','Mind Against','Eli & Fur b2b Yotto']],
  [130,['Steve Aoki','R3HAB','Alok','BOTCASH','Dimitri Vegas & Like Mike','WUKONG','DVBBS']],
  [136,['Ian Asher','Meguru','Nakadia','Oppidan','Hyalyte','Aly & Fila','Ferry Corsten','Cosmic Gate']],
  [145,['Vini Vici','Infected Mushroom','Puffer P','Somnia','Vegas','Blazy','Blastoyz b2b WHITENO1SE','Amber Broos b2b Space 92','Lilly Palmer','X CLUB.','Saint Ludo']],
  [150,['Pegassi','Hannah Laing','Brennan Heart','Nico Moreno','Novah','Da Tweekaz','MANDY','Funk Tribu']],
  [155,['Sub Zero Project']],
  [174,['Netsky','Andromedik']]
].flatMap(([bpm,artists])=>artists.map(artist=>[artist,bpm])));

export class SetClock{
  constructor(artist){
    this.defaultTempo=tempos.get(artist)??128;
    this.reset();
  }
  reset(){
    this.bpm=this.defaultTempo;
    this.offset=0;
    this.taps=[];
  }
  tap(seconds){
    const taps=this.taps;
    const gap=seconds-taps.at(-1);
    if(gap>1||gap<0)taps.length=0;
    else if(gap<.2)return;
    taps.push(seconds);
    if(taps.length>8)taps.shift();
    const phase=this.phase(seconds);
    if(taps.length>=3){
      const gaps=taps.slice(1).map((n,i)=>n-taps[i]).sort((a,b)=>a-b);
      const middle=Math.floor(gaps.length/2);
      const spacing=(gaps[middle]+gaps[gaps.length-1-middle])*.5;
      this.bpm=Math.min(200,Math.max(65,Math.round(60/spacing)));
    }
    // Keep the nearest beat number when the tempo changes halfway through
    // a long set. This keeps an armed light-desk loop in the same bar.
    this.offset=Math.round(phase)*60/this.bpm-seconds;
  }
  phase(seconds){return (seconds+this.offset)*this.bpm/60}
  cue(seconds,track){
    const phase=Math.max(0,this.phase(seconds)),bar=phase/4%32;
    const thump=Math.exp(-(phase%1)*7.6);
    const energy=bar<8?.56:bar<16?.85:bar<20?.35:bar<24?.38+(bar-20)*.155:1;
    const blue=.5+.5*Math.cos((phase+track*8)*Math.PI/32);
    return {phase,track,thump,energy,blue};
  }
}
