import { seasonWeeks, standings, type Season, type Fixture } from './season';
import { sumBox, impact, type BoxScore, type PlayerLine } from './player-stats';
export function seasonBox(s:Season,week=seasonWeeks(s)):BoxScore{
  const box:BoxScore={};for(const f of s.fixtures)if(f.week<=week&&f.score&&f.box)sumBox(box,f.box);return box;
}
const sum=(p:PlayerLine)=>p.recTD+p.rushTD;
const offense=(p:PlayerLine)=>p.passYards*.035+p.passTD*4-p.thrownPicks*4+(p.rushYards+p.recYards)*.10+sum(p)*6;
const defense=(p:PlayerLine)=>p.flags*1.4+p.breakups*2+p.picks*7;
export interface AwardRace { title:string; candidates:{player:PlayerLine;score:number}[] }
export const AWARDS=[
  {title:'League MVP',eligible:(_:PlayerLine)=>true,score:impact},
  {title:'Offensive Player of the Year',eligible:(p:PlayerLine)=>['QB','WR','RB','FLEX'].includes(p.position),score:offense},
  {title:'Defensive Player of the Year',eligible:(p:PlayerLine)=>['RUSH','CB','S'].includes(p.position),score:defense},
  {title:'Quarterback of the Year',eligible:(p:PlayerLine)=>p.position==='QB',score:(p:PlayerLine)=>p.passYards*.06+p.passTD*5-p.thrownPicks*4},
  {title:'Receiver of the Year',eligible:(p:PlayerLine)=>p.position!=='QB'&&p.catches>0,score:(p:PlayerLine)=>p.recYards*.12+p.recTD*6+p.catches*.5},
  {title:'Running Back of the Year',eligible:(p:PlayerLine)=>p.rushes>0,score:(p:PlayerLine)=>p.rushYards*.12+p.rushTD*6},
  {title:'Rookie of the Year',eligible:(p:PlayerLine,year:number)=>p.rookieYear===year,score:impact},
] as const;
export function awardRaces(s:Season,week=seasonWeeks(s)):AwardRace[]{
  const rows=Object.values(seasonBox(s,week));return AWARDS.map(a=>({title:a.title,candidates:rows.filter(p=>a.eligible(p,s.year??2027)).map(player=>({player,score:Math.round(a.score(player)*10)/10})).filter(r=>r.score>0).sort((a,b)=>b.score-a.score||a.player.id.localeCompare(b.player.id)).slice(0,3)}));
}
export function statLeaders(s:Season,week=seasonWeeks(s)){
  const rows=Object.values(seasonBox(s,week));
  const cats=[['Passing yards','passYards'],['Passing TDs','passTD'],['Rushing yards','rushYards'],['Receiving yards','recYards'],['Receptions','catches'],['Flag pulls','flags'],['Pass breakups','breakups'],['Interceptions','picks']] as const;
  return cats.map(([title,key])=>({title,players:[...rows].filter(p=>p[key]>0).sort((a,b)=>b[key]-a[key]||a.id.localeCompare(b.id)).slice(0,3).map(p=>({player:p,value:p[key]}))}));
}
export function championshipMVP(f:Fixture|undefined){
  if(!f?.score||!f.box)return null;const winner=f.score.home>f.score.away?f.home:f.away;
  return Object.values(f.box).filter(p=>p.team===winner).sort((a,b)=>impact(b)-impact(a)||a.id.localeCompare(b.id))[0]??null;
}

/** Award race team leaders, based on recorded results rather than player box scores. */
export function teamAwards(s:Season,week=seasonWeeks(s)){
  const rows=standings({...s,fixtures:s.fixtures.filter(f=>f.week<=week)});
  return [
    {title:'Coach of the Year',team:rows[0]!.team,detail:rows[0]!.wins+' wins · '+(rows[0]!.pf-rows[0]!.pa)+' point differential'},
    {title:'Best Offense',team:[...rows].sort((a,b)=>b.pf-a.pf||a.seed-b.seed)[0]!.team,detail:Math.max(...rows.map(r=>r.pf))+' points scored'},
    {title:'Best Defense',team:[...rows].sort((a,b)=>a.pa-b.pa||a.seed-b.seed)[0]!.team,detail:Math.min(...rows.map(r=>r.pa))+' points allowed'},
  ];
}
export function weeklyPlayers(s:Season,week:number){
  const box:BoxScore={};for(const f of s.fixtures)if(f.week===week&&f.score&&f.box)sumBox(box,f.box);
  const rows=Object.values(box);
  return [{title:'Offensive Player of the Week',player:rows.filter(p=>offense(p)>0).sort((a,b)=>offense(b)-offense(a)||a.id.localeCompare(b.id))[0]},
    {title:'Defensive Player of the Week',player:rows.filter(p=>defense(p)>0).sort((a,b)=>defense(b)-defense(a)||a.id.localeCompare(b.id))[0]}];
}
