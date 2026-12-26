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

describe('v1.3 environmental quality and cast shadows',()=>{
  it('reduces cosmetic weather/update budgets but preserves every spectator and its identity',async()=>{
    const {atmosphereBudget}=await import('../src/hd-atmosphere');
    expect(atmosphereBudget('low').crowdInterval).toBeGreaterThan(atmosphereBudget('high').crowdInterval);
    expect(atmosphereBudget('balanced').weatherScale).toBeGreaterThan(atmosphereBudget('low').weatherScale);
    expect(atmosphereBudget('low').shadowLayers).toBeLessThan(atmosphereBudget('high').shadowLayers);
    expect(createCrowdSections({...base,quality:'low'})).toEqual(createCrowdSections({...base,quality:'high'}));
    const options:WeatherOptions={weather:'rain',night:true,time:2000,frame:{x:400,y:200,zoom:1},viewport:{width:1650,height:855}};
    expect(weatherParticles({...options,quality:'low'}).length).toBeLessThan(weatherParticles({...options,quality:'balanced'}).length);
    expect(weatherParticles({...options,quality:'high'}).length).toBe(180);
    expect(weatherParticles({...options,quality:'low'}).length).toBeGreaterThan(0);
  });
  it('uses actual lamp positions for bounded opposing nighttime shadows',async()=>{
    const {castShadowVectors}=await import('../src/hd-atmosphere');
    const options={night:true,time:0,weather:'clear' as const,length:80,width:35,x:550,y:100};
    const high=castShadowVectors({...options,quality:'high'});
    expect(high).toHaveLength(2);
    expect(high[0]!.strength).toBeGreaterThan(high[1]!.strength);
    expect(high.every(s=>Math.hypot(s.dx,s.dy)<=22.001&&s.strength>0)).toBe(true);
    expect(castShadowVectors({...options,x:800,y:90})).not.toEqual(high);
    expect(castShadowVectors({...options,quality:'low'})).toHaveLength(1);
    expect(castShadowVectors({...options,night:false,quality:'high'})).toHaveLength(1);
  });
  it('uses venue-safe aisles shared by crowd sections and grandstand stairs',async()=>{
    const {crowdAisles}=await import('../src/hd-atmosphere');
    for(const side of [-1,1] as const){
      const aisles=crowdAisles(80,side);
      expect(aisles.length).toBeGreaterThan(9);
      expect(aisles.at(-1)).toBeLessThanOrEqual(80+(side===-1?8:6));
      expect(aisles[1]!-aisles[0]!).toBeCloseTo(23*.39,10);
    }
  });
});

it('emits bounded replay-safe snow breath/foot marks, rain splashes and dive turf',async()=>{
  const {playerEffectParticles}=await import('../src/hd-atmosphere');
  const base={x:250,y:300,time:10,identity:'test',facing:'E' as const,pose:'run' as const};
  let snow=playerEffectParticles({...base,weather:'snow'});
  // Some breath cycles are between puffs, so sample a deterministic interval.
  for(let t=200;t<1800&&!snow.some(p=>p.kind==='breath');t+=200)snow=playerEffectParticles({...base,time:t,weather:'snow'});
  expect(snow.some(p=>p.kind==='breath')).toBe(true);
  expect(snow.some(p=>p.kind==='footprint')).toBe(true);
  const rain=playerEffectParticles({...base,weather:'rain'});
  expect(rain.length).toBe(5);
  expect(rain.every(p=>p.kind==='splash'&&p.alpha<=.64)).toBe(true);
  expect(playerEffectParticles({...base,weather:'rain',quality:'low'}).length).toBeLessThan(rain.length);
  expect(playerEffectParticles({...base,weather:'rain'})).toEqual(rain);
  expect(playerEffectParticles({...base,weather:'clear',pose:'idle'})).toEqual([]);
  const turf=playerEffectParticles({...base,weather:'clear',pose:'dive',poseProgress:.4});
  expect(turf.length).toBe(8);
  expect(turf.every(p=>p.kind==='turf'&&Math.hypot(p.x-base.x,p.y-base.y)<60)).toBe(true);
  expect(playerEffectParticles({...base,pose:'dive',poseProgress:1})).toEqual([]);
});

describe('1.4 venue-specific crowd and field atmosphere',()=>{
  it('keeps seat count while assigning both real club colors at a neutral site',()=>{
    const normal=createCrowdSections(base),neutral=createCrowdSections({...base,neutral:true,rivalColor:0xa23441,rivalTrim:0xdac7ad});
    expect(neutral.flatMap(t=>t.seats).length).toBe(normal.flatMap(t=>t.seats).length);
    expect(new Set(neutral.map(t=>t.color))).toEqual(new Set([base.color,0xa23441]));
    expect(neutral).toEqual(createCrowdSections({...base,neutral:true,rivalColor:0xa23441,rivalTrim:0xdac7ad,quality:'low'}));
  });
  it('derives personality-dependent, momentum-driven fan banners deterministically',async()=>{
    const {crowdBannerPose}=await import('../src/hd-atmosphere');
    const kinds=['flags','drums','wave','intense','chants'] as const;
    // The personality union uses chant singular in the league; the generic
    // fallback displays a scarf for that default.
    const banners=kinds.slice(0,4).map(k=>crowdBannerPose(k as 'flags'|'drums'|'wave'|'intense',100,1,'lake'));
    expect(new Set(banners.map(p=>p.kind)).size).toBe(4);
    expect(banners.every(p=>p.active)).toBe(true);
    expect(crowdBannerPose('flags',100,0,'lake').active).toBe(false);
    expect(crowdBannerPose('flags',410,1,'lake')).not.toEqual(crowdBannerPose('flags',100,1,'lake'));
  });
  it('keeps drifting sun/cloud and wet reflections bounded to turf at every quality',async()=>{
    const {fieldLightEffects}=await import('../src/hd-atmosphere');
    const o={length:80,width:35,night:false,time:1200};
    expect(fieldLightEffects({...o,weather:'clear'}).every(p=>p.kind==='sun')).toBe(true);
    expect(fieldLightEffects({...o,weather:'cloudy'}).every(p=>p.kind==='cloud')).toBe(true);
    const wet=fieldLightEffects({...o,weather:'rain'});
    expect(wet.some(p=>p.kind==='wet')).toBe(true);
    expect(wet.every(p=>p.alpha<=.18&&p.x-p.rx>=0&&p.x+p.rx<=80&&p.y-p.ry>=0&&p.y+p.ry<=35)).toBe(true);
    expect(fieldLightEffects({...o,weather:'rain',quality:'low'}).length).toBeLessThan(wet.length);
    expect(fieldLightEffects({...o,night:true,weather:'rain'}).every(p=>p.kind==='wet')).toBe(true);
    expect(fieldLightEffects({...o,night:true,weather:'clear'})).toEqual([]);
    expect(fieldLightEffects({...o,weather:'cloudy',time:3600})).not.toEqual(fieldLightEffects({...o,weather:'cloudy'}));
  });
});
