// The phone: jobs, games, vehicles, a shop, a diary of numbers and a few
// settings. It lives in the shared side panel, so opening it pauses the
// island. Arrow keys, D-pad, touch and screen readers reach everything.
import {icon} from './icons.js';

const safe=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const number=n=>Math.round(Number(n)||0).toLocaleString('en-US');
const sentence=key=>{
  const words=String(key).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]/g,' ').toLowerCase();
  return words[0].toUpperCase()+words.slice(1);
};
const minutes=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const metres=(j,p)=>Math.round(Math.hypot(p.x-j.x,p.z-j.z)*8)+' m';
const placed=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const spotOf=o=>placed(o)?o:[o?.at,o?.place,o?.start,o?.target,o?.from].find(placed)??null;

// The closest button in a direction, judged by distance along it with a
// penalty for straying to the side. Works for the grid and for lists.
export function neighbour(from,boxes,direction){
  const sideways=direction==='arrowleft'||direction==='arrowright';
  const sign=direction==='arrowleft'||direction==='arrowup'?-1:1;
  let best=-1,score=Infinity;
  boxes.forEach((b,i)=>{
    const dx=b.x-from.x,dy=b.y-from.y;
    const along=(sideways?dx:dy)*sign,across=Math.abs(sideways?dy:dx);
    if(along<4||sideways&&across>Math.max(from.h,b.h)*.6)return;
    const s=along+across*(sideways?2.6:.55);
    if(s<score){score=s;best=i}
  });
  return best;
}

export function phoneUI({world,tab,dismiss,toast,pin,stats,relearn}){
  // option(key,value?), photo(), hide() and time() come from app.js.
  let links={option:()=>false,photo(){},hide(){},time:()=>''};
  let panel=null,page='home',last='';
  const systems=()=>world()?.byId??{};
  const journey=()=>world().journey;
  const list=(id,name='list')=>{
    const s=systems()[id],v=typeof s?.[name]==='function'?s[name]():s?.[name];
    return Array.isArray(v)?v.filter(Boolean):v&&typeof v==='object'?Object.values(v).filter(Boolean):[];
  };
  const marks=id=>systems()[id]?.blips?.()??[];
  function go(name,focus=true){
    page=name;
    const [title,symbol]=titles[name];
    const head=panel.querySelector('.headline>div');
    head.innerHTML=(name==='home'?icon('phone',23):'<button class="dismiss" id="phoneBack" aria-label="Back to all apps">'+icon('left',19)+'</button>')+'<h2>'+title+'</h2>';
    if(name!=='home')head.firstChild.onclick=()=>go('home');
    panel.setAttribute('aria-label',name==='home'?'Phone':'Phone, '+title);
    let body=panel.querySelector('.phone');
    if(!body){body=document.createElement('div');panel.append(body)}
    body.className='scroller phone '+name;
    body.dataset.page=name;
    body.replaceChildren();
    body.scrollTop=0;
    pages[name](body,symbol);
    if(focus)focusFirst();
  }
  function add(body,markup){
    const holder=document.createElement('div');
    holder.innerHTML=markup;
    const node=holder.firstElementChild;
    body.append(node);
    return node;
  }
  // One entry with up to two buttons: [label, action, primary, description].
  function row(body,{symbol,title,detail,note,medal,color,buttons=[]}){
    const node=add(body,'<div class="entry"'+(color?' style="--c:'+safe(color)+'"':'')+'><i>'+icon(symbol,20)+'</i><div><b>'+safe(title)+'</b>'+
      (detail?'<small>'+safe(detail)+'</small>':'')+(note||medal?'<em>'+(medal?'<span class="medal '+safe(medal)+'">'+icon('medal',14)+safe(sentence(medal))+'</span>':'')+safe(note??'')+'</em>':'')+'</div></div>');
    for(const [label,act,primary,spoken] of buttons){
      const b=document.createElement('button');
      b.type='button';b.className=primary?'primary':'travel';b.textContent=label;
      b.setAttribute('aria-label',(spoken??label)+' '+title);
      b.onclick=act;
      node.append(b);
    }
    return node;
  }
  const empty=(body,symbol,title,text)=>add(body,'<div class="saved-empty"><i>'+icon(symbol,27)+'</i><h3>'+title+'</h3><p>'+text+'</p></div>');
  // Put a place on the map and close the phone, ready to follow the route.
  function guide(name,p){
    pin({x:p.x,z:p.z,name});
    dismiss();
    toast('Pinned '+name);
  }
  function result(ok,good,bad){
    if(ok===false){toast(bad);return false}
    if(good)toast(good);
    return true;
  }
  const reward=v=>v==null||v===0?'':typeof v==='object'?reward(v.cash):typeof v==='number'?number(v)+' coins':String(v);
  const best=g=>{
    const v=g.best??g.record??g.score;
    if(v==null||v===0)return '';
    return 'Best '+(typeof v!=='number'?v:/time|sec|lap/.test(g.unit??'')||g.lower?minutes(v):number(v)+(g.unit?' '+g.unit:''));
  };

  // The current job sits on top of its list and on the home screen.
  function current(body){
    const jobs=systems().jobs,games=systems().games,c=jobs?.current,g=games?.current;
    const incident=systems().incidents?.active;
    if(incident&&!c)row(body,{title:incident.title,detail:incident.objective,note:'Incident · '+metres(journey(),incident),
      symbol:'alert',color:'#79edbc',buttons:[['Pin',()=>guide(incident.title,incident)]]});
    if(!c&&!g)return;
    const failed=c?.state==='failed',t=c??g;
    const steps=t.total>1&&t.progress!=null?Math.min(1,t.progress/t.total):null;
    const node=add(body,'<section class="nowPlaying'+(failed?' failed':'')+'"><span class="eyebrow">'+(failed?'Job failed':c&&list('jobs').find(o=>o.id===c.id)?.contract?'Contract':c?'Current job':'Playing now')+'</span><b>'+safe(t.title)+'</b><p>'+
      safe(failed?t.reason??t.objective:t.objective??t.prompt)+'</p>'+(steps==null?'':'<progress max="1" value="'+steps+'" aria-label="Progress"></progress>')+'<div></div></section>');
    const actions=node.lastElementChild;
    const button=(label,act,primary)=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=label;b.className=primary?'primary':'travel';
      b.onclick=act;actions.append(b);
    };
    if(c){
      (c.options??[]).slice(0,4).forEach((o,i)=>button(o.label??o,()=>{jobs.choose?.(i);dismiss()},!i));
      if(failed&&jobs.retry)button('Try again',()=>{if(result(jobs.retry(),'','This job can’t start right now'))dismiss()},true);
      if(failed&&jobs.skip)button('Skip this part',()=>{if(result(jobs.skip(),'','You can’t skip this part'))dismiss()});
      if(!failed&&c.target)button('Show route',()=>{dismiss();toast('Follow the gold marker')},true);
      if(jobs.abandon)button('Give up',()=>{jobs.abandon();go(page)});
    }else if(games.stop)button('Stop playing',()=>{games.stop();go(page)});
  }
  function purchase(body,id){
    const top=body.scrollTop;
    go(page,false);
    panel.querySelector('.phone').scrollTop=top;
    focusNear(id);
  }
  const pages={
    home(body){
      const w=world(),done=systems().jobs?.completion?.();
      add(body,'<div class="phoneTop"><strong>'+safe(links.time())+'</strong><span>'+icon('token',17)+number(w.cash)+'</span></div>');
      if(Number.isFinite(done)&&done>0){
        const share=Math.round(done*100);
        add(body,'<div class="story"><span>Island story</span><b>'+share+'%</b><progress max="100" value="'+share+'" aria-label="Island story"></progress></div>');
      }
      current(body);
      const island=w.byId.island;
      for(const state of ['nimbus','contested','free']){
        const names=island?.venues?.filter(v=>(island.control?.(v.id)??v.control)===state).map(v=>v.name);
        if(names?.length)add(body,'<p class="hint"><b>'+sentence(state)+'</b> · '+safe(names.join(', '))+'</p>');
      }
      const grid=add(body,'<div class="apps"></div>');
      const apps=[['jobs','jobs','Jobs','#ffc65c'],['games','games','Games','#c3a2ff'],['vehicles','car','Vehicles','#74dcf4'],['shop','shop','Shop','#ff9fbf'],
        ['stats','stats','Stats','#8fe5a8'],[()=>tab('destinations'),'map','Map','#9fc6ff'],[()=>tab('album'),'landscape','Album','#ffb38a'],[()=>{dismiss();links.photo()},'camera','Camera','#e4e6f5'],
        ['friends','friends','Friends','#ffd6a0'],[()=>tab('allSets'),'lineup','DJ sets','#ff9a8d'],['settings','settings','Settings','#c6cade'],[()=>{dismiss();links.hide()},'hide','Hide HUD','#a9b0cc']];
      const crew=systems().crew;
      if(crew?.ledger)apps.splice(4,0,['crew','friends','Crew room','#74ffda'],['messages','chat','Messages','#ffb684'],
        ['ledger','medal','Ledger','#ffe08f']);
      if(links.radio)apps.push([links.radio,'headphones','Radio','#ffd6a0']);
      if(links.lighting)apps.push([links.lighting,'sun','Lighting','#ffe29a']);
      if(links.pause)apps.push([()=>links.pause(),'pause','Pause','#bcdeff']);
      for(const [action,symbol,name,color] of apps){
        if(action==='shop'&&!shops().length)continue;
        const b=add(grid,'<button type="button" class="app" style="--c:'+color+'"><i>'+icon(symbol,25)+'</i>'+name+'</button>');
        b.dataset.app=name;
        if(action==='messages'&&crew.unread){
          b.dataset.unread=crew.unread;
          b.setAttribute('aria-label',name+', '+crew.unread+' unread');
        }
        b.onclick=()=>{b.focus({preventScroll:true});typeof action==='string'?go(action):action()};
      }
    },
    jobs(body){
      const jobs=systems().jobs,all=list('jobs');
      current(body);
      if(!all.length){
        empty(body,'jobs','No jobs yet','Look for gold diamonds on the map and talk to the people waiting there.');
        return;
      }
      const first=all.find(o=>o.contract);
      if(first){
        const skip=add(body,'<button type="button" class="chip">'+icon('flag',19)+'View contracts'+icon('down',16)+'</button>');
        skip.onclick=()=>{
          const title=body.querySelector('h3');
          title.focus({preventScroll:true});
          title.scrollIntoView({block:'start'});
        };
      }
      for(const o of all){
        if(o===first)add(body,'<h3 tabindex="0">Optional contracts</h3>');
        const at=spotOf(o),locked=o.locked||o.available===false,active=jobs.current&&jobs.current.id===o.id;
        const buttons=[];
        if(!locked&&!active){
          if(jobs.start)buttons.push([o.done?'Replay':'Start',()=>{
            if(jobs.start(o.id)===false){at?guide(o.title??o.name,at):toast('This job can’t start right now');return}
            dismiss();
          },!o.done]);
          if(at)buttons.push(['Pin',()=>guide(o.title??o.name,at),false,'Pin']);
        }
        row(body,{symbol:locked?'lock':o.done?'checkCircle':o.contract?'flag':'jobs',title:o.title??o.name??o.id,medal:o.medal,color:o.contract?'#89caff':'#ffc65c',
          detail:locked?(typeof o.locked==='string'?o.locked:o.needs??'Locked for now'):o.detail??o.brief??o.description??o.objective??(o.kind?sentence(o.kind):''),
          note:[o.contract?'Contract':'',active?'In progress':'',o.done&&!o.reward?'No replay pay':reward(o.reward??o.pay),best(o),at&&!locked?metres(journey(),at):''].filter(Boolean).join(' · '),buttons});
      }
    },
    games(body){
      const games=systems().games,all=list('games');
      if(!systems().jobs?.current)current(body);
      if(!all.length){
        empty(body,'games','Nothing played yet','Violet cups on the map mark challenges and mini-games around the island.');
      }
      for(const o of all){
        const at=spotOf(o),locked=o.locked||o.available===false,buttons=[];
        if(games.start&&!locked&&o.remote!==false)buttons.push(['Play',()=>{
          if(games.start(o.id)===false){at?guide(o.title??o.name,at):toast('This game can’t start right now');return}
          dismiss();
        },true]);
        if(at&&!locked)buttons.push(['Pin',()=>guide(o.title??o.name,at)]);
        row(body,{symbol:locked?'lock':'games',title:o.title??o.name??o.id,detail:o.detail??o.description??o.brief??'',medal:o.medal,color:'#c3a2ff',
          note:[best(o),reward(o.reward),at?metres(journey(),at):''].filter(Boolean).join(' · ')||'Not played yet',buttons});
      }
      const found=list('games','collection');
      if(found.length){
        add(body,'<h3>Collection</h3>');
        for(const c of found){
          const total=c.total??c.items?.length??0,have=c.count??c.found?.length??(Number(c.found)||0);
          row(body,{symbol:have>=total&&total?'checkCircle':'star',title:c.title??c.name??sentence(c.kind??c.id??'Treasures'),
            detail:c.detail??'',note:have+' of '+total+' found',color:'#ffe08f'});
        }
      }
    },
    vehicles(body){
      const v=systems().vehicles,j=journey();
      if(j.riding)row(body,{symbol:'car',title:v?.current?.name??j.ride?.name??'Your ride',detail:'You are driving it now',color:'#74dcf4'});
      const kinds=[...list('vehicles','garage'),...v?.garage?[]:list('vehicles')].filter(o=>typeof o==='object'&&(o.name||o.kind||o.spec));
      const near=(kinds.some(placed)||!marks('vehicles').length?kinds:[...kinds,...marks('vehicles').map(b=>({...b,name:b.label??'Vehicle'}))]);
      const sorted=near.map(o=>({o,d:placed(o)?Math.hypot(o.x-j.x,o.z-j.z):-1})).filter(e=>e.o!==j.ride).sort((a,b)=>a.d-b.d);
      if(!sorted.length&&!j.riding){
        empty(body,'car','No vehicles nearby','Golf carts, scooters and buggies are parked around the island. Jet skis wait at the piers.');
        return;
      }
      const names=new Map();
      for(const {o,d} of sorted){
        const title=o.name??o.spec?.name??sentence(o.kind);
        const n=(names.get(title)??0)+1;
        names.set(title,n);
        // The closest two of a kind are plenty.
        if(n>2)continue;
        const buttons=[],call=v?.call??v?.summon;
        if(call&&(o.id!=null||o.kind))buttons.push(['Call',()=>{
          if(result(call.call(v,o.id??o.kind),title+' is on its way','No room for it here'))dismiss();
        },true]);
        if(placed(o))buttons.push(['Pin',()=>guide(title,o)]);
        row(body,{symbol:'car',title,detail:o.detail??(o.owned?'Yours':''),note:d>=0?metres(j,o):'',color:o.color&&typeof o.color==='string'?o.color:'#74dcf4',buttons});
      }
    },
    crew(body){
      const c=systems().crew,here=c.near();
      // At the counter the first thing to see is what you can afford.
      // Directions would push the wallet and the price above the screen.
      if(!here||!c.open)row(body,{symbol:c.open?'friends':'lock',title:c.open?'Crew room open':'Crew room closed',color:'#74ffda',
        detail:c.open?'Visit the counter on foot to buy upgrades.':c.locked,
        note:'Green tent east of the gate · '+metres(journey(),c.place),
        buttons:here?[]:[['Pin',()=>guide(c.place.name,c.place),true]]});
      add(body,'<div class="wallet">'+icon('token',18)+'<b>'+number(world().cash)+'</b><span>coins</span></div>');
      for(const o of c.list()){
        const poor=world().cash<o.price;
        const node=row(body,{symbol:o.owned?'checkCircle':'shop',title:o.title,color:'#74ffda',detail:o.detail,
          note:o.owned?'Fitted':number(o.price)+' coins'+(poor?' · Not enough yet':''),
          buttons:here&&c.open&&!o.owned&&!poor?[['Buy',()=>{
            if(!c.buy(o.id))toast('Visit the crew room with enough coins');
            purchase(body,o.id);
          },true]]:[]});
        node.dataset.id=o.id;
      }
    },
    messages(body){
      const c=systems().crew,mail=c.messages();
      if(!mail.length)empty(body,'chat','No messages yet','Your crew will write as you explore the island.');
      for(const m of mail)row(body,{symbol:'chat',title:m.name,detail:m.text,note:m.unread?'New':'',color:'#ffb684'});
      c.read();
    },
    ledger(body){
      const {story,contracts,routes,medals,incidents,venues,upgrades,milestones}=systems().crew.ledger();
      const lines=[['Story',story],['Contracts',contracts],['Choice routes',routes],['Incidents',incidents],
        ['Free venues',venues],['Crew upgrades',upgrades]];
      add(body,'<dl class="tally">'+lines.map(([name,o])=>'<div><dt>'+name+'</dt><dd>'+o.done+' / '+o.total+'</dd></div>').join('')+'</dl>');
      add(body,'<p class="hint">'+incidents.rescues+' rescues including repeats</p>');
      row(body,{symbol:'medal',title:'Job medals',detail:medals.gold+' gold · '+medals.silver+' silver · '+medals.bronze+' bronze'});
      add(body,'<h3>Milestones · '+milestones.filter(m=>m.earned).length+' / '+milestones.length+'</h3>');
      for(const m of milestones)row(body,{symbol:m.earned?'checkCircle':'lock',title:m.title,detail:m.detail,
        note:m.earned?'Earned':'',color:m.earned?'#74ffda':'#c6cade'});
    },
    shop(body){
      const symbols={paint:'flower',property:'landscape',upgrade:'refill',water:'drop',toy:'soaker'};
      const cash=add(body,'<div class="wallet">'+icon('token',18)+'<b>'+number(world().cash)+'</b><span>to spend</span></div>');
      if(systems().crew?.perk?.('discount'))add(body,'<p class="hint">Market pass · Prices include your discount.</p>');
      for(const s of shops()){
        for(const o of s.shop()){
          const poor=!o.owned&&(o.affordable===false||o.affordable==null&&o.price>world().cash);
          const symbol=o.id==='balloon'||o.id==='bubbles'?o.id:symbols[o.kind]??'heart';
          const node=row(body,{symbol:o.owned?'checkCircle':symbol,
            title:o.title??o.name??o.id,detail:o.detail??o.note??'',note:o.owned?'Yours':number(o.price)+' coins'+(poor?' · Not enough yet':''),color:'#ff9fbf',
            buttons:o.owned?[]:[['Buy',()=>{
              if(result(s.buy(o.id),'','You can’t buy this right now'))toast('Bought '+(o.title??o.name));
              purchase(body,o.id);
            },!poor]]});
          node.dataset.id=o.id;
          if(poor)node.querySelector('button').disabled=true;
        }
      }
      return cash;
    },
    stats(body){
      const j=journey(),own=systems().jobs?.stats?.();
      const lines=[['Coins earned',number(stats.earned)],['Coins spent',number(stats.spent)],['Jobs finished',number(stats.jobs)],['Games played',number(stats.games)],
        ['People soaked',number(stats.soaked)],['Knockouts',number(stats.knockouts)],['Got away from security',number(stats.evaded)],['Escorted out',number(stats.busted)],
        ['Rides taken',number(stats.drives)],['Top speed',number(stats.topSpeed)+' km/h'],['Longest jump',stats.air.toFixed(1)+' s'],['Stunts landed',number(stats.stunts)],['Crashes',number(stats.crashes)],
        ['Passport stamps',j.seen.size+' of 16']];
      const more=Array.isArray(own)?own.map(o=>[o.label??o.title??o.name,o.value]):own&&typeof own==='object'?Object.entries(own).map(([k,v])=>[sentence(k),v]):[];
      const known=new Set(lines.map(l=>l[0].toLowerCase()));
      for(const [label,value] of more){
        if(!label||known.has(String(label).toLowerCase())||!['number','string'].includes(typeof value))continue;
        lines.push([label,typeof value==='number'?number(value):value]);
      }
      add(body,'<dl class="tally">'+lines.map(([a,b])=>'<div><dt>'+safe(a)+'</dt><dd>'+safe(b)+'</dd></div>').join('')+'</dl>');
    },
    friends(body){
      const w=world(),friends=document.getElementById('friends'),n=Number(friends.querySelector('b').textContent)||0;
      if(!n){empty(body,'friends','No friends yet','Talk to a guest, share a story or a dance, then choose Be friends.');return}
      const ready=w.journey.walking&&w.guests?.social?.enabled!==false;
      row(body,{symbol:'friends',title:n+(n===1?' friend':' friends')+' on the islands',detail:'Meet again or see where they are',color:'#ffd6a0',
        buttons:ready?[['Open',()=>{dismiss();friends.click()},true]]:[]});
      if(!ready)add(body,'<p class="hint">Return to free exploration on foot to meet your friends.</p>');
    },
    settings(body){
      const toggles=[['ambient','Island sounds','Effects, footsteps, guests and the sea'],['rumble','Rumble','Feel hits and crashes on a controller or phone'],['motion','Motion','Camera shake, crowd and stage effects']];
      for(const [key,name,text] of toggles){
        const b=add(body,'<button type="button" role="switch" class="setting" aria-checked="'+!!links.option(key)+'"><span><b>'+name+'</b><small>'+text+'</small></span><i></i></button>');
        b.onclick=()=>b.setAttribute('aria-checked',String(!!links.option(key,!links.option(key))));
      }
      const again=add(body,'<button type="button" class="chip">'+icon('info',19)+'<b>Show the tips again</b></button>');
      again.onclick=()=>{relearn();toast('Tips will appear again as you play')};
      const all=add(body,'<button type="button" class="chip">'+icon('settings',19)+'<b>All settings and controls</b>'+icon('right',16)+'</button>');
      all.id='allSettings';
      all.onclick=()=>tab('guide');
    }
  };
  const shops=()=>Object.values(systems()).filter(s=>typeof s?.shop==='function'&&typeof s.buy==='function');
  const titles={crew:['Crew room'],messages:['Messages'],ledger:['Ledger'],home:['Phone'],jobs:['Jobs'],games:['Games'],vehicles:['Vehicles'],shop:['Shop'],stats:['Stats'],friends:['Friends'],settings:['Phone settings']};

  const buttons=()=>[...panel.querySelectorAll('button:not(:disabled),a[href]')].filter(b=>b.getClientRects().length);
  function focusNear(id){
    const target=[...panel.querySelectorAll('.entry')].find(e=>e.dataset.id===String(id));
    if(!target)return focusFirst();
    target.tabIndex=-1;
    reveal(target.querySelector('button:not(:disabled)')??target);
  }
  function reveal(button){
    button.focus({preventScroll:true});
    // Keep the price and name visible with Buy on a short screen.
    const row=button.closest?.('.entry');
    (row&&row.offsetHeight<=row.parentElement.clientHeight?row:button).scrollIntoView({block:'nearest'});
  }
  // Coming back to the home screen returns to the app that was open.
  function focusFirst(){
    const app=page==='home'&&last&&panel.querySelector('[data-app="'+last+'"]');
    const body=panel.querySelector('.phone');
    const first=app||body.querySelector('button:not(:disabled)')||body;
    // Read-only pages scroll from the body. Keep it out of the tab order
    // on interactive pages so Tab after the close button reaches an app.
    body.tabIndex=first===body?0:-1;
    reveal(first);
    if(page!=='home')last=titles[page][0]==='Phone settings'?'Settings':titles[page][0];
  }
  function move(key){
    if(!key.startsWith('arrow'))return false;
    const all=buttons(),from=document.activeElement;
    const area=panel.querySelector('.phone');
    if(!all.includes(from)&&from!==area&&!area.contains(from)){focusFirst();return true}
    const dy=key==='arrowdown'?1:key==='arrowup'?-1:0;
    const scroll=()=>area.scrollBy(0,dy*Math.min(110,area.clientHeight*.65));
    if(from===area&&!area.querySelector('button:not(:disabled)')){scroll();return true}
    const box=b=>{const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,h:r.height}};
    const others=all.filter(b=>b!==from),next=others[neighbour(box(from),others.map(box),key)];
    if(next){
      const rect=next.getBoundingClientRect(),bounds=area.getBoundingClientRect();
      if(dy&&area.contains(next)&&(dy>0?rect.top>bounds.bottom+80:rect.bottom<bounds.top-80))scroll();
      else if(dy<0&&!area.contains(next)&&area.scrollTop>0)scroll();
      else reveal(next);
    }else scroll();
    return true;
  }
  return {
    open(node,name='home'){panel=node;last='';go(name,false)},
    back(){
      if(page==='home'||!panel?.isConnected||panel.hidden)return false;
      go('home');
      return true;
    },
    connect(value){links=value},
    focus:focusFirst,move
  };
}
