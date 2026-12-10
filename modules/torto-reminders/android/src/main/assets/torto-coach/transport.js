let nextId = 0;
const sockets = new Map();
const native = window.TortoCoach;

export function post(message) { native?.send(JSON.stringify(message)); }

export class CoachSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 0;
  bufferedAmount = 0;

  constructor() {
    super();
    this.id = ++nextId;
    sockets.set(this.id, this);
    post({type:'open', id:this.id});
  }

  send(data) {
    if (this.readyState !== CoachSocket.OPEN) return;
    if (typeof data === 'string') post({type:'send', id:this.id, data});
    else {
      const bytes = new Uint8Array(data);
      post({type:'audio', id:this.id, data:btoa(String.fromCharCode(...bytes))});
    }
  }

  close() {
    if (this.readyState >= CoachSocket.CLOSING) return;
    this.readyState = CoachSocket.CLOSED;
    sockets.delete(this.id);
    post({type:'close', id:this.id});
  }
}

window.receiveTortoCoach = message => {
  const socket = sockets.get(message.id);
  if (!socket) {
    window.dispatchEvent(new CustomEvent('tortoCoach', {detail:message}));
    return;
  }
  if (message.type === 'opened') {
    socket.readyState = CoachSocket.OPEN;
    socket.onopen?.();
  } else if (message.type === 'closed') {
    socket.readyState = CoachSocket.CLOSED;
    sockets.delete(message.id);
    socket.onclose?.({code:message.code});
  } else if (message.type === 'packet') {
    const data = message.audio ? Uint8Array.from(atob(message.data), ch=>ch.charCodeAt(0)).buffer : message.data;
    socket.onmessage?.({data});
  }
};
