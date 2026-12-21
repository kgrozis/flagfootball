import { describe, expect, it } from 'vitest';
import { MatchHighlights, archiveReplay, highlightImportance, HIGHLIGHT_FRAME_LIMIT, type HighlightContext } from '../src/highlight-reel';
import { ReplayBuffer } from '../src/replay';
import type { ReplayVisualFrame } from '../src/hd-replay';
import type { PlayResult, Player } from '../src/simulation';
import { sidelineFigures, drawMatchSidelines, type SidelineScene } from '../src/match-presentation';
import { threeStars, threeStarAnnouncement } from '../src/three-stars';
import { credit, type BoxScore } from '../src/player-stats';
import { rosterFor } from '../src/rosters';

const player:Player={id:0,team:'home',x:10,y:8,route:[{x:15,y:8}],waypoint:0,running:true};
const frame=(time:number):ReplayVisualFrame=>({time,onDefense:false,cam:{x:300,y:320,zoom:1},actors:[{player:{...player,route:[...player.route]},tired:false,active:true,holdsBall:true}],ball:undefined});
function captureBuffer(count=2){
  const recorder=new ReplayBuffer<ReplayVisualFrame>();
  for(let i=0;i<count;i++)recorder.add(frame(i*75));
  return recorder;
}
const result=(outcome:PlayResult['outcome'],yards=0,driveEnded=false):PlayResult=>({outcome,yards,driveEnded,title:outcome,detail:String(yards)+' yards'});
const ctx:HighlightContext={quarter:'1',offense:'home',team:'LKC'};
const scene:SidelineScene={length:60,width:28,homeColor:0x157be5,awayColor:0xd7413c,spot:25,ballX:38,phase:'live',time:80,excited:.60};

describe('Top three postgame highlight reels',()=>{
  it('keeps the three consequential clips in chronological order including both sides',()=>{
    const reel=new MatchHighlights<ReplayVisualFrame>(),buffer=captureBuffer();
    expect(reel.capture(buffer,result('flag',6),ctx)).toBe(true);
    expect(reel.capture(buffer,result('interception',0,true),{...ctx,team:'RHK',offense:'away'})).toBe(true);
    expect(reel.capture(buffer,result('touchdown',28,true),ctx)).toBe(true);
    expect(reel.capture(buffer,result('flag',32),{...ctx,quarter:'4'})).toBe(true);
    expect(reel.capture(buffer,result('flag',1),ctx)).toBe(false);
    expect(reel.clips.map(c=>[c.title,c.context.team])).toEqual([['interception','RHK'],['touchdown','LKC'],['flag','LKC']]);
    expect(reel.clips.map(c=>c.id)).toEqual([2,3,4]);
    expect(reel.clips[2]?.context.quarter).toBe('4');
  });
  it('prefers an intercepted return score over ordinary touchdowns and PATs',()=>{
    expect(highlightImportance(result('interception',3,true),{...ctx,returnTouchdown:true})).toBeGreaterThan(highlightImportance(result('touchdown',70,true),ctx));
    expect(highlightImportance(result('touchdown',5,true),{...ctx,conversion:true})).toBeLessThan(highlightImportance(result('touchdown',5,true),ctx));
  });
  it('does not archive unsampled, duplicate, administrative or one-frame clips',()=>{
    const reel=new MatchHighlights<ReplayVisualFrame>(),buffer=captureBuffer(),score=result('touchdown',30,true);
    expect(reel.capture(buffer,null,ctx)).toBe(false);
    expect(reel.capture(captureBuffer(1),score,ctx)).toBe(false);
    expect(reel.capture(buffer,result('punt'),ctx)).toBe(false);
    expect(reel.capture(buffer,result('penalty'),ctx)).toBe(false);
    expect(reel.capture(buffer,score,ctx)).toBe(true);
    expect(reel.capture(buffer,score,ctx)).toBe(false);
    expect(reel.clips).toHaveLength(1);
    reel.clear();expect(reel.clips).toEqual([]);
    expect(reel.capture(buffer,score,ctx)).toBe(true);
    expect(reel.clips[0]?.id).toBe(1);
  });
  it('deep-copies actual footage and result metadata, retains endpoints, bounds memory',()=>{
    const source=captureBuffer(400),reel=new MatchHighlights<ReplayVisualFrame>(),score=result('touchdown',30,true),context={...ctx};
    reel.capture(source,score,context);
    const archive=reel.clips[0]!.frames;
    expect(archive.length).toBe(HIGHLIGHT_FRAME_LIMIT);
    expect(archive.at(0)?.time).toBe(source.at(0)?.time);
    expect(archive.at(archive.length-1)?.time).toBe(source.at(source.length-1)?.time);
    source.at(0)!.actors[0]!.player.route[0]!.x=999;
    score.title='mutated';context.team='XXX';
    source.clear();
    expect(archive.at(0)?.actors[0]?.player.route[0]?.x).not.toBe(999);
    expect(reel.clips[0]?.title).toBe('touchdown');
    expect(reel.clips[0]?.context.team).toBe('LKC');
    expect(archiveReplay(captureBuffer(0)).length).toBe(0);
  });
  it('retains earlier clips for equal scores',()=>{
    const reel=new MatchHighlights<ReplayVisualFrame>(),buffer=captureBuffer();
    [1,2,3,4].forEach(i=>reel.capture(buffer,{...result('flag',10),title:String(i)},ctx));
    expect(reel.clips.map(c=>c.title)).toEqual(['1','2','3']);
  });
});

describe('Animated sidelines and referees',()=>{
  it('shows striped officials and coaches outside the legal field for both field sizes',()=>{
    for(const [length,width] of [[60,28],[80,35]] as const){
      const s={...scene,length,width,ballX:1000,spot:-10};
      const figures=sidelineFigures(s);
      expect(figures.filter(f=>f.kind==='official')).toHaveLength(2);
      expect(figures.filter(f=>f.kind==='reserve')).toHaveLength(10);
      expect(figures.filter(f=>f.kind==='coach')).toHaveLength(2);
      expect(figures.every(f=>f.x>=0&&f.x<=length&&(f.y<0||f.y>width))).toBe(true);
      expect(sidelineFigures(s)).toEqual(figures);
    }
  });
  it('uses live animation and outcome-appropriate officiating and bench celebrations',()=>{
    expect(sidelineFigures(scene)[0]?.signal).toBe('run');
    expect(sidelineFigures({...scene,time:180})).not.toEqual(sidelineFigures(scene));
    for(const [outcome,signal] of [['touchdown','touchdown'],['incomplete','incomplete'],['defended','incomplete'],['penalty','flag'],['safety','safety'],['out','pause']] as const){
      const f=sidelineFigures({...scene,phase:'result',outcome,celebrating:'home'});
      expect(f.filter(p=>p.kind==='official').every(p=>p.signal===signal)).toBe(true);
    }
    const f=sidelineFigures({...scene,phase:'result',outcome:'touchdown',celebrating:'home'});
    expect(f.filter(p=>p.kind==='reserve'&&p.home).every(p=>p.signal==='celebrate')).toBe(true);
    expect(f.filter(p=>p.kind==='reserve'&&!p.home).every(p=>p.signal!=='celebrate')).toBe(true);
  });
  it('renders using only the reusable graphics layer with bounded draw calls',()=>{
    const operations:string[]=[];
    const g={} as Parameters<typeof drawMatchSidelines>[0];
    for(const key of ['clear','fillStyle','fillRect','fillEllipse','fillPoints','lineStyle','lineBetween'] as const){
      Object.defineProperty(g,key,{value:(..._args:unknown[])=>{operations.push(key);return g;}});
    }
    drawMatchSidelines(g,scene);
    expect(operations[0]).toBe('clear');
    expect(operations.filter(op=>op==='clear')).toHaveLength(1);
    expect(operations.filter(op=>op==='fillRect').length).toBeGreaterThan(100);
    expect(operations.length).toBeLessThan(1000);
  });
});

describe('Three stars of the game',()=>{
  it('ranks real offensive and defensive contributors regardless of which team won',()=>{
    const box:BoxScore={};
    const lake=rosterFor('lake'),hawks=rosterFor('hawks');
    credit(box,lake.offense[0],'lake',{attempts:10,completions:8,passYards:120,passTD:2,thrownPicks:1});
    credit(box,lake.offense[1],'lake',{catches:5,recYards:80,recTD:1});
    credit(box,hawks.defense[2],'hawks',{picks:2,flags:3,breakups:1});
    credit(box,hawks.offense[2],'hawks',{rushes:4,rushYards:5});
    const stars=threeStars(box);
    expect(stars.map(s=>s.player.id)).toEqual([hawks.defense[2]!.id,lake.offense[1]!.id,lake.offense[0]!.id]);
    expect(stars[0]?.detail).toContain('2 interceptions');
    expect(threeStarAnnouncement(stars)).toContain(lake.offense[0]!.name);
    expect(box[stars[0]!.player.id]!.picks).toBe(2);
  });
  it('returns fewer stars when the box is empty or only records penalties against a player',()=>{
    expect(threeStars({})).toEqual([]);
    const box:BoxScore={},r=rosterFor('lake');
    credit(box,r.offense[0],'lake',{attempts:2,thrownPicks:2});
    credit(box,r.defense[0],'lake',{flags:1});
    expect(threeStars(box).map(s=>s.player.id)).toEqual([r.defense[0]!.id]);
    expect(threeStarAnnouncement([])).toContain('No player');
  });
  it('uses deterministic team and unique player ID ties and copies boxscore details',()=>{
    const box:BoxScore={};
    const roster=rosterFor('lake');
    credit(box,roster.defense[1],'lake',{flags:1});credit(box,roster.defense[0],'lake',{flags:1});
    const stars=threeStars(box);
    expect(stars[0]?.player.id).toBe(roster.defense[0]!.id);
    stars[0]!.player.flags=99;
    expect(box[roster.defense[0]!.id]!.flags).toBe(1);
  });
});
