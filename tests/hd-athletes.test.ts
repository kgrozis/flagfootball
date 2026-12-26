import {describe,expect,test} from 'vitest';
import {ATHLETE_SIZE, ATHLETE_WORLD_SIZE, ATHLETE_ORIGIN, ATHLETE_TEXTURE_LIMIT, athleteRenderScale, ATHLETE_DIRECTIONS, ATHLETE_POSE_FRAMES, athleteFacing, athleteFrame, athleteScale, MAX_ATHLETE_SCALE, rasterAthlete, rasterAthletePortrait, athleteTraits, type AthleteAppearance, type AthletePose} from '../src/hd-athletes';

const athlete:AthleteAppearance={identity:'lake-city-1',number:87,color:0x235eac,trim:0xf8d877,flagColor:0xffd34a};
const poses:AthletePose[]=['idle','run','snap','throw','catch','pull','dive','tired','celebrate'];
const unique=(rasters:Uint8ClampedArray[])=>new Set(rasters.map(r=>Buffer.from(r).toString('base64'))).size;
describe('HD athlete art',()=>{
  test('raster fits true 96×96 transparent frame and established turf anchors',()=>{
    for(const dir of ATHLETE_DIRECTIONS)for(const pose of poses){
      for(let frame=0;frame<ATHLETE_POSE_FRAMES[pose].count;frame++){
        const r=rasterAthlete(athlete,dir,pose,frame);
        expect(r.length).toBe(96*96*4);
        expect(r[3]).toBe(0);expect(r[r.length-1]).toBe(0);
        // The art has real transparent pixels and a substantial opaque silhouette.
        const opaque=r.filter((v,i)=>i%4===3&&v===255).length;
        expect(opaque).toBeGreaterThan(1800);expect(opaque).toBeLessThan(ATHLETE_SIZE**2/2);
      }
    }
    expect(ATHLETE_ORIGIN.y*ATHLETE_WORLD_SIZE).toBe(59);
  });
  test('deterministic appearance and custom team colors have distinct rasters',()=>{
    const ref=rasterAthlete(athlete,'S','idle',0);
    expect(Buffer.from(ref)).toEqual(Buffer.from(rasterAthlete({...athlete,color:'#235eac'},'S','idle',0)));
    const variants=[{identity:'lake-city-42'},{number:12},{color:0x911233},{trim:0xeeeeee},{flagColor:0x22ffee}];
    for(const delta of variants)expect(Buffer.from(rasterAthlete({...athlete,...delta},'S','idle',0))).not.toEqual(Buffer.from(ref));
  });
  test('flags are visible in every direction and pose',()=>{
    for(const dir of ATHLETE_DIRECTIONS)for(const pose of poses){
      const r=rasterAthlete(athlete,dir,pose,1);
      const color=Number(athlete.flagColor);
      let exact=0;
      for(let i=0;i<r.length;i+=4)
        if(r[i]===color>>16&&r[i+1]===((color>>8)&255)&&r[i+2]===(color&255)&&r[i+3]===255)exact++;
      expect(exact).toBeGreaterThan(30);
    }
  });
  test('directional walking and all action poses have unique artwork',()=>{
    const runs=ATHLETE_DIRECTIONS.map(d=>rasterAthlete(athlete,d,'run',3));
    expect(unique(runs)).toBe(8);
    for(const pose of poses){
      const count=ATHLETE_POSE_FRAMES[pose].count;
      expect(count).toBeGreaterThanOrEqual(6);expect(count).toBeLessThanOrEqual(12);
      for(const dir of ATHLETE_DIRECTIONS)expect(unique(Array.from({length:count},(_,i)=>rasterAthlete(athlete,dir,pose,i))),pose+' '+dir).toBe(count);
    }
    expect(unique(poses.map(p=>rasterAthlete(athlete,'SE',p,1)))).toBe(poses.length);
  });
  test('identity traits span distinct builds, complexions and hair; matching portraits retain their uniform',()=>{
    const traits=Array.from({length:256},(_,i)=>athleteTraits('player-'+i));
    for(const field of ['build','skin','haircut','height','sleeve','cleatStyle'] as const)expect(new Set(traits.map(t=>t[field])).size).toBeGreaterThanOrEqual(3);
    const portrait=rasterAthletePortrait(athlete),same=rasterAthletePortrait({...athlete});
    expect(portrait.length).toBe(96*96*4);expect(portrait).toEqual(same);
    expect(portrait).not.toEqual(rasterAthletePortrait({...athlete,identity:'another-player'}));
    expect(portrait).not.toEqual(rasterAthletePortrait({...athlete,color:'#a42216'}));
  });
  test('maps projected screen movement to eight directional sprites',()=>{
    const motion=[[0,-3],[3,-3],[3,0],[3,3],[0,3],[-3,3],[-3,0],[-3,-3]];
    expect(motion.map(([x,y])=>athleteFacing(x!,y!))).toEqual(ATHLETE_DIRECTIONS);
    expect(athleteFacing(0,0,'SW')).toBe('SW');
    expect(athleteFacing(NaN,1,'NE')).toBe('NE');
    expect(athleteFrame('run',ATHLETE_POSE_FRAMES.run.period*ATHLETE_POSE_FRAMES.run.count)).toBe(0);
    expect(athleteFrame('run',-ATHLETE_POSE_FRAMES.run.period)).toBe(11);
    expect(athleteFrame('throw',999,0)).toBe(0);
    expect(athleteFrame('throw',0,.5)).toBe(4);
    expect(athleteFrame('throw',0,1)).toBe(7);
    expect(athleteFrame('dive',0,1.1)).toBe(7);
    expect(athleteScale(.4)).toBeLessThanOrEqual(MAX_ATHLETE_SCALE);
    expect(athleteScale(.4)).toBeGreaterThan(athleteScale(1.5));
  });
});

describe('HD athlete renderer',()=>{
  test('caches pose textures, pools images and removes all resources with match lifecycle',async()=>{
    const {HdAthleteRenderer}=await import('../src/hd-athletes');
    type ImageMock={
      texture:{key:string};visible:boolean;dead:boolean;depth:number;
      setOrigin:(x:number,y:number)=>ImageMock;
      setTexture:(key:string)=>ImageMock;
      setPosition:(x:number,y:number)=>ImageMock;
      setScale:(s:number)=>ImageMock;
      setDepth:(depth:number)=>ImageMock;
      setVisible:(visible:boolean)=>ImageMock;
      destroy:()=>void;
    };
    const textures=new Set<string>(),images:ImageMock[]=[];
    let generated=0;
    const scene={
      textures:{
        createCanvas(key:string,w:number,h:number){
          generated++;textures.add(key);
          expect(w).toBe(ATHLETE_SIZE);expect(h).toBe(ATHLETE_SIZE);
          return {context:{createImageData:()=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:()=>{}},setFilter:(mode:number)=>expect(mode).toBe(1),refresh:()=>{}};
        },
        remove(key:string){textures.delete(key);}
      },
      add:{image(_x:number,_y:number,key:string){
        const i:ImageMock={
          texture:{key},visible:false,dead:false,depth:0,
          setOrigin:()=>i,
          setTexture:(k)=>{i.texture.key=k;return i;},
          setPosition:()=>i,setScale:(s)=>{expect(s*ATHLETE_SIZE).toBeCloseTo(ATHLETE_WORLD_SIZE*1.08);return i;},
          setDepth:(d)=>{i.depth=d;return i;},
          setVisible:(v)=>{i.visible=v;return i;},
          destroy:()=>{i.dead=true;}
        };images.push(i);return i;
      }}
    };
    const renderer=new HdAthleteRenderer(scene as never);
    const input={...athlete,key:'home:1',x:100,y:200,time:74,pose:'run' as const,facing:'SE' as const};
    renderer.beginFrame();
    renderer.draw(input);
    renderer.draw({...input,key:'home:2'});
    expect(generated).toBe(1);expect(images).toHaveLength(2);
    expect(images[0]!.depth).toBeLessThan(images[1]!.depth);
    renderer.beginFrame();
    expect(images[0]!.visible).toBe(false);
    renderer.draw({...input,x:101});
    expect(generated).toBe(1);expect(images).toHaveLength(2);expect(images[0]!.visible).toBe(true);
    // A long dynasty with changed draft identities cannot retain endless GPU textures.
    for(let i=0;i<800;i++){
      renderer.beginFrame();renderer.draw({...input,identity:'draft-'+i});
    }
    renderer.beginFrame();
    expect(textures.size).toBeLessThanOrEqual(ATHLETE_TEXTURE_LIMIT);
    expect(images[1]!.dead).toBe(true);
    renderer.dispose();
    expect(textures.size).toBe(0);expect(images.every(i=>i.dead)).toBe(true);
  });
});

test('increased native resolution keeps the exact world-space size and adds non-upsampled geometry',()=>{
  expect(ATHLETE_SIZE).toBe(96);
  for(const zoom of [.4,.8,1.2,2])expect(athleteRenderScale(athleteScale(zoom))*ATHLETE_SIZE).toBeCloseTo(64*athleteScale(zoom),10);
  const raster=rasterAthlete(athlete,'SE','run',3);
  // 64→96 nearest-neighbor tiles would have every pair at the first two
  // native pixels of each doubled tile identical. Native shape contours break
  // that property in many independent places.
  let detailed=0;
  for(let y=0;y<ATHLETE_SIZE;y++)for(let x=0;x<ATHLETE_SIZE-1;x+=3){
    const a=(y*ATHLETE_SIZE+x)*4,b=a+4;
    if(raster[a]!==raster[b]||raster[a+3]!==raster[b+3])detailed++;
  }
  expect(detailed).toBeGreaterThan(45);
});

test('makes bullet, touch and lob truly distinct throwing art and lifts both legs for a jumping catch',()=>{
  for(const facing of ATHLETE_DIRECTIONS){
    expect(unique((['bullet','touch','lob'] as const).map(style=>rasterAthlete(athlete,facing,'throw',3,style)))).toBe(3);
  }
  expect(rasterAthlete(athlete,'SE','throw',3,'touch')).toEqual(rasterAthlete(athlete,'SE','throw',3));
  const bottom=(r:Uint8ClampedArray)=>{for(let i=r.length-1;i>=3;i-=4)if(r[i]===255)return Math.floor(i/4/ATHLETE_SIZE);return -1;};
  expect(bottom(rasterAthlete(athlete,'S','catch',3))).toBeLessThan(bottom(rasterAthlete(athlete,'S','idle',0)));
});
