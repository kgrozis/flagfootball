import { impact, type BoxScore, type PlayerLine } from './player-stats';

export type GameStar={readonly player:PlayerLine;readonly score:number;readonly detail:string};
const plural=(n:number,singular:string,pluralForm=singular+'s')=>n+' '+(n===1?singular:pluralForm);
function playerDetail(p:PlayerLine){
  const detail:string[]=[];
  if(p.attempts>0){
    detail.push(p.completions+'/'+p.attempts+' passing');
    if(p.passYards!==0)detail.push(p.passYards+' pass yds');
    if(p.passTD)detail.push(plural(p.passTD,'pass TD'));
    if(p.thrownPicks)detail.push(plural(p.thrownPicks,'pass intercepted','passes intercepted'));
  }
  if(p.rushes>0||p.rushYards!==0)detail.push(p.rushYards+' rush yds');
  if(p.rushTD)detail.push(plural(p.rushTD,'rush TD'));
  if(p.catches)detail.push(plural(p.catches,'catch','catches')+' · '+p.recYards+' rec yds');
  if(p.recTD)detail.push(plural(p.recTD,'rec TD'));
  if(p.flags)detail.push(plural(p.flags,'flag pull'));
  if(p.breakups)detail.push(plural(p.breakups,'pass breakup'));
  if(p.picks)detail.push(plural(p.picks,'interception'));
  return detail.join(' · ');
}

/** The same balanced yardage/score/turnover weights used by Retro Flag's league MVP
 * voting. Consider every recorded position on both teams; never invent a player for
 * the podium when only one or two players made positive contributions. */
export function threeStars(box:BoxScore):GameStar[]{
  return Object.values(box).map(p=>({player:{...p},score:Math.round(impact(p)*100)/100,detail:playerDetail(p)}))
    .filter(star=>Number.isFinite(star.score)&&star.score>0)
    .sort((a,b)=>b.score-a.score||a.player.team.localeCompare(b.player.team)||a.player.id.localeCompare(b.player.id))
    .slice(0,3);
}

export function threeStarAnnouncement(stars:readonly GameStar[]):string{
  if(!stars.length)return 'Final score. No player earned a game star.';
  const winner=stars[0]!;
  const rest=stars.slice(1).map((star,i)=>(i===0?'Second':'Third')+' star: '+star.player.name+'.');
  return ['Our first star: '+winner.player.name+'!',...rest].join(' ');
}
