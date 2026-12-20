// Short, opt-in microphone turns. End the recognition session completely
// while a guest is speaking. Permission to take another turn lasts only
// for this conversation, and only until the player stops or looks away.
const $=id=>document.getElementById(id);

export function dictation({onLine,notice,listen,canListen,interrupt}){
  const member=$('microphone'),info=$('micInfo'),form=$('say'),partial=$('heard');
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const available=!!Recognition&&window.isSecureContext;
  member.hidden=!available;
  let rec=null,timer=0,again=false;
  const active=()=>!!(rec||again);
  function display(){
    const on=active();
    if(!on)delete form.dataset.mic;
    else form.dataset.mic=rec?'on':'paused';
    partial.hidden=!on;
    partial.textContent=rec?'Listening…':again?'Mic paused for reply':'';
    member.setAttribute('aria-pressed',String(on));
    member.title=on?'Stop mic':'Voice input options';
    member.setAttribute('aria-label',member.title);
  }
  function stop(){
    clearTimeout(timer);
    info.hidden=true;
    again=false;
    if(rec){
      rec.onresult=rec.onerror=rec.onend=null;
      try{rec.abort()}catch{}
      rec=null;
      listen(false);
    }
    display();
  }
  function problem(){
    stop();
    notice('Voice input unavailable · Type a reply instead');
  }
  function begin(keep){
    stop();
    if(!available||!canListen()||document.hidden)return;
    again=keep;
    try{
      const turn=rec=new Recognition();
      turn.lang='en-US';
      turn.interimResults=true;
      turn.continuous=false;
      notice('');
      listen(true);
      display();
      member.focus({preventScroll:true});
      turn.onresult=e=>{
        if(turn!==rec)return;
        const result=e.results?.[e.resultIndex||0],words=result?.[0]?.transcript?.trim();
        if(!words)return;
        if(result.isFinal===false){partial.textContent=words.slice(0,180);return}
        const keep=again;
        stop();
        if(!canListen()||document.hidden)return;
        if(/^(stop listening|turn off (the )?(mic|microphone)|stop (the )?mic)[!.? ]*$/i.test(words)){
          notice('Microphone off');
          return;
        }
        again=keep;
        display();
        onLine(words);
      };
      turn.onerror=event=>{
        if(turn!==rec)return;
        if(event?.error==='no-speech')stop();
        else problem();
      };
      turn.onend=()=>{if(turn===rec)stop()};
      turn.start();
      if(turn===rec)timer=setTimeout(stop,11500);
    }catch{problem()}
  }
  function replyEnded(){
    if(!again||rec)return;
    clearTimeout(timer);
    // Allow the last syllable and its short reflections to clear.
    timer=setTimeout(()=>{if(again)begin(true)},429);
  }
  $('listen').onclick=()=>begin(false);
  $('keepTalking').onclick=()=>begin(true);
  member.onclick=()=>{
    interrupt();
    if(active()||!info.hidden){stop();notice('');return}
    info.hidden=false;
    $('listen').focus({preventScroll:true});
  };
  $('cancelMic').onclick=()=>{stop();$('words').focus({preventScroll:true})};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',stop);
  return {active,stop,replyEnded,get listening(){return !!rec}};
}
