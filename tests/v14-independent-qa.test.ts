import {describe,it,expect} from 'vitest';
import {Simulation} from '../src/simulation';
import {postgameSpeech,speechText} from '../src/coach-speech';

// Unlike the speech helper's synthetic box-score fixtures, this exercises a
// final-quarter snap, catch, score, conversion and the real stat recorder.
describe('1.4 independent gameplay and presentation QA',()=>{
  it('a real last-second scoring play supplies only earned game balls without altering a completed match',()=>{
    const game=new Simulation(()=>.999,'play',{timed:true,penalties:false,injuries:false});
    game.quarter=4;game.gameClock=.15;game.spot=game.field.length-8;game.target=game.field.length;game.lineUp();
    const qb=game.offense[0]!.athlete!,receiver=game.offense[1]!.athlete!;
    const clear=()=>{for(const p of game.defense)Object.assign(p,{x:1,y:1});};
    expect(game.snap()).toBe(true);game.catchGrace=5;
    for(let i=0;i<32;i++){clear();game.step(1/120);}
    expect(game.gameClock).toBe(0);expect(game.phase).toBe('live');
    expect(game.pass(1,'lob')).toBe(true);
    for(let i=0;i<360&&game.phase==='flight';i++){clear();game.step(1/120);}
    if(game.phase==='live'){
      expect(game.carrier).toBe(1);game.offense[1]!.x=game.field.length-.05;clear();game.step(.03,{x:1,y:0});
    }
    expect(game.result?.outcome).toBe('touchdown');expect(game.score).toBe(6);
    expect(game.box[qb.id]?.passTD).toBe(1);expect(game.box[receiver.id]?.recTD).toBe(1);
    game.nextPlay();expect(game.phase).toBe('conversion');expect(game.chooseConversion(1)).toBe(true);
    expect(game.snap()).toBe(true);game.offense[0]!.y=-1;game.step(.01);expect(game.phase).toBe('result');game.nextPlay();expect(game.phase).toBe('finished');
    const before=JSON.stringify(game.onlineSnapshot());
    const mine={ownId:game.homeTeam.id,ownName:game.homeTeam.name,opponentName:game.awayTeam.name,ownScore:game.score,opponentScore:game.opponentScore,box:game.box};
    const speech=postgameSpeech(mine,()=>.99);
    expect(speech.gameBalls).toHaveLength(2);expect(speech.gameBalls.map(a=>a.id).sort()).toEqual([qb.id,receiver.id].sort());
    expect(speechText(speech)).toContain('1 passing TD');expect(speechText(speech)).toContain('1 receiving TD');
    const theirs=postgameSpeech({ownId:game.awayTeam.id,ownName:game.awayTeam.name,opponentName:game.homeTeam.name,ownScore:game.opponentScore,opponentScore:game.score,box:game.box},()=>.99);
    expect(theirs.gameBalls).toEqual([]);expect(speechText(theirs)).not.toContain(qb.name);expect(speechText(theirs)).not.toContain(receiver.name);
    expect(postgameSpeech(mine,()=>.99)).toEqual(speech);expect(JSON.stringify(game.onlineSnapshot())).toBe(before);
  });
});
