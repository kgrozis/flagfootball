import { lineToGain } from './field-rules';
import { PENALTIES, enforcePenalty, presnapPenalty, passPenalty, runPenalty } from './penalties';
/** Fast, rules-aware computer possessions between the player's drives. */
export interface FieldRules { length: number; midfield: number; start: number }
export type OpponentPlay = {
  down: number; spot: number; kind: 'pass' | 'run' | 'punt';
  yards: number; result: 'complete' | 'incomplete' | 'interception' | 'run' | 'punt' | 'touchdown' | 'flag' | 'defended' | 'out' | 'timeout' | 'penalty' | 'safety';
  penalty?:string;
};
export interface OpponentDrive {
  start: number; end: number; points: number;
  result: 'touchdown' | 'interception' | 'punt' | 'turnover' | 'safety' | 'try' | 'period';
  continuation?:{down:number;target:number;secondSeries:boolean};
  plays: OpponentPlay[];
  conversion?: {attempt:1|2; success:boolean};
}
export function isNoRunZone(spot:number,field:FieldRules) {
  return (spot>=field.midfield-5 && spot<field.midfield) || spot>=field.length-5;
}
export function fieldPosition(spot:number,field:FieldRules) {
  return spot===field.midfield?'midfield':spot<field.midfield?'own '+spot:'opponent '+(field.length-spot);
}
export interface PossessionProfile { pass:number; run:number; runPreference:number; penalties?:boolean; noPunt?:boolean; playModifier?:(index:number)=>number; timeBudget?:number; continuation?:OpponentDrive['continuation'] }
export const opponentPlaySeconds=(p:OpponentPlay)=>p.result==='punt'?0:p.result==='incomplete'||p.result==='defended'?4:12;
export function opponentPossession(start:number,field:FieldRules,random:()=>number,profile:PossessionProfile={pass:1,run:1,runPreference:.35}):OpponentDrive {
  let spot=Math.min(field.length-1,Math.max(1,Math.round(start)));
  const initial=spot, plays:OpponentPlay[]=[];
  let target=profile.continuation?.target??lineToGain(spot,field.length), down=profile.continuation?.down??1, secondSeries=profile.continuation?.secondSeries??spot>=field.midfield;
  const finish=(result:OpponentDrive['result'],points=0):OpponentDrive=>({start:initial,end:spot,points,result,plays});
  for(let i=0;i<24;i++){
    // Once a play uses the remaining time, no fresh down can begin until next period.
    if(profile.timeBudget!==undefined&&plays.reduce((n,p)=>n+opponentPlaySeconds(p),0)>=profile.timeBudget)return {...finish('period'),continuation:{down,target,secondSeries}};
    const inSecondSeries=secondSeries;
    // The opponent has the same down, no-run and optional/mandatory punt rules.
    if(down===4&&(inSecondSeries||(target-spot>12&&random()<.55))){
      if(profile.noPunt)return finish('turnover');
      plays.push({down,spot,kind:'punt',yards:0,result:'punt'});
      return finish('punt');
    }
    const kind=isNoRunZone(spot,field)||random()<1-profile.runPreference?'pass':'run';
    if(profile.penalties){
      const foul=presnapPenalty(random())??(kind==='pass'?passPenalty(random()):runPenalty(random()));
      if(foul){
        const p=PENALTIES[foul],enforced=enforcePenalty(foul,spot,down,target,field.length,field.midfield,spot+3);
        plays.push({down,spot,kind,yards:enforced.yards,result:'penalty',penalty:p.label+' · '+p.side});
        spot=enforced.spot;secondSeries=secondSeries||spot>=field.midfield;down=enforced.down;target=enforced.target;if(enforced.driveEnded)return finish('turnover');continue;
      }
    }
    const roll=random(),factor=profile.playModifier?.(plays.length)??1,pass=profile.pass*factor,run=profile.run*factor;
    let yards=0, result:OpponentPlay['result'];
    if(kind==='pass'){
      if(roll<Math.max(.035,Math.min(.17,.075/pass))){plays.push({down,spot,kind,yards:0,result:'interception'});return finish('interception');}
      if(roll<Math.max(.12,Math.min(.57,.32/pass)))result='incomplete';
      else {result='complete';yards=Math.max(1,Math.round((3+Math.floor(random()*19))*pass));}
    }else{
      result='run';yards=roll<Math.max(.06,Math.min(.35,.15/run))?-2:Math.max(1,Math.round((2+Math.floor(random()*11))*run));
    }
    if(spot+yards<=0){plays.push({down,spot,kind,yards:-spot,result:'safety'});spot=0;return finish('safety');}
    const next=Math.max(1,Math.min(field.length,spot+yards));
    if(next>=field.length){plays.push({down,spot,kind,yards:next-spot,result:'touchdown'});spot=field.length;return finish('touchdown',6);}
    plays.push({down,spot,kind,yards:next-spot,result});spot=next;secondSeries=secondSeries||spot>=field.midfield;
    if(spot>=target){target=lineToGain(spot,field.length);down=1;}
    else down++;
    if(down>4)return finish('turnover');
  }
  return finish('turnover');
}
