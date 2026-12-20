import { seasonWeeks, standings, leagueSize, playoffCount, byeCount, type Season, type Fixture } from './season';
import { getTeam, isRivalry } from './teams';
export interface WeeklyIssue{week:number;headline:string;lead:string;local:string;league:string;games:Fixture[]}
const name=(id:string)=>getTeam(id).name;
const margin=(f:Fixture)=>Math.abs(f.score!.home-f.score!.away);
const points=(f:Fixture)=>f.score!.home+f.score!.away;
function result(f:Fixture){
  const {home,away}=f.score!;
  return home===away?name(f.home)+' and '+name(f.away)+' draw '+home+'–'+away:
    name(home>away?f.home:f.away)+' defeat '+name(home>away?f.away:f.home)+' '+Math.max(home,away)+'–'+Math.min(home,away);
}
export function completedWeeks(s:Season):number[]{
  return Array.from({length:seasonWeeks(s)},(_,i)=>i+1).filter(w=>{const games=s.fixtures.filter(f=>f.week===w);return !!games.length&&games.every(f=>f.score);});
}
/** Archive issues use only facts known at the end of the selected regular-season week. */
export function weeklyIssue(s:Season,week:number):WeeklyIssue|null{
  if(!completedWeeks(s).includes(week))return null;
  const games=s.fixtures.filter(f=>f.week===week&&f.score);
  const prior=standings({...s,fixtures:s.fixtures.filter(f=>f.week<week)});
  const current=standings({...s,fixtures:s.fixtures.filter(f=>f.week<=week)});
  const upset=week>2?games.filter(f=>margin(f)>0).map(f=>{
    const win=f.score!.home>f.score!.away?f.home:f.away,lose=win===f.home?f.away:f.home;
    return {f,diff:prior.find(r=>r.team===win)!.seed-prior.find(r=>r.team===lose)!.seed};
  }).sort((a,b)=>b.diff-a.diff)[0]:undefined;
  const biggest=[...games].sort((a,b)=>margin(b)-margin(a)||points(b)-points(a))[0]!;
  const closest=[...games].sort((a,b)=>margin(a)-margin(b)||points(b)-points(a))[0]!;
  const feature=upset&&upset.diff>=6?upset.f:margin(biggest)>=14?biggest:closest;
  const winner=feature.score!.home===feature.score!.away?null:name(feature.score!.home>feature.score!.away?feature.home:feature.away).toUpperCase();
  const headline=week===seasonWeeks(s)?'PLAYOFF FIELD IS SET!':upset&&upset.diff>=6?winner+' SHOCK THE LEAGUE!':margin(feature)>=14?winner+' MAKE A STATEMENT!':margin(feature)===0?name(feature.home).toUpperCase()+' AND '+name(feature.away).toUpperCase()+' DEAD EVEN!':margin(feature)<=2?winner+' WIN A THRILLER!':winner+' TAKE THE SPOTLIGHT!';
  const local=games.find(f=>f.home===s.team||f.away===s.team);
  const your=current.find(r=>r.team===s.team)!,leader=current[0]!;
  const record=(r:typeof your)=>r.wins+'–'+r.losses+(r.ties?'–'+r.ties:'');
  return {week,headline,lead:result(feature)+'. '+(isRivalry(feature.home,feature.away)?'The rivals met in a featured matchup. ':'')+'Across the league, '+games.length+' games produced '+games.reduce((n,f)=>n+points(f),0)+' points.',
    local:(local?result(local):name(s.team)+' had a bye')+'. '+name(s.team)+' now sit at '+record(your)+' (seed '+your.seed+').',
    league:name(leader.team)+' lead the standings at '+record(leader)+'. '+(week===seasonWeeks(s)?(leagueSize(s)===40?'Sixteen teams per conference qualify; the remaining eight enter the Comet Cup. ':'The top '+playoffCount(s)+' qualify; the first '+byeCount(s)+' earn a bye. ')+(your.seed<=playoffCount(s)?name(s.team)+' qualify for the playoffs.':name(s.team)+' miss the playoffs.'):'The race for playoff seeding continues. '+(current.filter(r=>r.losses===0&&r.ties===0).length)+' undefeated teams remain.'),games};
}
