import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { OnlineClient } from '../src/online-client';
import type { ServerMessage } from '../src/online-protocol';
const KEY='retro-flag-online-seat-v1',TOKEN='a'.repeat(64),CODE='AB1234EF';
class Socket {
  static OPEN=1;
  static all:Socket[]=[];
  readyState=0;bufferedAmount=0;sent:unknown[]=[];
  onopen:(()=>void)|null=null;onclose:(()=>void)|null=null;onerror:(()=>void)|null=null;onmessage:((e:{data:string})=>void)|null=null;
  constructor(public url:string){Socket.all.push(this);}
  open(){this.readyState=1;this.onopen?.();}
  emit(message:ServerMessage){this.onmessage?.({data:JSON.stringify(message)});}
  send(data:string){this.sent.push(JSON.parse(data));}
  close(){if(this.readyState===3)return;this.readyState=3;this.onclose?.();}
}
const latest=()=>Socket.all.at(-1)!;
let store:Map<string,string>;
beforeEach(()=>{
  vi.useFakeTimers();Socket.all=[];store=new Map();
  vi.stubGlobal('location',{protocol:'https:',host:'retro-flag.test'});
  vi.stubGlobal('sessionStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)});
  vi.stubGlobal('WebSocket',Socket);
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
function joined(receive=vi.fn()){
  const client=new OnlineClient(receive);client.connect({type:'join',code:CODE});const ws=latest();ws.open();
  ws.emit({type:'room',code:CODE,side:'away',resumeToken:TOKEN});
  ws.emit({type:'start',settings:{home:'lake',away:'hawks',difficulty:'pro',playoff:false,multiplayer:true}});
  ws.emit({type:'connection',state:'connected',message:'Both players connected.'});
  return {client,ws,receive};
}
describe('reconnect client',()=>{
  it('automatically resumes the same seat, blocks input during the outage and ignores stale events',()=>{
    const {client,ws,receive}=joined();expect(ws.url).toBe('wss://retro-flag.test/multiplayer');expect(client.playing).toBe(true);
    ws.close();expect(client.playing).toBe(true);expect(client.paused).toBe(true);client.send({kind:'input',x:1,y:1});
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({type:'connection',state:'reconnecting'}));
    vi.advanceTimersByTime(600);const next=latest();expect(next).not.toBe(ws);next.open();expect(next.sent).toEqual([{type:'resume',code:CODE,token:TOKEN}]);
    client.send({kind:'input',x:1,y:1});expect(next.sent).toHaveLength(1);
    next.emit({type:'room',code:CODE,side:'away',resumeToken:TOKEN});next.emit({type:'start',settings:{home:'lake',away:'hawks',difficulty:'pro',playoff:false,multiplayer:true},resumed:true});
    next.emit({type:'connection',state:'connected',message:'Both players connected.'});expect(client.side).toBe('away');expect(client.paused).toBe(false);
    ws.emit({type:'closed',message:'stale close'});expect(client.playing).toBe(true);client.send({kind:'input',x:1,y:1});expect(next.sent).toHaveLength(2);
    expect(JSON.parse(store.get(KEY)!)).toMatchObject({side:'away',code:CODE,token:TOKEN,playing:true});
  });
  it('explicit leave clears the token and never reconnects',()=>{
    const {client,ws}=joined();client.close();expect(ws.sent.at(-1)).toEqual({type:'leave'});expect(store.has(KEY)).toBe(false);expect(client.playing).toBe(false);vi.advanceTimersByTime(90_000);expect(Socket.all).toHaveLength(1);
  });
  it('resumes a saved tab but clears the expired credential on a terminal server response',()=>{
    store.set(KEY,JSON.stringify({code:CODE,side:'home',token:TOKEN,playing:true}));const receive=vi.fn(),client=new OnlineClient(receive);
    expect(client.resumeSaved()).toBe(true);const ws=latest();ws.open();expect(ws.sent).toEqual([{type:'resume',code:CODE,token:TOKEN}]);
    ws.emit({type:'closed',message:'Reconnect time expired.'});expect(client.playing).toBe(false);expect(store.has(KEY)).toBe(false);expect(receive).toHaveBeenLastCalledWith({type:'closed',message:'Reconnect time expired.'});vi.advanceTimersByTime(90_000);expect(Socket.all).toHaveLength(1);
  });
  it('bounds retry attempts even if a network handshake never completes',()=>{
    const {client,ws,receive}=joined();ws.close();vi.advanceTimersByTime(80_000);expect(client.playing).toBe(false);expect(client.socket).toBeNull();expect(store.has(KEY)).toBe(false);expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({type:'closed',message:expect.stringMatching(/expired/)}));
    const attempts=Socket.all.length;expect(attempts).toBeGreaterThan(2);vi.advanceTimersByTime(90_000);expect(Socket.all).toHaveLength(attempts);
  });
  it('does not send input while the other seat reconnects',()=>{
    const {client,ws}=joined();const packets=ws.sent.length;
    ws.emit({type:'connection',state:'reconnecting',message:'A player disconnected.',deadline:Date.now()+60_000});expect(client.paused).toBe(true);client.send({kind:'input',x:1,y:1});expect(ws.sent).toHaveLength(packets);
    ws.emit({type:'connection',state:'connected',message:'Both players connected.'});expect(client.paused).toBe(false);client.send({kind:'input',x:1,y:1});expect(ws.sent).toHaveLength(packets+1);
  });
});
