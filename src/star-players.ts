import { overall, rosterFor, rosterTeam, type Athlete, type RosterBook } from './rosters';
export type Ability='Quick Release'|'Explosive Runner'|'Sure Hands'|'Flag Magnet'|'Shutdown Corner'|'Field General';
export interface Star {athlete:Athlete;ability:Ability;description:string}
const abilities:Record<Athlete['position'],[Ability,string,readonly (keyof Pick<Athlete,'speed'|'passing'|'rushing'|'catching'|'coverage'|'flags'>)[]]> = {
 QB:['Quick Release','+8 passing and +3 speed',['passing','speed']],
 RB:['Explosive Runner','+8 rushing and +3 speed',['rushing','speed']],
 WR:['Sure Hands','+8 catching and +3 speed',['catching','speed']],
 FLEX:['Sure Hands','+8 catching and +3 speed',['catching','speed']],
 RUSH:['Flag Magnet','+8 flag pulling and +3 speed',['flags','speed']],
 CB:['Shutdown Corner','+8 coverage and +3 speed',['coverage','speed']],
 S:['Field General','+8 coverage and +3 flag pulling',['coverage','flags']],
};
/** Star honors follow the current starters, rather than getting stuck on a retired or traded player. */
export function starFor(team:string,book?:RosterBook):Star{
 const r=rosterFor(team,book);const athlete=[...r.offense,...r.defense].sort((a,b)=>overall(b)-overall(a)||a.id.localeCompare(b.id))[0]!;
 const [ability,description]=abilities[athlete.position];return {athlete,ability,description};
}
export function starRatings(a:Athlete,star:Star):Athlete{
 if(a.id!==star.athlete.id)return a;
 const keys=abilities[star.athlete.position][2],next={...a};
 for(const [i,k] of keys.entries())next[k]=Math.min(99,next[k]+(i===0?8:3));
 return next;
}

/** Star abilities contribute to aggregate ratings for fast simulated possessions. */
export function starTeam(id:string,book?:RosterBook,star=starFor(id,book)){
 const r=rosterFor(id,book);
 return rosterTeam(id,{[id]:{...r,offense:r.offense.map(a=>starRatings(a,star)),defense:r.defense.map(a=>starRatings(a,star))}});
}
