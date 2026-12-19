import { rosterFor, athleteRatings } from './rosters';
export function renderRoster(container:HTMLElement,teamId:string){
  const roster=rosterFor(teamId);
  container.replaceChildren();
  for(const [title,players,offense] of [['Offense',roster.offense,true],['Defense',roster.defense,false]] as const){
    const group=document.createElement('div');group.className='roster-group';
    const heading=document.createElement('h4');heading.textContent=title;group.append(heading);
    for(const a of players){
      const row=document.createElement('div');row.className='roster-player';
      const name=document.createElement('b');name.textContent='#'+a.number+' '+a.name;
      const position=document.createElement('span');position.textContent=a.position;
      const ratings=document.createElement('small');ratings.textContent=athleteRatings(a,offense);
      row.append(name,position,ratings);group.append(row);
    }
    container.append(group);
  }
}
