// A single, visible, native player. Loading the island, browsing the lineup
// and opening a shared set link don't contact YouTube.
let pending;
function api(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(pending)return pending;
  pending=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const fail=()=>{
      clearTimeout(timeout);
      script.remove();
      pending=null;
      reject(new Error('YouTube player unavailable'));
    };
    const timeout=setTimeout(fail,14000);
    window.onYouTubeIframeAPIReady=()=>{
      clearTimeout(timeout);
      resolve(window.YT);
    };
    script.src='https://www.youtube.com/iframe_api';
    script.referrerPolicy='strict-origin-when-cross-origin';
    script.onerror=fail;
    document.head.append(script);
  });
  return pending;
}

// Keep native playback, ads, expand, captions and volume controls intact.
// Every callback is bound to one selection, even during slow navigation.
export function stream(screen,{state,failure}){
  let player,frame,ready=false,dead=false,timer,monitor,lastTime=0;
  function remember(){
    if(!ready||!player)return;
    const t=player.getCurrentTime();
    if(Number.isFinite(t)&&t>=0)lastTime=t;
  }
  const unavailable=message=>{
    if(dead)return;
    stop();
    failure(message,lastTime);
  };
  function stop(){
    dead=true;
    clearTimeout(timer);clearInterval(monitor);
    player?.destroy();
    frame?.remove();
    player=null;
  }
  function pause(){
    if(ready&&[1,3].includes(player?.getPlayerState()))player.pauseVideo();
  }
  function toggle(){
    if(!ready||!player)return;
    if([1,3].includes(player.getPlayerState()))pause();
    else player.playVideo();
  }
  async function start(id,artist,at=0){
    lastTime=at;
    if(location.protocol==='file:'){
      unavailable('Open the online game for the built-in player, or watch on YouTube.');
      return;
    }
    if(!navigator.onLine){
      unavailable('Offline. Reconnect to watch this set or play Island Radio.');
      return;
    }
    state('loading');
    try{
      const YT=await api();
      if(dead)return;
      // Use an explicit iframe so the origin, referrer and capability
      // policy are set before any navigation, including on mobile Safari.
      frame=document.createElement('iframe');
      const url=new URL('https://www.youtube-nocookie.com/embed/'+id);
      url.search=new URLSearchParams({enablejsapi:1,origin:location.origin,
        playsinline:1,controls:1,rel:0,autoplay:0});
      if(at>=1)url.searchParams.set('start',Math.floor(at));
      frame.title=artist+' · YouTube set';
      frame.allow='autoplay; encrypted-media; picture-in-picture';
      frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.allowFullscreen=true;
      frame.src=url;
      screen.replaceChildren(frame);
      timer=setTimeout(()=>unavailable('YouTube didn’t respond. Try again or open the set on YouTube.'),20000);
      player=new YT.Player(frame,{events:{
        onReady(e){
          if(dead)return;
          clearTimeout(timer);
          ready=true;
          state('ready');
          const r=frame.getBoundingClientRect();
          if(!document.hidden&&r.height>=200&&r.width>=200&&r.top>=-1&&r.left>=-1&&
            r.bottom<=innerHeight+1&&r.right<=innerWidth+1)e.target.playVideo();
        },
        onStateChange(e){
          if(dead)return;
          if(e.data===1&&document.hidden){pause();return}
          const next=({0:'ended',1:'playing',2:'paused',3:'buffering',5:'ready'})[e.data];
          clearInterval(monitor);
          if(e.data===1)monitor=setInterval(remember,800);
          if(e.data===2)remember();
          if(next)state(next);
        },
        onAutoplayBlocked(){if(!dead)state('ready')},
        onError({data}){
          unavailable(data===100?'This upload is private or unavailable. Try a different link.':
            [101,150].includes(data)?'YouTube can’t play this video here.':
            data===5?'YouTube playback stopped in this browser.':
            data===153?'YouTube could not identify this browser. Open the set on YouTube.':
            'This set couldn’t play here. Try YouTube or choose a different set.');
        }
      }});
    }catch{unavailable('YouTube couldn’t load. Check your connection or open the set on YouTube.')}
  }
  return {start,stop,toggle,pause,time:()=>ready&&player?player.getCurrentTime()||0:0};
}
