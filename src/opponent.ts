/** Fast, rules-aware computer possessions between the player's drives. */
export interface FieldRules { length: number; midfield: number; start: number }
export type OpponentPlay = {
  down: number; spot: number; kind: 'pass' | 'run' | 'punt';
  yards: number; result: 'complete' | 'incomplete' | 'interception' | 'run' | 'punt' | 'touchdown' | 'flag' | 'defended' | 'out' | 'timeout';
};
export interface OpponentDrive {
  start: number; end: number; points: number;
  result: 'touchdown' | 'interception' | 'punt' | 'turnover';
  plays: OpponentPlay[];
  conversion?: {attempt:1|2; success:boolean};
}
export function isNoRunZone(spot:number,field:FieldRules) {
  return (spot>=field.midfield-5 && spot<field.midfield) || spot>=field.length-5;
}
export function fieldPosition(spot:number,field:FieldRules) {
  return spot===field.midfield?'midfield':spot<field.midfield?'own '+spot:'opponent '+(field.length-spot);
}
export function opponentPossession(start:number,field:FieldRules,random:()=>number):OpponentDrive {
  let spot=Math.min(field.length-1,Math.max(1,Math.round(start)));
  const initial=spot, plays:OpponentPlay[]=[];
  let target=spot>=field.midfield?field.length:field.midfield, down=1;
  const finish=(result:OpponentDrive['result'],points=0):OpponentDrive=>({start:initial,end:spot,points,result,plays});
  for(let i=0;i<9;i++){
    const inSecondSeries=target===field.length;
    // The opponent has the same down, no-run and optional/mandatory punt rules.
    if(down===4&&(inSecondSeries||(target-spot>12&&random()<.55))){
      const gain=Math.min(35,field.length+2-spot);
      plays.push({down,spot,kind:'punt',yards:gain,result:'punt'});spot+=gain;
      return finish('punt');
    }
    const kind=isNoRunZone(spot,field)||random()<.65?'pass':'run';
    const roll=random();
    let yards=0, result:OpponentPlay['result'];
    if(kind==='pass'){
      if(roll<.075){plays.push({down,spot,kind,yards:0,result:'interception'});return finish('interception');}
      if(roll<.32)result='incomplete';
      else {result='complete';yards=3+Math.floor(random()*19);}
    }else{
      result='run';yards=roll<.15?-2:2+Math.floor(random()*11);
    }
    const next=Math.max(1,Math.min(field.length,spot+yards));
    if(next>=field.length){plays.push({down,spot,kind,yards:next-spot,result:'touchdown'});spot=field.length;return finish('touchdown',6);}
    plays.push({down,spot,kind,yards:next-spot,result});spot=next;
    if(spot>=target){target=field.length;down=1;}
    else down++;
    if(down>4)return finish('turnover');
  }
  return finish('turnover');
}
