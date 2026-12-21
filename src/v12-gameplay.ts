import type { Play } from './simulation';
import { validateCustomPlay, MAX_CUSTOM_PLAYS } from './custom-plays';

/** Touch intentionally preserves the original passing tuning. */
export const PASS_TYPES = {
  bullet: { label:'Bullet', description:'Fast and flat; tight catch window, vulnerable in the lane.', speed:34, delay:.14, min:.28, max:1.02, arc:.55, catch: .80 },
  touch: { label:'Touch', description:'Balanced speed, arc and accuracy.', speed:24, delay:.24, min:.4, max:1.35, arc:1, catch:1 },
  lob: { label:'Lob', description:'High arc clears underneath defenders, but gives deep coverage more time.', speed:17, delay:.36, min:.66, max:2.05, arc:1.6, catch:1.08 }
} as const;
export type PassType=keyof typeof PASS_TYPES;
export const isPassType=(type:unknown):type is PassType=>typeof type==='string'&&Object.hasOwn(PASS_TYPES,type);

export const HALFTIME_PLANS={
  balanced:{label:'Rally the team',description:'+4 all skill ratings for the first four plays of the half.',boost:4},
  offense:{label:'Sharpen the attack',description:'+8 passing, catching and rushing for four plays.',boost:8},
  defense:{label:'Challenge the defense',description:'+8 coverage and flag pulling for four plays.',boost:8},
  recovery:{label:'Reset and recover',description:'Restore 18 extra stamina now and +4 speed for four plays.',boost:4}
} as const;
export type HalftimePlan=keyof typeof HALFTIME_PLANS;
export const HALFTIME_BOOST_PLAYS=4;
export const isHalftimePlan=(id:unknown):id is HalftimePlan=>typeof id==='string'&&Object.hasOwn(HALFTIME_PLANS,id);
export const halftimeAttributes=(plan:HalftimePlan):readonly ('speed'|'passing'|'rushing'|'catching'|'coverage'|'flags')[]=>plan==='offense'?['passing','rushing','catching']:plan==='defense'?['coverage','flags']:plan==='recovery'?['speed']:['speed','passing','rushing','catching','coverage','flags'];

/** Sanitize imported/editor play data before any route enters the simulation. */
export function validCustomPlays(value:unknown):Play[]{
  if(!Array.isArray(value))return [];
  return value.slice(0,MAX_CUSTOM_PLAYS).map(validateCustomPlay).filter((p):p is Play=>!!p);
}
