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
