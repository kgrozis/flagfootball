import type { Career } from './career';
import type { Season } from './season';

/** The head coach takes unlocked techniques with them when they move franchises. */
export const COACH_SKILLS=[
  {id:'planner',branch:'Leadership',title:'Game Planner',cost:3,rating:'hc',bonus:6,description:'Raise the effective head coach rating by 6.'},
  {id:'leader',branch:'Leadership',title:'Locker Room Leader',cost:6,rating:'hc',bonus:8,requires:'planner',description:'Raise the effective head coach rating by 8 more.'},
  {id:'teacher',branch:'Offense',title:'Offensive Teacher',cost:3,rating:'oc',bonus:6,description:'Raise the effective offensive staff rating by 6.'},
  {id:'architect',branch:'Offense',title:'Playbook Architect',cost:6,rating:'oc',bonus:8,requires:'teacher',description:'Raise the effective offensive staff rating by 8 more.'},
  {id:'coverage',branch:'Defense',title:'Coverage Teacher',cost:3,rating:'dc',bonus:6,description:'Raise the effective defensive staff rating by 6.'},
  {id:'defense',branch:'Defense',title:'Defensive Architect',cost:6,rating:'dc',bonus:8,requires:'coverage',description:'Raise the effective defensive staff rating by 8 more.'}
] as const;
export type CoachSkillId=typeof COACH_SKILLS[number]['id'];
export interface CoachTraining { XP:number; unlocked:CoachSkillId[] }

/** Normalize old or altered saves: reject unknown nodes, duplicates and missing prerequisites. */
export function normalizeTraining(source:unknown):CoachTraining{
  if(!source||typeof source!=='object')return {XP:0,unlocked:[]};
  const raw=source as Partial<CoachTraining>,unlocked:CoachSkillId[]=[];
  for(const skill of COACH_SKILLS){
    if(Array.isArray(raw.unlocked)&&raw.unlocked.includes(skill.id)&&(!('requires' in skill)||unlocked.includes(skill.requires)))unlocked.push(skill.id);
  }
  return {XP:typeof raw.XP==='number'&&Number.isSafeInteger(raw.XP)?Math.min(9999,Math.max(0,raw.XP)):0,unlocked};
}
export function skillBonuses(c?:Career){
  const result={hc:0,oc:0,dc:0},t=normalizeTraining(c?.training);
  for(const skill of COACH_SKILLS)if(t.unlocked.includes(skill.id))result[skill.rating]+=skill.bonus;
  return result;
}
export function coachTrainingFactors(c?:Career){
  const b=skillBonuses(c);
  return {attack:1+b.hc*.002+b.oc*.003,defend:1+b.hc*.002+b.dc*.003};
}
export function earnCoachXP(c:Career,win:boolean){
  const training=normalizeTraining(c.training);
  return {...c,training:{...training,XP:Math.min(9999,training.XP+2+Number(win))}};
}
export function unlockCoachSkill(s:Season,id:string):Season{
  if(!s.career||s.career.fired||s.draft)return s;
  const skill=COACH_SKILLS.find(x=>x.id===id),training=normalizeTraining(s.career.training);
  if(!skill||training.XP<skill.cost||training.unlocked.includes(skill.id)||('requires' in skill&&!training.unlocked.includes(skill.requires)))return s;
  return {...s,career:{...s.career,training:normalizeTraining({XP:training.XP-skill.cost,unlocked:[...training.unlocked,skill.id]})}};
}
