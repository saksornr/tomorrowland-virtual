// The announced Tomorrowland Thailand 2026 timetable in local time (ICT).
// Source links and recording selection are documented in the README.
// Keep the festival venue separate from the island scene used to hear it.
export const venues=[
  {name:'MainStage',stage:0},
  {name:'Freedom',stage:2},
  {name:'Crystal Garden',stage:4},
  {name:'CODEX',stage:3},
  {name:'CORE',stage:1},
  {name:'Papillon',stage:3},
  {name:'Moose Bar',stage:1}
];
export const days=['Friday','Saturday','Sunday'];
export const dateLabel=day=>days[day]+' '+(day+11)+' Dec';
export const time=value=>String(Math.floor(value/60)%24).padStart(2,'0')+':'+String(value%60).padStart(2,'0');

// A night can run until 01:00 the next morning. Only wrap at display time.
const minutes=hhmm=>Math.floor(hhmm/100)*60+hhmm%100+(hhmm<1200?1440:0);
function night(day,venue,slots){
  return slots.map(([start,end,artist])=>({
    artist,day,venue,stage:venues[venue].stage,start:minutes(start),end:minutes(end),
    id:'th26-'+day+'-'+venue+'-'+start
  }));
}

export const sets=[
  // Friday 11 December
  ...night(0,0,[ // MainStage
    [1300,1425,'GoldFish'],
    [1425,1525,'Rave Republic'],
    [1525,1625,'YOUNA'],
    [1630,1730,'Henri PFR'],
    [1735,1835,'Lilly Palmer'],
    [1835,1935,'John Newman'],
    [1940,2040,'Kevin de Vries'],
    [2040,2140,'HALŌ'],
    [2145,2245,'Vini Vici'],
    [2250,2350,'Alan Walker'],
    [2350,50,'Martin Garrix']
  ]),
  ...night(0,1,[ // Freedom
    [1300,1430,'Mike Bond'],
    [1430,1600,'Sm1le'],
    [1600,1730,'Kryder'],
    [1730,1900,'Raiden'],
    [1900,2000,'Honey Gee'],
    [2000,2100,'WUKONG'],
    [2100,2200,'Bassjackers'],
    [2200,2300,'MANDY'],
    [2300,0,'Da Tweekaz'],
    [0,100,'Flosstradamus b2b Yellow Claw']
  ]),
  ...night(0,2,[ // Crystal Garden
    [1300,1500,'Jonnie B'],
    [1500,1630,'Lonskii'],
    [1630,1800,'Amy Wiles'],
    [1800,1930,'Marsh'],
    [1930,2100,'Eli & Fur b2b Yotto'],
    [2100,2200,'Cosmic Gate'],
    [2200,2330,'Aly & Fila'],
    [2330,0,'Ferry Corsten b2b Marsh'],
    [0,100,'Ferry Corsten']
  ]),
  ...night(0,3,[ // CODEX
    [1300,1500,'DaDoo'],
    [1500,1630,'DJ Licious'],
    [1630,1800,'Camila Jun'],
    [1800,1930,'Elfigo'],
    [1930,2100,'Linska'],
    [2100,2230,'Solardo'],
    [2230,0,'CamelPhat']
  ]),
  ...night(0,4,[ // CORE
    [1300,1430,'CLAUDINE'],
    [1430,1600,'Hyalyte'],
    [1600,1730,'Saint Ludo'],
    [1730,1900,'Oppidan'],
    [1900,2100,'Pegassi'],
    [2100,2300,'X CLUB.'],
    [2300,100,'Funk Tribu']
  ]),
  ...night(0,5,[ // Papillon
    [1300,1500,'Jijie'],
    [1500,1700,'Vicky Kroon'],
    [1700,1900,'Makasi'],
    [1900,2030,'Palmera'],
    [2030,2200,'Lennert Wolfs'],
    [2200,0,'TA:REK']
  ]),
  ...night(0,6,[ // Moose Bar
    [1300,1700,'Jelle DK'],
    [1700,2100,'Jan V'],
    [2100,100,'Jerrooo']
  ]),
  // Saturday 12 December
  ...night(1,0,[ // MainStage
    [1300,1425,'Riviere'],
    [1425,1525,'KARTY'],
    [1525,1625,'Meaghan'],
    [1630,1730,'Ian Asher'],
    [1735,1835,'Miss Monique'],
    [1835,1935,'NERVO'],
    [1940,2040,'Sub Zero Project'],
    [2040,2140,'ARTBAT'],
    [2145,2245,'Afrojack'],
    [2250,2350,'Dimitri Vegas & Like Mike'],
    [2350,50,'Steve Aoki']
  ]),
  ...night(1,1,[ // Freedom
    [1300,1430,'Row1'],
    [1430,1600,'XY'],
    [1600,1800,'Meguru'],
    [1800,1930,'Nakadia'],
    [1930,2100,'Amber Broos b2b Space 92'],
    [2100,2230,'Hannah Laing'],
    [2230,0,'Nico Moreno']
  ]),
  ...night(1,2,[ // Crystal Garden
    [1300,1430,'Puffer P'],
    [1430,1600,'Tripical Note'],
    [1600,1730,'Firaga'],
    [1730,1900,'Ghost Rider'],
    [1900,2000,'Somnia'],
    [2000,2100,'Blazy'],
    [2100,2200,'Blastoyz b2b WHITENO1SE'],
    [2200,2300,'Vegas'],
    [2300,0,'Mad Maxx b2b Stryker'],
    [0,100,'Infected Mushroom']
  ]),
  ...night(1,3,[ // CODEX
    [1300,1430,'PETRA'],
    [1430,1600,'Romeo Blanco'],
    [1600,1730,'Manuals'],
    [1730,1900,'NOME.'],
    [1900,2000,'DJ Sally'],
    [2000,2100,'22 Bullets'],
    [2100,2200,'DubVision'],
    [2200,2300,'Yves V'],
    [2300,0,'Third Party'],
    [0,100,'DVBBS']
  ]),
  ...night(1,4,[ // CORE
    [1300,1500,'An!ka'],
    [1500,1700,'Meltmode'],
    [1700,1900,'Bibi Seck'],
    [1900,2030,'Luuk van Dijk'],
    [2030,2130,'DJ Boring b2b Luuk van Dijk'],
    [2130,2300,'DJ Boring'],
    [2300,100,'Mind Against']
  ]),
  ...night(1,5,[ // Papillon
    [1300,1500,'Arten'],
    [1500,1700,'Semsei'],
    [1700,1900,'Rebeca Ark'],
    [1900,2100,'DJ Licious'],
    [2100,2230,'Carly Wilford'],
    [2230,0,'Coco Bevan']
  ]),
  ...night(1,6,[ // Moose Bar
    [1300,1700,'Jan V'],
    [1700,2100,'Jerrooo'],
    [2100,100,'Jelle DK']
  ]),
  // Sunday 13 December
  ...night(2,0,[ // MainStage
    [1300,1425,'Nuttrix'],
    [1425,1525,'Halo'],
    [1525,1625,'BOTCASH'],
    [1630,1730,'MATTN'],
    [1735,1835,'Kölsch'],
    [1835,1935,'Novah'],
    [1940,2040,'R3HAB'],
    [2040,2140,'Alok'],
    [2145,2245,'Lost Frequencies'],
    [2250,2350,'Swedish House Mafia']
  ]),
  ...night(2,1,[ // Freedom
    [1300,1500,'Yukio'],
    [1500,1630,'Xenia Dia'],
    [1630,1800,'Luna & Lenthe'],
    [1800,1930,'Henri Bergmann'],
    [1930,2100,'Agents Of Time'],
    [2100,2230,'Kevin de Vries b2b MORTEN'],
    [2230,0,'ARTBAT b2b R3HAB']
  ]),
  ...night(2,2,[ // Crystal Garden
    [1300,1430,'Lora Matia'],
    [1430,1600,'Angemi'],
    [1600,1730,'Tiger Drama'],
    [1730,1830,'Whisnu Santika'],
    [1830,1930,'Matisse & Sadko'],
    [1930,2030,'Lucas & Steve'],
    [2030,2200,'Laidback Luke'],
    [2200,2300,'Quintino'],
    [2300,0,'Brennan Heart']
  ]),
  ...night(2,3,[ // CODEX
    [1300,1430,'J-Nana'],
    [1430,1600,'Maysaa'],
    [1600,1700,'Pixzy'],
    [1700,1800,'Merow'],
    [1800,1900,'RayRay'],
    [1900,2000,'Sabai'],
    [2000,2100,'Andromedik'],
    [2100,2200,'APASHE'],
    [2200,2300,'Netsky'],
    [2300,0,'Yellow Claw']
  ]),
  ...night(2,4,[ // CORE
    [1300,1500,'Dennis Gold'],
    [1500,1630,'Capoon'],
    [1630,1800,'Dino Lenny'],
    [1800,1930,'Maxi Meraki'],
    [1930,2100,'AMÉMÉ b2b HoneyLuv'],
    [2100,2230,'DJ Tennis'],
    [2230,0,'Joris Voorn b2b Krystal Klear']
  ]),
  ...night(2,5,[ // Papillon
    [1300,1500,'JOULIE'],
    [1500,1700,'Neon'],
    [1830,2000,'Onfaya'],
    [2000,2130,'AdamK'],
    [2130,2300,'JoWaves']
  ]),
  ...night(2,6,[ // Moose Bar
    [1300,1700,'Jerrooo'],
    [1700,2100,'Jelle DK'],
    [2100,0,'Jan V']
  ]),
].sort((a,b)=>a.day-b.day||a.start-b.start||a.venue-b.venue);
export const byId=new Map(sets.map(set=>[set.id,set]));
