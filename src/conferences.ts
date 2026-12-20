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
export function divisionOf(id:string,size=40){if(size===40){const d=expandedDivision(id);return d?{conference:d.conference,division:d.division}:undefined;}for(const conf of CONFERENCES)for(const div of conf.divisions)if((div.teams as readonly string[]).includes(id))return {conference:conf.name,division:div.name};return undefined;}
export function conferenceTeams(index:number,size=40):Team[]{const ids:string[]=conferencesFor(size)[index]!.divisions.flatMap(d=>[...d.teams]);return ids.map(id=>TEAMS.find(t=>t.id===id)!);}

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
export function powerRankings(s:Season,week=21){
  const r=new Map(TEAMS.slice(0,s.leagueSize??(s.fixtures.length===80?16:24)).map(t=>[t.id,1500+(Object.values(t.ratings).reduce((a,b)=>a+b,0)/5-80)*3]));
  for(const f of [...s.fixtures].sort((a,b)=>a.week-b.week)){if(!f.score||f.week>week)continue;
    const a=r.get(f.home)!,b=r.get(f.away)!;
    const expected=1/(1+10**((b-a-20)/400)),actual=f.score.home>f.score.away?1:f.score.home<f.score.away?0:.5;
    const change=24*(1+Math.min(30,Math.abs(f.score.home-f.score.away))/30)*(actual-expected);
    r.set(f.home,a+change);r.set(f.away,b-change);
  }
  return [...r].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([team,rating],i)=>({team,rating:Math.round(rating),rank:i+1}));
}

/** 40-team format. Old conference layout is retained for historical saves. */
export const EXPANDED_CONFERENCES=[
 {name:'Atlantic',divisions:[
  {name:'North',teams:['guardians','voyagers','monarchs','forge','buffalo']},
  {name:'South',teams:['sharks','comets','knights','foxes','tampa']},
  {name:'Central',teams:['lake','hawks','captains','stallions','baltimore']},
  {name:'East',teams:['philadelphia','cleveland','hartford','richmond','memphis']},
 ]},
 {name:'Continental',divisions:[
  {name:'North',teams:['grizzlies','twisters','frost','beacons','detroit']},
  {name:'West',teams:['wolves','pioneers','gliders','orbiters','sacramento']},
  {name:'South',teams:['peaks','bolts','outlaws','tide','houston']},
  {name:'Mountain',teams:['kansas','boise','saltlake','albuquerque','oklahoma']},
 ]}
] as const;
export const conferencesFor=(size:number)=>size===40?EXPANDED_CONFERENCES:CONFERENCES;
export function expandedDivision(id:string){for(const c of EXPANDED_CONFERENCES)for(const d of c.divisions)if((d.teams as readonly string[]).includes(id))return {conference:c.name,division:d.name,teams:[...d.teams]};return undefined;}
export function divisionRivals(id:string):string[]{const d=expandedDivision(id);if(!d)return [];const i=d.teams.indexOf(id as never);return [d.teams[(i+4)%5]!,d.teams[(i+1)%5]!];}
export function rivalryName(a:string,b:string):string|undefined{
 if(!divisionRivals(a).includes(b))return;
 const d=expandedDivision(a)!;const idx=d.teams.findIndex((id,i)=>(id===a&&d.teams[(i+1)%5]===b)||(id===b&&d.teams[(i+1)%5]===a));
 const names:Record<string,string[]>={
 'Atlantic North':['Harbor Lights Classic','Northern Crown','Empire Steel Bowl','Snowbelt Showdown','Winter Harbor Clash'],
 'Atlantic South':['Sunshine Showdown','Meteor Coast Classic','Music City Crown','Gulf Coast Cup','Reef Trident Rivalry'],
 'Atlantic Central':['Lake Country Classic','Capital Clash','Blue Ridge Derby','Ridge & Raven Cup','Blackwing Classic'],
 'Atlantic East':['Foundry vs Falcons','Cinder Harbor Bowl','Railroad Classic','Rhythm Rail Cup','East Coast Clash'],
 'Continental North':['Heartland Classic','Frost Storm Bowl','Frozen Lantern Cup','Motor City Derby','Iron Motor Clash'],
 'Continental West':['Cascadia Cup','Pacific Passage','Pacific Skyline Battle','Desert Gold Cup','Golden Timber Rivalry'],
 'Continental South':['Mountain Thunder','Desert Stampede','Lone Star Tide','Meteor Bay Classic','Summit Meteor Bowl'],
 'Continental Mountain':['Prairie Bighorn Bowl','Mountain Crest Classic','Desert Summit Cup','Bison Road Clash','Prairie Bison Cup']
 };
 return names[d.conference+' '+d.division]?.[idx]??'Division Derby';
}
/** 6 division + 12 conference nondivision + 2 cross-conference games, one staggered bye. */
export function expandedSchedule(shuffled:readonly string[]):Fixture[]{
 type Pair=[string,string];
 const groups=EXPANDED_CONFERENCES.map(c=>c.divisions.map(d=>[...d.teams]));
 const weeks:Pair[][]=Array.from({length:20},()=>[]);
 // Five rounds cover every division edge once. The odd-team bye is filled across conferences.
 // Three extra rounds include only the five designated rival edges per division.
 const extras=[[[0,1],[2,3]],[[1,2],[3,4]],[[4,0]]];
 const crossUsed=new Set<string>();
 const crossPair=(left:string[],right:string[],week:number)=>{
  const match=new Map<string,string>();
  const assign=(a:string,seen:Set<string>):boolean=>{
   for(const b of right){if(seen.has(b)||crossUsed.has(a+'|'+b))continue;seen.add(b);
    if(!match.has(b)||assign(match.get(b)!,seen)){match.set(b,a);return true;}}
   return false;
  };
  for(const a of left)if(!assign(a,new Set()))throw Error('Cannot schedule cross-conference match');
  for(const [b,a] of match){crossUsed.add(a+'|'+b);weeks[week]!.push([a,b]);}
 };
 for(let w=0;w<8;w++){
  const missed:string[][]=[[],[]];
  for(let c=0;c<2;c++)for(const d of groups[c]!){
    const pairs=w<5?[[ (w+1)%5,(w+4)%5],[(w+2)%5,(w+3)%5]]:extras[w-5]!;
    const played=new Set<number>();for(const [i,j] of pairs){played.add(i!);played.add(j!);weeks[w]!.push([d[i!]!,d[j!]!]);}
    for(let i=0;i<5;i++)if(!played.has(i))missed[c]!.push(d[i]!);
  }
  crossPair(missed[0]!,missed[1]!,w);
 }
 for(let pattern=0;pattern<3;pattern++)for(let shift=0;shift<4;shift++){
  const pairs=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]][pattern]!;
  for(const conf of groups)for(const [a,b] of pairs)for(let i=0;i<5;i++){
   const d=conf[a!]!,e=conf[b!]!;weeks[8+pattern*4+shift]!.push([d[i]!,e[(i+shift+(shuffled.indexOf(d[0]!)%5+5)%5)%5]!]);
  }
 }
 // Orient duplicate rivalry games home/away, then Euler-orient the remaining even-degree graph.
 const fixtures=weeks.flatMap((pairs,w)=>pairs.map(([home,away],i):Fixture=>({id:'w'+(w+1)+'-'+i,week:w+1,home,away,score:null})));
 const byPair=new Map<string,Fixture[]>();for(const f of fixtures){const key=[f.home,f.away].sort().join('|');const list=byPair.get(key)??[];list.push(f);byPair.set(key,list);}
 const unused=new Set<Fixture>();for(const fs of byPair.values()){if(fs.length===2){const [a,b]=fs as [Fixture,Fixture];b.home=a.away;b.away=a.home;}else{if(fs.length!==1)throw Error('Duplicate schedule');unused.add(fs[0]!);}}
 while(unused.size){let at=unused.values().next().value!.home;while(true){const e=[...unused].find(f=>f.home===at||f.away===at);if(!e)break;unused.delete(e);if(e.away===at)[e.home,e.away]=[e.away,e.home];at=e.away;}}
 // Split the eleventh round into two half-rounds; each team gets exactly one bye.
 return fixtures.map((f,i)=>{const week=f.week===11?(i%20<10?11:12):f.week>11?f.week+1:f.week;return {...f,week,id:'w'+week+'-'+i};});
}
