import type { ClientMessage, OnlineCommand, ServerMessage } from './online-protocol';
import type { Side } from './timeouts';
export class OnlineClient{
  socket:WebSocket|null=null;
  side:Side='home';code='';playing=false;
  private lastInput=0;
  constructor(private readonly receive:(message:ServerMessage)=>void){}
  connect(message:ClientMessage){
    this.close();
    const protocol=location.protocol==='https:'?'wss:':'ws:';
    const ws=new WebSocket(protocol+'//'+location.host+'/multiplayer');this.socket=ws;
    ws.onopen=()=>{if(this.socket===ws)ws.send(JSON.stringify(message));};
    ws.onmessage=e=>{if(this.socket!==ws)return;try{
      const m=JSON.parse(e.data) as ServerMessage;
      if(m.type==='room'){this.side=m.side;this.code=m.code;}
      if(m.type==='start')this.playing=true;
      if(m.type==='closed')this.playing=false;
      this.receive(m);
    }catch{}};
    ws.onerror=()=>{if(this.socket===ws)this.receive({type:'error',message:'Cannot reach multiplayer server. Open Retro Flag from a running multiplayer server, not GitHub Pages.'});};
    ws.onclose=()=>{if(this.socket!==ws)return;const was=this.playing;this.playing=false;this.socket=null;if(was)this.receive({type:'closed',message:'Connection lost. Create or join a new room.'});};
  }
  send(command:OnlineCommand){if(this.playing&&this.socket?.readyState===WebSocket.OPEN&&this.socket.bufferedAmount<8192)this.socket.send(JSON.stringify({type:'command',command}));}
  move(x:number,y:number){const now=performance.now();if(now-this.lastInput<45)return;this.lastInput=now;this.send({kind:'input',x,y});}
  stop(){this.send({kind:'input',x:0,y:0});}
  close(){const ws=this.socket;this.socket=null;this.playing=false;this.code='';if(ws)ws.close();}
}
