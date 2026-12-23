// What people say before, during and after a fight. Short, so that it can
// be read as a subtitle while things are happening.
const lines={
  ouch:['Ow! What was that for?','Hey! My sunglasses!','Did that just happen?','Excuse me?!','I felt that in my wristband.'],
  fight:['Right. Hold my lemonade.','You picked the wrong dance floor.','Oh, it is on.','Come on then, twinkle toes!','I have been stretching for this all day.','Nobody punches me before the drop.'],
  join:['Oi! That is my friend!','Two against one? Sounds fair to me.','I am with them!','Nobody touches our picnic crew!'],
  laugh:['Ha! Is that all?','My nan hugs harder than that.','Good one! Now dance.','That tickled!','You need more sleep, friend.'],
  flee:['Not the face!','Security! Somebody!','I only came for the music!','I am telling everyone about this!','Help! A maniac in festival shoes!'],
  beaten:['Okay, okay. You win.','I can see so many stars…','Is the ground supposed to spin?','I yield! I yield!','Tell the band… I liked the second song.'],
  shake:['And stay away!','Next year I am bringing my cousin!','You are off my playlist!','Run, run! Just like I would!'],
  proud:['And that is how it is done.','Somebody get them a water.','Too much sun, not enough guard.'],
  resident:['Hands down, please. We talk here, we do not box.','Really? Breathe in. Breathe out. Better.','I would rather dance with you than do this.','Save it for the ring in the West Gardens.'],
  staff:['No boxing the crew. The ring is in the West Gardens.','I am working here! Try the ring.','Friend, I have the radio. Think about it.']
};
let last='';
export function line(kind,roll=Math.random()){
  const list=lines[kind];
  let i=Math.floor(roll*list.length)%list.length;
  // Never the same words twice in a row.
  if(list[i]===last)i=(i+1)%list.length;
  return last=list[i];
}

