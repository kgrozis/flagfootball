import {describe,expect,it} from 'vitest';
import {Simulation,type Play} from '../src/simulation';
import {cameraSubjects,fitCamera,cameraWindow,viewportScale,relativeCameraZoom,type CameraMode,type CameraFrame} from '../src/camera';
import {createSeason,readSeason,simulateWeek,currentFixture} from '../src/season';
import {canTrain,trainWeek,cultureOf,matchCondition} from '../src/development';
import {rosterFor} from '../src/rosters';

const step=(game:Simulation,seconds:number)=>{for(let i=0;i<Math.round(seconds*120);i++)game.step(1/120);};
const seeded=()=>{let state=2543231;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};};

// Independent integration scenarios deliberately combine components rather
// than duplicating the specialists' unit tests for individual rule helpers.
describe('1.3 league release independent scenarios',()=>{
  it('runs an adjusted custom play-action pass to completion after regulation expires',()=>{
    const custom:Play={name:'QA Motion Deep',kind:'pass',description:'Independent boundary test',routes:[[{x:12,y:4}],[{x:10,y:10}],[{x:8,y:14}],[{x:13,y:24}]]};
    const game=new Simulation(()=>.999,'play',{timed:true,penalties:false,injuries:false,customPlays:[custom]});
    const i=game.attackPlaybook.findIndex(p=>p.name===custom.name);
    game.spot=20;game.quarter=4;game.gameClock=.12;game.score=14;game.opponentScore=7;
    expect(game.selectPlay(i)).toBe(true);
    expect(game.setHotRoute(1,'sluggo')).toBe(true);
    expect(game.setPlayAction(true)).toBe(true);
    expect(game.effectivePlay.routes[0]).toHaveLength(3);
    expect(game.play.routes[0]).toEqual(custom.routes[0]);
    expect(game.snap()).toBe(true);game.catchGrace=4;
    expect(game.pass(1,'lob')).toBe(false);
    step(game,.25);
    expect(game.gameClock).toBe(0);expect(game.quarter).toBe(4);expect(game.phase).toBe('live');
    expect(game.carrier).toBe(0);expect(game.rushes).toBe(0);expect(game.attempts).toBe(0);
    step(game,.6);expect(game.pass(1,'lob')).toBe(true);expect(game.pass(1,'lob')).toBe(false);expect(game.attempts).toBe(1);
    for(let i=0;i<360&&game.phase==='flight';i++)game.step(1/120);
    if(game.phase==='live'){
      if(game.returning)game.defense[game.returning.id]!.y=-.5;
      else game.offense[game.carrier]!.y=-.5;
      step(game,.05);
    }
    expect(game.phase).toBe('result');expect(game.quarter).toBe(4);expect(game.attempts).toBe(1);
    expect(game.rushes).toBe(0);expect(game.score).toBe(14);expect(game.opponentScore).toBe(7);
    game.nextPlay();expect(game.phase).toBe('finished');
  });

  it('preserves the whole passing spread and lob at every graphics resolution in each camera mode',()=>{
    const game=new Simulation(()=>.999,'play',{timed:true,difficulty:'rookie',penalties:false});game.spot=20;game.lineUp();
    expect(game.setHotRoute(1,'sluggo')).toBe(true);expect(game.setHotRoute(4,'out-and-up')).toBe(true);
    expect(game.snap()).toBe(true);game.catchGrace=6;
    step(game,2);
    expect(game.pass(4,'lob')).toBe(true);
    for(const sample of [0,.12,.23,.34]){
      step(game,sample);expect(game.flight).not.toBeNull();
      for(const mode of ['dynamic','broadcast','fixed'] as CameraMode[]){
        const {bounds,preferred}=cameraSubjects(game,mode);
        const first={width:1650,height:855};
        const initial:CameraFrame={...preferred,zoom:1.5};
        const baseline=fitCamera(bounds,preferred,initial,16,first,true,mode);
        for(const viewport of [{width:1100,height:570},first,{width:2200,height:1140},{width:3840,height:1990}]){
          const frame=fitCamera(bounds,preferred,{...initial,zoom:initial.zoom*viewportScale(viewport)},16,viewport,true,mode);
          const lowX=(bounds.left-frame.x)*frame.zoom,highX=(bounds.right-frame.x)*frame.zoom;
          const lowY=(bounds.top-frame.y)*frame.zoom,highY=(bounds.bottom-frame.y)*frame.zoom;
          expect(lowX).toBeGreaterThanOrEqual(-viewport.width*.87/2-.001);
          expect(highX).toBeLessThanOrEqual(viewport.width*.87/2+.001);
          expect(lowY).toBeGreaterThanOrEqual(-viewport.height*.73/2-.001);
          expect(highY).toBeLessThanOrEqual(viewport.height*.73/2+.001);
          expect(relativeCameraZoom(frame.zoom,viewport)).toBeCloseTo(relativeCameraZoom(baseline.zoom,first),2);
          expect(cameraWindow(frame,viewport,game.field).width).toBeCloseTo(cameraWindow(baseline,first,game.field).width,0);
          if(mode==='fixed')expect(cameraWindow(frame,viewport,game.field).width).toBeCloseTo(100,1);
        }
      }
    }
  });

  it('migrates an in-progress 1.2 dynasty, trains once through reload, and enables the subsequent week',()=>{
    const original=simulateWeek(createSeason('lake','pro',seeded()),seeded());
    const legacy=JSON.parse(JSON.stringify(original));delete legacy.development;
    for(const roster of Object.values(legacy.rosters) as ReturnType<typeof rosterFor>[]){for(const a of [...roster.offense,...roster.defense,...roster.reserves??[]])delete a.contractYears;}
    const migrated=readSeason(JSON.stringify(legacy));expect(migrated).not.toBeNull();if(!migrated)throw new Error('Migration failed');
    expect(migrated.fixtures).toEqual(original.fixtures);expect(migrated.stats).toEqual(original.stats);expect(migrated.week).toBe(original.week);expect(migrated.career?.training).toEqual(original.career?.training);
    const qb=rosterFor(migrated.team,migrated.rosters).offense[0]!;
    const before=cultureOf(migrated,migrated.team,qb);
    const conditionsBefore=matchCondition(migrated,[migrated.team]);
    expect(canTrain(migrated)).toBe(true);
    const trained=trainWeek(migrated,'bonding');
    // This player starts healthy in the legacy season under this fixed seed.
    expect(cultureOf(trained,trained.team,qb).chemistry).toBeGreaterThan(before.chemistry);
    expect(matchCondition(trained,[trained.team])[qb.id]).toBeGreaterThan(conditionsBefore[qb.id]!);
    expect(canTrain(trained)).toBe(false);
    const restored=readSeason(JSON.stringify(trained));expect(restored).not.toBeNull();if(!restored)throw new Error('Reload failed');
    expect(restored.development).toEqual(trained.development);expect(trainWeek(restored,'flags')).toBe(restored);
    const match=currentFixture(restored);expect(match).toBeTruthy();
    const advanced=simulateWeek(restored,seeded());expect(advanced.week).toBe(restored.week+1);expect(advanced.stats.games).toBe(restored.stats.games+1);expect(canTrain(advanced)).toBe(true);
    expect(cultureOf(advanced,advanced.team,qb).chemistry).toBeGreaterThanOrEqual(cultureOf(restored,restored.team,qb).chemistry);
    expect(readSeason(JSON.stringify(advanced))?.stats).toEqual(advanced.stats);
  });
});
