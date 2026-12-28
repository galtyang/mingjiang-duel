// Lightweight native local-file image loader for WeChat/Douyin Mini Game (zero >500KB JS bloat)
const TITLE_CLASH_DATA_URI = "assets/title.jpg";
const HERO_ART_DATA_URIS = {
  "xiangyu": "assets/hero_xiangyu.jpg",
  "guanyu": "assets/hero_guanyu.jpg",
  "yuefei": "assets/hero_yuefei.jpg",
  "mulan": "assets/hero_mulan.jpg",
  "lvbu": "assets/hero_lvbu.jpg",
  "huoqubing": "assets/hero_huoqubing.jpg",
  "baiqi": "assets/hero_baiqi.jpg",
  "muguiying": "assets/hero_muguiying.jpg",
  "qinqiong": "assets/hero_qinqiong.jpg",
  "xinqiji": "assets/hero_xinqiji.jpg",
  "hanxin": "assets/hero_hanxin.jpg",
  "qijiguang": "assets/hero_qijiguang.jpg",
  "licunxiao": "assets/hero_licunxiao.jpg",
  "xuerengui": "assets/hero_xuerengui.jpg",
  "yangzaixing": "assets/hero_yangzaixing.jpg",
  "changyuchun": "assets/hero_changyuchun.jpg",
  "liguang": "assets/hero_liguang.jpg",
  "zhaokuangyin": "assets/hero_zhaokuangyin.jpg"
};
const HERO_FACE_FOCUS = {"xiangyu":{"cx":0.5,"cy":0.33,"span":0.44},"guanyu":{"cx":0.52,"cy":0.3,"span":0.42},"yuefei":{"cx":0.5,"cy":0.32,"span":0.42},"mulan":{"cx":0.5,"cy":0.31,"span":0.42},"lvbu":{"cx":0.5,"cy":0.34,"span":0.42},"huoqubing":{"cx":0.5,"cy":0.31,"span":0.42},"baiqi":{"cx":0.5,"cy":0.31,"span":0.42},"muguiying":{"cx":0.5,"cy":0.31,"span":0.42},"qinqiong":{"cx":0.5,"cy":0.33,"span":0.42},"xinqiji":{"cx":0.52,"cy":0.28,"span":0.36},"hanxin":{"cx":0.54,"cy":0.27,"span":0.36},"qijiguang":{"cx":0.5,"cy":0.31,"span":0.42},"licunxiao":{"cx":0.48,"cy":0.35,"span":0.44},"xuerengui":{"cx":0.56,"cy":0.31,"span":0.4},"yangzaixing":{"cx":0.5,"cy":0.31,"span":0.42},"changyuchun":{"cx":0.5,"cy":0.35,"span":0.42},"liguang":{"cx":0.48,"cy":0.28,"span":0.42},"zhaokuangyin":{"cx":0.5,"cy":0.29,"span":0.4}};

const _imgCache = {};

function _createNativeImage() {
  if (typeof tt !== 'undefined' && typeof tt.createImage === 'function') return tt.createImage();
  if (typeof wx !== 'undefined' && typeof wx.createImage === 'function') return wx.createImage();
  if (typeof Image !== 'undefined') return new Image();
  return null;
}

function _loadImage(key, relPath) {
  if (!relPath) return null;
  const cached = _imgCache[key];
  if (cached) {
    return cached._ready ? cached : null;
  }
  const img = _createNativeImage();
  if (!img) return null;
  img._ready = false;
  img.onload = function () {
    img._ready = true;
  };
  img.onerror = function (err) {
    img._ready = false;
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[artAssets] image load failed:', relPath, err);
    }
  };
  img.src = relPath;
  if (img.complete && (img.naturalWidth > 0 || img.width > 0)) {
    img._ready = true;
  }
  _imgCache[key] = img;
  return img._ready ? img : null;
}

function getTitleArtImage() {
  return _loadImage('__title__', TITLE_CLASH_DATA_URI);
}

function getHeroArtImage(id) {
  const p = HERO_ART_DATA_URIS[id];
  return p ? _loadImage('hero_' + id, p) : null;
}

function hasHeroArt(id) {
  return !!HERO_ART_DATA_URIS[id];
}

// 预加载首页主视觉与常用武将头像（原生本地文件极速零卡顿）
if (_createNativeImage()) {
  getTitleArtImage();
  Object.keys(HERO_ART_DATA_URIS).forEach(function (id) { getHeroArtImage(id); });
}

module.exports = {
  TITLE_CLASH_DATA_URI,
  HERO_ART_DATA_URIS,
  HERO_FACE_FOCUS,
  getTitleArtImage,
  getHeroArtImage,
  hasHeroArt,
};
