import { conferenceTeams, CONFERENCES } from './conferences';
import { overall, rosterFor, type Athlete, type Position, type Roster, type RosterBook } from './rosters';
import { impact, sumBox, type BoxScore } from './player-stats';
import { simulateMatch, seasonWeeks, leagueSize, type Season } from './season';

export function allStarEligible(s:Season){return leagueSize(s)>=24&&s.fixtures.every(f=>f.score)&&!s.draft;}
export function allStarRosters(s:Season):{atlantic:Roster;continental:Roster}{
  const box:BoxScore={};for(const f of s.fixtures)if(f.box)sumBox(box,f.box);
  const lineup=(index:number):Roster=>{
    const candidates=conferenceTeams(index,leagueSize(s)).flatMap(t=>{const r=rosterFor(t.id,s.rosters);return [...r.offense,...r.defense,...(r.reserves??[])];});
    const picked=new Set<string>();
    const select=(position:Position):Athlete=>{
      const choices=candidates.filter(a=>a.position===position&&!picked.has(a.id));
      choices.sort((a,b)=>Number(!!s.injuries?.[a.id])-Number(!!s.injuries?.[b.id])||
        ((box[b.id]?impact(box[b.id]!):0)+overall(b)*.15)-((box[a.id]?impact(box[a.id]!):0)+overall(a)*.15)||a.id.localeCompare(b.id));
      const a=choices[0]!;picked.add(a.id);return {...a,number:picked.size};
    };
    return {offense:(['QB','WR','RB','FLEX','WR'] as Position[]).map(select),defense:(['RUSH','CB','CB','S','S'] as Position[]).map(select),reserves:(['FLEX','CB'] as Position[]).map(select)};
  };
  return {atlantic:lineup(0),continental:lineup(1)};
}
export function showcase(s:Season){
  const rosters=allStarRosters(s);
  const isAtlantic=conferenceTeams(0,leagueSize(s)).some(t=>t.id===s.team),home=conferenceTeams(0,leagueSize(s))[0]!.id,away=conferenceTeams(1,leagueSize(s))[0]!.id;
  const book:RosterBook={[home]:rosters.atlantic,[away]:rosters.continental};
  return {home,away,book,isAtlantic,rosters,labels:CONFERENCES.map(c=>c.name+' All-Stars')};
}
export function simulateAllStar(s:Season,random:()=>number=Math.random):Season{
  if(!allStarEligible(s)||s.allStar)return s;
  const m=showcase(s),score=simulateMatch(m.home,m.away,random,true,undefined,undefined,m.book,1,undefined,undefined,leagueSize(s)===40,true,s.rules);
  return {...s,allStar:{atlantic:score.home,continental:score.away}};
}
