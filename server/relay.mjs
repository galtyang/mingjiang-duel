// Minimal zero-dependency Node.js WebSocket relay server for WeChat Mini Game 1v1 friend duels.
// Deploy on any Node 18+ server / WeChat Cloud Hosting (configure WSS reverse proxy in production).
// Usage: node server/relay.mjs [port]

import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.argv[2] || process.env.PORT || 8090);
const rooms = new Map(); // roomCode -> { host, guest, meta }

function encodeFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendJson(socket, obj) {
  if (!socket || socket.destroyed) return;
  try { socket.write(encodeFrame(JSON.stringify(obj))); } catch (_) {}
}

function parseFrames(buf, onMessage) {
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const opcode = b0 & 0x0f;
    if (opcode === 0x8) return null; // close
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let pos = offset + 2;
    if (len === 126) {
      if (pos + 2 > buf.length) break;
      len = buf.readUInt16BE(pos); pos += 2;
    } else if (len === 127) {
      if (pos + 8 > buf.length) break;
      len = Number(buf.readBigUInt64BE(pos)); pos += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + len > buf.length) break;
    const mask = masked ? buf.subarray(pos, pos + 4) : null;
    pos += maskLen;
    const data = Buffer.from(buf.subarray(pos, pos + len));
    if (masked) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
    if (opcode === 0x1) onMessage(data.toString('utf8'));
    offset = pos + len;
  }
  return buf.subarray(offset);
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, service: 'mingjiang-duel-relay', rooms: rooms.size }));
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  let buf = Buffer.alloc(0);
  let myRoom = null;
  let myRole = null;

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    const rest = parseFrames(buf, (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch (_) { return; }
      if (msg.type === 'join' && msg.room) {
        myRoom = String(msg.room);
        let r = rooms.get(myRoom);
        if (!r) { r = { host: null, guest: null, meta: {} }; rooms.set(myRoom, r); }
        if (msg.role === 'host' || !r.host) {
          myRole = 'host'; r.host = socket;
          if (msg.p1Id) r.meta.p1Id = msg.p1Id;
          if (msg.stageId) r.meta.stageId = msg.stageId;
        } else {
          myRole = 'guest'; r.guest = socket;
          if (msg.p2Id) r.meta.p2Id = msg.p2Id;
        }
        if (r.host && r.guest) {
          sendJson(r.host, { type: 'ready', role: 'host', ...r.meta });
          sendJson(r.guest, { type: 'ready', role: 'guest', ...r.meta });
        }
      } else if (myRoom && rooms.has(myRoom)) {
        const r = rooms.get(myRoom);
        const peer = myRole === 'host' ? r.guest : r.host;
        sendJson(peer, msg);
      }
    });
    if (rest === null) { socket.end(); return; }
    buf = rest;
  });

  const cleanup = () => {
    if (!myRoom || !rooms.has(myRoom)) return;
    const r = rooms.get(myRoom);
    const peer = myRole === 'host' ? r.guest : r.host;
    if (myRole === 'host') r.host = null;
    else r.guest = null;
    sendJson(peer, { type: 'peerLeft' });
    if (!r.host && !r.guest) rooms.delete(myRoom);
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, () => {
  console.log(`名将破阵 1v1 relay server listening on ws://0.0.0.0:${PORT}`);
});
