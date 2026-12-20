import { lineToGain } from './field-rules';
/** NFL FLAG official playing rules, section XVII (2025 revision linked from NFL FLAG's 2026 rules page).
 * Arcade calls are deliberately rare and always accepted. Whole-yard spots; no safeties.
 */
export type PenaltyId='false-start'|'illegal-motion'|'offside'|'illegal-rush'|'illegal-flag-pull'|'offensive-interference'|'defensive-interference'|'flag-guarding';
export const PENALTIES={
  'false-start':{label:'False start',side:'offense',yards:5,spot:false},
  'illegal-motion':{label:'Illegal motion',side:'offense',yards:5,spot:false},
  'offside':{label:'Defensive offside',side:'defense',yards:5,spot:false},
  'illegal-rush':{label:'Illegal rush',side:'defense',yards:5,spot:false},
  'illegal-flag-pull':{label:'Illegal flag pull',side:'defense',yards:5,spot:false},
  'offensive-interference':{label:'Offensive pass interference',side:'offense',yards:5,spot:false},
  'defensive-interference':{label:'Defensive pass interference',side:'defense',yards:0,spot:true},
  'flag-guarding':{label:'Flag guarding',side:'offense',yards:5,spot:true},
} as const;
export function presnapPenalty(roll:number):PenaltyId|null{
  return roll<.004?'false-start':roll<.008?'illegal-motion':roll<.012?'offside':roll<.015?'illegal-rush':null;
}
export function passPenalty(roll:number):PenaltyId|null{
  return roll<.003?'offensive-interference':roll<.006?'defensive-interference':roll<.008?'illegal-flag-pull':null;
}
export function runPenalty(roll:number,guarding=false):PenaltyId|null{return roll<(guarding?.045:.008)?'flag-guarding':null;}
export function enforcePenalty(id:PenaltyId,spot:number,down:number,target:number,length:number,midfield:number,foulSpot=spot){
  const p=PENALTIES[id],base=Math.max(1,Math.min(length-1,Math.round(p.spot?foulSpot:spot)));
  const defense=p.side==='defense',distance=defense?length-base:base;
  const gain=Math.min(p.yards,Math.max(0,Math.floor(distance/2)));
  const nextSpot=Math.max(1,Math.min(length-1,base+(defense?gain:-gain)));
  const nextTarget=defense?lineToGain(nextSpot,length):target;
  const nextDown=defense?1:down+1;
  return {spot:nextSpot,down:nextDown,target:nextTarget,yards:nextSpot-spot,driveEnded:!defense&&nextDown>4};
}
