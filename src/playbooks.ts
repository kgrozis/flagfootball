import type { Play } from './simulation';
import { TEAMS } from './teams';
export type DefensivePlay={name:string;description:string;offsets:readonly number[];lanes:readonly number[];scheme?:'man'|'zone'|'blitz';rushers?:readonly number[]};
export const DEFENSIVE_PLAYS = [
  { name:'Man Coverage', description:'Match receivers; rush the quarterback', offsets:[6,8,11,8,11], lanes:[14,4,10,18,24], scheme:'man',rushers:[0] },
  { name:'Cover Two', description:'Two deep defenders protect the end zone', offsets:[6,6,14,14,6], lanes:[14,5,7,21,23], scheme:'zone',rushers:[0] },
  { name:'Blitz', description:'Extra pressure with three in coverage', offsets:[5,5,10,10,10], lanes:[12,17,4,14,24], scheme:'blitz',rushers:[0,1] },
  {name:'Cloud Three',description:'Three deep zones, one underneath',offsets:[7,7,17,17,17],lanes:[14,14,4,14,24],scheme:'zone',rushers:[0]},
  {name:'Boundary Lock',description:'Tight outside man coverage',offsets:[7,5,8,8,5],lanes:[14,2,9,19,26],scheme:'man',rushers:[0]},
  {name:'Twist Pressure',description:'Two rushers attack from opposite angles',offsets:[7,11,7,8,11],lanes:[8,3,20,13,25],scheme:'blitz',rushers:[0,2] }
] as const;
export const PLAYS: Play[] = [
  { name: 'Crossfire', kind: 'pass', description: 'Quick crossing routes', routes: [
    [{ x: 8, y: 4 }, { x: 17, y: 19 }], [{ x: 6, y: 10 }, { x: 15, y: 4 }],
    [{ x: 8, y: 18 }, { x: 18, y: 24 }], [{ x: 5, y: 24 }, { x: 14, y: 12 }],
  ] },
  { name: 'Sideline Flood', kind: 'pass', description: 'Stretch the defense wide', routes: [
    [{ x: 10, y: 4 }, { x: 24, y: 4 }], [{ x: 5, y: 10 }, { x: 10, y: 3 }],
    [{ x: 13, y: 18 }, { x: 20, y: 10 }], [{ x: 5, y: 24 }, { x: 12, y: 25 }],
  ] },
  { name: 'Jet Stream', kind: 'pass', description: 'Attack deep and underneath', routes: [
    [{ x: 24, y: 4 }], [{ x: 18, y: 10 }, { x: 23, y: 14 }],
    [{ x: 5, y: 18 }, { x: 10, y: 22 }], [{ x: 23, y: 24 }],
  ] },
  { name: 'Inside Handoff', kind: 'run', runner: 2, runnerStartY: 11.8, description: 'Handoff up the middle', routes: [
    [{x:10,y:3},{x:18,y:5}], [{x:7,y:14},{x:18,y:14}],
    [{x:9,y:18},{x:16,y:24}], [{x:12,y:24}],
  ] },
  { name: 'Left Sweep', kind: 'run', runner: 2, runnerStartY: 8.5, description: 'Race around the upper edge', routes: [
    [{x:7,y:5},{x:17,y:10}], [{x:2,y:3},{x:16,y:3}],
    [{x:9,y:18},{x:16,y:20}], [{x:12,y:24}],
  ] },
  { name: 'Right Sweep', kind: 'run', runner: 4, runnerStartY: 19.5, description: 'Race around the lower edge', routes: [
    [{x:12,y:4}], [{x:8,y:10},{x:16,y:5}],
    [{x:7,y:23},{x:17,y:18}], [{x:2,y:25},{x:16,y:25}],
  ] },
];

// New original concepts. Preserve the original six indices (save/test/controller compatibility).
PLAYS.push(
 {name:'Double Post',kind:'pass',description:'Two deep posts stretch the middle',routes:[[{x:12,y:4},{x:26,y:13}],[{x:7,y:10},{x:9,y:3}],[{x:6,y:18},{x:12,y:23}],[{x:12,y:24},{x:25,y:15}]]},
 {name:'Mesh Wheel',kind:'pass',description:'Cross underneath and wheel outside',routes:[[{x:5,y:20},{x:10,y:25}],[{x:5,y:20},{x:13,y:24}],[{x:6,y:7},{x:10,y:4}],[{x:6,y:25},{x:26,y:25}]]},
 {name:'Corner Ladder',kind:'pass',description:'Layer slants, corners and a short outlet',routes:[[{x:8,y:10},{x:21,y:2}],[{x:4,y:14},{x:8,y:16}],[{x:8,y:8},{x:18,y:3}],[{x:10,y:18},{x:22,y:26}]]},
 {name:'Counter Dash',kind:'run',runner:2,runnerStartY:11.5,description:'Cut back through the opposite lane',routes:[[{x:12,y:5}],[{x:3,y:20},{x:17,y:21}],[{x:8,y:7},{x:16,y:4}],[{x:12,y:25}]]},
 {name:'Jet Handoff',kind:'run',runner:4,runnerStartY:18.2,description:'Wide receiver sweeps across the formation',routes:[[{x:12,y:5}],[{x:8,y:10}],[{x:11,y:18}],[{x:3,y:5},{x:18,y:4}]]},
 {name:'Split Lane',kind:'run',runner:1,runnerStartY:8.6,description:'Runner cuts through the open A lane',routes:[[{x:3,y:12},{x:17,y:12}],[{x:8,y:5}],[{x:10,y:19}],[{x:14,y:25}]]},
);
const themes:Record<string,string[]>={
 hawks:['Talons Cross','Wing Flood','Sky Dive','Nest Dive','Red Sweep','Hawk Reverse','Talon Man','High Roost','Raptor Rush'],
 grizzlies:['Bear Claw','Windy City Flood','Lakefront Fly','Forest Charge','North Paw','South Paw','Grizzly Man','Den Cover','Bear Blitz'],
 twisters:['Cyclone Cross','Prairie Flood','Funnel Fly','Cornfield Cut','Gust Left','Gust Right','Storm Match','Eye Zone','Twister Rush'],
 peaks:['Summit Cross','Ridge Flood','Alpine Go','Canyon Run','West Ridge','East Ridge','Mountain Match','High Altitude','Avalanche'],
 sharks:['Fin Cross','Reef Flood','Deep Water','Reef Run','Surf Left','Surf Right','Shark Match','Reef Zone','Fin Rush'],
 outlaws:['Lariat Cross','Range Flood','Long Trail','Stampede','West Trail','East Trail','Deputy Match','Ranch Zone','Posse Rush'],
 wolves:['Pack Cross','Pine Flood','Moon Fly','Timber Run','West Hunt','East Hunt','Pack Match','Forest Zone','Wolf Rush'],
 comets:['Orbit Cross','Meteor Flood','Star Trail','Rocket Run','Left Launch','Right Launch','Orbit Match','Galaxy Zone','Meteor Rush'],
 guardians:['Beacon Cross','Harbor Flood','Signal Fly','Fort Run','West Watch','East Watch','Sentinel Match','Harbor Zone','Guard Rush'],
 bolts:['Spark Cross','Voltage Flood','Lightning Fly','Circuit Run','Flash Left','Flash Right','Circuit Match','Cloud Zone','Thunder Rush'],
 tide:['Wave Cross','Bay Flood','Current Fly','Undertow','Ebb Sweep','Flow Sweep','Coast Match','Breaker Zone','Tidal Rush'],
 pioneers:['Trail Cross','River Flood','Frontier Fly','Wagon Run','West Trek','East Trek','Scout Match','Trail Zone','Frontier Rush'],
 knights:['Shield Cross','Castle Flood','Banner Fly','Cavalry Run','Left Lance','Right Lance','Shield Match','Castle Zone','Knight Rush'],
 foxes:['Fox Cross','Brush Flood','Tail Fly','Den Run','Sly Left','Sly Right','Fox Match','Brush Zone','Quick Pounce'],
 monarchs:['Crown Cross','Empire Flood','Royal Fly','Crown Charge','West Crown','East Crown','Royal Match','Empire Zone','Crown Rush'],
 forge:['Hammer Cross','Steel Flood','Furnace Fly','Anvil Run','Left Hammer','Right Hammer','Iron Match','Forge Zone','Furnace Rush'],
 gliders:['Soaring Cross','Coast Flood','Pacific Fly','Glide Run','West Glide','East Glide','Wing Match','Coast Zone','Glider Rush'],
 orbiters:['Eclipse Cross','Nova Flood','Lunar Fly','Comet Run','West Orbit','East Orbit','Lunar Match','Nebula Zone','Orbit Rush'],
 captains:['Signal Cross','Blue Flood','Fleet Fly','Anchor Run','Port Cut','Starboard Cut','Fleet Match','Anchor Zone','Captain Rush'],
 stallions:['Mane Cross','Meadow Flood','Gallop Fly','Hoof Run','Left Gallop','Right Gallop','Mane Match','Pasture Zone','Gallop Rush'],
 frost:['Ice Cross','Glacier Flood','Blizzard Fly','Snow Run','West Drift','East Drift','Ice Match','Frost Zone','Blizzard Rush'],
 beacons:['Lantern Cross','River Flood','Light Fly','Torch Run','West Beam','East Beam','Light Match','Lantern Zone','Beacon Rush'],
 voyagers:['Compass Cross','Channel Flood','North Star','Port Run','Port Sweep','Starboard Sweep','Compass Match','Channel Zone','Voyager Rush'],
};
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
const books=new Map(TEAMS.map((team,index)=>{
  if(index===0)return [team.id,{offense:PLAYS,defense:DEFENSIVE_PLAYS as readonly DefensivePlay[]}];
  const topic=team.name.split(' ').at(-1)!;const names=themes[team.id]??['Cross','Flood','Fly','Drive','Sweep L','Sweep R','Man','Zone','Rush'].map(n=>topic+' '+n);
  // Distinct route geometry and starting lanes, with the same six legal play categories.
  const offense=PLAYS.map((p,i):Play=>({...p,name:(i<6?names[i]:topic+' '+p.name)!,description:p.description+' · '+(team.ratings.passing>86?'quick timing':team.ratings.rushing>86?'ground emphasis':'team routes'),
    routes:p.routes.map((r,j)=>r.map((q,k)=>({x:clamp(q.x*(p.kind==='pass'?(team.id==='peaks'?1.18:team.id==='comets'||team.id==='twisters'?.82:1):team.ratings.rushing>=87?1.1:1)+((index+i*2+j*3+k)%7)-3+(i>=6?Math.floor(index/7)-2:0),1,25),y:clamp(q.y+((index*2+i+j*2+k)%5)-2,2,26)})))}));
  const defense=DEFENSIVE_PLAYS.map((p,i):DefensivePlay=>({...p,name:(i<3?names[6+i]:topic+' '+p.name)!,
    offsets:p.offsets.map((x,j)=>clamp(x+((index+j*2+i)%5)-2+Math.floor(index/5),4,16)),
    lanes:p.lanes.map((y,j)=>clamp(y+((index+j+i)%5)-2,2,26))}));
  return [team.id,{offense,defense}];
}));
export function playbookFor(id:string){return books.get(id)??books.get('lake')!;}
