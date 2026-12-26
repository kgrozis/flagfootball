import { OFFENSE_STRATEGIES, DEFENSE_STRATEGIES, type OffenseStrategy, type DefenseStrategy } from './coaching';
import { impact, type BoxScore, type PlayerLine } from './player-stats';
import { overall, type Athlete, type Roster } from './rosters';
import { archetypeFor } from './archetypes';

export interface CoachSpeech {
  title: string;
  opening: string;
  lines: readonly string[];
  gameBalls: readonly { id: string; name: string; reason: string }[];
  closing: string;
}
export interface PregameSpeechInput {
  ownName: string;
  opponentName: string;
  own: Roster;
  opponent: Roster;
  offense: OffenseStrategy;
  defense: DefenseStrategy;
  weather: string;
  difficultCatches: boolean;
}
function best(players: readonly Athlete[], score: (a: Athlete) => number): Athlete | undefined {
  return [...players].sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))[0];
}
const playerName = (a: Athlete) => a.name+' ('+archetypeFor(a).label+')';
export function pregameSpeech(input: PregameSpeechInput): CoachSpeech {
  const { own, opponent, offense, defense } = input;
  const qb=own.offense[0], receiver=best(own.offense.slice(1),a=>a.catching+a.speed*.3),
    runner=best(own.offense.filter(a=>a.position==='RB'||a.position==='FLEX'),a=>a.rushing+a.speed*.3),
    defender=best(own.defense,defense==='pressure'?a=>a.flags+a.speed:a=>defense==='contain'?a.flags: a.coverage);
  const threat=best(opponent.offense,a=>a.position==='QB'?a.passing:Math.max(a.catching,a.rushing)),
    stopper=best(opponent.defense,a=>overall(a)),
    coverageTarget=best(opponent.defense,a=>-a.coverage),
    runTarget=best(opponent.defense,a=>-a.flags);
  const lines:string[]=[];
  if(qb)lines.push(playerName(qb)+', read the coverage, keep your feet behind the line of scrimmage and take the open throw. No forced passes.');
  if(offense==='ground'&&runner)lines.push(playerName(runner)+', attack the open lane on handoffs. Cut away from the nearest flag puller; in pass-only zones get open as a receiver.');
  else if(receiver)lines.push(playerName(receiver)+', '+(offense==='air'?'stretch the coverage, then find space behind the defender.':'find the soft spot in coverage, show your hands and keep moving when the route ends.'));
  if(defender)lines.push(playerName(defender)+', '+(defense==='contain'?'keep the ball carrier in front of you and close the flag-pull lane.':defense==='pressure'?'set the pace on defense. Rush only when assigned and contain the quarterback; everyone else, stay with your coverage.':defense==='ballhawk'?'read the quarterback and contest throws from legal coverage positions.':'communicate, protect your zone and finish every flag pull.'));
  if(threat)lines.push('Watch '+threat.name+' ('+threat.position+', '+overall(threat)+' OVR · '+archetypeFor(threat).label+'). '+(threat.position==='QB'?'Read the eyes and keep our coverage lanes disciplined.':'Do not let them get behind the defense or turn a short gain into a breakaway.'));
  if(stopper)lines.push('Respect '+stopper.name+' ('+stopper.position+', '+overall(stopper)+' OVR · '+archetypeFor(stopper).label+'); do not challenge their strength when another lane is open.');
  const target=offense==='ground'?runTarget:coverageTarget;
  if(target)lines.push('Look for matchups against '+target.name+' ('+target.position+', '+(offense==='ground'?target.flags+' flag rating':'coverage '+target.coverage)+'). '+(offense==='ground'?'Cut away from help and use legal handoffs outside the no-run zones.':'Use route combinations to create separation, then throw only if the receiver is open.'));
  if(input.difficultCatches)lines.push(input.weather+' today. Make the catch easier with short, accurate passes and secure the ball before turning upfield.');
  return {title:"Coach's pregame game plan", opening:'Listen up, '+input.ownName+'! We are facing '+input.opponentName+'. Our calls: '+OFFENSE_STRATEGIES[offense].label+' on offense and '+DEFENSE_STRATEGIES[defense].label+' on defense.',lines,gameBalls:[],closing:'Trust each other, play within the rules and make every down count. Let’s go!'};
}
function contributions(p: PlayerLine): string {
  const pieces:string[]=[];
  if(p.passTD)pieces.push(p.passTD+' passing TD'+(p.passTD===1?'':'s'));
  if(p.passYards>0)pieces.push(p.passYards+' passing yards');
  if(p.recTD)pieces.push(p.recTD+' receiving TD'+(p.recTD===1?'':'s'));
  if(p.rushTD)pieces.push(p.rushTD+' rushing TD'+(p.rushTD===1?'':'s'));
  if(p.catches)pieces.push(p.catches+' catch'+(p.catches===1?'':'es')+' for '+p.recYards+' yards');
  if(p.rushYards>0)pieces.push(p.rushYards+' rushing yards');
  if(p.picks)pieces.push(p.picks+' interception'+(p.picks===1?'':'s'));
  if(p.breakups)pieces.push(p.breakups+' pass breakup'+(p.breakups===1?'':'s'));
  if(p.flags)pieces.push(p.flags+' flag pull'+(p.flags===1?'':'s'));
  if(!pieces.length&&p.completions)pieces.push(p.completions+' of '+p.attempts+' passes completed');
  return pieces.join(', ');
}
export interface PostgameSpeechInput {
  ownId:string; ownName:string; opponentName:string; ownScore:number; opponentScore:number;
  box:BoxScore; ownPenalties?:number;
}
/** Presentation-only random count; no simulation RNG is consumed. A caller caches the speech per match. */
export function postgameSpeech(input:PostgameSpeechInput, random:()=>number = Math.random):CoachSpeech {
  const won=input.ownScore>input.opponentScore, tied=input.ownScore===input.opponentScore;
  const players=Object.values(input.box).filter(p=>p.team===input.ownId);
  const standouts=players.filter(p=>impact(p)>0&&contributions(p)).sort((a,b)=>impact(b)-impact(a)||a.id.localeCompare(b.id));
  const stats=players.reduce((acc,p)=>({attempts:acc.attempts+p.attempts,completions:acc.completions+p.completions,
    picks:acc.picks+p.thrownPicks, flags:acc.flags+p.flags, rush:acc.rush+p.rushYards}),{attempts:0,completions:0,picks:0,flags:0,rush:0});
  const detail=standouts.slice(0,2).map(p=>p.name+' — '+contributions(p)+'.');
  const score=input.ownName+' '+input.ownScore+'–'+input.opponentScore+' '+input.opponentName+'.';
  if(won){
    const cap=Math.min(4,standouts.length),roll=Math.max(0,Math.min(.999999,random()));
    const count=cap?1+Math.floor((Number.isFinite(roll)?roll:0)*cap):0;
    const honor=(p:PlayerLine)=>{
      if(p.picks)return 'You changed possession by reading the ball and making the play.';
      if(p.passTD)return 'Your throws helped put points on the scoreboard.';
      if(p.recTD)return 'You finished scoring plays as a receiver.';
      if(p.rushTD)return 'You found the end zone on the ground.';
      if(p.flags||p.breakups)return 'Your effort on defense made a difference.';
      return p.rushes?'You kept the offense moving on the ground.':p.catches?'You gave us a reliable target.':'You helped move the ball.';
    };
    const gameBalls=standouts.slice(0,count).map(p=>({id:p.id,name:p.name,reason:contributions(p)+'. '+honor(p)}));
    return {title:'Victory locker room · Game balls',opening:'What a win, '+input.ownName+'! '+score+' Every one of you helped us get here.',
      lines:gameBalls.length?['Let’s recognize the players who made the biggest recorded impact:']:['This was a team win. No individual game ball today — the box score does not show a standout contribution.'],
      gameBalls,closing:'Enjoy this one tonight. Then we get back to work.'};
  }
  const good=detail.length?['Here is what we can build on:',...detail]:['We did not record an individual standout today. Our next opportunity is to put the fundamentals together.'];
  const improvements:string[]=[];
  if(stats.picks>0)improvements.push('We threw '+stats.picks+' interception'+(stats.picks===1?'':'s')+'. Read the coverage and protect the football.');
  if(stats.attempts===0)improvements.push('We have no recorded pass attempts. Create an open passing lane and take the easy completion.');
  else if(stats.completions/stats.attempts<.65)improvements.push('We completed '+stats.completions+' of '+stats.attempts+' passes. Shorter throws and sharper routes will help us sustain drives.');
  if((input.ownPenalties??0)>0)improvements.push('We committed '+input.ownPenalties+' penal'+(input.ownPenalties===1?'ty':'ties')+'. Stay disciplined and give ourselves manageable downs.');
  if(input.opponentScore>input.ownScore||stats.flags===0)improvements.push('Work on closing flag-pull lanes, protecting deep space and getting the ball back to our offense.');
  if(input.ownScore===0)improvements.push('We did not score. Let’s practice red-zone execution and the pass-only situations.');
  if(!improvements.length)improvements.push('Finish drives, communicate on defense and make the next close game ours.');
  return {title:tied?'Locker room · A game to build on':'Locker room · Reset and respond',
    opening:(tied?'We battled to a tie. ':'This result hurts, but it does not define us. ')+score,
    lines:[...good,'Next practice, here is where we improve:',...improvements.slice(0,3)],gameBalls:[],
    closing:'Keep your heads up. We will learn from today and come back stronger together.'};
}
export function speechText(speech:CoachSpeech):string {
  return [speech.opening,...speech.lines,...speech.gameBalls.map(a=>'Game ball for '+a.name+'! '+a.reason),speech.closing].join(' ');
}
