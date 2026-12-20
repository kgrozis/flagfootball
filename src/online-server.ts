import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { Simulation, type MatchSettings, type Point } from './simulation';
import { TEAMS } from './teams';
import { exhibitionDate, weatherFromRoll } from './match-day';
import { applyOnlineCommand, movementFrom, type ClientMessage, type ServerMessage } from './online-protocol';
import type { Side } from './timeouts';

type Seat={socket:WebSocket;side:Side;input:Point;lastInput:number;rate:number;rateAt:number};
type Room={code:string;settings:MatchSettings;host:Seat;guest?:Seat;sim?:Simulation;lastActivity:number};
const zero={x:0,y:0};
/** Same-origin, two-seat private rooms. The server alone advances physics and scoring. */
export function attachMultiplayer(server:Server){
  const wss=new WebSocketServer({noServer:true,maxPayload:8192});
  const rooms=new Map<string,Room>(),seatRooms=new Map<WebSocket,Room>();
  const send=(ws:WebSocket,m:ServerMessage)=>{if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<512_000)ws.send(JSON.stringify(m));};
  const notify=(room:Room,m:ServerMessage)=>{send(room.host.socket,m);if(room.guest)send(room.guest.socket,m);};
  const error=(ws:WebSocket,message:string)=>send(ws,{type:'error',message});
  const seat=(socket:WebSocket,side:Side):Seat=>({socket,side,input:{...zero},lastInput:0,rate:0,rateAt:0});
  const destroy=(room:Room,message:string)=>{
    if(!rooms.delete(room.code))return;
    notify(room,{type:'closed',message});
    for(const s of [room.host,room.guest])if(s){seatRooms.delete(s.socket);s.socket.close(1000,'Room ended');}
  };
  const state=(room:Room)=>{if(room.sim)notify(room,{type:'state',state:room.sim.onlineSnapshot()});};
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
    let alive=true;ws.on('pong',()=>{alive=true;});(ws as WebSocket&{heartbeat?:()=>void}).heartbeat=()=>{if(!alive)ws.terminate();else{alive=false;ws.ping();}};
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
        const room:Room={code,settings,host:seat(ws,'home'),lastActivity:Date.now()};rooms.set(code,room);seatRooms.set(ws,room);send(ws,{type:'room',code,side:'home'});
      }else if(m.type==='join'){
        if(existing)return error(ws,'Already in a room.');
        if(typeof m.code!=='string'||!/^\s*[A-Fa-f0-9]{8}\s*$/.test(m.code))return error(ws,'Enter an eight-character room code.');
        const room=rooms.get(m.code.trim().toUpperCase());if(!room||room.guest)return error(ws,'Room not found or already full.');
        room.guest=seat(ws,'away');room.sim=new Simulation(Math.random,'play',room.settings);room.lastActivity=Date.now();seatRooms.set(ws,room);
        send(ws,{type:'room',code:room.code,side:'away'});notify(room,{type:'start',settings:room.settings});state(room);
      }else if(m.type==='command'&&existing?.sim&&m.command&&typeof m.command==='object'){
        const s=existing.host.socket===ws?existing.host:existing.guest!;const now=Date.now();
        if(now-s.rateAt>1000){s.rateAt=now;s.rate=0;}if(++s.rate>80)return;
        existing.lastActivity=now;
        if(m.command.kind==='input'){const input=movementFrom(m.command);if(input){s.input=input;s.lastInput=now;}}
        else if(applyOnlineCommand(existing.sim,s.side,m.command))state(existing);
      }
    });
    ws.on('close',()=>{const room=seatRooms.get(ws);if(room)destroy(room,'A player disconnected. The match has ended.');});
  });
  let ticks=0;
  const loop=setInterval(()=>{
    const now=Date.now();
    for(const room of rooms.values()){
      if(now-room.lastActivity>15*60_000){destroy(room,'Room expired after inactivity.');continue;}
      if(!room.sim||!room.guest)continue;
      const input=(s:Seat)=>now-s.lastInput<350?s.input:zero;
      const off=room.sim.possession==='home'?room.host:room.guest,def=off===room.host?room.guest:room.host;
      room.sim.step(1/30,input(off),input(def));
      if(ticks%2===0)state(room);
    }ticks++;
  },1000/30);loop.unref();
  const heartbeat=setInterval(()=>{for(const ws of wss.clients)(ws as WebSocket&{heartbeat?:()=>void}).heartbeat?.();},15000);heartbeat.unref();
  const close=()=>{clearInterval(loop);clearInterval(heartbeat);server.off('upgrade',upgrade);for(const room of rooms.values())destroy(room,'Server shutting down.');wss.close();};
  server.once('close',close);
  return close;
}
