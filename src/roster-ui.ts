import type { BoxScore } from './player-stats';
import { rosterFor, athleteRatings, overall, type RosterBook } from './rosters';
export function renderRoster(container:HTMLElement,teamId:string,book?:RosterBook,box?:BoxScore){
  const roster=rosterFor(teamId,book);
  container.replaceChildren();
  for(const [title,players,offense] of [['Offense',roster.offense,true],['Defense',roster.defense,false]] as const){
    const group=document.createElement('div');group.className='roster-group';
    const heading=document.createElement('h4');heading.textContent=title;group.append(heading);
    for(const a of players){
      const row=document.createElement('div');row.className='roster-player';
      const name=document.createElement('b');name.textContent='#'+a.number+' '+a.name;
      const position=document.createElement('span');position.textContent=a.position+' · '+overall(a)+(a.rookieYear?' · R'+a.rookieYear:'');
      const ratings=document.createElement('small');ratings.textContent=athleteRatings(a,offense);
      row.append(name,position,ratings);const line=box?.[a.id];if(line){const stats=document.createElement('small');stats.className='roster-stat-line';stats.textContent=a.position==='QB'?line.passYards+' pass yd · '+line.passTD+' TD · '+line.completions+'/'+line.attempts:offense?line.recYards+' rec yd · '+line.rushYards+' rush yd · '+(line.rushTD+line.recTD)+' TD':line.flags+' flags · '+line.breakups+' PBU · '+line.picks+' INT';row.append(stats);}group.append(row);
    }
    container.append(group);
  }
}
