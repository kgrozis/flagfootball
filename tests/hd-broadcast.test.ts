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
