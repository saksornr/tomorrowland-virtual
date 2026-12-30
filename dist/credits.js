export function notices(){
  const links=[
    ['Characters and movement','vendor/Characters.LICENSE.txt'],
    ['Guest voices','vendor/Voices.LICENSE.txt'],
    ['Three.js','vendor/three.LICENSE.txt'],
    ['Cinzel','vendor/Cinzel.LICENSE.txt'],
    ['DM Sans','vendor/DM-Sans.LICENSE.txt']
  ];
  const text=document.getElementById('licenses')?.textContent;
  const list=text?'<pre>'+text.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre>':
    links.map(([name,url])=>'<a target="_blank" rel="noopener" href="'+url+'">'+name+'</a>').join('');
  return '<div class="notices"><h3>Credits and notices</h3><p>MakeHuman characters · CMU Graphics Lab Motion Capture Database · Kokoro voices</p>'+list+'</div>';
}

const endings={
  crowd:['A thousand hands','The photo went up on the noticeboard. By the time the lights went out, the front row knew exactly where to go. The crowd brought the show home.'],
  guards:['The open gate','You trusted security with the evidence. When the power failed, the guards opened a path through the dark and stood with the crowd.'],
  solo:['One last switch','No escort. No cheering section. You brought the backup power online yourself. For one quiet second, the whole island waited for your hand on the switch.']
};
export function intermission({view,halt,resume,stats}){
  const dialog=document.createElement('dialog');
  dialog.id='intermission';dialog.setAttribute('aria-labelledby','finalTitle');
  document.getElementById('app').append(dialog);
  let focus;
  function close(){
    if(!dialog.open)return;
    dialog.close();
    view()?.pause?.(!document.getElementById('panel').hidden);
    if(focus?.isConnected)focus.focus({preventScroll:true});
    resume();
  }
  function show(reason,ending,end){
    if(dialog.open||!view()?.world?.enabled)return;
    focus=document.activeElement;
    halt();view().pause(true);
    const [title,story]=endings[ending]??['Free Roam paused',reason];
    dialog.innerHTML='<section tabindex="0" aria-labelledby="finalTitle"><small></small><h2 id="finalTitle"></h2><p></p><p></p></section><button class="primary capsule" autofocus></button>';
    const [storyText,button]=dialog.children;
    const [brand,head,line,recap]=storyText.children;
    brand.textContent=ending?'TMR Lands · An independent project':'TMR Lands';
    head.textContent=title;line.textContent=story;
    if(ending){
      const s=stats(),w=view().world;
      const flags=w.byId.jobs?.flags??{};
      const choices=[{poster:'Photo on the noticeboard',security:'Photo given to security'}[flags.vance],
        {tape:'Kit’s tape played',fight:'Vance challenged'}[end??flags.end]].filter(Boolean);
      recap.textContent=(choices.length?choices.join(' · '):'Your festival')+' · '+(w.byId.jobs?.count??s.jobs)+' jobs completed · '+s.evaded+' escapes · '+s.stunts+' stunts · '+w.cash+' tokens left';
      const guide=document.createElement('small');
      guide.textContent='Credits and notices in Settings → Guide';
      storyText.append(guide);
    }
    button.textContent=ending?'Skip to Free Roam':'Resume';
    button.onclick=close;
    dialog.showModal();button.focus({preventScroll:true});dialog.scrollTop=0;
  }
  dialog.oncancel=e=>{e.preventDefault();close()};
  return {
    bind(w){
      w?.on('cue',e=>{
        if(e.id==='credits'&&w===view()?.world)
          queueMicrotask(()=>show('',e.ending??w.byId.jobs?.ending??'solo',e.end));
      });
    },
    pause:reason=>show(reason),
    get open(){return dialog.open},
    key(e){
      if(!dialog.open)return false;
      if(['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key)){
        e.preventDefault();
        const section=dialog.firstChild;
        section.scrollBy(0,(e.key.endsWith('Down')?1:-1)*(e.key.startsWith('Page')?section.clientHeight*.8:70));
      }
      if(e.key==='Tab'){
        e.preventDefault();
        const [section,button]=dialog.children;
        // The text can start overflowing when a phone is rotated.
        if(document.activeElement===button&&section.scrollHeight>section.clientHeight)section.focus();
        else button.focus();
      }
      if(!e.repeat&&['Escape','Enter',' '].includes(e.key)){e.preventDefault();close()}
      return true;
    },
    pad(i){
      if(!dialog.open)return false;
      if([0,1,9].includes(i))close();
      else if(i>=12)dialog.firstChild.scrollBy(0,i===12||i===14?-90:90);
      return true;
    }
  };
}
