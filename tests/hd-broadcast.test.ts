import { describe,expect,it } from 'vitest';
import { actualPossession,BroadcastTimeline,ENTRANCE_DURATION,TOUCHDOWN_DURATION,type BroadcastFrame } from '../src/hd-broadcast';

const base=(patch:Partial<BroadcastFrame>={}):BroadcastFrame=>({
  match:{},visible:true,blocked:false,replay:false,phase:'strategy',plays:0,
  score:0,opponentScore:0,possession:'home',conversion:false,touchdown:false,pickSix:false,...patch
});

describe('HD-2D broadcast timing',()=>{
  it('introduces a new visible match once, then auto-clears',()=>{
    const t=new BroadcastTimeline(),f=base({visible:false});
    expect(t.sync(f,0)).toBeUndefined();
    f.visible=true;
    expect(t.sync(f,100)).toEqual({kind:'entrance',until:100+ENTRANCE_DURATION});
    expect(t.sync(f,200)?.kind).toBe('entrance');
    expect(t.sync(f,4000)).toBeUndefined();
    expect(t.sync({...f,match:{}},4100)?.kind).toBe('entrance');
  });
  it('dismisses entrances immediately on snap, and never obstructs a later down',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'ready'});
    expect(t.sync(f,0)?.kind).toBe('entrance');
    expect(t.sync({...f,phase:'live',plays:1},50)).toBeUndefined();
    expect(t.sync({...f,plays:1},500)).toBeUndefined();
  });
  it('shows each six-point play once even when online state repeats',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'result',plays:7,touchdown:true,score:6,scorer:'A. Runner',yards:32});
    const cue=t.sync(f,100);
    expect(cue).toEqual({kind:'touchdown',side:'home',pickSix:false,scorer:'A. Runner',yards:32,until:100+TOUCHDOWN_DURATION});
    expect(t.sync({...f},150)).toBe(cue);
    expect(t.sync({...f},4000)).toBeUndefined();
    expect(t.sync({...f,plays:12,score:12},4100)?.kind).toBe('touchdown');
  });
  it('never claims a converted extra point is a touchdown or celebrates a stale result',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'result',plays:4,score:7,touchdown:true,conversion:true});
    expect(t.sync(f,50)).toBeUndefined();
    expect(t.sync({...f,phase:'ready',conversion:false},100)).toBeUndefined();
  });
  it('celebrates the correct side on a pick-six',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'result',plays:3,score:0,opponentScore:6,pickSix:true,yards:30,scorer:'D. Corner',scorerId:'corner42'});
    expect(t.sync(f,100)).toMatchObject({kind:'touchdown',side:'away',pickSix:true,scorer:'D. Corner',scorerId:'corner42',yards:30});
    expect(actualPossession('away',true)).toBe('home');
    expect(actualPossession('home',false)).toBe('home');
  });
  it('consumes a celebration during replay/timeout instead of showing it after dismissal',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'result',plays:3,opponentScore:6,possession:'away',touchdown:true,replay:true});
    expect(t.sync(f,50)).toBeUndefined();
    expect(t.sync({...f,replay:false},100)).toBeUndefined();
    const next={...f,replay:false,plays:10,opponentScore:12};
    expect(t.sync(next,150)?.kind).toBe('touchdown');
    expect(t.sync({...next,blocked:true},200)).toBeUndefined();
    expect(t.sync(next,300)).toBeUndefined();
  });
});

describe('1.4 match event cinematics',()=>{
  it('allows an entrance skip without retriggering on repeated snapshots',()=>{
    const t=new BroadcastTimeline(),f=base();
    expect(t.sync(f,0)?.kind).toBe('entrance');
    t.dismiss();
    expect(t.sync(f,100)).toBeUndefined();
    expect(t.sync({...f},500)).toBeUndefined();
    expect(t.sync({...f,match:{}},1000)?.kind).toBe('entrance');
  });
  it('shows a genuine live breakaway once and uses the returner on interceptions',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'live',plays:4,breakaway:true,possession:'away',returning:true});
    const cue=t.sync(f,0);
    expect(cue).toMatchObject({kind:'breakaway',side:'home'});
    expect(t.sync(f,100)).toBe(cue);
    expect(t.sync({...f,phase:'result'},200)).toBeUndefined();
    expect(t.sync(f,300)).toBeUndefined();
    expect(t.sync({...f,plays:5,returning:false},400)).toMatchObject({kind:'breakaway',side:'away'});
  });
  it('distinguishes interceptions, turnovers on downs and safeties, suppresses conversion or replay duplicates',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'result',plays:3,possession:'home',turnover:'interception'});
    expect(t.sync(f,0)).toMatchObject({kind:'turnover',turnover:'interception',side:'away'});
    expect(t.sync({...f,replay:true},100)).toBeUndefined();
    expect(t.sync(f,200)).toBeUndefined();
    expect(t.sync({...f,plays:4,turnover:'downs'},300)).toMatchObject({kind:'turnover',turnover:'downs'});
    expect(t.sync({...f,plays:5,turnover:'safety'},400)).toMatchObject({kind:'turnover',turnover:'safety'});
    expect(t.sync({...f,plays:6,conversion:true},500)).toBeUndefined();
  });
  it('recognizes halftime and overtime once each without continuing into a live play',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'strategy',plays:21,halftime:true});
    expect(t.sync(f,0)?.kind).toBe('halftime');
    expect(t.sync({...f,phase:'live'},100)).toBeUndefined();
    expect(t.sync({...f,phase:'ready',plays:22},200)).toBeUndefined();
    expect(t.sync({...f,phase:'ready',plays:45,halftime:false,overtime:true},300)?.kind).toBe('overtime');
    expect(t.sync({...f,phase:'live',plays:46,halftime:false,overtime:true},400)).toBeUndefined();
    expect(t.sync({...f,phase:'ready',plays:47,halftime:false,overtime:true},500)).toBeUndefined();
  });
  it('celebrates only a real championship final and its actual winner',()=>{
    const t=new BroadcastTimeline(),f=base({phase:'finished',plays:52,score:12,opponentScore:16});
    expect(t.sync(f,0)).toBeUndefined();
    expect(t.sync({...f,championship:true},100)).toMatchObject({kind:'championship',side:'away'});
    expect(t.sync({...f,championship:true},4000)).toBeUndefined();
    expect(t.sync({...f,match:{},championship:true,score:16},5000)).toEqual({kind:'championship',until:5000+ENTRANCE_DURATION});
  });
});

it('uses real down epochs for successive away-team plays sharing the same offensive play counter',()=>{
  const t=new BroadcastTimeline(),frame=base({phase:'ready',plays:7,possession:'away'});
  t.sync(frame,0);
  const live={...frame,phase:'live' as const,breakaway:true};
  const a=t.sync(live,100);expect(a).toMatchObject({kind:'breakaway',side:'away'});
  expect(t.sync(live,200)).toBe(a);
  const result={...frame,phase:'result' as const,turnover:'interception' as const};
  const turnover=t.sync(result,250);expect(turnover).toMatchObject({kind:'turnover',side:'home'});
  expect(t.sync(result,300)).toBe(turnover);
  t.dismiss();expect(t.sync(result,350)).toBeUndefined();
  t.sync({...frame,phase:'opponent'},400);
  t.sync(frame,500);
  expect(t.sync(live,600)?.kind).toBe('breakaway');
  expect(t.sync({...result,replay:true},700)).toBeUndefined();
  expect(t.sync(result,800)).toBeUndefined();
  t.sync(frame,900); // Punt or terminal away result can go directly ready → result.
  expect(t.sync({...result,turnover:'downs'},1000)?.kind).toBe('turnover');
  t.sync(frame,1100);
  expect(t.sync({...result,turnover:'downs'},1200)?.kind).toBe('turnover');
});
