import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { Simulation, type MatchSettings, type Point } from './simulation';
import { TEAMS } from './teams';
import { exhibitionDate, weatherFromRoll } from './match-day';
import { applyOnlineCommand, movementFrom, type ClientMessage, type ServerMessage } from './online-protocol';
import type { Side } from './timeouts';

type Seat={socket:WebSocket|null;side:Side;token:string;resumeUntil:number|null;input:Point;lastInput:number;rate:number;rateAt:number};
type Room={code:string;settings:MatchSettings;host:Seat;guest?:Seat;sim?:Simulation;lastActivity:number};
const zero={x:0,y:0};
export const ONLINE_RECONNECT_GRACE_MS=60_000;
/** Same-origin, two-seat private rooms. The server alone advances physics and scoring. */
export function attachMultiplayer(server:Server,options:{reconnectGraceMs?:number;heartbeatMs?:number}={}){
  const grace=Math.max(1,options.reconnectGraceMs??ONLINE_RECONNECT_GRACE_MS);
  const heartbeatMs=Math.max(1,options.heartbeatMs??5000);
  const wss=new WebSocketServer({noServer:true,maxPayload:8192});
  const rooms=new Map<string,Room>(),seatRooms=new Map<WebSocket,{room:Room;seat:Seat}>();
  const send=(ws:WebSocket|null,m:ServerMessage)=>{if(ws?.readyState===WebSocket.OPEN&&ws.bufferedAmount<512_000)ws.send(JSON.stringify(m));};
  const notify=(room:Room,m:ServerMessage)=>{send(room.host.socket,m);if(room.guest)send(room.guest.socket,m);};
  const error=(ws:WebSocket,message:string)=>send(ws,{type:'error',message});
  const seats=(room:Room):Seat[]=>room.guest?[room.host,room.guest]:[room.host];
  const clearInput=(s:Seat)=>{s.input={...zero};s.lastInput=0;s.rate=0;s.rateAt=0;};
  const seat=(socket:WebSocket,side:Side):Seat=>({socket,side,token:randomBytes(32).toString('hex'),resumeUntil:null,input:{...zero},lastInput:0,rate:0,rateAt:0});
  const disconnected=(room:Room)=>seats(room).some(s=>!s.socket);
  const expired=(room:Room,now:number)=>seats(room).some(s=>s.resumeUntil!==null&&s.resumeUntil<=now);
  const roomMessage=(room:Room,s:Seat)=>send(s.socket,{type:'room',code:room.code,side:s.side,resumeToken:s.token});
  const connection=(room:Room)=>{
    const deadlines=seats(room).flatMap(s=>s.resumeUntil===null?[]:[s.resumeUntil]);
    if(deadlines.length)notify(room,{type:'connection',state:'reconnecting',deadline:Math.min(...deadlines),message:'A player disconnected. Match paused while they reconnect.'});
    else if(!room.guest)notify(room,{type:'connection',state:'waiting',message:'Waiting for your opponent…'});
    else notify(room,{type:'connection',state:'connected',message:'Both players connected.'});
  };
  const destroy=(room:Room,message:string)=>{
    if(!rooms.delete(room.code))return;
    notify(room,{type:'closed',message});
    for(const s of seats(room)){
      const ws=s.socket;s.socket=null;s.resumeUntil=null;s.token='';clearInput(s);
      if(ws){seatRooms.delete(ws);ws.close(1000,'Room ended');}
    }
  };
  const state=(room:Room)=>{if(room.sim)notify(room,{type:'state',state:room.sim.onlineSnapshot()});};
  const roomCode=(code:unknown)=>typeof code==='string'&&/^\s*[A-Fa-f0-9]{8}\s*$/.test(code)?code.trim().toUpperCase():undefined;
  const resumeSeat=(room:Room,token:unknown)=>{
    if(typeof token!=='string'||!(/^[a-f0-9]{64}$/).test(token))return;
    const candidate=Buffer.from(token,'hex');
    return seats(room).find(s=>s.token.length===64&&timingSafeEqual(Buffer.from(s.token,'hex'),candidate));
  };
  const upgrade=(req:import('node:http').IncomingMessage,socket:import('node:stream').Duplex,head:Buffer)=>{
    if(req.url?.split('?')[0]!=='/multiplayer')return;
    // Browser connections must come from the same origin as the game.
    if(req.headers.origin){
      try{if(new URL(req.headers.origin).host!==req.headers.host){socket.destroy();return;}}catch{socket.destroy();return;}
    }
    wss.handleUpgrade(req,socket,head,client=>wss.emit('connection',client,req));
  };
  server.on('upgrade',upgrade);
  wss.on('connection',ws=>{
    let alive=true;ws.on('pong',()=>{alive=true;});(ws as WebSocket&{heartbeat?:()=>void}).heartbeat=()=>{if(ws.readyState!==WebSocket.OPEN)return;if(!alive)ws.terminate();else{alive=false;ws.ping();}};
    ws.on('error',()=>{ws.close();});
    ws.on('message',raw=>{
      let m:ClientMessage;try{m=JSON.parse(raw.toString());if(!m||typeof m!=='object')return;}catch{return;}
      const existing=seatRooms.get(ws);
      if(m.type==='create'){
        if(existing)return error(ws,'Already in a room.');
        if(rooms.size>=64)return error(ws,'Server is full. Try again soon.');
        if(!TEAMS.some(t=>t.id===m.home)||!TEAMS.some(t=>t.id===m.away)||m.home===m.away)return error(ws,'Choose two different teams.');
        let code:string;do{code=randomBytes(4).toString('hex').toUpperCase();}while(rooms.has(code));
        const settings:MatchSettings={home:m.home,away:m.away,venue:m.home,difficulty:'pro',playoff:false,coaching:false,multiplayer:true,timed:true,stars:true,penalties:true,injuries:true,date:exhibitionDate(),weather:weatherFromRoll(Math.random(),10),night:m.night===true};
        const host=seat(ws,'home');const room:Room={code,settings,host,lastActivity:Date.now()};rooms.set(code,room);seatRooms.set(ws,{room,seat:host});roomMessage(room,host);connection(room);
      }else if(m.type==='join'){
        if(existing)return error(ws,'Already in a room.');
        const code=roomCode(m.code);if(!code)return error(ws,'Enter an eight-character room code.');
        const room=rooms.get(code);if(!room||room.guest)return error(ws,'Room not found or already full.');
        if(expired(room,Date.now())){destroy(room,'Room expired while waiting to reconnect.');return error(ws,'Room not found or already full.');}
        const guest=seat(ws,'away');room.guest=guest;room.sim=new Simulation(Math.random,'play',room.settings);room.lastActivity=Date.now();seatRooms.set(ws,{room,seat:guest});
        roomMessage(room,guest);notify(room,{type:'start',settings:room.settings});state(room);connection(room);
      }else if(m.type==='resume'){
        if(existing)return error(ws,'Already in a room.');
        const code=roomCode(m.code),room=code?rooms.get(code):undefined,s=room&&resumeSeat(room,m.token),now=Date.now();
        if(!room||!s){send(ws,{type:'closed',message:'Unable to restore this private seat. Create or join a new room.'});ws.close(1000,'Resume denied');return;}
        if(expired(room,now)){destroy(room,'Reconnect time expired. The match has ended.');send(ws,{type:'closed',message:'Reconnect time expired. The match has ended.'});ws.close(1000,'Resume expired');return;}
        // Never let another socket take over an already-connected seat. A reconnect
        // racing the old socket's close/heartbeat retries without disrupting the match.
        if(s.socket){send(ws,{type:'retry',message:'Waiting for your old connection to close…'});ws.close(1013,'Seat still connected');return;}
        s.socket=ws;s.resumeUntil=null;for(const other of seats(room))clearInput(other);room.lastActivity=now;seatRooms.set(ws,{room,seat:s});
        roomMessage(room,s);if(room.sim){send(ws,{type:'start',settings:room.settings,resumed:true});state(room);}connection(room);
      }else if(m.type==='leave'&&existing){
        destroy(existing.room,'A player left the room. The match has ended.');
      }else if(m.type==='command'&&existing?.room.sim&&m.command&&typeof m.command==='object'){
        const {room,seat:s}=existing,now=Date.now(),sim=existing.room.sim;
        if(disconnected(room))return;
        if(now-s.rateAt>1000){s.rateAt=now;s.rate=0;}if(++s.rate>80)return;
        room.lastActivity=now;
        if(m.command.kind==='input'){const input=movementFrom(m.command);if(input){s.input=input;s.lastInput=now;}}
        else if(applyOnlineCommand(sim,s.side,m.command))state(room);
      }
    });
    ws.on('close',()=>{
      const entry=seatRooms.get(ws);seatRooms.delete(ws);
      if(!entry||entry.seat.socket!==ws)return;
      const {room,seat:s}=entry;s.socket=null;s.resumeUntil=Date.now()+grace;
      for(const other of seats(room))clearInput(other);
      room.lastActivity=Date.now();connection(room);state(room);
    });
  });
  let ticks=0;
  const loop=setInterval(()=>{
    const now=Date.now();
    for(const room of rooms.values()){
      if(expired(room,now)){destroy(room,'Reconnect time expired. The match has ended.');continue;}
      if(now-room.lastActivity>15*60_000){destroy(room,'Room expired after inactivity.');continue;}
      if(!room.sim||!room.guest||disconnected(room))continue;
      const input=(s:Seat)=>now-s.lastInput<350?s.input:zero;
      const off=room.sim.possession==='home'?room.host:room.guest,def=off===room.host?room.guest:room.host;
      room.sim.step(1/30,input(off),input(def));
      if(ticks%2===0)state(room);
    }ticks++;
  },1000/30);loop.unref();
  const heartbeat=setInterval(()=>{for(const ws of wss.clients)(ws as WebSocket&{heartbeat?:()=>void}).heartbeat?.();},heartbeatMs);heartbeat.unref();
  const close=()=>{clearInterval(loop);clearInterval(heartbeat);server.off('upgrade',upgrade);for(const room of rooms.values())destroy(room,'Server shutting down.');for(const ws of wss.clients)ws.close(1000,'Server shutting down');wss.close();};
  server.once('close',close);
  return close;
}
