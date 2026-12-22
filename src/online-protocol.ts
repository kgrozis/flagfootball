import type { MatchSettings, Simulation, Point, Phase } from './simulation';
import type { Side } from './timeouts';
import {isHotRoute,isDefenseDisguise,type HotRouteId,type DefenseDisguiseId} from './tactics';
export type OnlinePassType='bullet'|'touch'|'lob';
export type OnlineCommand={kind:'input';x:number;y:number}|{kind:'play'|'coverage'|'pass'|'switch'|'convert'|'phrase';index:number;phase:Phase}|{kind:'snap'|'punt'|'pull'|'contest'|'boost'|'continue'|'timeout'|'audible'|'pump'|'dive';phase:Phase}|{kind:'pass-type';passType:OnlinePassType;phase:Phase}|{kind:'hot-route';index:number;route:HotRouteId;phase:Phase}|{kind:'play-action';enabled:boolean;phase:Phase}|{kind:'disguise';disguise:DefenseDisguiseId;phase:Phase}|{kind:'sub';unit:'offense'|'defense';index:number;phase:Phase};
export type ClientMessage={type:'create';home:string;away:string;night:boolean}|{type:'join';code:string}|{type:'resume';code:string;token:string}|{type:'leave'}|{type:'command';command:OnlineCommand};
export type ServerMessage={type:'room';code:string;side:Side;resumeToken:string}|{type:'start';settings:MatchSettings;resumed?:boolean}|{type:'state';state:ReturnType<Simulation['onlineSnapshot']>}|{type:'connection';state:'waiting'|'reconnecting'|'connected';message:string;deadline?:number}|{type:'retry'|'error'|'closed';message:string};
const clamp=(x:number)=>Math.max(-1,Math.min(1,x));
export function movementFrom(command:OnlineCommand):Point|undefined{
  if(command.kind!=='input'||!Number.isFinite(command.x)||!Number.isFinite(command.y))return;
  return {x:clamp(command.x),y:clamp(command.y)};
}
export function applyOnlineCommand(sim:Simulation,side:Side,c:OnlineCommand){
  if(c.kind==='input'||c.phase!==sim.phase||!sim.multiplayer)return false;
  if('index' in c&&!Number.isInteger(c.index))return false;
  if(['play','coverage','pass','switch','convert','phrase','sub','hot-route'].includes(c.kind)&&!('index' in c))return false;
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
    case 'hot-route':return offense&&isHotRoute(c.route)&&sim.setHotRoute(c.index,c.route);
    case 'play-action':return offense&&typeof c.enabled==='boolean'&&sim.setPlayAction(c.enabled);
    case 'disguise':return !offense&&isDefenseDisguise(c.disguise)&&sim.setDefenseDisguise(c.disguise);
    case 'pass-type':return offense&&(['bullet','touch','lob'] as const).includes(c.passType)&&sim.setPassType(c.passType);
    case 'pump':return offense&&sim.pumpFake();
    case 'dive':return !offense&&sim.divePull();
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
