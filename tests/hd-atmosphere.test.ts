import { describe, expect, it } from 'vitest';
import { createCrowdSections, floodlightFixtures, playerShadowProfile, spectatorPose, weatherParticles, type CrowdVenue, type WeatherOptions } from '../src/hd-atmosphere';

const base: CrowdVenue = {
  length:60,width:28,tiers:3,night:false,color:0x315fbb,trim:0xffcc55,seed:'lake',personality:'wave'
};

describe('HD crowd',()=>{
  it('provides thousands of deterministic seats with aisles and bounded cached sections',()=>{
    const tiles=createCrowdSections(base);
    const seats=tiles.flatMap(t=>t.seats);
    expect(seats.length).toBeGreaterThan(2000);
    expect(new Set(seats.map(s=>s.x+':'+s.y)).size).toBe(seats.length);
    expect(createCrowdSections(base)).toEqual(tiles);
    expect(createCrowdSections({...base,seed:'forge'})).not.toEqual(tiles);
    expect(tiles.length).toBeLessThan(25);
    for(const t of tiles){
      expect(t.width).toBeLessThan(400);expect(t.height).toBeLessThan(400);
      for(const s of t.seats){
        expect(s.x).toBeGreaterThan(t.x);expect(s.x).toBeLessThan(t.x+t.width);
        expect(s.y).toBeGreaterThan(t.y);expect(s.y).toBeLessThan(t.y+t.height);
      }
    }
  });
  it('scales seating up for the big field and additional custom tiers',()=>{
    const total=(v:CrowdVenue)=>createCrowdSections(v).flatMap(s=>s.seats).length;
    expect(total({...base,length:80,width:35,tiers:7})).toBeGreaterThan(4400);
    expect(total({...base,tiers:7})).toBeGreaterThan(total(base));
  });
  it('reacts to energy and distinct fan personalities without randomness during play',()=>{
    const seats=createCrowdSections(base).flatMap(s=>s.seats);
    const calm=seats.map(s=>spectatorPose(s,'wave',1000,0));
    const loud=seats.map(s=>spectatorPose(s,'wave',1000,1));
    expect(loud.filter(p=>p.jump).length).toBeGreaterThan(calm.filter(p=>p.jump).length);
    expect(loud.reduce((n,p)=>n+p.jump,0)).toBeGreaterThan(calm.reduce((n,p)=>n+p.jump,0));
    expect(seats.some(s=>spectatorPose(s,'flags',1000,1).flag)).toBe(true);
    expect(seats.some(s=>spectatorPose(s,'drums',1000,1).drum)).toBe(true);
    expect(seats.map(s=>spectatorPose(s,'wave',1000,1))).not.toEqual(seats.map(s=>spectatorPose(s,'wave',1700,1)));
    expect(seats.map(s=>spectatorPose(s,'wave',1000,1))).toEqual(loud);
  });
});

describe('HD lighting and precipitation',()=>{
  const frame={x:600,y:100,zoom:1.5},viewport={width:1650,height:855};
  const options:WeatherOptions={weather:'rain',night:false,time:1000,frame,viewport};
  it('uses eight original floodlight fixtures pointed toward the field',()=>{
    const towers=floodlightFixtures(base);
    expect(towers).toHaveLength(8);
    expect(towers.every(t=>t.lamp.y<t.base.y)).toBe(true);
    expect(new Set(towers.map(t=>t.base.x+':'+t.base.y)).size).toBe(8);
  });
  it('uses distinct day, floodlight, and overcast shadow profiles',()=>{
    const clear=playerShadowProfile({night:false,weather:'clear',time:0});
    const night=playerShadowProfile({night:true,weather:'clear',time:0});
    const soft=playerShadowProfile({night:false,weather:'cloudy',time:0});
    expect(night.dx).toBeLessThan(clear.dx);
    expect(soft.opacity).toBeLessThan(clear.opacity);
    expect(soft.depth).toBeGreaterThan(clear.depth);
    expect(playerShadowProfile({night:false,weather:'clear',running:true,time:125}).dx).not.toBe(clear.dx);
  });
  it('has distinct deterministic, moving, layered particles and no precipitation on clear/cloudy days',()=>{
    const rain=weatherParticles(options),snow=weatherParticles({...options,weather:'snow'});
    expect(rain.length).toBe(180);expect(snow.length).toBe(120);
    expect(weatherParticles({...options,weather:'windy'}).length).toBe(34);
    expect(weatherParticles({...options,weather:'clear'})).toEqual([]);
    expect(weatherParticles({...options,weather:'cloudy'})).toEqual([]);
    expect(weatherParticles(options)).toEqual(rain);
    expect(weatherParticles({...options,time:1125})).not.toEqual(rain);
    expect(new Set(rain.map(p=>p.dy)).size).toBeGreaterThan(1);
    expect(Math.max(...snow.map(p=>p.size))).toBeGreaterThan(2);
    for(const p of rain){
      expect(Number.isFinite(p.x)&&Number.isFinite(p.y)).toBe(true);
      expect(Math.abs(p.x-frame.x)).toBeLessThan(viewport.width/(2*frame.zoom)+30);
      expect(Math.abs(p.y-frame.y)).toBeLessThan(viewport.height/(2*frame.zoom)+30);
    }
  });
});
