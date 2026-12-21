import type { ClientMessage, OnlineCommand, ServerMessage } from './online-protocol';
import type { Side } from './timeouts';
const SESSION_KEY='retro-flag-online-seat-v1';
// A server normally detects the loss immediately, but a silent network failure can
// take two heartbeat intervals. Keep trying for slightly longer than its grace.
const CLIENT_RECONNECT_MS=75_000;
type SavedSeat={code:string;side:Side;token:string;playing:boolean};
const validSeat=(value:unknown):value is SavedSeat=>{
  if(!value||typeof value!=='object')return false;
  const s=value as Partial<SavedSeat>;
  return typeof s.code==='string'&&/^[A-F0-9]{8}$/.test(s.code)&&(s.side==='home'||s.side==='away')&&typeof s.token==='string'&&/^[a-f0-9]{64}$/.test(s.token)&&typeof s.playing==='boolean';
};
export class OnlineClient{
  socket:WebSocket|null=null;
  side:Side='home';code='';playing=false;paused=false;statusMessage='';
  private token='';
  private lastInput=0;
  private retryTimer:ReturnType<typeof setTimeout>|null=null;
  private attemptTimer:ReturnType<typeof setTimeout>|null=null;
  private retryUntil=0;private retryCount=0;
  constructor(private readonly receive:(message:ServerMessage)=>void){}
  connect(message:ClientMessage){this.close();this.open(message);}
  /** Resume the private seat in the same browser tab after reload. No invite link contains the token. */
  resumeSaved():boolean{
    let saved:unknown;
    try{saved=JSON.parse(sessionStorage.getItem(SESSION_KEY)??'null');}catch{return false;}
    if(!validSeat(saved))return false;
    this.code=saved.code;this.side=saved.side;this.token=saved.token;this.playing=saved.playing;
    this.beginReconnect();this.open({type:'resume',code:this.code,token:this.token},true);
    return true;
  }
  private save(){
    if(!this.token)return;
    try{sessionStorage.setItem(SESSION_KEY,JSON.stringify({code:this.code,side:this.side,token:this.token,playing:this.playing} satisfies SavedSeat));}catch{/* A private/incognito browser may disable storage; socket reconnect still works. */}
  }
  private clearAttempt(){if(this.attemptTimer!==null)clearTimeout(this.attemptTimer);this.attemptTimer=null;}
  private clearRetry(){if(this.retryTimer!==null)clearTimeout(this.retryTimer);this.retryTimer=null;this.retryUntil=0;this.retryCount=0;}
  private clearSeat(){
    this.clearAttempt();this.clearRetry();this.playing=false;this.paused=false;this.statusMessage='';this.code='';this.token='';this.lastInput=0;
    try{sessionStorage.removeItem(SESSION_KEY);}catch{}
  }
  private beginReconnect(){
    if(!this.retryUntil)this.retryUntil=Date.now()+CLIENT_RECONNECT_MS;
    this.paused=true;this.statusMessage='Disconnected. Reconnecting to your private room…';
    this.receive({type:'connection',state:'reconnecting',message:this.statusMessage,deadline:this.retryUntil});
  }
  private scheduleReconnect(){
    if(!this.token)return;
    if(this.retryTimer!==null)return;
    this.beginReconnect();
    if(Date.now()>=this.retryUntil){this.clearSeat();this.receive({type:'closed',message:'Reconnect time expired. Create or join a new room.'});return;}
    const delay=Math.min(2500,600+this.retryCount++*400,Math.max(0,this.retryUntil-Date.now()));
    this.retryTimer=setTimeout(()=>{this.retryTimer=null;if(this.token)this.open({type:'resume',code:this.code,token:this.token},true);},delay);
  }
  private open(message:ClientMessage,reconnecting=false){
    const protocol=location.protocol==='https:'?'wss:':'ws:';
    let ws:WebSocket;
    try{ws=new WebSocket(protocol+'//'+location.host+'/multiplayer');}catch{
      if(reconnecting)this.scheduleReconnect();else this.receive({type:'error',message:'Cannot reach multiplayer server. Open Retro Flag from a running multiplayer server.'});return;
    }
    this.socket=ws;
    // A stalled handshake must not leave the player indefinitely waiting for a
    // close event. Detach the attempt before closing so stale events cannot
    // affect a later socket, then retry within the bounded grace window.
    this.attemptTimer=setTimeout(()=>{
      if(this.socket!==ws)return;
      this.attemptTimer=null;this.socket=null;ws.close();
      if(reconnecting)this.scheduleReconnect();else this.receive({type:'error',message:'Connection timed out before joining a room.'});
    },reconnecting?Math.min(8000,Math.max(1,this.retryUntil-Date.now())):8000);
    let failureReported=false;
    ws.onopen=()=>{if(this.socket===ws)ws.send(JSON.stringify(message));};
    ws.onmessage=e=>{if(this.socket!==ws)return;try{
      const m=JSON.parse(e.data) as ServerMessage;
      if(m.type==='room'){this.clearAttempt();this.side=m.side;this.code=m.code;this.token=m.resumeToken;this.save();this.clearRetry();}
      if(m.type==='start'){this.playing=true;this.save();}
      if(m.type==='connection'){this.paused=m.state==='reconnecting';this.statusMessage=m.message;}
      if(m.type==='retry'){this.paused=true;this.statusMessage=m.message;return;}
      if(m.type==='error'&&!this.token)this.clearAttempt();
      if(m.type==='closed'){this.socket=null;this.clearSeat();if(ws.readyState===WebSocket.OPEN)ws.close();}
      this.receive(m);
    }catch{}};
    ws.onerror=()=>{if(this.socket===ws&&!this.token&&!reconnecting){failureReported=true;this.receive({type:'error',message:'Cannot reach multiplayer server. Open Retro Flag from a running multiplayer server, not GitHub Pages.'});}};
    ws.onclose=()=>{
      if(this.socket!==ws)return;
      this.clearAttempt();this.socket=null;
      if(this.token){this.scheduleReconnect();return;}
      this.clearSeat();if(!failureReported)this.receive({type:'error',message:'Connection closed before joining a room.'});
    };
  }
  send(command:OnlineCommand){if(this.playing&&!this.paused&&this.socket?.readyState===WebSocket.OPEN&&this.socket.bufferedAmount<8192)this.socket.send(JSON.stringify({type:'command',command}));}
  move(x:number,y:number){const now=performance.now();if(now-this.lastInput<45)return;this.lastInput=now;this.send({kind:'input',x,y});}
  stop(){this.send({kind:'input',x:0,y:0});}
  /** Closing from the UI explicitly forfeits the private room; an unexpected socket close does not. */
  close(){
    const ws=this.socket;this.socket=null;this.clearSeat();
    if(ws){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'leave'} satisfies ClientMessage));ws.close();}
  }
}
