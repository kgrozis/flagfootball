import { TEAMS,getTeam } from './teams';
import { STADIUMS,type StadiumStyle } from './stadiums';
export type FanPersonality='chants'|'flags'|'drums'|'wave'|'intense';
export const FAN_TYPES:readonly FanPersonality[]=['chants','flags','drums','wave','intense'];
export const STYLES:readonly StadiumStyle[]=['lakefront','brick','skyline','prairie','mountain','coastal','ranch','evergreen','space','harbor','desert','marina','timber','castle','music','northern','empire','foundry','pacific','dome','ridge','longleaf','winter','lantern'];
export type ClubDesign={name:string;abbr:string;color:string;trim:string;stadium:string;style:StadiumStyle;turf:string;tiers:number;fans:FanPersonality;fanName:string};
export type Designs=Record<string,ClubDesign>;
export interface LeagueRules {quarterMinutes:1|2|3|4|5;playoffTeams:16|32;consolation:boolean;penalties:boolean;injuries:boolean}
export const DEFAULT_RULES:LeagueRules={quarterMinutes:3,playoffTeams:32,consolation:true,penalties:true,injuries:true};
const stockTeams=Object.fromEntries(TEAMS.map(t=>[t.id,{...t,ratings:{...t.ratings}}]));
const stockStadiums=Object.fromEntries(Object.entries(STADIUMS).map(([id,s])=>[id,{...s,grass:[...s.grass] as [number,number]}]));
const color=(n:number)=>'#'+n.toString(16).padStart(6,'0');
const hex=(s:string)=>parseInt(s.slice(1),16);
const colorRE=/^#[0-9a-f]{6}$/i;
const str=(x:unknown,min:number,max:number)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max&&!/[<>\u0000-\u001f]/.test(x);
export function parseRules(raw:unknown):LeagueRules|null{
 if(!raw||typeof raw!=='object')return null;const r=raw as LeagueRules;
 return [1,2,3,4,5].includes(r.quarterMinutes)&&[16,32].includes(r.playoffTeams)&&['consolation','penalties','injuries'].every(k=>typeof r[k as keyof LeagueRules]==='boolean')?{...r}:null;
}
export function parseDesign(raw:unknown):ClubDesign|null{
 if(!raw||typeof raw!=='object')return null;const d=raw as ClubDesign;
 if(!str(d.name,2,32)||!str(d.abbr,2,4)||!/^[A-Z0-9]{2,4}$/.test(d.abbr)||!str(d.stadium,2,36)||!str(d.fanName,2,28)||![d.color,d.trim,d.turf].every(c=>typeof c==='string'&&colorRE.test(c))||!STYLES.includes(d.style)||!FAN_TYPES.includes(d.fans)||!Number.isInteger(d.tiers)||d.tiers<3||d.tiers>7)return null;
 return {name:d.name.trim(),abbr:d.abbr,color:d.color,trim:d.trim,stadium:d.stadium.trim(),style:d.style,turf:d.turf,tiers:d.tiers,fans:d.fans,fanName:d.fanName.trim()};
}
export function defaultDesign(id:string):ClubDesign{
 const t=stockTeams[id]??stockTeams.lake!,s=stockStadiums[id]??stockStadiums.lake!,i=TEAMS.findIndex(t=>t.id===id);
 return {name:t.name,abbr:t.abbr,color:t.color,trim:t.trim,stadium:s.name,style:s.style,turf:color(s.grass[0]),tiers:s.tiers,fans:FAN_TYPES[Math.max(0,i)%FAN_TYPES.length]!,fanName:t.name.split(' ').at(-1)+' Faithful'};
}
export function validateDesigns(raw:unknown):Designs|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;const out:Designs={};
 for(const [id,value] of Object.entries(raw)){
  if(!stockTeams[id]||!TEAMS.some(t=>t.id===id))return null;const d=parseDesign(value);if(!d)return null;out[id]=d;
 }
 const all=TEAMS.map(t=>out[t.id]??defaultDesign(t.id));
 if(new Set(all.map(d=>d.abbr)).size!==all.length||new Set(all.map(d=>d.name.toLowerCase())).size!==all.length)return null;
 return out;
}
export const DESIGNS_KEY='retroflag-designs-v1';
let designs:Designs={};
export function currentDesigns():Designs{return JSON.parse(JSON.stringify(designs));}
export function clubDesign(id:string,stock=false):ClubDesign{return (!stock&&designs[id])||defaultDesign(id);}
export function installDesigns(next:Designs){ 
 const validated=validateDesigns(next);if(!validated)return false;designs=validated;
 for(const team of TEAMS){const original=stockTeams[team.id]!,d=designs[team.id],stadium=stockStadiums[team.id]!;
  Object.assign(team,original);STADIUMS[team.id]={...stadium,grass:[...stadium.grass]};
  if(d){Object.assign(team,{name:d.name,abbr:d.abbr,color:d.color,trim:d.trim});const turf=hex(d.turf),lighter=((Math.min(255,(turf>>16&255)+12)<<16)|(Math.min(255,(turf>>8&255)+13)<<8)|Math.min(255,(turf&255)+10));
   Object.assign(STADIUMS[team.id]!,{name:d.stadium,style:d.style,seats:hex(d.color),roof:hex(d.trim),grass:[turf,lighter],tiers:d.tiers,mark:d.abbr});
  }
 }return true;
}
export function stockTeam(id:string){return stockTeams[id]??stockTeams.lake!;}
export function stockStadium(id:string){return stockStadiums[id]??stockStadiums.lake!;}
export function loadDesigns(){try{const raw=localStorage.getItem(DESIGNS_KEY);if(raw){const d=validateDesigns(JSON.parse(raw));if(d)installDesigns(d);}}catch{/* storage is optional */}}
export function saveDesigns(next:Designs){if(!installDesigns(next))return false;try{localStorage.setItem(DESIGNS_KEY,JSON.stringify(next));}catch{/* remains in memory */}return true;}
export function fanExcitement(momentum:number,homeLead:number,support=.5){return Math.max(0,Math.min(1,momentum*.006+Math.max(-.2,Math.min(.25,homeLead*.012))+.25*support));}
