// WeChat Mini Game & Web 1v1 Friend Room Client
// Supports wx.shareAppMessage invites, wx.getLaunchOptionsSync deep-links,
// and real-time WebSocket input/state relay (with configurable WSS endpoint).

import { isWeChat, saveLocal, loadLocal } from '../platform/adapter.js';

export const DEFAULT_WS_URL = 'wss://your-relay-server.example.com/ws';

function genRoomCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export class FriendRoomClient {
  constructor() {
    this.wsUrl = loadLocal('mingjiang_ws_url', DEFAULT_WS_URL);
    this.status = 'idle'; // idle | connecting | waiting | connected | offline | error
    this.statusText = '未连接房间';
    this.roomCode = '';
    this.role = null; // 'host' (P1) | 'guest' (P2)
    this.socket = null;
    this.isWxSocket = false;
    this.remoteInput = {
      left: false,
      right: false,
      jump: false,
      block: false,
      attackPressed: false,
      attackHeld: false,
      dashPressed: false,
      s1Pressed: false,
      s2Pressed: false,
      ultPressed: false,
    };
    this.onEvent = null; // callback({ type, ... })
    this.lastSendAt = 0;

    this._bindWeChatShare();
  }

  setServerUrl(url) {
    this.wsUrl = (url || '').trim() || DEFAULT_WS_URL;
    saveLocal('mingjiang_ws_url', this.wsUrl);
  }

  getLaunchRoom() {
    try {
      if (isWeChat && typeof wx.getLaunchOptionsSync === 'function') {
        const opt = wx.getLaunchOptionsSync();
        if (opt && opt.query && opt.query.room) return opt.query;
      }
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const room = params.get('room');
        if (room) {
          return {
            room,
            p1: params.get('p1') || undefined,
            stage: params.get('stage') || undefined,
          };
        }
      }
    } catch (_) {}
    return null;
  }

  _bindWeChatShare() {
    if (!isWeChat) return;
    try {
      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      }
      if (typeof wx.onShareAppMessage === 'function') {
        wx.onShareAppMessage(() => ({
          title: this.roomCode
            ? `【名将破阵】来战！房间号 ${this.roomCode}，敢接我一招？`
            : '【名将破阵】选古代历史名将 1v1 痛快决斗！',
          query: this.roomCode ? `room=${this.roomCode}` : '',
        }));
      }
      if (typeof wx.onShow === 'function') {
        wx.onShow((res) => {
          if (res && res.query && res.query.room && this.onEvent) {
            this.onEvent({ type: 'inviteQuery', query: res.query });
          }
        });
      }
    } catch (_) {}
  }

  shareInvite(p1Name, stageName) {
    const code = this.roomCode || genRoomCode();
    this.roomCode = code;
    const title = `【名将破阵】我以${p1Name}镇守${stageName}，房号 ${code}，速来1v1决战！`;
    const query = `room=${code}`;

    if (isWeChat && typeof wx.shareAppMessage === 'function') {
      try {
        wx.shareAppMessage({ title, query });
        this.statusText = `已拉起微信好友邀请（房号 ${code}）`;
        return { ok: true, mode: 'wechat', code };
      } catch (_) {}
    }

    // Web clipboard fallback for testing or sharing link in WeChat chat
    try {
      const shareUrl = typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?room=${code}`
        : `room=${code}`;
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(`${title}\n${shareUrl}`).catch(() => {});
      }
      this.statusText = `已复制邀请口令（房号 ${code}）`;
      return { ok: true, mode: 'clipboard', code, shareUrl };
    } catch (_) {}
    return { ok: false, code };
  }

  createRoom(p1Id, stageId) {
    this.role = 'host';
    this.roomCode = genRoomCode();
    this._connect(this.roomCode, 'host', { p1Id, stageId });
  }

  joinRoom(code, p2Id) {
    const clean = String(code || '').replace(/\D/g, '').slice(0, 6);
    if (!clean) {
      this.status = 'error';
      this.statusText = '请输入正确的4位房间号';
      return false;
    }
    this.role = 'guest';
    this.roomCode = clean;
    this._connect(clean, 'guest', { p2Id });
    return true;
  }

  _connect(roomCode, role, meta) {
    this.close();
    const isPlaceholder = this.wsUrl.includes('example.com');
    if (isPlaceholder) {
      this.status = 'waiting';
      this.statusText = `演示房号 ${roomCode} 已就绪（部署 server/relay.mjs 后可跨设备联机）`;
      return;
    }

    this.status = 'connecting';
    this.statusText = `正在连接战局 ${roomCode}...`;

    const handleOpen = () => {
      this.status = role === 'host' ? 'waiting' : 'connecting';
      this.statusText = role === 'host' ? `房号 ${roomCode} · 等待好友加入...` : `已进入 ${roomCode} · 同步中...`;
      this.send({ type: 'join', room: roomCode, role, ...meta });
    };

    const handleMsg = (raw) => {
      let msg;
      try { msg = JSON.parse(typeof raw === 'string' ? raw : raw.data); } catch (_) { return; }
      if (!msg) return;
      if (msg.type === 'ready') {
        this.status = 'connected';
        this.statusText = `好友已就绪 · 房号 ${roomCode}`;
      } else if (msg.type === 'input' && msg.input) {
        const dst = this.remoteInput;
        dst.left = !!msg.input.left;
        dst.right = !!msg.input.right;
        dst.jump = !!msg.input.jump;
        dst.block = !!msg.input.block;
        dst.attackHeld = !!msg.input.attackHeld;
        if (msg.input.attackPressed) dst.attackPressed = true;
        if (msg.input.dashPressed) dst.dashPressed = true;
        if (msg.input.s1Pressed) dst.s1Pressed = true;
        if (msg.input.s2Pressed) dst.s2Pressed = true;
        if (msg.input.ultPressed) dst.ultPressed = true;
      } else if (msg.type === 'peerLeft') {
        this.status = 'waiting';
        this.statusText = '好友已离开房间';
      }
      if (this.onEvent) this.onEvent(msg);
    };

    const handleError = () => {
      this.status = 'error';
      this.statusText = '无法连接联机服务器，请检查地址或网络';
    };

    const handleClose = () => {
      if (this.status === 'connected' || this.status === 'connecting') {
        this.status = 'offline';
        this.statusText = '连接已断开';
      }
    };

    try {
      if (isWeChat && typeof wx.connectSocket === 'function') {
        this.isWxSocket = true;
        const task = wx.connectSocket({ url: this.wsUrl });
        this.socket = task;
        task.onOpen(handleOpen);
        task.onMessage(handleMsg);
        task.onError(handleError);
        task.onClose(handleClose);
      } else if (typeof WebSocket !== 'undefined') {
        this.isWxSocket = false;
        const ws = new WebSocket(this.wsUrl);
        this.socket = ws;
        ws.onopen = handleOpen;
        ws.onmessage = handleMsg;
        ws.onerror = handleError;
        ws.onclose = handleClose;
      } else {
        handleError();
      }
    } catch (_) {
      handleError();
    }
  }

  send(obj) {
    if (!this.socket) return;
    const data = JSON.stringify(obj);
    try {
      if (this.isWxSocket) {
        this.socket.send({ data });
      } else if (this.socket.readyState === 1) {
        this.socket.send(data);
      }
    } catch (_) {}
  }

  sendInput(input, nowMs) {
    if (this.status !== 'connected') return;
    // Always flush edge-triggered buttons immediately; throttle held movement to ~30Hz
    const edge = input.attackPressed || input.dashPressed || input.s1Pressed || input.s2Pressed || input.ultPressed;
    if (!edge && nowMs - this.lastSendAt < 32) return;
    this.lastSendAt = nowMs;
    this.send({ type: 'input', room: this.roomCode, input });
  }

  consumeRemoteInput(target) {
    const r = this.remoteInput;
    target.left = r.left;
    target.right = r.right;
    target.jump = r.jump;
    target.block = r.block;
    target.attackHeld = r.attackHeld;
    if (r.attackPressed) { target.attackPressed = true; r.attackPressed = false; }
    if (r.dashPressed) { target.dashPressed = true; r.dashPressed = false; }
    if (r.s1Pressed) { target.s1Pressed = true; r.s1Pressed = false; }
    if (r.s2Pressed) { target.s2Pressed = true; r.s2Pressed = false; }
    if (r.ultPressed) { target.ultPressed = true; r.ultPressed = false; }
  }

  close() {
    if (!this.socket) return;
    try {
      if (this.isWxSocket) this.socket.close({});
      else this.socket.close();
    } catch (_) {}
    this.socket = null;
    this.status = 'idle';
  }
}
