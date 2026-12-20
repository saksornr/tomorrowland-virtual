// Independent audio choices from Tomorrowland's One World Radio archive.
// The dates identify the published mix, not the island's timetable slot.
const list=[
  ['Martin Garrix','Jan 2025',60,'tomorrowland-friendship-mix-with-martin-garrix-january-2025'],
  ['Afrojack','Nov 2026',61,'tomorrowland-friendship-mix-with-afrojack-november-2026'],
  ['Alan Walker','Jun 2025',60,'tomorrowland-friendship-mix-with-alan-walker-june-2025'],
  ['Steve Aoki','Aug 2026',57,'tomorrowland-friendship-mix-steve-aoki-august-2026'],
  ['Dimitri Vegas & Like Mike','Sep 2025',60,'tomorrowland-friendship-mix-with-dimitri-vegas-like-mike-september-2025'],
  ['Lost Frequencies','Feb 2026',60,'tomorrowland-friendship-mix-with-lost-frequencies-february-2026'],
  ['Agents Of Time','Dec 2024',57,'tomorrowland-aot'],
  ['Alok','Dec 2026',59,'alok-infinite-experience-december-2026','Infinite Experience'],
  ['Andromedik','Nov 2023',60,'tomorrowland-friendship-mix-by-andromedik-2-november-2023'],
  ['ARTBAT','',58,'tomorrowland-friendship-mix-by-artbat'],
  ['BOTCASH','Dec 2026',61,'tomorrowland-friendship-mix-with-botcash-december-2026'],
  ['Henri PFR','Feb 2025',60,'tomorrowland-friendship-mix-with-henri-pfr-february-2025'],
  ['John Newman','Jun 2026',60,'tomorrowland-friendship-mix-with-john-newman-june-2026'],
  ['Kevin de Vries','Jun 2026',59,'tomorrowland-friendship-mix-with-kevin-de-vries-june-2026'],
  ['Kölsch','Jun 2026',60,'tomorrowland-friendship-mix-kolsch-june-2026'],
  ['Laidback Luke','Dec 2026',60,'laidback-luke-selects-december-2026','SELECTS'],
  ['MANDY','Dec 2026',60,'mandy-mondays-december-2026','MANDY Mondays'],
  ['Miss Monique','Oct 2026',58,'tomorrowland-friendship-mix-live-with-miss-monique-october-2026'],
  ['Netsky','Sep 2025',59,'tomorrowland-friendship-mix-with-netsky-september-2025'],
  ['Sub Zero Project','Mar 2025',60,'tomorrowland-friendship-mix-with-sub-zero-project-march-2025'],
  ['Vini Vici','Apr 2025',62,'tomorrowland-friendship-mix-with-vini-vici-april-2025']
];
export const mixes=new Map(list.map(([name,date,minutes,slug,title='Friendship Mix'])=>[
  name,{id:'tomorrowland/'+slug,audio:true,minutes,event:[title,date].filter(Boolean).join(' · '),channel:'Tomorrowland'}
]));
// Additional sets shared by the artists on their own channels.
export const additionalMixes=new Map([
  ['Lennert Wolfs',[{id:'lennertwolfs/lennert-wolfs-live-at-the-great-library-tomorrowland-2025',minutes:59,event:'The Great Library · Belgium 2025',audio:true,channel:'Lennert Wolfs'}]],
  ['Jerrooo',[{id:'jerrooo/apres-ski_carnaval-mixtape-2026',minutes:59,event:'Carnaval Mix 2026',audio:true,channel:'Jerrooo'}]],
  ['DaDoo',[{id:'dadoodj/echoes-radio-show-40',minutes:61,event:'Echoes Radio Show 40',audio:true,channel:'DaDoo'}]],
  ['Jan V',[{id:'dj-janv/q-party-guest-mix',minutes:59,event:'Q-Party Guest Mix',audio:true,channel:'Jan V'}]],
  ['JoWaves',[{id:'johan-wertheimer/road-to-hollywood-jowaves',minutes:64,event:'Road to Hollywood',audio:true,channel:'JOWAVES'}]],
  ['Arten',[{id:'arten_music/arten_ushuaia26',minutes:64,event:'Ushuaïa Ibiza 2026',audio:true,channel:'ARTEN'}]],
  ['Sm1le',[{id:'user-349574620/sm1le-tmrl-thailand-2026-mix',minutes:43,event:'Thailand 2026 Mix',audio:true,channel:'Sm1le'}]],
  ['Mike Bond',[{id:'mike-bond-790993142/nostalgia-radio-56',minutes:60,event:'Nostalgia Radio 56',audio:true,channel:'Mike Bond'}]],
  ['Semsei',[
    {id:'semseimusic/live-from-tomorrowland-freedom',minutes:89,event:'Freedom · Belgium 2026'},
    {id:'semseimusic/semsei-live-from-core',minutes:81,event:'CORE · Winter 2026'}
  ].map(m=>({...m,channel:'Semsei',audio:true}))],
  ['JOULIE',[
    {id:'joulie-music/joulie-melodia-stage',minutes:90,event:'Melodia · Belgium 2026'},
    {id:'joulie-music/joulie-live-ushuaia-ibiza-2026',minutes:75,event:'Ushuaïa Ibiza 2026'},
    {id:'joulie-music/shomi-presents-ampere-joulie',minutes:119,event:'SHOMI · Ampere Antwerp'}
  ].map(m=>({...m,channel:'JOULIE',audio:true}))]
]);
for(const [name,tracks] of additionalMixes)mixes.set(name,tracks[0]);
export const audioURL=mix=>'https://soundcloud.com/'+mix.id;
