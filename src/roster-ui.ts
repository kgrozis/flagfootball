import { archetypeFor } from './archetypes';
import { starFor } from './star-players';
import type { InjuryBook } from './health';
import type { BoxScore } from './player-stats';
import { rosterFor, athleteRatings, overall, type RosterBook } from './rosters';
export function renderRoster(container:HTMLElement,teamId:string,book?:RosterBook,box?:BoxScore,injuries?:InjuryBook){
  const roster=rosterFor(teamId,book),star=starFor(teamId,book);
  container.replaceChildren();
  for(const [title,players,offense] of [['Offense',roster.offense,true],['Defense',roster.defense,false],['Reserves',roster.reserves??[],true]] as const){
    const group=document.createElement('div');group.className='roster-group';
    const heading=document.createElement('h4');heading.textContent=title;group.append(heading);
    for(const a of players){
      const row=document.createElement('div');row.className='roster-player';
      const name=document.createElement('b');name.textContent='#'+a.number+' '+a.name;
      const position=document.createElement('span');position.textContent=a.position+' · '+overall(a)+' OVR · Age '+(a.age??25)+(a.rookieYear?' · R'+a.rookieYear:'');
      const ratings=document.createElement('small');ratings.textContent=athleteRatings(a,offense&&!['RUSH','CB','S'].includes(a.position));
      const trait=archetypeFor(a),tag=document.createElement('small');tag.className='archetype';tag.textContent='Archetype · '+trait.label+' · '+trait.description;row.append(name,position,ratings,tag);if(a.id===star.athlete.id){const mark=document.createElement('small');mark.className='star-player';mark.textContent='★ Star ability · '+star.ability+' · '+star.description;row.append(mark);}if(injuries?.[a.id]){const injury=document.createElement('small');injury.className='injury-status';injury.textContent=injuries[a.id]!.remaining===0?'Returning · −3 ratings': 'OUT · '+(injuries[a.id]!.remaining<999?injuries[a.id]!.remaining+' game(s)':injuries[a.id]!.label);row.append(injury);}const line=box?.[a.id];if(line){const stats=document.createElement('small');stats.className='roster-stat-line';stats.textContent=a.position==='QB'?line.passYards+' pass yd · '+line.passTD+' TD · '+line.completions+'/'+line.attempts:['WR','RB','FLEX'].includes(a.position)?line.recYards+' rec yd · '+line.rushYards+' rush yd · '+(line.rushTD+line.recTD)+' TD':line.flags+' flags · '+line.breakups+' PBU · '+line.picks+' INT';row.append(stats);}group.append(row);
    }
    container.append(group);
  }
}
