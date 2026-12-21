import {describe,it,expect} from 'vitest';
import {parseCustomPlays,validateCustomPlay,presetRoute,MAX_CUSTOM_PLAYS} from '../src/custom-plays';
import {directionalInput} from '../src/input';
const play={name:'Ryne Special',kind:'pass',routes:Array.from({length:4},(_,i)=>presetRoute('Post',i))};
describe('custom play and device-neutral input',()=>{
  it('validates and copies drawn routes and caps stored custom plays',()=>{const p=validateCustomPlay(play)!;expect(p.routes).toEqual(play.routes);expect(p.routes).not.toBe(play.routes);expect(parseCustomPlays(JSON.stringify(Array(10).fill(play)))).toHaveLength(MAX_CUSTOM_PLAYS);});
  it('rejects malformed, non-finite and empty routes, and illegal center handoffs',()=>{expect(validateCustomPlay({...play,routes:[[],...play.routes.slice(1)]})).toBeUndefined();expect(validateCustomPlay({...play,routes:play.routes.map(()=>[{x:NaN,y:2}])})).toBeUndefined();expect(validateCustomPlay({...play,kind:'run',runner:3})).toBeUndefined();expect(parseCustomPlays('{bad')).toEqual([]);});
  it('normalizes keyboard and touch input identically in each direction',()=>{expect(directionalInput(new Set(['w']),new Set(),false)).toEqual(directionalInput(new Set(),new Set(['up']),false));expect(directionalInput(new Set(['w']),new Set(),true)).toEqual({x:-1,y:0});expect(directionalInput(new Set(['a','d']),new Set(),false).y).toBe(0);});
});
