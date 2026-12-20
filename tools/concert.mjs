import assert from 'node:assert/strict';
import {sets,byId,time,venues} from '../dist/timetable.js';
import {recordings,catalogue,videoId,validId,watchURL} from '../dist/recordings.js';
import {mixes,audioURL} from '../dist/mixes.js';
import {setSlug,setKey,featured} from '../dist/concert.js';
import {SetClock} from '../dist/set-clock.js';
import {Radio,transport} from '../dist/radio.js';

assert.equal(sets.length,158);
assert.equal(byId.size,sets.length);
assert.equal(new Set(sets.map(setKey)).size,sets.length);
assert.equal(sets.filter(s=>recordings.has(s.artist)).length,110);
assert.equal(mixes.size,21);
assert.equal(new Set([...mixes.values()].map(m=>m.id)).size,mixes.size);
for(const [name,mix] of mixes){
  assert(sets.some(s=>s.artist===name),name);
  assert(mix.audio&&mix.event&&mix.channel);
  assert.match(audioURL(mix),/^https:\/\/soundcloud\.com\/tomorrowland\/[a-z0-9-]+$/);
  assert(mix.minutes>=55&&mix.minutes<=65);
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
assert(recordings.size>=109);
assert.equal(new Set([...recordings.values()].map(r=>r.id)).size,recordings.size);
for(const [name,r] of recordings){
  assert(sets.some(s=>s.artist===name),name);
  assert(r.event&&r.channel&&validId(r.id));
  assert.equal(r.local,r.event==='Thailand 2026');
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
const storage={get(){return this.value},set(_,v){this.value=v;return true}};
const choice=catalogue(storage),custom=recordings.get('Alok').id;
assert.equal(choice.replace(garrix,'bad input'),false);
assert.equal(choice.get(garrix).id,youtube);
assert(choice.replace(garrix,custom));
assert.equal(catalogue(storage).get(garrix).id,custom);
assert(!choice.get(garrix).local);
assert.equal(choice.get(garrix,'mixes'),mixes.get(garrix.artist));
choice.replace(garrix,null);
assert.equal(catalogue(storage).get(garrix).id,youtube);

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
  videos:recordings.size,mixes:mixes.size,thailand:[...recordings.values()].filter(r=>r.local).length
});
