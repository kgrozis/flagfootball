import type { MatchSettings, Simulation, Point, Phase } from './simulation';
import type { Side } from './timeouts';
export type OnlineCommand={kind:'input';x:number;y:number}|{kind:'play'|'coverage'|'pass'|'switch'|'convert'|'phrase';index:number;phase:Phase}|{kind:'snap'|'punt'|'pull'|'contest'|'boost'|'continue'|'timeout'|'audible';phase:Phase}|{kind:'sub';unit:'offense'|'defense';index:number;phase:Phase};
export type ClientMessage={type:'create';home:string;away:string;night:boolean}|{type:'join';code:string}|{type:'command';command:OnlineCommand};
export type ServerMessage={type:'room';code:string;side:Side}|{type:'start';settings:MatchSettings}|{type:'state';state:ReturnType<Simulation['onlineSnapshot']>}|{type:'error'|'closed';message:string};
const clamp=(x:number)=>Math.max(-1,Math.min(1,x));
export function movementFrom(command:OnlineCommand):Point|undefined{
  if(command.kind!=='input'||!Number.isFinite(command.x)||!Number.isFinite(command.y))return;
  return {x:clamp(command.x),y:clamp(command.y)};
}
export function applyOnlineCommand(sim:Simulation,side:Side,c:OnlineCommand){
  if(c.kind==='input'||c.phase!==sim.phase||!sim.multiplayer)return false;
  if('index' in c&&!Number.isInteger(c.index))return false;
  if(['play','coverage','pass','switch','convert','phrase','sub'].includes(c.kind)&&!('index' in c))return false;
  const offense=side===sim.possession;
  if(c.kind==='phrase')return sim.chooseTimeout(c.index,side);
  if(sim.timeouts.pending)return false;
  switch(c.kind){
    case 'audible':return sim.audible(side);
    case 'play':return offense&&sim.selectPlay(c.index);
    case 'coverage':return !offense&&sim.selectDefense(c.index);
    case 'snap':return offense&&sim.snap();
    case 'punt':return offense&&sim.punt();
    case 'pass':return offense&&sim.pass(c.index);
    case 'switch':return !offense&&sim.switchDefender(c.index===-1?undefined:c.index);
    case 'pull':return sim.returning?offense&&sim.returnPull():!offense&&sim.pullFlag();
    case 'contest':return !offense&&sim.contest();
    case 'boost':sim.onlineBoost(side);return true;
    case 'convert':return offense&&(c.index===1||c.index===2)&&sim.chooseConversion(c.index);
    case 'timeout':return sim.callTimeout(side);
    case 'sub':return (c.unit==='offense'||c.unit==='defense')&&sim.substitute(c.unit,c.index,side);
    case 'continue':
      if(sim.phase==='result'){sim.nextPlay();return true;}
      if(sim.phase==='opponent'){sim.nextDrive();return true;}
      return false;
  }
}
