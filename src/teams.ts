/** Original teams and arcade ratings. 80 is the neutral v0.3 baseline. */
export type Ratings = { passing:number; rushing:number; speed:number; coverage:number; flags:number };
export interface Team { id:string; name:string; abbr:string; color:string; trim:string; style:string; ratings:Ratings }
const team=(id:string,name:string,abbr:string,color:string,trim:string,style:string,values:number[]):Team=>({
  id,name,abbr,color,trim,style,ratings:{passing:values[0]!,rushing:values[1]!,speed:values[2]!,coverage:values[3]!,flags:values[4]!}
});
export const TEAMS:readonly Team[]=[
  team('lake','Lake City','LKC','#4a86e8','#ffe383','Balanced',[80,80,80,80,80]),
  team('hawks','Red Hawks','RHK','#e76853','#f7e7c8','Balanced aerial attack',[80,80,80,80,80]),
  team('grizzlies','Chicago Grizzlies','CHI','#dd803e','#273858','Power defense',[74,85,76,88,94]),
  team('twisters','Iowa Twisters','IOW','#ae456e','#f4d471','Speed and quick throws',[87,81,94,75,73]),
  team('peaks','Denver Peaks','DEN','#8976d7','#e7edfb','Deep passing',[94,72,82,79,73]),
  team('sharks','Miami Sharks','MIA','#26b5af','#f7ede0','Elusive runners',[73,91,92,76,76]),
  team('outlaws','Texas Outlaws','TEX','#ba8558','#f7e0ad','Running offense',[73,95,81,76,84]),
  team('wolves','Seattle Wolves','SEA','#4cb677','#d9ebae','Pass coverage',[77,75,82,95,81]),
  team('comets','Orlando Comets','ORL','#c76bd5','#f0eaf8','Quick passing',[91,76,86,75,75]),
  team('guardians','Boston Guardians','BOS','#61b9e0','#303c73','Strong flag pulling',[75,79,76,87,94]),
  team('bolts','Phoenix Bolts','PHX','#eab541','#472c76','Fast breakaway runs',[81,87,96,72,72]),
  team('tide','Bay City Tide','BAY','#1387c1','#b8eff7','Balanced passing',[87,79,79,88,77]),
  team('pioneers','Portland Pioneers','POR','#87b95a','#f5e1a5','Run and control',[77,90,77,80,86]),
  team('knights','Atlanta Knights','ATL','#a5aebd','#823e46','Balanced defense',[79,79,76,88,87]),
  team('foxes','Nashville Foxes','NSH','#f49353','#f3f0e6','Agile route runners',[88,82,89,73,76]),
  team('voyagers','Minneapolis Voyagers','MIN','#9a70e8','#f5d273','Versatile offense',[85,86,82,78,79]),
  team('monarchs','New York Monarchs','NYM','#b13d68','#f2d68c','Precision passing',[91,74,81,85,75]),
  team('forge','Pittsburgh Forge','PIT','#d2a52c','#34353b','Relentless defense',[75,86,76,90,91]),
  team('gliders','San Diego Gliders','SDG','#58c8dc','#ffdf91','Speed offense',[86,83,94,74,74]),
  team('orbiters','Las Vegas Orbiters','LVO','#a45ab8','#d9f1ef','Deep routes',[92,76,85,78,74]),
  team('captains','Virginia Captains','VAC','#315cab','#ffbd6c','Disciplined coverage',[80,78,79,92,86]),
  team('stallions','Carolina Stallions','CAR','#4d96b7','#e2ecdf','Strong running',[74,93,88,77,81]),
  team('frost','Wisconsin Frost','WIF','#96d0dd','#344a83','Balanced defense',[80,82,78,88,89]),
  team('beacons','St. Louis Beacons','STL','#e15d72','#ffe1a0','Quick attack',[90,81,86,77,78])
];
export function getTeam(id:string):Team { return TEAMS.find(t=>t.id===id)??TEAMS[0]!; }
export function validTeam(id:unknown):id is string { return typeof id==='string'&&TEAMS.some(t=>t.id===id); }
/** Twelve permanent reciprocal rivalries. */
export const RIVALRY_PAIRS:readonly (readonly [string,string])[]=[
  ['lake','hawks'],
  ['grizzlies','twisters'],
  ['peaks','bolts'],
  ['sharks','comets'],
  ['wolves','pioneers'],
  ['knights','foxes'],
  ['outlaws','tide'],
  ['guardians','voyagers'], ['monarchs','forge'], ['gliders','orbiters'], ['captains','stallions'], ['frost','beacons']
];
export function rivalId(id:string):string|undefined{
  const pair=RIVALRY_PAIRS.find(([a,b])=>a===id||b===id);
  return pair?(pair[0]===id?pair[1]:pair[0]):undefined;
}
export function isRivalry(a:string,b:string):boolean{return rivalId(a)===b;}
export type DifficultyId='rookie'|'pro'|'all-star'|'legend';
export interface Difficulty {
  id:DifficultyId; label:string; description:string;
  reaction:number; coverage:number; cpuAccuracy:number; cpuThrowMin:number; cpuThrowRange:number;
  targeting:number; pressure:number; flagWindow:number; contestWindow:number; flagReach:number;
  cpuFlagReach:number; cpuAvoidance:number; strategic:boolean; simulation:number;
}
export const DIFFICULTIES:readonly Difficulty[]=[
  {id:'rookie',label:'Rookie',description:'More time to throw, forgiving flag pulls and simple opponents.',reaction:.33,coverage:.79,cpuAccuracy:.79,cpuThrowMin:1.05,cpuThrowRange:.9,targeting:.55,pressure:.94,flagWindow:.45,contestWindow:.64,flagReach:2.0,cpuFlagReach:.97,cpuAvoidance:.42,strategic:false,simulation:.90},
  {id:'pro',label:'Pro',description:'Faster pressure, tighter coverage and balanced arcade football.',reaction:.19,coverage:1.10,cpuAccuracy:1.03,cpuThrowMin:.65,cpuThrowRange:.8,targeting:1,pressure:1.04,flagWindow:.27,contestWindow:.44,flagReach:1.73,cpuFlagReach:1.09,cpuAvoidance:.85,strategic:false,simulation:1.06},
  {id:'all-star',label:'All-Star',description:'Sharper reads, tighter coverage and smarter play calling.',reaction:.13,coverage:1.30,cpuAccuracy:1.10,cpuThrowMin:.53,cpuThrowRange:.6,targeting:1.4,pressure:1.09,flagWindow:.21,contestWindow:.35,flagReach:1.57,cpuFlagReach:1.18,cpuAvoidance:1.0,strategic:true,simulation:1.20},
  {id:'legend',label:'Legend',description:'Fast reads, aggressive coverage and precise defensive timing.',reaction:.07,coverage:1.48,cpuAccuracy:1.17,cpuThrowMin:.43,cpuThrowRange:.5,targeting:1.7,pressure:1.15,flagWindow:.16,contestWindow:.27,flagReach:1.43,cpuFlagReach:1.25,cpuAvoidance:1.15,strategic:true,simulation:1.33}
];
export function difficultyFor(id:DifficultyId):Difficulty { return DIFFICULTIES.find(d=>d.id===id)??DIFFICULTIES[1]!; }
export function validDifficulty(id:unknown):id is DifficultyId { return DIFFICULTIES.some(d=>d.id===id); }
export function ratingFactor(rating:number,scale=.004){return 1+(rating-80)*scale;}
/** Keep the player's jersey; the visiting team uses its alternate when primary colors are too similar. */
export function matchupColors(home:Team,away:Team):{home:string;away:string}{
  const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
  const difference=(a:string,b:string)=>Math.hypot(...rgb(a).map((c,i)=>c-rgb(b)[i]!));
  const alt=[away.trim,'#ecede8','#e76853','#4a86e8','#b980e8'].filter(a=>difference(home.color,a)>110);
  return {home:home.color,away:difference(home.color,away.color)>110?away.color:alt[0]??'#ffffff'};
}
