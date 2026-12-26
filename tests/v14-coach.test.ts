import { describe, expect, it } from 'vitest';
import { pregameSpeech,postgameSpeech,speechText } from '../src/coach-speech';
import { rosterFor } from '../src/rosters';
import { credit,type BoxScore } from '../src/player-stats';

const own=rosterFor('lake'),opponent=rosterFor('hawks');
const input={ownName:'Lake City',opponentName:'Red Hawks',own,opponent,offense:'air' as const,defense:'ballhawk' as const,weather:'Rain',difficultCatches:true};
function boxScore(){
  const box:BoxScore={};
  for(const p of own.offense.slice(1))credit(box,p,'lake',{catches:2,recYards:20,recTD:1});
  credit(box,own.offense[0],'lake',{attempts:8,completions:8,passYards:80,passTD:4});
  credit(box,own.defense[1],'lake',{flags:2,picks:2});
  credit(box,opponent.offense[0],'hawks',{passTD:20,attempts:20,completions:20,passYards:1200});
  return box;
}
describe('v1.4 grounded coaching speeches',()=>{
  it('calls out active own athletes and named opponents using actual ratings',()=>{
    const speech=pregameSpeech(input),text=speechText(speech);
    expect(text).toContain(own.offense[0]!.name);expect(text).toContain('Air Attack');expect(text).toContain('Ball Hawk');
    expect(opponent.offense.some(a=>text.includes(a.name))).toBe(true);
    expect(opponent.defense.some(a=>text.includes(a.name))).toBe(true);
    expect(text).toContain('Rain');expect(text).toContain('line of scrimmage');
    expect(pregameSpeech({...input,offense:'ground'}).opening).toContain('Ground Control');
  });
  it('changes named personnel when lineups change, and respects pass-only zones',()=>{
    const replacement={...own.offense[0]!,id:'fresh-qb',name:'Fresh Quarterback'};
    const s=speechText(pregameSpeech({...input,offense:'ground',own:{...own,offense:[replacement,...own.offense.slice(1)]}}));
    expect(s).toContain('Fresh Quarterback');expect(s).not.toContain(own.offense[0]!.name);expect(s).toContain('pass-only zones');
  });
  it('awards random one through four unique deserving own players and never opponents',()=>{
    const args={ownId:'lake',ownName:'Lake City',opponentName:'Red Hawks',ownScore:28,opponentScore:12,box:boxScore()};
    for(const [r,n] of [[0,1],[.3,2],[.5,3],[.99,4]]){
      const result=postgameSpeech(args,()=>r!);
      expect(result.gameBalls).toHaveLength(n!);
      expect(new Set(result.gameBalls.map(b=>b.id)).size).toBe(n);
      for(const award of result.gameBalls){expect(args.box[award.id]?.team).toBe('lake');expect(award.reason).toMatch(/yards|interception|TD/);}
    }
  });
  it('does not invent awards if there are zero or fewer than four qualified players',()=>{
    const box:BoxScore={};credit(box,own.defense[0],'lake',{flags:1});
    const args={ownId:'lake',ownName:'Lake City',opponentName:'Red Hawks',ownScore:2,opponentScore:0,box};
    expect(postgameSpeech(args,()=>.99).gameBalls).toHaveLength(1);
    expect(postgameSpeech({...args,box:{}},()=>.99).gameBalls).toEqual([]);
  });
  it('losses and ties do not award game balls, but name real contributions and weaknesses',()=>{
    const box=boxScore();credit(box,own.offense[0],'lake',{attempts:8,thrownPicks:2});
    const args={ownId:'lake',ownName:'Lake City',opponentName:'Red Hawks',ownScore:14,opponentScore:20,box,ownPenalties:2};
    const result=postgameSpeech(args),text=speechText(result);
    expect(result.gameBalls).toEqual([]);expect(text).toContain('2 interceptions');expect(text).toContain('2 penalties');
    expect(text).toContain('Next practice');expect(text).not.toContain(opponent.offense[0]!.name);
    expect(result.lines.some(line=>own.offense.some(p=>line.includes(p.name))||own.defense.some(p=>line.includes(p.name)))).toBe(true);
    expect(postgameSpeech({...args,opponentScore:14}).title).toContain('build on');
  });
});
