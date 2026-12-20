// Brief conversations for people walking or waiting with a friend.
// Every question can cut to any voice in the corresponding answer row.
// Each pair has a reason to look at each other or turn back to the show.
const lines={
  hey:['Hey, over here!', 'Hey, right here!', 'Hey! I’m here!', 'Hey, look who’s here!'],
  wave:['Oh, hey! You made it!', 'There you are!', 'Hey! Good to see you!', 'There’s my friend!'],
  spot:['Hey, come join us!', 'Come over here!', 'Hey! Got a spot for you!', 'Come on over!'],
  beat:['Oh, I know this one!', 'Wait, is this the one?', 'Oh! This song!', 'Listen! Hear that?'],
  beatBack:['Turn it up!', 'Yeah! Here we go!', 'Oh, I love this bit!', 'I know, right?'],
  feet:['My feet are killing me!', 'Wrong shoes for this!', 'I can’t feel my feet!', 'My poor feet!'],
  feetBack:['One more song?', 'Sit down for a bit?', 'Yeah, mine too!', 'Break after this?'],
  wheel:['Fancy a ride on the wheel?', 'How about the wheel?', 'Want to go on the wheel?', 'The big wheel next?'],
  wheelBack:['Only if you come with me!', 'Oh, yeah! Let’s do it!', 'I’m scared of heights!', 'Maybe later?'],
  picture:['Did you get the shot?', 'How’s the picture?', 'Did that come out?', 'How’d the photo turn out?'],
  pictureBack:['My eyes are closed!', 'I’ll send it to you!', 'Oh, look at my face!', 'Let’s take another one.'],
  time:['What time is it?', 'Have you got the time?', 'Hey, what’s the time?', 'How late is it?'],
  timeBack:['We’ve got loads of time.', 'I left my phone behind.', 'Don’t ask!', 'No idea!'],
  food:['Are you hungry?', 'Want to get some food?', 'Can we get a snack?', 'Food after this?'],
  foodBack:['I could eat!', 'There’s a noodle place!', 'I’m starving!', 'Ooh, yes please!']
};
export const calls=['hey','wave','spot'];
export const exchanges=['beat','feet','wheel','picture','time','food'];
export const sideKey=(voice,key)=>voice+'.'+key;
export function sideLines(voice){
  const out={};
  let i=0;
  for(const [key,variants] of Object.entries(lines)){
    const index=(voice*(i%2?3:1)+(voice>>2)*i+Math.floor(i*2.67))%variants.length;
    out[sideKey(voice,key)]=variants[index];
    i++;
  }
  return out;
}
