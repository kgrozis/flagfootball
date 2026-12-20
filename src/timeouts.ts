import type { Athlete } from './rosters';
export type Side='home'|'away';
export const TIMEOUTS_PER_HALF=2;
export const MOTIVATION_PLAYS=3;
export const PHRASES=[
  'Trust each other. One play at a time.',
  'Own this moment. Finish strong!',
  'Stay loose. Make the next play count.',
] as const;
export type Effect=-5|0|5;
export type TimeoutChoice={side:Side;effects:Effect[]};
export type TeamMotivation={remaining:number;effect:Effect;plays:number};
const initial=():TeamMotivation=>({remaining:TIMEOUTS_PER_HALF,effect:0,plays:0});
const ratings=['speed','passing','rushing','catching','coverage','flags'] as const;
export class TimeoutCoach{
  teams:Record<Side,TeamMotivation>={home:initial(),away:initial()};
  pending:TimeoutChoice|null=null;
  last:{side:Side;effect:Effect;phrase:number}|null=null;
  call(side:Side,rng:()=>number){
    if(this.pending||this.teams[side].remaining<=0)return false;
    const effects:Effect[]=[-5,0,5];
    for(let i=effects.length-1;i>0;i--){const j=Math.min(i,Math.floor(Math.max(0,rng())*(i+1)));[effects[i],effects[j]]=[effects[j]!,effects[i]!];}
    this.teams[side].remaining--;this.pending={side,effects};this.last=null;return true;
  }
  choose(side:Side,index:number){
    if(!this.pending||this.pending.side!==side||!Number.isInteger(index)||index<0||index>=PHRASES.length)return false;
    const effect=this.pending.effects[index]!;
    this.teams[side]={...this.teams[side],effect,plays:MOTIVATION_PLAYS};
    this.last={side,effect,phrase:index};this.pending=null;return true;
  }
  finishPlay(){for(const t of Object.values(this.teams)){if(t.plays>0&&--t.plays===0)t.effect=0;}}
  halftime(){this.teams={home:initial(),away:initial()};this.pending=null;this.last=null;}
  factor(side:Side){const t=this.teams[side];return 1+(t.plays?t.effect:0)/100;}
  ratings(a:Athlete,side:Side):Athlete{
    const factor=this.factor(side);if(factor===1)return a;
    const b={...a};for(const k of ratings)b[k]=Math.min(99,Math.max(1,a[k]*factor));return b;
  }
}
