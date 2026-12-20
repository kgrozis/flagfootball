import { TEAMS, type Team } from './teams';
import type { Fixture, Season } from './season';

// Keep each existing permanent rivalry in the same four-team division.
export const CONFERENCES = [
  {name:'Atlantic',divisions:[
    {name:'North',teams:['guardians','voyagers','monarchs','forge']},
    {name:'South',teams:['sharks','comets','knights','foxes']},
    {name:'Central',teams:['lake','hawks','captains','stallions']},
  ]},
  {name:'Continental',divisions:[
    {name:'North',teams:['grizzlies','twisters','frost','beacons']},
    {name:'West',teams:['wolves','pioneers','gliders','orbiters']},
    {name:'South',teams:['peaks','bolts','outlaws','tide']},
  ]}
] as const;
export function divisionOf(id:string){for(const conf of CONFERENCES)for(const div of conf.divisions)if((div.teams as readonly string[]).includes(id))return {conference:conf.name,division:div.name};return undefined;}
export function conferenceTeams(index:number):Team[]{const ids:string[]=CONFERENCES[index]!.divisions.flatMap(d=>[...d.teams]);return ids.map(id=>TEAMS.find(t=>t.id===id)!);}

/** Four divisional games (rival twice), eight other conference games, three interconference games.
 * Orient the even-degree non-rival schedule by closed trails: each club has seven or eight home games.
 */
export function conferenceSchedule(shuffled:readonly string[]):Fixture[]{
  type Pair=[string,string];
  const weeks:Pair[][]=Array.from({length:15},()=>[]);
  const groups=CONFERENCES.map(c=>c.divisions.map(d=>{
    const p:[[string,string],[string,string]]=[[d.teams[0],d.teams[1]],[d.teams[2],d.teams[3]]];
    for(const pair of p)if(shuffled.indexOf(pair[0])>shuffled.indexOf(pair[1]))pair.reverse();
    if(shuffled.indexOf(p[0][0])>shuffled.indexOf(p[1][0]))p.reverse();
    return p.flat();
  }));
  for(const divisions of groups){
    for(const d of divisions){
      weeks[0]!.push([d[0]!,d[1]!],[d[2]!,d[3]!]);weeks[14]!.push([d[1]!,d[0]!],[d[3]!,d[2]!]);
      weeks[1]!.push([d[0]!,d[2]!],[d[1]!,d[3]!]);weeks[2]!.push([d[0]!,d[3]!],[d[1]!,d[2]!]);
    }
    const halves=divisions.flatMap(d=>[d.slice(0,2),d.slice(2)]);
    for(let pattern=0;pattern<4;pattern++){
      const pairs=[[[0,2],[3,4],[1,5]],[[0,3],[2,5],[1,4]],[[0,4],[1,2],[3,5]],[[0,5],[1,3],[2,4]]][pattern]!;
      for(let shift=0;shift<2;shift++)for(const [a,b] of pairs)for(let i=0;i<2;i++)
        weeks[3+pattern*2+shift]!.push([halves[a!]![i]!,halves[b!]![(i+shift)%2]!]);
    }
  }
  const a=groups[0]!.flat(),b=groups[1]!.flat();
  for(let shift=0;shift<3;shift++)for(let i=0;i<12;i++)weeks[11+shift]!.push([a[i]!,b[(i+shift*5)%12]!]);
  const schedule=weeks.flatMap((pairs,w)=>pairs.map(([home,away],i):Fixture=>({id:'w'+(w+1)+'-'+i,week:w+1,home,away,score:null})));
  // Add an unplayed perfect matching to make the 13 non-rival games even-degree.
  const dummy=a.map((home,i):Fixture=>({id:"dummy"+i,week:0,home,away:b[i]!,score:null}));
  const unused=new Set([...schedule.filter(f=>f.week>1&&f.week<15),...dummy]);
  while(unused.size){let at=unused.values().next().value!.home;while(true){
    const edge=[...unused].find(f=>f.home===at||f.away===at);if(!edge)break;
    unused.delete(edge);if(edge.away===at)[edge.home,edge.away]=[edge.away,edge.home];at=edge.away;
  }}
  return schedule;
}

/** Weekly Elo-style power ratings from completed scores, with a small preseason talent prior. */
export function powerRankings(s:Season,week=15){
  const r=new Map(TEAMS.slice(0,s.leagueSize??(s.fixtures.length===80?16:24)).map(t=>[t.id,1500+(Object.values(t.ratings).reduce((a,b)=>a+b,0)/5-80)*3]));
  for(const f of [...s.fixtures].sort((a,b)=>a.week-b.week)){if(!f.score||f.week>week)continue;
    const a=r.get(f.home)!,b=r.get(f.away)!;
    const expected=1/(1+10**((b-a-20)/400)),actual=f.score.home>f.score.away?1:f.score.home<f.score.away?0:.5;
    const change=24*(1+Math.min(30,Math.abs(f.score.home-f.score.away))/30)*(actual-expected);
    r.set(f.home,a+change);r.set(f.away,b-change);
  }
  return [...r].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([team,rating],i)=>({team,rating:Math.round(rating),rank:i+1}));
}
