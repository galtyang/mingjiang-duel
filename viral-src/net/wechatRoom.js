// 微信 / 抖音 / Web 跨手机实时 1v1 好友约战客户端（3 局 2 胜 BO3）
// 支持：
// 1. 微信小游戏（wx.shareAppMessage / wx.getLaunchOptionsSync）与抖音小游戏（tt.shareAppMessage / tt.getLaunchOptionsSync）
// 2. 网页/微信聊天/抖音私信发送直连 URL（?room=XXXXXX&p1=...&stage=...&from=wx|dy），好友点开即进房应战
// 3. 默认内置零依赖加密 MQTT-over-WSS 公共实时中继（主备自动切换，免部署开箱即可跨手机真实对战）
// 4. 同时兼容自定义原生 JSON WebSocket 服务器（?ws=wss://你的域名/ws 对接 server/relay.mjs）

import { isWeChat, saveLocal, loadLocal } from '../platform/adapter.js';

export const isDouyin = typeof tt !== 'undefined' && typeof tt.getSystemInfoSync === 'function';

// 默认公共加密 WSS 实时中继节点（主备自动切换；正式商用可在 URL 传 ?ws=wss://你的域名/ws 切至自建 server/relay.mjs）
export const PUBLIC_MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
export const DEFAULT_WS_URL = 'auto:mqtt';
const TOPIC_PREFIX = 'mjduel/v2/room/';

function genRoomCode() {
  // 6 位数字房号，大幅降低公共频道撞房概率
  return String(Math.floor(100000 + Math.random() * 900000));
}

function genClientId() {
  return `mj_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36).slice(-4)}`;
}

// 纯原生 UTF-8 编解码（兼容所有浏览器与小游戏运行时）
function utf8Encode(str) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const c2 = str.charCodeAt(++i);
      const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(out);
}

function utf8Decode(bytes) {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) out += String.fromCharCode(b0);
    else if (b0 < 0xe0) out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
    else if (b0 < 0xf0) out += String.fromCharCode(((b0 & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    else {
      const cp = ((b0 & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
      const u = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (u >> 10), 0xdc00 + (u & 0x3ff));
    }
  }
  return out;
}

function encodeRemLen(len) {
  const out = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

function concatBytes(...chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const res = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    res.set(c, off);
    off += c.length;
  }
  return res;
}

function encodeMqttConnect(clientId) {
  const idBytes = utf8Encode(clientId);
  const varHdr = new Uint8Array([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x3c]); // MQTT 3.1.1, CleanSession, KeepAlive 60s
  const payload = new Uint8Array(2 + idBytes.length);
  payload[0] = (idBytes.length >> 8) & 0xff;
  payload[1] = idBytes.length & 0xff;
  payload.set(idBytes, 2);
  const rem = new Uint8Array(encodeRemLen(varHdr.length + payload.length));
  return concatBytes(new Uint8Array([0x10]), rem, varHdr, payload);
}

function encodeMqttSubscribe(packetId, topic) {
  const tBytes = utf8Encode(topic);
  const varHdr = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const payload = new Uint8Array(2 + tBytes.length + 1);
  payload[0] = (tBytes.length >> 8) & 0xff;
  payload[1] = tBytes.length & 0xff;
  payload.set(tBytes, 2);
  payload[2 + tBytes.length] = 0x00; // QoS 0
  const rem = new Uint8Array(encodeRemLen(varHdr.length + payload.length));
  return concatBytes(new Uint8Array([0x82]), rem, varHdr, payload);
}

function encodeMqttPublish(topic, text) {
  const tBytes = utf8Encode(topic);
  const pBytes = utf8Encode(text);
  const tHdr = new Uint8Array(2 + tBytes.length);
  tHdr[0] = (tBytes.length >> 8) & 0xff;
  tHdr[1] = tBytes.length & 0xff;
  tHdr.set(tBytes, 2);
  const rem = new Uint8Array(encodeRemLen(tHdr.length + pBytes.length));
  return concatBytes(new Uint8Array([0x30]), rem, tHdr, pBytes);
}

function decodeMqttPackets(buf, onPacket) {
  let off = 0;
  while (off + 2 <= buf.length) {
    const b0 = buf[off];
    let mult = 1;
    let remLen = 0;
    let lenBytes = 0;
    let complete = false;
    while (off + 1 + lenBytes < buf.length && lenBytes < 4) {
      const enc = buf[off + 1 + lenBytes];
      remLen += (enc & 0x7f) * mult;
      mult *= 128;
      lenBytes += 1;
      if ((enc & 0x80) === 0) {
        complete = true;
        break;
      }
    }
    if (!complete) break;
    const pktStart = off + 1 + lenBytes;
    const pktEnd = pktStart + remLen;
    if (pktEnd > buf.length) break;

    const type = b0 & 0xf0;
    const body = buf.subarray(pktStart, pktEnd);
    if (type === 0x20) {
      onPacket({ type: 'connack', rc: body.length >= 2 ? body[1] : 0 });
    } else if (type === 0x90) {
      onPacket({ type: 'suback' });
    } else if (type === 0x30) {
      if (body.length >= 2) {
        const tLen = (body[0] << 8) | body[1];
        const qos = (b0 >> 1) & 0x03;
        const pStart = 2 + tLen + (qos > 0 ? 2 : 0);
        if (pStart <= body.length) {
          onPacket({ type: 'publish', text: utf8Decode(body.subarray(pStart)) });
        }
      }
    } else if (type === 0xd0) {
      onPacket({ type: 'pingresp' });
    }
    off = pktEnd;
  }
  return off > 0 ? buf.subarray(off) : buf;
}

function copyTextRobust(text) {
  try {
    if (isWeChat && typeof wx.setClipboardData === 'function') {
      wx.setClipboardData({ data: text });
      return true;
    }
    if (isDouyin && typeof tt.setClipboardData === 'function') {
      tt.setClipboardData({ data: text });
      return true;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (typeof document !== 'undefined' && document.body) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (ta.setSelectionRange) ta.setSelectionRange(0, text.length);
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(ta);
      return true;
    }
  } catch (_) {}
  return false;
}

export class FriendRoomClient {
  constructor() {
    let urlWs = '';
    try {
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        const q = new URLSearchParams(window.location.search);
        urlWs = (q.get('ws') || '').trim();
      }
    } catch (_) {}
    const saved = loadLocal('mingjiang_ws_url', DEFAULT_WS_URL);
    this.wsUrl = urlWs || (saved && !saved.includes('example.com') ? saved : DEFAULT_WS_URL);
    this.transport = this.wsUrl === DEFAULT_WS_URL || this.wsUrl.startsWith('auto:') ? 'mqtt' : 'json';
    this.brokerIdx = 0;

    this.clientId = genClientId();
    this.status = 'idle'; // idle | connecting | waiting | connected | offline | error
    this.statusText = '点击「创建房间」生成微信/抖音对战链接';
    this.roomCode = '';
    this.role = null; // 'host' (P1 房主) | 'guest' (P2 受邀好友)
    this.meta = { p1Id: 'guanyu', p2Id: 'qinqiong', stageId: 'julu', roundsToWin: 2 };
    this.inviteFrom = ''; // 'wx' | 'dy' | ''
    this.lastShareUrl = '';
    this.lastSharePlatform = '';
    this.rematchWanted = false;
    this.peerRematchWanted = false;

    this.socket = null;
    this.isMiniSocket = false;
    this.mqttBuf = new Uint8Array(0);
    this.mqttReady = false;
    this.pingTimer = null;
    this.handshakeTimer = null;
    this.connectTimeout = null;
    this.lastSendAt = 0;
    this.lastStateSendAt = 0;
    this.lastPeerSeenAt = 0;
    this.remoteState = null;

    this.remoteInput = {
      left: false,
      right: false,
      jump: false,
      crouch: false,
      block: false,
      attackPressed: false,
      attackHeld: false,
      dashPressed: false,
      s1Pressed: false,
      s2Pressed: false,
      ultPressed: false,
    };
    this.onEvent = null;

    this._bindPlatformShare();
  }

  setServerUrl(url) {
    const clean = (url || '').trim() || DEFAULT_WS_URL;
    this.wsUrl = clean;
    this.transport = clean === DEFAULT_WS_URL || clean.startsWith('auto:') ? 'mqtt' : 'json';
    saveLocal('mingjiang_ws_url', clean);
  }

  getLaunchRoom() {
    try {
      if (isWeChat && typeof wx.getLaunchOptionsSync === 'function') {
        const opt = wx.getLaunchOptionsSync();
        if (opt && opt.query && opt.query.room) return opt.query;
      }
      if (isDouyin && typeof tt.getLaunchOptionsSync === 'function') {
        const opt = tt.getLaunchOptionsSync();
        if (opt && opt.query && opt.query.room) return opt.query;
      }
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const room = params.get('room');
        if (room) {
          return {
            room: String(room).replace(/\D/g, '').slice(0, 6),
            p1: params.get('p1') || undefined,
            stage: params.get('stage') || undefined,
            from: params.get('from') || undefined,
          };
        }
      }
    } catch (_) {}
    return null;
  }

  _bindPlatformShare() {
    const buildCard = () => ({
      title: this.roomCode
        ? `【名将破阵·3局2胜】房号 ${this.roomCode}，速来1v1切磋！`
        : '【名将破阵】古代历史名将 3局2胜 好友约战！',
      query: this.roomCode
        ? `room=${this.roomCode}&p1=${this.meta.p1Id || 'guanyu'}&stage=${this.meta.stageId || 'julu'}`
        : '',
    });

    if (isWeChat) {
      try {
        if (typeof wx.showShareMenu === 'function') {
          wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
        }
        if (typeof wx.onShareAppMessage === 'function') wx.onShareAppMessage(buildCard);
        if (typeof wx.onShow === 'function') {
          wx.onShow((res) => {
            if (res && res.query && res.query.room && this.onEvent) {
              this.onEvent({ type: 'inviteQuery', query: res.query });
            }
          });
        }
      } catch (_) {}
    }

    if (isDouyin) {
      try {
        if (typeof tt.showShareMenu === 'function') tt.showShareMenu({});
        if (typeof tt.onShareAppMessage === 'function') tt.onShareAppMessage(buildCard);
        if (typeof tt.onShow === 'function') {
          tt.onShow((res) => {
            if (res && res.query && res.query.room && this.onEvent) {
              this.onEvent({ type: 'inviteQuery', query: res.query });
            }
          });
        }
      } catch (_) {}
    }
  }

  buildInviteUrl(code, p1Id, stageId, platform = 'wx') {
    const base = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://galtyang.github.io/mingjiang-duel/viral/';
    const params = new URLSearchParams();
    params.set('room', code);
    if (p1Id) params.set('p1', p1Id);
    if (stageId) params.set('stage', stageId);
    params.set('from', platform === 'douyin' ? 'dy' : 'wx');
    return `${base}?${params.toString()}`;
  }

  // 一键发送微信好友 / 抖音好友 3 局 2 胜对战链接！
  shareInvite(p1Name, stageName, platform = 'wechat', p1Id = 'guanyu', stageId = 'julu') {
    const code = this.roomCode || genRoomCode();
    if (!this.roomCode) {
      this.createRoom(p1Id, stageId, code);
    }
    const isDy = platform === 'douyin';
    const platTag = isDy ? '抖音好友' : '微信好友';
    const query = `room=${code}&p1=${p1Id}&stage=${stageId}&from=${isDy ? 'dy' : 'wx'}`;
    const title = `【名将破阵 · 3局2胜约战】我选了【${p1Name}】在「${stageName}」等你，点开链接直接1v1开打！（房号 ${code}）`;
    const shareUrl = this.buildInviteUrl(code, p1Id, stageId, isDy ? 'douyin' : 'wechat');
    this.lastShareUrl = shareUrl;
    this.lastSharePlatform = isDy ? 'douyin' : 'wechat';

    // 微信小游戏原生拉起好友转发卡片
    if (!isDy && isWeChat && typeof wx.shareAppMessage === 'function') {
      try {
        wx.shareAppMessage({ title, query });
        this.statusText = `已拉起微信转发（房号 ${code}）· 等待好友进入...`;
        return { ok: true, mode: 'wechat', code, shareUrl };
      } catch (_) {}
    }

    // 抖音小游戏原生拉起好友转发卡片
    if (isDy && isDouyin && typeof tt.shareAppMessage === 'function') {
      try {
        tt.shareAppMessage({ title, query });
        this.statusText = `已拉起抖音转发（房号 ${code}）· 等待好友进入...`;
        return { ok: true, mode: 'douyin', code, shareUrl };
      } catch (_) {}
    }

    // 网页 / 微信聊天 / 抖音私信直链一键复制
    const copyContent = isDy
      ? `⚔️【名将破阵 · 3局2胜好友对战】\n我以【${p1Name}】开设 3 局 2 胜战局（房号 ${code}），复制到浏览器或直接点开链接，立刻跟我 1v1 切磋：\n${shareUrl}`
      : `⚔️【名将破阵 · 3局2胜好友对战】\n我以【${p1Name}】在「${stageName}」等你 3 局 2 胜决斗！（房号 ${code}）\n直接点开微信链接即刻开打：\n${shareUrl}`;
    copyTextRobust(copyContent);
    this.statusText = `已复制${platTag}对战链接（房号 ${code}）· 粘贴发给TA即可秒进开打！`;
    return { ok: true, mode: 'clipboard', platform: isDy ? 'douyin' : 'wechat', code, shareUrl };
  }

  createRoom(p1Id, stageId, presetCode = '') {
    this.role = 'host';
    this.roomCode = presetCode || genRoomCode();
    this.meta = { p1Id: p1Id || 'guanyu', p2Id: 'qinqiong', stageId: stageId || 'julu', roundsToWin: 2 };
    this.rematchWanted = false;
    this.peerRematchWanted = false;
    this.remoteState = null;
    this.brokerIdx = 0;
    this._connect(this.roomCode, 'host');
    return this.roomCode;
  }

  joinRoom(code, p2Id) {
    const clean = String(code || '').replace(/\D/g, '').slice(0, 6);
    if (clean.length < 4) {
      this.status = 'error';
      this.statusText = '请输入正确的 4~6 位房间号';
      return false;
    }
    this.role = 'guest';
    this.roomCode = clean;
    this.meta = { ...this.meta, p2Id: p2Id || 'qinqiong', roundsToWin: 2 };
    this.rematchWanted = false;
    this.peerRematchWanted = false;
    this.remoteState = null;
    this.brokerIdx = 0;
    this._connect(clean, 'guest');
    return true;
  }

  updateHostSelection(p1Id, stageId) {
    this.meta.p1Id = p1Id || this.meta.p1Id;
    this.meta.stageId = stageId || this.meta.stageId;
    if (this.role === 'host' && (this.status === 'waiting' || this.status === 'connected')) {
      this._publishRoom({ type: 'hostPing', p1Id: this.meta.p1Id, stageId: this.meta.stageId, roundsToWin: 2 });
    }
  }

  requestRematch() {
    if (this.status !== 'connected') return false;
    this.rematchWanted = true;
    this._publishRoom({ type: 'rematchReq', role: this.role });
    if (this.role === 'host' && this.peerRematchWanted) {
      this._triggerHostRematch();
    } else if (this.role === 'host') {
      // 房主主动点再战一局可直接通知双端同步重开 BO3，减少等待焦虑
      this._triggerHostRematch();
    } else {
      this.statusText = '已向房主发起再来一局（3局2胜）...';
    }
    return true;
  }

  _triggerHostRematch() {
    this.rematchWanted = false;
    this.peerRematchWanted = false;
    const payload = {
      type: 'matchStart',
      rematch: true,
      p1Id: this.meta.p1Id,
      p2Id: this.meta.p2Id,
      stageId: this.meta.stageId,
      roundsToWin: 2,
      seed: Math.floor(Math.random() * 1000000),
    };
    this._publishRoom(payload);
    if (this.onEvent) this.onEvent({ ...payload, role: this.role });
  }

  _clearTimers() {
    if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
    if (this.handshakeTimer) { clearInterval(this.handshakeTimer); this.handshakeTimer = null; }
    if (this.connectTimeout) { clearTimeout(this.connectTimeout); this.connectTimeout = null; }
  }

  _connect(roomCode, role) {
    this.close(true);
    this.status = 'connecting';
    this.mqttReady = false;
    this.mqttBuf = new Uint8Array(0);
    const targetUrl = this.transport === 'mqtt'
      ? PUBLIC_MQTT_BROKERS[this.brokerIdx % PUBLIC_MQTT_BROKERS.length]
      : this.wsUrl;

    this.statusText = role === 'host'
      ? `正在建立战局 ${roomCode}（3局2胜）...`
      : `正在连接房号 ${roomCode}...`;

    const tryFallbackOrError = (reason) => {
      if (this.transport === 'mqtt' && this.brokerIdx + 1 < PUBLIC_MQTT_BROKERS.length && this.status === 'connecting') {
        this.brokerIdx += 1;
        this._connect(roomCode, role);
        return;
      }
      if (this.status !== 'connected') {
        this.status = 'error';
        this.statusText = reason || '联机通道暂时不可达，请检查网络后重试';
      }
    };

    const onChannelSubscribed = () => {
      this.mqttReady = true;
      if (this.connectTimeout) { clearTimeout(this.connectTimeout); this.connectTimeout = null; }
      this.status = role === 'host' ? 'waiting' : 'connecting';
      this.statusText = role === 'host'
        ? `房间 ${roomCode} 已开启（3局2胜）· 点下方发微信/抖音链接邀战！`
        : `已进入频道 ${roomCode} · 正在与房主握手...`;

      // 周期握手确保谁先谁后进房都能 1 秒配对
      const doHandshake = () => {
        if (this.status === 'connected') return;
        if (role === 'host') {
          this._publishRoom({ type: 'hostPing', p1Id: this.meta.p1Id, stageId: this.meta.stageId, roundsToWin: 2 });
        } else {
          this._publishRoom({ type: 'guestJoin', p2Id: this.meta.p2Id, roundsToWin: 2 });
        }
      };
      doHandshake();
      this.handshakeTimer = setInterval(doHandshake, 1100);
    };

    const handleRoomJson = (rawText) => {
      let msg;
      try { msg = JSON.parse(rawText); } catch (_) { return; }
      if (!msg || msg.sid === this.clientId) return;
      this.lastPeerSeenAt = Date.now();

      if (msg.type === 'hostPing' && this.role === 'guest') {
        if (msg.p1Id) this.meta.p1Id = msg.p1Id;
        if (msg.stageId) this.meta.stageId = msg.stageId;
        if (this.status !== 'connected') {
          this._publishRoom({ type: 'guestJoin', p2Id: this.meta.p2Id, roundsToWin: 2 });
        }
      } else if (msg.type === 'guestJoin' && this.role === 'host') {
        if (msg.p2Id) this.meta.p2Id = msg.p2Id;
        this.status = 'connected';
        this.statusText = `好友已应战 · 房号 ${this.roomCode}（3局2胜开战！）`;
        if (this.handshakeTimer) { clearInterval(this.handshakeTimer); this.handshakeTimer = null; }
        const startMsg = {
          type: 'matchStart',
          p1Id: this.meta.p1Id,
          p2Id: this.meta.p2Id,
          stageId: this.meta.stageId,
          roundsToWin: 2,
          seed: Math.floor(Math.random() * 1000000),
        };
        this._publishRoom(startMsg);
        if (this.onEvent) this.onEvent({ ...startMsg, role: 'host' });
      } else if (msg.type === 'matchStart') {
        this.status = 'connected';
        if (msg.p1Id) this.meta.p1Id = msg.p1Id;
        if (msg.p2Id) this.meta.p2Id = msg.p2Id;
        if (msg.stageId) this.meta.stageId = msg.stageId;
        this.rematchWanted = false;
        this.peerRematchWanted = false;
        this.statusText = `已连接房主 · 房号 ${this.roomCode}（3局2胜）`;
        if (this.handshakeTimer) { clearInterval(this.handshakeTimer); this.handshakeTimer = null; }
        if (this.onEvent) this.onEvent({ ...msg, role: this.role });
      } else if (msg.type === 'ready') {
        // 兼容原生 server/relay.mjs 返回的 ready 事件
        this.status = 'connected';
        if (msg.p1Id) this.meta.p1Id = msg.p1Id;
        if (msg.p2Id) this.meta.p2Id = msg.p2Id;
        if (msg.stageId) this.meta.stageId = msg.stageId;
        this.statusText = `好友已就绪 · 房号 ${this.roomCode}（3局2胜）`;
        if (this.onEvent) this.onEvent({ type: 'matchStart', ...this.meta, role: this.role });
      } else if (msg.type === 'input' && msg.input) {
        const dst = this.remoteInput;
        dst.left = !!msg.input.left;
        dst.right = !!msg.input.right;
        dst.jump = !!msg.input.jump;
        dst.crouch = !!msg.input.crouch;
        dst.block = !!msg.input.block;
        dst.attackHeld = !!msg.input.attackHeld;
        if (msg.input.attackPressed) dst.attackPressed = true;
        if (msg.input.dashPressed) dst.dashPressed = true;
        if (msg.input.s1Pressed) dst.s1Pressed = true;
        if (msg.input.s2Pressed) dst.s2Pressed = true;
        if (msg.input.ultPressed) dst.ultPressed = true;
      } else if (msg.type === 'state' && this.role === 'guest') {
        this.remoteState = msg;
      } else if (msg.type === 'matchEnd' && this.role === 'guest') {
        if (this.onEvent) this.onEvent(msg);
      } else if (msg.type === 'rematchReq') {
        this.peerRematchWanted = true;
        if (this.role === 'host') {
          this._triggerHostRematch();
        } else if (this.onEvent) {
          this.onEvent(msg);
        }
      } else if (msg.type === 'peerLeft') {
        this.status = 'waiting';
        this.statusText = '好友已退出房间';
        if (this.onEvent) this.onEvent(msg);
      }
    };

    const handleOpen = () => {
      if (this.transport === 'mqtt') {
        this._sendRaw(encodeMqttConnect(this.clientId));
        this.pingTimer = setInterval(() => {
          if (this.mqttReady) this._sendRaw(new Uint8Array([0xc0, 0x00]));
        }, 24000);
      } else {
        this.mqttReady = true;
        if (this.connectTimeout) { clearTimeout(this.connectTimeout); this.connectTimeout = null; }
        this.status = role === 'host' ? 'waiting' : 'connecting';
        this.statusText = role === 'host'
          ? `房间 ${roomCode} 已开启（3局2胜）· 等待好友加入...`
          : `已进入 ${roomCode} · 同步中...`;
        this._publishRoom({ type: 'join', room: roomCode, role, ...this.meta });
      }
    };

    const handleRawMsg = (evt) => {
      const payload = evt && evt.data !== undefined ? evt.data : evt;
      if (this.transport === 'mqtt') {
        let chunk = null;
        if (payload instanceof ArrayBuffer) chunk = new Uint8Array(payload);
        else if (ArrayBuffer.isView(payload)) chunk = new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength);
        if (!chunk) return;
        this.mqttBuf = concatBytes(this.mqttBuf, chunk);
        this.mqttBuf = decodeMqttPackets(this.mqttBuf, (pkt) => {
          if (pkt.type === 'connack') {
            if (pkt.rc === 0) {
              this._sendRaw(encodeMqttSubscribe(1, `${TOPIC_PREFIX}${roomCode}`));
            } else {
              tryFallbackOrError('联机频道握手被拒绝，请重试');
            }
          } else if (pkt.type === 'suback') {
            onChannelSubscribed();
          } else if (pkt.type === 'publish') {
            handleRoomJson(pkt.text);
          }
        });
      } else {
        handleRoomJson(typeof payload === 'string' ? payload : '');
      }
    };

    const handleError = () => tryFallbackOrError('无法连接实时联机通道，请检查网络');
    const handleClose = () => {
      this._clearTimers();
      if (this.status === 'connected') {
        this.status = 'offline';
        this.statusText = '联机连接已断开';
      } else if (this.status === 'connecting') {
        tryFallbackOrError('连接超时，请重试');
      }
    };

    this.connectTimeout = setTimeout(() => {
      if (this.status === 'connecting' && !this.mqttReady) {
        try { if (this.socket && this.socket.close) this.socket.close(); } catch (_) {}
        tryFallbackOrError('连接超时，正在尝试备用线路...');
      }
    }, 5500);

    try {
      if (isWeChat && typeof wx.connectSocket === 'function') {
        this.isMiniSocket = true;
        const task = wx.connectSocket({
          url: targetUrl,
          protocols: this.transport === 'mqtt' ? ['mqtt'] : undefined,
        });
        this.socket = task;
        task.onOpen(handleOpen);
        task.onMessage(handleRawMsg);
        task.onError(handleError);
        task.onClose(handleClose);
      } else if (isDouyin && typeof tt.connectSocket === 'function') {
        this.isMiniSocket = true;
        const task = tt.connectSocket({
          url: targetUrl,
          protocols: this.transport === 'mqtt' ? ['mqtt'] : undefined,
        });
        this.socket = task;
        task.onOpen(handleOpen);
        task.onMessage(handleRawMsg);
        task.onError(handleError);
        task.onClose(handleClose);
      } else if (typeof WebSocket !== 'undefined') {
        this.isMiniSocket = false;
        const ws = this.transport === 'mqtt' ? new WebSocket(targetUrl, ['mqtt']) : new WebSocket(targetUrl);
        if (this.transport === 'mqtt') ws.binaryType = 'arraybuffer';
        this.socket = ws;
        ws.onopen = handleOpen;
        ws.onmessage = handleRawMsg;
        ws.onerror = handleError;
        ws.onclose = handleClose;
      } else {
        handleError();
      }
    } catch (_) {
      handleError();
    }
  }

  _sendRaw(data) {
    if (!this.socket) return;
    try {
      if (this.isMiniSocket) {
        const out = data instanceof Uint8Array ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data;
        this.socket.send({ data: out });
      } else if (this.socket.readyState === 1) {
        this.socket.send(data);
      }
    } catch (_) {}
  }

  _publishRoom(obj) {
    if (!this.socket || !this.roomCode) return;
    const body = JSON.stringify({ ...obj, sid: this.clientId, room: this.roomCode });
    if (this.transport === 'mqtt') {
      if (!this.mqttReady) return;
      this._sendRaw(encodeMqttPublish(`${TOPIC_PREFIX}${this.roomCode}`, body));
    } else {
      this._sendRaw(body);
    }
  }

  send(obj) {
    this._publishRoom(obj);
  }

  sendInput(input, nowMs) {
    if (this.status !== 'connected') return;
    const edge = input.attackPressed || input.dashPressed || input.s1Pressed || input.s2Pressed || input.ultPressed;
    if (!edge && nowMs - this.lastSendAt < 33) return;
    this.lastSendAt = nowMs;
    this._publishRoom({
      type: 'input',
      input: {
        left: !!input.left,
        right: !!input.right,
        jump: !!input.jump,
        crouch: !!input.crouch,
        block: !!input.block,
        attackHeld: !!input.attackHeld,
        attackPressed: !!input.attackPressed,
        dashPressed: !!input.dashPressed,
        s1Pressed: !!input.s1Pressed,
        s2Pressed: !!input.s2Pressed,
        ultPressed: !!input.ultPressed,
      },
    });
  }

  // 房主每 50ms（20Hz）向受邀好友广播权威战局快照，保证 3 局 2 胜双端零漂移！
  sendHostState(game, nowMs) {
    if (this.status !== 'connected' || this.role !== 'host') return;
    if (nowMs - this.lastStateSendAt < 50) return;
    this.lastStateSendAt = nowMs;
    const [p1, p2] = game.fighters;
    if (!p1 || !p2) return;
    const packF = (f) => [
      Math.round(f.x), Math.round(f.y), Math.round(f.vx), Math.round(f.vy),
      f.facing, Math.round(f.hp), Math.round(f.maxHp), Math.round(f.rage),
      f.state, +(f.stateTime || 0).toFixed(2), +(f.stateDur || 0).toFixed(2),
      f.comboCount || 0, f.shieldBuffTimer > 0 ? 1 : 0,
    ];
    this._publishRoom({
      type: 'state',
      ph: game.phase,
      t: +(game.timer || 0).toFixed(1),
      rd: game.round,
      w0: p1.wins || 0,
      w1: p2.wins || 0,
      bTxt: game.bannerText || '',
      bSub: game.bannerSub || '',
      f: [packF(p1), packF(p2)],
    });
  }

  sendMatchEnd(winnerSlot, w0, w1) {
    if (this.status !== 'connected' || this.role !== 'host') return;
    this._publishRoom({ type: 'matchEnd', winnerSlot, w0, w1 });
  }

  consumeRemoteState() {
    const s = this.remoteState;
    this.remoteState = null;
    return s;
  }

  consumeRemoteInput(target) {
    const r = this.remoteInput;
    target.left = r.left;
    target.right = r.right;
    target.jump = r.jump;
    target.crouch = r.crouch;
    target.block = r.block;
    target.attackHeld = r.attackHeld;
    if (r.attackPressed) { target.attackPressed = true; r.attackPressed = false; }
    if (r.dashPressed) { target.dashPressed = true; r.dashPressed = false; }
    if (r.s1Pressed) { target.s1Pressed = true; r.s1Pressed = false; }
    if (r.s2Pressed) { target.s2Pressed = true; r.s2Pressed = false; }
    if (r.ultPressed) { target.ultPressed = true; r.ultPressed = false; }
  }

  close(silent = false) {
    if (!silent && this.status === 'connected') {
      try { this._publishRoom({ type: 'peerLeft' }); } catch (_) {}
    }
    this._clearTimers();
    if (this.socket) {
      try {
        if (this.isMiniSocket) this.socket.close({});
        else this.socket.close();
      } catch (_) {}
      this.socket = null;
    }
    this.mqttReady = false;
    this.mqttBuf = new Uint8Array(0);
    this.remoteState = null;
    if (!silent) {
      this.status = 'idle';
      this.statusText = '未连接房间';
    }
  }
}
