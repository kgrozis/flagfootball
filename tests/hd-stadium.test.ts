import { describe, expect, it } from 'vitest';
import { boardPositions, boardView, mascotKind, turfStripes, venueIdentity, venueSeed } from '../src/hd-stadium';
import { STADIUMS } from '../src/stadiums';
import { TEAMS } from '../src/teams';

describe('HD stadium presentation',()=>{
  it('builds deterministic unique venue identities for each club and neutral venue',()=>{
    const all=Object.values(STADIUMS).map(venueIdentity);
    expect(new Set(all.map(v=>v.seed)).size).toBe(all.length);
    expect(new Set(all.map(v=>v.family)).size).toBe(9);
    expect(venueSeed('Lakeview Field')).toBe(venueSeed('Lakeview Field'));
    expect(TEAMS.every(t=>mascotKind(t.name,STADIUMS[t.id]!.style))).toBe(true);
  });
  it('uses appropriately varied original mascot costumes',()=>{
    expect(mascotKind('Red Hawks','brick')).toBe('bird');
    expect(mascotKind('Chicago Grizzlies','skyline')).toBe('bear');
    expect(mascotKind('Seattle Wolves','evergreen')).toBe('canine');
    expect(mascotKind('Miami Sharks','coastal')).toBe('shark');
    expect(mascotKind('Oklahoma Bison','ranch')).toBe('bison');
    expect(mascotKind('Iowa Twisters','prairie')).toBe('element');
    expect(mascotKind('Custom Crew','dome')).toBe('robot');
    expect(mascotKind('Custom Wild','evergreen')).toBe('bear');
  });
  it('cuts complete mowing bands without drawing past real field boundaries',()=>{
    const colors:[number,number]=[0x25764c,0x347d52];
    const stripes=turfStripes(63,colors);
    expect(stripes[0]).toEqual({x:0,end:5,color:colors[0]});
    expect(stripes[1]).toEqual({x:5,end:10,color:colors[1]});
    expect(stripes.at(-1)?.end).toBe(63);
    expect(stripes.reduce((sum,s)=>sum+s.end-s.x,0)).toBe(63);
  });
  it('positions boards all along large venues, keeping them beyond the rear stands',()=>{
    const a=boardPositions(60,3), b=boardPositions(80,6);
    expect(a.length).toBe(3);expect(b.length).toBe(4);
    expect(b[0]!.y).toBeLessThan(a[0]!.y);
    expect(a.every((p,i)=>i===0||p.x>a[i-1]!.x)).toBe(true);
  });
  it('shows both actual team scores, quarter and overtime clock',()=>{
    const state={time:0,homeScore:8,awayScore:12,homeAbbr:'LKC',awayAbbr:'RHK',clock:'2:19',quarter:4,excited:2};
    expect(boardView(state)).toEqual({score:'LKC 08  ·  12 RHK',clock:'Q4   2:19',excited:1});
    expect(boardView({...state,quarter:5,excited:-2}).clock).toBe('OT   2:19');
    expect(boardView({...state,quarter:5,excited:-2}).excited).toBe(0);
  });
});

describe('v1.3 venue detail and celebration',()=>{
  it('adds actual stair geometry outside both sidelines',async()=>{
    const {grandstandTiers}=await import('../src/hd-stadium');
    const tiers=grandstandTiers(80,35,7);
    expect(tiers.filter(t=>t.side===-1)).toHaveLength(7);
    expect(tiers.filter(t=>t.side===1)).toHaveLength(3);
    expect(tiers.every(t=>t.back<t.front&&(t.front<0||t.back>35))).toBe(true);
  });
  it('derives many original crest silhouettes and colorful expansion stadium palettes',async()=>{
    const {clubCrestStyle}=await import('../src/hd-stadium');
    const {defaultDesign}=await import('../src/customization');
    expect(new Set(TEAMS.map(t=>clubCrestStyle(STADIUMS[t.id]!,defaultDesign(t.id)))).size).toBe(8);
    expect(new Set(TEAMS.slice(24).map(t=>STADIUMS[t.id]!.ground)).size).toBeGreaterThan(12);
    expect(new Set(TEAMS.slice(24).map(t=>STADIUMS[t.id]!.grass.join('|'))).size).toBeGreaterThan(8);
  });
  it('keeps game scores accessible while the stadium board reacts to current events',async()=>{
    const {boardMessage,stadiumBudget}=await import('../src/hd-stadium');
    const state={time:3100,homeScore:18,awayScore:3,clock:'0:55',quarter:3,excited:.9,homeAbbr:'LKC',awayAbbr:'RHK'};
    expect(boardMessage(state)).toBe('');
    expect(boardMessage({...state,event:'touchdown',celebratingAbbr:'LKC'})).toBe('TOUCHDOWN · LKC');
    expect(boardMessage({...state,event:'interception',celebratingAbbr:'RHK'})).toBe('INTERCEPTION · RHK');
    expect(boardMessage({...state,event:'halftime'})).toBe('HALFTIME');
    expect(boardView({...state,event:'final'}).score).toBe('LKC 18  ·  03 RHK');
    expect(stadiumBudget('low').bladeDensity).toBeLessThan(stadiumBudget('balanced').bladeDensity);
    expect(stadiumBudget('low').celebrationParticles).toBeGreaterThan(0);
    expect(stadiumBudget('high').celebrationParticles).toBeGreaterThan(stadiumBudget('low').celebrationParticles);
  });
});

it('does not make the home mascot celebrate a rival scoring play',async()=>{
  const {mascotCelebrates}=await import('../src/hd-stadium');
  const {defaultDesign}=await import('../src/customization');
  const design=defaultDesign('lake'),state={time:4000,homeScore:6,awayScore:12,clock:'1:50',quarter:2,excited:.6,event:'touchdown' as const,celebratingAbbr:design.abbr};
  expect(mascotCelebrates(state,design,STADIUMS.lake!)).toBe(true);
  expect(mascotCelebrates({...state,celebratingAbbr:'RHK'},design,STADIUMS.lake!)).toBe(false);
  expect(mascotCelebrates({...state,celebratingAbbr:'RHK'},design,STADIUMS.neutral!)).toBe(true);
  expect(mascotCelebrates({...state,celebratingAbbr:'RHK'},design,STADIUMS.lake!,true)).toBe(true);
  expect(mascotCelebrates({...state,celebratingAbbr:'RHK'},design,STADIUMS.neutral!,false)).toBe(false);
  expect(mascotCelebrates({...state,event:'halftime'},design,STADIUMS.lake!)).toBe(false);
});

it('restricts bounded decorative fireworks to actual championship finals',async()=>{
  const {stadiumFireworks,boardMessage}=await import('../src/hd-stadium');
  const {defaultDesign}=await import('../src/customization');
  const o={length:80,width:35,stadium:STADIUMS.neutral!,design:defaultDesign('lake'),night:true};
  const state={time:1300,homeScore:24,awayScore:12,clock:'0:00',quarter:4,excited:1,focusYard:20,event:'final' as const,championship:true};
  const sparks=stadiumFireworks(o,state);
  expect(sparks).toHaveLength(60);
  expect(stadiumFireworks(o,{...state,championship:false})).toEqual([]);
  expect(stadiumFireworks(o,{...state,event:'touchdown'})).toEqual([]);
  expect(stadiumFireworks({...o,quality:'low'},state)).toHaveLength(20);
  expect(stadiumFireworks(o,state)).toEqual(sparks);
  expect(sparks.every(s=>s.alpha>=0&&s.alpha<=.64&&Number.isFinite(s.x)&&Number.isFinite(s.y))).toBe(true);
  expect(boardMessage(state)).toBe('CHAMPIONSHIP FINAL');
});

describe('1.4 architectural signatures and video displays',()=>{
  it('uses varied structural canopies and seating mosaics for all forty original clubs',async()=>{
    const {venueVisualSignature}=await import('../src/hd-stadium');
    const {defaultDesign}=await import('../src/customization');
    const signatures=TEAMS.map(t=>venueVisualSignature(STADIUMS[t.id]!,defaultDesign(t.id)));
    expect(new Set(signatures.map(s=>s.seed)).size).toBe(TEAMS.length);
    expect(new Set(signatures.map(s=>s.roof)).size).toBe(4);
    expect(new Set(signatures.map(s=>s.mosaic)).size).toBe(5);
  });
  it('uses actual event-specific LED tiles and hype while keeping board score unchanged',async()=>{
    const {videoPanelPixels,boardMessage}=await import('../src/hd-stadium');
    const base={time:4000,homeScore:12,awayScore:6,clock:'1:00',quarter:4,excited:.15};
    const cold=videoPanelPixels(base,100),loud=videoPanelPixels({...base,excited:1},100);
    expect(cold).toHaveLength(30);expect(loud.filter(v=>v===2).length).toBeGreaterThan(cold.filter(v=>v===2).length);
    const events=['touchdown','interception','safety','halftime','overtime','final','breakaway'] as const;
    expect(new Set(events.map(event=>videoPanelPixels({...base,event},100).join(''))).size).toBe(events.length);
    expect(boardMessage({...base,event:'overtime'})).toBe('OVERTIME');
    expect(boardMessage({...base,event:'breakaway',celebratingAbbr:'LKC'})).toBe('BREAKAWAY · LKC');
    expect(boardView({...base,event:'touchdown'}).score).toBe(boardView(base).score);
  });
});
