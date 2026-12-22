import {describe,it,expect} from 'vitest';
import {readGamepad,PAD,directionalInput,type GamepadSample} from '../src/input';
import {GRAPHICS_QUALITY,parseGraphicsQuality,parseCameraPreference} from '../src/graphics-settings';
const sample=(x:number,y:number,...pressed:number[]):GamepadSample=>({axes:[x,y],buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)}))});
describe('standard controller',()=>{
  it('applies a radial dead zone and uses the existing field-relative controls',()=>{
    expect(readGamepad(sample(.1,.1),new Set(),false).movement).toEqual({x:0,y:0});
    for(const defense of [false,true]){
      const actual=readGamepad(sample(0,-1),new Set(),defense).movement;
      expect(actual).toEqual(directionalInput(new Set(['w']),new Set(),defense));
    }
    expect(readGamepad(sample(.5,0),new Set(),false).movement.y).toBeGreaterThan(0);
    expect(Math.hypot(...Object.values(readGamepad(sample(1,-1),new Set(),false).movement))).toBeCloseTo(1);
  });
  it('makes action edges one-shot; disconnect is neutral and D-pad works',()=>{
    const a=readGamepad(sample(0,0,PAD.south,PAD.right),new Set(),false);
    expect([...a.pressed]).toEqual([PAD.south,PAD.right]);expect(a.movement.y).toBe(1);
    const b=readGamepad(sample(0,0,PAD.south),a.held,false);expect(b.pressed.size).toBe(0);
    const off=readGamepad(undefined,b.held,false);expect(off.held.size).toBe(0);expect(off.movement).toEqual({x:0,y:0});
    expect(readGamepad(sample(0,0,PAD.south),off.held,false).pressed.has(PAD.south)).toBe(true);
  });
  it('sanitizes broken axis data and normalizes diagonal D-pad input',()=>{
    expect(readGamepad(sample(Infinity,NaN),new Set(),false).movement).toEqual({x:0,y:0});
    const m=readGamepad(sample(0,0,PAD.up,PAD.right),new Set(),false).movement;
    expect(Math.hypot(m.x,m.y)).toBeCloseTo(1);
  });
});
describe('graphics preferences',()=>{
  it('validates persisted values; maintains the same canvas composition',()=>{
    expect(parseGraphicsQuality('__proto__')).toBe('medium');expect(parseGraphicsQuality('ultra')).toBe('ultra');
    expect(parseCameraPreference('fixed')).toBe('fixed');expect(parseCameraPreference(null)).toBe('dynamic');
    const aspect=1650/855;
    for(const q of Object.values(GRAPHICS_QUALITY))expect(q.width/q.height).toBeCloseTo(aspect,2);
    expect(GRAPHICS_QUALITY.ultra.width).toBe(3840);
  });
});
