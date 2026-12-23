// What security says out loud. Short enough to read while running.
export const lines={
  greet:['Evening!','Enjoying the music?','Drink some water today?','Lovely night for it.','Sunscreen. Trust me.','Toilets? Left at the lotus.'],
  notice:['Hm?','Hang on a second…','Did you see that?','Oi oi. What’s this?'],
  witness:['Hello, security?','Um, security? Hi!','You won’t believe this…','Yes, I’ll hold.'],
  hushed:['Ooh, is that a balloon?','You know what? Never mind.','Forget I said anything!'],
  soaked:['My phone! It’s soaked!','Brrr! Forget it!'],
  approach:['Excuse me! A word?','Hello there. Yes, you.','Can I borrow you for a second?'],
  scold:['We keep it friendly here, okay?','Hands to yourself, please.','My mum is at this festival!','That is not on the timetable.'],
  offer:['Say sorry and we’re good.','One little sorry. That’s all.'],
  forgiven:['Apology accepted. Off you dance!','Good on you. Have fun!','See? Easy. Enjoy the set.'],
  warned:['Last warning. Be nice.','I’ve got my eye on you!'],
  fled:['Hey! We were talking!','Rude! Now it’s a chase.'],
  chase:['Stop! Security!','Come back here!','No running at the festival!','Why are they always so fast?','Slow down, I just ate!'],
  flank:['I’ll cut them off!','Going round the side!','Take the left!'],
  spotted:['There!','Got you!','I see you!','Over here, everyone!'],
  lost:['Where did they go?','They were right here…','Split up. Check the crowd.'],
  search:['Seen anybody suspicious?','Check behind the palms.','Nothing here.','Was it the orange hat?','I heard something…'],
  clear:['Must’ve been the wind.','My feet are killing me.','Back to my post, then.','That was my favourite song, too.'],
  grab:['Gotcha!','Tag! You’re it!','And that’s a catch.'],
  slipped:['Slippery one!','Whoa, hey!','How did you do that?'],
  knocked:['My cap!','Ow, my dignity!','I’m fine! I’m fine.'],
  wet:['Right in the radio!','Cold! Cold! Cold!','This is a new uniform!'],
  escort:['This way, please.','Mind the step.','Nice shoes, by the way.'],
  boat:['Cut the engine, captain!','Pull over! Well, stop over!','No wake zone! Sort of!'],
  roadblock:['Road’s closed, sunshine!','Nobody dances past here.'],
  chief:['Attention! Stop having the wrong kind of fun!','I have a megaphone and I will use it!','Somebody get my good shoes!',
    'You! In the outfit! Halt!','This goes in the newsletter!','I was napping, you know!'],
  verdict:['Fine paid. Water stays here. Be nice!','That’s it. Go and hug a tree.','Try the hammock. It helps.']
};
const last=Object.create(null);
// Avoid saying the same thing twice in a row.
export function line(kind,random=Math.random){
  const list=lines[kind];
  let i=Math.floor(random()*list.length);
  if(list.length>1&&i===last[kind])i=(i+1)%list.length;
  last[kind]=i;
  return list[i];
}
