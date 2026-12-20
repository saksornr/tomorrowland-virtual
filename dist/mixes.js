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
export const audioURL=mix=>'https://soundcloud.com/'+mix.id;
