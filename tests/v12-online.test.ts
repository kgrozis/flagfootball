import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { WebSocket } from 'ws';
import { attachMultiplayer } from '../src/online-server';
import type { ClientMessage, ServerMessage } from '../src/online-protocol';

type Msg<T extends ServerMessage['type']>=Extract<ServerMessage,{type:T}>;
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
class Peer {
  ws:WebSocket; inbox:ServerMessage[]=[];
  constructor(url:string){this.ws=new WebSocket(url);this.ws.on('message',data=>this.inbox.push(JSON.parse(data.toString()) as ServerMessage));}
  async open(){if(this.ws.readyState===WebSocket.OPEN)return;await new Promise<void>((resolve,reject)=>{this.ws.once('open',resolve);this.ws.once('error',reject);});}
  send(message:ClientMessage){this.ws.send(JSON.stringify(message));}
  async wait(type:ServerMessage['type'],predicate:(m:ServerMessage)=>boolean=()=>true):Promise<ServerMessage>{
    const end=Date.now()+3000;
    while(Date.now()<end){const i=this.inbox.findIndex(m=>m.type===type&&predicate(m));if(i!==-1)return this.inbox.splice(0,i+1).at(-1)!;await sleep(5);}
    throw new Error('Timed out waiting for '+type+'; inbox '+this.inbox.map(m=>m.type).join(','));
  }
  async room(){return await this.wait('room') as Msg<'room'>;}
  async state(){return await this.wait('state') as Msg<'state'>;}
  async connection(state:'waiting'|'reconnecting'|'connected'){return await this.wait('connection',m=>m.type==='connection'&&m.state===state) as Msg<'connection'>;}
  async disconnect(){if(this.ws.readyState===WebSocket.CLOSED)return;await new Promise<void>(resolve=>{this.ws.once('close',()=>resolve());this.ws.terminate();});}
}
let server:Server|undefined,closeRooms:(()=>void)|undefined,url='',peers:Peer[]=[];
async function setup(grace=2000){
  server=createServer();closeRooms=attachMultiplayer(server,{reconnectGraceMs:grace});
  await new Promise<void>(resolve=>server!.listen(0,'127.0.0.1',resolve));
  const address=server.address();if(typeof address!=='object'||!address)throw Error('No server port');url=`ws://127.0.0.1:${address.port}/multiplayer`;
}
async function peer(){const p=new Peer(url);peers.push(p);await p.open();return p;}
async function match(){
  const host=await peer();host.send({type:'create',home:'lake',away:'hawks',night:false});const home=await host.room();await host.connection('waiting');
  const guest=await peer();guest.send({type:'join',code:home.code});const away=await guest.room();
  await Promise.all([host.wait('start'),guest.wait('start')]);await Promise.all([host.connection('connected'),guest.connection('connected')]);
  return {host,guest,home,away};
}
afterEach(async()=>{
  closeRooms?.();for(const p of peers)await p.disconnect();peers=[];
  if(server?.listening)await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined;closeRooms=undefined;
});

describe('private room reconnection',()=>{
  it('issues separate secret tokens and never includes either token in game snapshots or opponent messages',async()=>{
    await setup();const {host,guest,home,away}=await match();
    expect(home.resumeToken).toMatch(/^[0-9a-f]{64}$/);expect(away.resumeToken).toMatch(/^[0-9a-f]{64}$/);expect(home.resumeToken).not.toBe(away.resumeToken);
    expect(home.side).toBe('home');expect(away.side).toBe('away');expect(home.code).toBe(away.code);
    expect(JSON.stringify(host.inbox)).not.toContain(away.resumeToken);expect(JSON.stringify(guest.inbox)).not.toContain(home.resumeToken);
    const s=JSON.stringify(await host.state());expect(s).not.toContain(home.resumeToken);expect(s).not.toContain(away.resumeToken);
  });
  it('freezes a live play on disconnect and restores the exact authoritative snapshot to the same seat',async()=>{
    await setup();const {host,guest,away}=await match();await host.state();await guest.state();host.inbox=[];guest.inbox=[];
    host.send({type:'command',command:{kind:'snap',phase:'ready'}});await host.wait('state',m=>m.type==='state'&&m.state.fields.phase==='live');
    host.send({type:'command',command:{kind:'input',x:1,y:0}});guest.send({type:'command',command:{kind:'input',x:-1,y:1}});
    await guest.disconnect();const pause=await host.connection('reconnecting');expect(pause.message).toContain('disconnected');expect(pause.deadline).toBeGreaterThan(Date.now());
    // Final state published on close; ensure no subsequent physics updates, even if peer sends movement.
    const prior=await host.state();host.inbox=[];
    host.send({type:'command',command:{kind:'input',x:1,y:1}});await sleep(160);
    expect(host.inbox.some(m=>m.type==='state')).toBe(false);
    const replacement=await peer();replacement.send({type:'resume',code:away.code,token:away.resumeToken});const same=await replacement.room();expect(same.side).toBe('away');expect(same.resumeToken).toBe(away.resumeToken);
    const start=await replacement.wait('start') as Msg<'start'>;expect(start.resumed).toBe(true);
    const resume=await replacement.state();expect(resume.state).toEqual(prior.state);
    await Promise.all([host.connection('connected'),replacement.connection('connected')]);
    expect(await host.wait('state')).toBeDefined();expect(await replacement.wait('state')).toBeDefined();
  });
  it('preserves v1.3 hot routes, play-action and defensive look across a private room reconnect',async()=>{
    await setup();const {host,guest,away}=await match();await host.state();await guest.state();
    host.inbox=[];guest.inbox=[];
    host.send({type:'command',command:{kind:'hot-route',index:2,route:'sluggo',phase:'ready'}});
    await guest.wait('state',m=>m.type==='state'&&m.state.fields.hotRoutes[2]==='sluggo');
    host.send({type:'command',command:{kind:'play-action',enabled:true,phase:'ready'}});
    await guest.wait('state',m=>m.type==='state'&&m.state.fields.playActionEnabled);
    guest.send({type:'command',command:{kind:'disguise',disguise:'show-zone',phase:'ready'}});
    await host.wait('state',m=>m.type==='state'&&m.state.fields.defenseDisguise==='show-zone');
    await guest.disconnect();await host.connection('reconnecting');const prior=await host.state();
    const replacement=await peer();replacement.send({type:'resume',code:away.code,token:away.resumeToken});await replacement.room();await replacement.wait('start');
    const resumed=await replacement.state();
    expect(resumed.state.fields.hotRoutes[2]).toBe('sluggo');expect(resumed.state.fields.playActionEnabled).toBe(true);expect(resumed.state.fields.defenseDisguise).toBe('show-zone');
    expect(resumed.state.fields).toMatchObject({hotRoutes:prior.state.fields.hotRoutes,playActionEnabled:prior.state.fields.playActionEnabled,defenseDisguise:prior.state.fields.defenseDisguise});
    await host.connection('connected');
    host.send({type:'command',command:{kind:'snap',phase:'ready'}});
    await replacement.wait('state',m=>m.type==='state'&&m.state.fields.phase==='live'&&m.state.fields.playActionTime>0);
  });
  it('rejects a wrong secret and prevents a second socket from hijacking an already connected seat',async()=>{
    await setup();const {host,guest,home}=await match();
    const attacker=await peer();attacker.send({type:'resume',code:home.code,token:'0'.repeat(64)});await attacker.wait('closed');
    const duplicate=await peer();duplicate.send({type:'resume',code:home.code,token:home.resumeToken});await duplicate.wait('retry');
    expect(host.ws.readyState).toBe(WebSocket.OPEN);expect(guest.ws.readyState).toBe(WebSocket.OPEN);
    host.send({type:'command',command:{kind:'snap',phase:'ready'}});await guest.wait('state',m=>m.type==='state'&&m.state.fields.phase==='live');
  });
  it('ends the match when a seat expires instead of allowing code-only replacement',async()=>{
    await setup(450);const {host,guest,away}=await match();await guest.disconnect();await host.connection('reconnecting');
    const intruder=await peer();intruder.send({type:'join',code:away.code});await intruder.wait('error');
    const closed=await host.wait('closed');expect(closed).toMatchObject({message:expect.stringMatching(/expired/i)});
    const late=await peer();late.send({type:'resume',code:away.code,token:away.resumeToken});await late.wait('closed');
  });
  it('explicit leave ends a room immediately, invalidating both seats',async()=>{
    await setup();const {host,guest,home}=await match();guest.send({type:'leave'});expect(await host.wait('closed')).toMatchObject({message:expect.stringMatching(/left/i)});
    const retry=await peer();retry.send({type:'resume',code:home.code,token:home.resumeToken});await retry.wait('closed');
  });
  it('restores a host who disconnected while waiting for a guest, retaining the original invite code',async()=>{
    await setup();const host=await peer();host.send({type:'create',home:'lake',away:'hawks',night:false});const home=await host.room();await host.connection('waiting');await host.disconnect();
    const replacement=await peer();replacement.send({type:'resume',code:home.code,token:home.resumeToken});expect(await replacement.room()).toMatchObject({code:home.code,side:'home'});await replacement.connection('waiting');
    const guest=await peer();guest.send({type:'join',code:home.code});await guest.room();await replacement.wait('start');await guest.wait('start');await replacement.connection('connected');
  });
});
