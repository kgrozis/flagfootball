import type { Season } from './season';
import { getTeam, type Ratings } from './teams';
import { overall, rosterFor, rosterTeam, type RosterBook } from './rosters';
import { healthyBook, type InjuryBook } from './health';
import { WEATHER, type WeatherId } from './match-day';
import type { OffenseStrategy, DefenseStrategy } from './coaching';

export interface ScoutingReport {
  team:string; name:string; ratings:Ratings; threats:{name:string;position:string;rating:number;unit:string}[];
  defenseWeakness:string; offenseTendency:string; form:string; weatherNote:string; injuryNote:string;
  offensePlan:OffenseStrategy; defensePlan:DefenseStrategy; offenseAdvice:string; defenseAdvice:string;
}
/** Pregame scouting uses current, available athletes, league form, and known weather;
 * no observation from an unplayed match is fabricated. */
export function scoutingReport(own:string,opponent:string,book?:RosterBook,injuries:InjuryBook={},weather?:WeatherId,season?:Season):ScoutingReport{
  const available=healthyBook(book,injuries,[own,opponent]),conditions=WEATHER[weather??'clear'];
  const a=rosterTeam(own,available),b=rosterTeam(opponent,available),r=rosterFor(opponent,available);
  const top=(unit:'offense'|'defense')=>[...r[unit]].sort((x,y)=>overall(y)-overall(x)||x.id.localeCompare(y.id))[0]!;
  const threats=(['offense','defense'] as const).map(unit=>{const p=top(unit);return {name:p.name,position:p.position,rating:overall(p),unit};});
  const recent=[...(season?.fixtures??[]),...(season?.playoffs??[])].filter(f=>f.score&&(f.home===opponent||f.away===opponent)).sort((x,y)=>y.week-x.week).slice(0,3);
  const form=recent.length?recent.map(f=>{const mine=f.home===opponent?f.score!.home:f.score!.away,theirs=f.home===opponent?f.score!.away:f.score!.home;return (mine>theirs?'W':mine===theirs?'T':'L')+' '+mine+'–'+theirs;}).join(' · '):'No completed games available.';
  const passEdge=(a.ratings.passing-b.ratings.coverage)*conditions.catching-25*(1-conditions.catching);
  const runEdge=(a.ratings.rushing-b.ratings.flags)*conditions.speed-15*(1-conditions.speed);
  const offensePlan:OffenseStrategy=passEdge>runEdge+3?'air':runEdge>passEdge+3?'ground':'balanced';
  const defensePlan:DefenseStrategy=b.ratings.rushing>b.ratings.passing+5?'contain':b.ratings.passing>b.ratings.rushing+5?'ballhawk':'balanced';
  const injuryCount=Object.values(injuries).filter(i=>i.team===opponent).length;
  return {
    team:opponent,name:getTeam(opponent).name,ratings:b.ratings,threats,form,
    defenseWeakness:b.ratings.coverage+3<b.ratings.flags?'Pass coverage':b.ratings.flags+3<b.ratings.coverage?'Flag pulling':'No clear weakness',
    offenseTendency:b.ratings.passing>b.ratings.rushing+5?'Pass-oriented':b.ratings.rushing>b.ratings.passing+5?'Run-oriented':'Balanced',
    weatherNote:weather?conditions.label+(conditions.catching<1?' · Catching is more difficult; favor shorter throws and legal runs.':' · Normal catching conditions.'):'Weather will be revealed at kickoff. Advice assumes normal conditions.',
    injuryNote:injuryCount?injuryCount+' reported opponent injur'+(injuryCount===1?'y':'ies')+'; ratings reflect available starters.':'No active injuries reported.',
    offensePlan,defensePlan,
    offenseAdvice:offensePlan==='air'?'Air Attack — target the weaker coverage matchup.':offensePlan==='ground'?'Ground Control — exploit flag-pulling matchups outside mandatory-pass zones.':'Balanced — mix pass and legal run calls.',
    defenseAdvice:defensePlan==='contain'?'Contain — keep runners in front and close the flag-pull lanes.':defensePlan==='ballhawk'?'Ball Hawk — protect throwing lanes and contest passes.':'Balanced — keep the rush and coverage flexible.'
  };
}
