// Only use the public SoundCloud widget. Playback and volume stay in
// the provider's visible player. The game receives timing events only.
let loading;
function widgetAPI(){
  if(window.SC?.Widget)return Promise.resolve(window.SC.Widget);
  if(loading)return loading;
  loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const fail=()=>{
      clearTimeout(timeout);
      loading=null;
      script.remove();
      reject(new Error('SoundCloud player unavailable'));
    };
    const timeout=setTimeout(fail,14000);
    script.src='https://w.soundcloud.com/player/api.js';
    script.referrerPolicy='strict-origin-when-cross-origin';
    script.onload=()=>{
      clearTimeout(timeout);
      if(window.SC?.Widget)resolve(window.SC.Widget);
      else fail();
    };
    script.onerror=fail;
    document.head.append(script);
  });
  return loading;
}

export function audioStream(screen,{state,failure}){
  let widget,frame,timer,dead=false,ready=false,playing=false,position=0,ended=false;
  const events=[];
  function stop(){
    dead=true;
    clearTimeout(timer);
    if(widget){
      for(const event of events)widget.unbind(event);
      widget=null;
    }
    frame?.remove();
  }
  function unavailable(message){
    if(dead)return;
    stop();
    failure(message,position);
  }
  function pause(){
    if(ready&&playing)widget?.pause();
  }
  function toggle(){
    if(!ready||!widget)return;
    if(playing)pause();
    else widget.play();
  }
  async function start(path,artist,at=0){
    if(location.protocol==='file:'){
      unavailable('Open the online game for the built-in player, or listen on SoundCloud.');
      return;
    }
    if(!navigator.onLine){
      unavailable('Offline. Reconnect to hear this mix or play Island Radio.');
      return;
    }
    state('loading');
    try{
      const Widget=await widgetAPI();
      if(dead)return;
      frame=document.createElement('iframe');
      frame.title=artist+' · SoundCloud mix';
      frame.allow='autoplay; encrypted-media';
      frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.src='https://w.soundcloud.com/player/?'+new URLSearchParams({
        url:'https://soundcloud.com/'+path,auto_play:false,visual:true,
        show_artwork:true,show_comments:false,color:'#ffa842'
      });
      screen.replaceChildren(frame);
      timer=setTimeout(()=>unavailable('SoundCloud didn’t respond. Try again or open the mix on SoundCloud.'),20000);
      widget=Widget(frame);
      function on(name,listener){
        const event=Widget.Events[name];
        events.push(event);
        widget.bind(event,data=>{if(!dead)listener(data)});
      }
      function progress(data){
        if(Number.isFinite(data?.currentPosition))position=data.currentPosition/1000;
      }
      on('PLAY_PROGRESS',progress);
      on('SEEK',progress);
      on('PLAY',()=>{
        playing=true;ended=false;
        if(document.hidden){pause();return}
        state('playing');
      });
      on('PAUSE',()=>{
        playing=false;
        if(!ended)state('paused');
      });
      on('FINISH',()=>{
        playing=false;ended=true;position=0;
        state('ended');
      });
      on('ERROR',()=>unavailable('SoundCloud can’t play this mix here.'));
      on('READY',()=>{
        clearTimeout(timer);
        ready=true;
        state('ready');
        if(at>=1)widget.seekTo(Math.floor(at*1000));
        if(!document.hidden)widget.play();
      });
    }catch{unavailable('SoundCloud couldn’t load. Try again or open the mix on SoundCloud.')}
  }
  return {start,stop,toggle,pause,time:()=>position};
}
