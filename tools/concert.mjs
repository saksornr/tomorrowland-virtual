import assert from 'node:assert/strict';
import {sets,byId,time,venues} from '../dist/timetable.js';
import {recordings,videoChoices,catalogue,videoId,validId,watchURL,runtime,videoLabel,picks} from '../dist/recordings.js';
import {mixes,audioURL} from '../dist/mixes.js';
import {setSlug,setKey,featured,recordingLink} from '../dist/concert.js';
import {SetClock} from '../dist/set-clock.js';
import {Radio,transport} from '../dist/radio.js';

assert.equal(sets.length,158);
assert.equal(byId.size,sets.length);
assert.equal(new Set(sets.map(setKey)).size,sets.length);
assert.equal(new Set(sets.map(s=>s.artist)).size,151);
assert.equal(sets.filter(s=>recordings.has(s.artist)).length,157);
assert.equal(mixes.size,31);
assert.equal(new Set([...mixes.values()].map(m=>m.id)).size,mixes.size);
for(const [name,mix] of mixes){
  assert(sets.some(s=>s.artist===name),name);
  assert(mix.audio&&mix.event&&mix.channel);
  assert.match(audioURL(mix),/^https:\/\/soundcloud\.com\/[a-z0-9_-]+\/[a-z0-9_-]+$/);
  assert(mix.minutes>=20&&mix.minutes<=180);
}
const counts=[[11,10,9,7,7,6,3],[11,7,10,10,7,6,3],[10,7,9,10,7,5,3]];
for(const [day,expected] of counts.entries()){
  for(const [venue,n] of expected.entries()){
    const slots=sets.filter(s=>s.day===day&&s.venue===venue);
    assert.equal(slots.length,n);
    assert(slots.every((s,i)=>s.stage===venues[venue].stage&&s.start>=13*60&&
      s.start<s.end&&s.end<=25*60&&(!i||s.start>=slots[i-1].end)));
  }
  for(let stage=0;stage<5;stage++){
    const s=featured(stage,day);
    assert(s&&s.stage===stage&&s.day===day&&recordings.has(s.artist));
  }
}
const garrix=sets.find(s=>setSlug(s)==='martin-garrix');
assert.equal(garrix,featured(0,0));
assert.equal(time(garrix.start),'23:50');
assert.equal(time(garrix.end),'00:50');
assert.equal(garrix.end-garrix.start,60);
assert.equal(sets.find(s=>s.artist==='Ferry Corsten').start,1440);
const youtube='QkGIWwEzhrY';
assert.equal(recordings.get(garrix.artist).id,youtube);
assert.equal(watchURL(youtube,43.7),watchURL(youtube)+'&t=43s');
assert.equal(watchURL(youtube,-7),watchURL(youtube));
assert.equal(recordings.size,150);
const videos=[...videoChoices.values()].flat();
assert.equal(videos.length,392);
assert.equal(new Set(videos.map(r=>r.id)).size,videos.length);
for(const [artist,choices] of videoChoices){
  assert.equal(recordings.get(artist),choices[0]);
  for(const clip of choices){
    assert.equal(videoId(watchURL(clip.id)),clip.id);
    assert(validId(clip.id)&&clip.channel&&clip.event);
    assert(Number.isInteger(clip.seconds)&&clip.seconds>0&&runtime(clip));
    assert.equal(clip.local,clip.event==='Thailand 2026'&&clip.kind==='set');
    if(clip.kind==='set')assert(clip.seconds>=1200);
    if(clip.short)assert.match(videoLabel(clip),/^(Clip|Track) · /);
    if(clip.solo)assert(artist.includes(clip.solo)&&videoLabel(clip).includes(clip.solo));
  }
}
assert.equal(runtime(recordings.get('Martin Garrix')),'1:00:53');
assert.equal(new Set([...recordings.values()].map(r=>r.id)).size,recordings.size);
for(const [name,r] of recordings){
  assert(sets.some(s=>s.artist===name),name);
  assert(r.event&&r.channel&&validId(r.id));
  assert.equal(r.local,r.event==='Thailand 2026'&&r.kind==='set');
  assert.equal(videoId(watchURL(r.id)),r.id);
}
for(const value of [
  youtube,watchURL(youtube)+'&list=RDQkGIWwEzhrY&start_radio=1',
  'youtu.be/'+youtube+'?si=test','https://music.youtube.com/watch?v='+youtube,
  'https://youtube.com/live/'+youtube,'https://www.youtube-nocookie.com/embed/'+youtube
])assert.equal(videoId(value),youtube);
for(const value of ['','<script>','javascript:alert(1)','https://youtube.com.evil.test/watch?v='+youtube,
  'https://evil.test/@youtube.com/watch?v='+youtube,'https://youtu.be/bad','//www.youtube.com/playlist?list=abc',
  'https://user@example.com/'+youtube,'https://youtube.com/watch?v=too_short',
  'https://youtube.com:8888/watch?v='+youtube,'file://youtu.be/'+youtube]){
  assert.equal(videoId(value),null,value);
}
const storage={get(k){return this[k]},set(k,v){this[k]=v;return true}};
const choice=catalogue(storage),custom=recordings.get('Alok').id;
for(const s of sets){
  const choices=choice.choices(s);
  assert(choices.length>=2&&choice.get(s),s.artist);
  assert.equal(new Set(choices.map(c=>c.id)).size,choices.length);
  if(picks.includes(s.artist))assert(choice.get(s,'picks'));
  if(choice.get(s,'full'))assert.equal(choice.get(s,'full').kind,'set');
  for(const clip of choices){
    if(clip.audio)assert.match(audioURL(clip),/^https:\/\/soundcloud\.com\/[a-z0-9_-]+\/[a-z0-9_-]+$/);
  }
}
assert.equal(choice.replace(garrix,'bad input'),false);
assert.equal(choice.get(garrix).id,youtube);
assert(choice.replace(garrix,custom));
assert.equal(catalogue(storage).get(garrix).id,custom);
assert(!choice.get(garrix).local);
assert.equal(choice.get(garrix,'mixes'),mixes.get(garrix.artist));
choice.replace(garrix,null);
assert.equal(catalogue(storage).get(garrix).id,youtube);

const alternate=choice.choices(garrix)[1];
assert(choice.choose(garrix,alternate.id));
assert.equal(catalogue(storage).get(garrix),alternate);
assert.equal(catalogue(storage).get(garrix,'local').id,youtube);
assert.equal(choice.choose(garrix,'unlisted'),false);
assert.equal(choice.get(garrix),alternate);
assert(choice.choose(garrix,mixes.get(garrix.artist).id));
assert(choice.get(garrix).audio);
assert(!choice.get(garrix,'video').audio);
const root='https://example.com/?artists=1#mainstage/time-2350/pov';
assert.equal(new URL(recordingLink(root,garrix,alternate)).searchParams.get('v'),alternate.id);
assert.equal(new URL(recordingLink(root,garrix,choice.get(garrix))).searchParams.get('mix'),'1');
assert.equal(new URL(recordingLink(root,garrix,{id:custom,custom:true})).search,'');
assert.equal(new URL(recordingLink(root,garrix,recordings.get(garrix.artist))).search,'?set=martin-garrix');
const clock=new SetClock('Martin Garrix');
for(const t of [3133,3133.5,3134,3134.5])clock.tap(t);
assert.equal(clock.bpm,120);
assert(Math.abs(clock.phase(3134.5)-Math.round(clock.phase(3134.5)))<1e-8);
assert(clock.cue(3134.5,0).thump>.99);
clock.tap(17);
assert.equal(clock.taps.length,1);
clock.reset();
assert.equal(clock.bpm,128);
const radio=new Radio();
radio.show={current:garrix,cue:()=>clock.cue(85,2)};
assert.equal(radio.timing,radio.show);
assert.equal(transport(radio).track,2);
radio.show.current=null;
assert.equal(radio.timing,radio);
assert.equal(transport(radio),null);
console.log('Checked 158 performances, midnight, video links, saved edits and tap tempo.',{
  videos:videos.length,artists:recordings.size,mixes:mixes.size,thailand:videos.filter(r=>r.local).length
});
