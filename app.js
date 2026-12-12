/* ============================================================
   Work Badge Studio —— 自由画布式工牌编辑器
   · 插入文本 / 图片 / 二维码，任意拖动、缩放、显隐、删除
   · 背景支持自定义图片（铺满 / 完整 / 平铺）、背景色、蒙版、模糊
   · 一键导出 480 × 800 PNG
   ============================================================ */
(function () {
  'use strict';

  /* ------------------------------------------------------------
     错误提示：只提示"能定位、能处理"的错误。
     Safari 对跨域脚本只会给出 "Script error."（多为浏览器扩展 / 旧缓存页面
     注入的第三方脚本），这类错误跟本站无关也无法排查，只写控制台，
     不再糊用户一脸红条。
     ------------------------------------------------------------ */
  var errTimer = 0;
  function showErr(text) {
    var box = document.getElementById('jsErr');
    var msg = document.getElementById('jsErrMsg');
    if (!box || !msg) return;
    msg.textContent = text;
    box.classList.add('show');
    clearTimeout(errTimer);
    errTimer = setTimeout(function () { box.classList.remove('show'); }, 9000);
  }
  function hideErr() {
    var box = document.getElementById('jsErr');
    if (box) box.classList.remove('show');
  }

  window.addEventListener('error', function (ev) {
    var raw = ev.message || '';
    var file = ev.filename || '';
    /* 资源加载失败（script / link 在捕获阶段才能拿到） */
    if (!raw && ev.target && ev.target.tagName) {
      var tag = ev.target.tagName;
      if (tag === 'SCRIPT' || tag === 'LINK') {
        showErr('页面资源加载失败，请刷新重试（' + (ev.target.src || ev.target.href || '') + '）');
      }
      return;
    }
    /* 第三方脚本 / 浏览器扩展：不可定位，静默 */
    if (!raw || raw === 'Script error.' || !file) {
      if (window.console) console.debug('[work-badge] 已忽略不可定位的脚本错误：', raw || ev);
      return;
    }
    showErr('脚本出错：' + raw + '（' + String(file).split('/').pop() + ':' + (ev.lineno || 0) + '）');
  }, true);

  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    var m = r && r.message ? r.message : String(r || '');
    if (!m || m === 'Script error.') return;
    showErr('操作未完成：' + m);
  });

  var $ = function (id) { return document.getElementById(id); };
  var CANVAS = { w: 480, h: 800 };
  var clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  var seq = 0;
  function uid() { seq += 1; return 'n' + seq; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var FONTS = {
    sans: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
    serif: 'Georgia, "Times New Roman", "Songti SC", serif',
    mono: '"SF Mono", Menlo, Consolas, "Courier New", monospace'
  };

  /* ---------------- 示例头像 ---------------- */
  var SAMPLES = [
    { emoji: '🐱', c1: '#fde6c8', c2: '#f3c98a' },
    { emoji: '🐶', c1: '#d9e9ff', c2: '#a9c9f5' },
    { emoji: '🦊', c1: '#ffe0d6', c2: '#f4a98f' },
    { emoji: '🐼', c1: '#e8ecef', c2: '#b9c4cc' }
  ];
  function sampleSvg(s) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + s.c1 + '"/><stop offset="1" stop-color="' + s.c2 + '"/>' +
      '</linearGradient></defs><rect width="320" height="320" fill="url(#g)"/>' +
      '<text x="160" y="205" font-size="150" text-anchor="middle">' + s.emoji + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* 默认头像占位图（人像剪影） */
  var AVATAR_PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">' +
    '<rect width="200" height="200" fill="#e6eeeb"/>' +
    '<circle cx="100" cy="76" r="33" fill="#aab8b2"/>' +
    '<path d="M34 196c0-38 30-64 66-64s66 26 66 64z" fill="#aab8b2"/>' +
    '</svg>');

  /* ---------------- 状态 ---------------- */
  var state = {
    bg: { color: '', image: null, processed: null, fit: 'cover', veil: 0, blur: 0 },
    items: [],
    selected: null
  };
  var viewScale = 1;
  var itemEls = {};

  var badge = $('badge');
  var zoom = $('previewZoom');
  var selBox = $('selBox');
  var itemsLayer = $('itemsLayer');

  /* ---------------- 初始示例布局（对齐参考墨水屏工牌） ---------------- */
  function starterItems() {
    return [
      { id: uid(), type: 'text', x: 24, y: 186, font: 66, weight: 700, color: '#17191b',
        align: 'left', family: 'sans', lh: 1.25, text: '小胡小胡', opacity: 1, visible: true },
      { id: uid(), type: 'avatar', x: 302, y: 200, w: 118, h: 118, src: AVATAR_PLACEHOLDER,
        shape: 'circle', radius: 12, lockAspect: true, opacity: 1, visible: true },
      { id: uid(), type: 'text', x: 24, y: 410, font: 22, weight: 500, color: '#2b2f31',
        align: 'left', family: 'sans', lh: 1.4, text: '电话: 13888888888\n邮箱: 12345@qq.com',
        opacity: 1, visible: true },
      { id: uid(), type: 'text', x: 24, y: 723, font: 23, weight: 500, color: '#2b2f31',
        align: 'left', family: 'sans', lh: 1.25, text: 'https://xhxh.vip', opacity: 1, visible: true },
      { id: uid(), type: 'qr', x: 276, y: 573, w: 172, h: 172, mode: 'generated',
        text: 'https://xhxh.vip', custom: null, fg: '#141618', bg: '#ffffff',
        margin: 2, radius: 0, lockAspect: true, opacity: 1, visible: true }
    ];
  }

  /* ---------------- 二维码 ---------------- */
  var qrCache = {};
  function qrData(it) {
    if (it.mode === 'custom' && it.custom) return it.custom;
    var key = [it.text, it.fg, it.bg, it.margin].join('|');
    if (qrCache[key]) return qrCache[key];
    try {
      var qr = qrcode(0, 'M');
      qr.addData(it.text || ' ');
      qr.make();
      var n = qr.getModuleCount(), m = it.margin || 0, cell = 10, size = (n + m * 2) * cell;
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var ctx = c.getContext('2d');
      ctx.fillStyle = it.bg || '#fff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = it.fg || '#000';
      for (var r = 0; r < n; r++) {
        for (var col = 0; col < n; col++) {
          if (qr.isDark(r, col)) ctx.fillRect((col + m) * cell, (r + m) * cell, cell, cell);
        }
      }
      var url = c.toDataURL('image/png');
      qrCache[key] = url;
      return url;
    } catch (e) {
      console.warn('QR build failed', e);
      return '';
    }
  }

  /* ---------------- 小工具 ---------------- */
  function byId(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }
  function clampPos(it) {
    if (it.w != null) it.x = Math.round(clamp(it.x, 0, Math.max(0, CANVAS.w - it.w)));
    if (it.h != null) it.y = Math.round(clamp(it.y, 0, Math.max(0, CANVAS.h - it.h)));
  }
  function typeName(t) {
    return t === 'text' ? '文本' : (t === 'avatar' ? '头像' : (t === 'image' ? '图片' : '二维码'));
  }
  function labelOf(it) {
    if (it.type === 'text') {
      var s = (it.text || '').replace(/\s+/g, ' ').trim();
      return s.length > 14 ? s.slice(0, 14) + '…' : (s || '空文本');
    }
    return typeName(it.type);
  }

  /* 在画布上找一个不与现有部件重叠的位置；多个空位时取最靠近画布中心的 */
  function freeSpot(w, h, excludeId) {
    var gaps = 14, stepX = 24, stepY = 24;
    var maxX = Math.max(gaps, CANVAS.w - w - gaps);
    var maxY = Math.max(gaps, CANVAS.h - h - gaps);
    var cx = CANVAS.w / 2, cy = CANVAS.h / 2;
    var rects = [];
    state.items.forEach(function (it) {
      if (it.id === excludeId || it.visible === false) return;
      var r = rectOf(it);
      // 外扩 10px，保证新部件不会紧贴已有部件
      rects.push({ x: r.x - 10, y: r.y - 10, w: r.w + 20, h: r.h + 20 });
    });

    var best = null;
    for (var y = gaps; y <= maxY; y += stepY) {
      for (var x = gaps; x <= maxX; x += stepX) {
        var overlap = 0;
        for (var i = 0; i < rects.length; i++) {
          var r = rects[i];
          var ix = Math.min(x + w, r.x + r.w) - Math.max(x, r.x);
          var iy = Math.min(y + h, r.y + r.h) - Math.max(y, r.y);
          if (ix > 0 && iy > 0) overlap += ix * iy;
        }
        // 重叠面积权重远大于距离，保证"有空白就绝不压人"
        var score = overlap * 1000 + Math.abs(x + w / 2 - cx) + Math.abs(y + h / 2 - cy);
        if (!best || score < best.score) best = { x: Math.round(x), y: Math.round(y), score: score, overlap: overlap };
        if (overlap === 0 && Math.abs(x + w / 2 - cx) < stepX && Math.abs(y + h / 2 - cy) < stepY) {
          return { x: Math.round(x), y: Math.round(y) };
        }
      }
    }
    return best ? { x: best.x, y: best.y } : { x: gaps, y: gaps };
  }

  /* 窄屏时把画布滚进视野，避免"看不到刚插入的东西" */
  function revealCanvas() {
    if (window.innerWidth > 960) return;
    var stage = $('stage');
    if (!stage) return;
    var r = stage.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) {
      try { stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { stage.scrollIntoView(); }
    }
  }

  /* ---------------- 渲染单个部件 ---------------- */
  function styleItem(it) {
    var el = itemEls[it.id];
    if (!el) return;
    el.style.display = it.visible === false ? 'none' : '';
    el.style.left = it.x + 'px';
    el.style.top = it.y + 'px';
    el.style.opacity = (it.opacity == null ? 1 : it.opacity);
    var inner = el.firstChild;
    if (!inner) return;

    if (it.type === 'text') {
      el.style.width = 'auto';
      el.style.height = 'auto';
      el.style.maxWidth = Math.max(24, CANVAS.w - it.x) + 'px';
      inner.style.fontSize = it.font + 'px';
      inner.style.fontWeight = it.weight;
      inner.style.fontFamily = FONTS[it.family] || FONTS.sans;
      inner.style.color = it.color;
      inner.style.textAlign = it.align || 'left';
      inner.style.lineHeight = (it.lh || 1.25);
      if (inner.textContent !== (it.text || '')) inner.textContent = it.text || '';
      return;
    }

    el.style.width = it.w + 'px';
    el.style.height = it.h + 'px';

    if (it.type === 'image' || it.type === 'avatar') {
      if (it.type === 'avatar') {
        inner.style.borderRadius = it.shape === 'circle' ? '50%'
          : (it.shape === 'round' ? (it.radius || 12) + 'px' : '0px');
      } else {
        inner.style.borderRadius = (it.radius || 0) + 'px';
      }
      inner.style.backgroundImage = it.src ? 'url("' + it.src + '")' : 'none';
      inner.className = 'item-inner' + (it.fit === 'contain' ? ' is-contain' : (it.fit === 'fill' ? ' is-fill' : ''));
      return;
    }

    inner.style.borderRadius = (it.radius || 0) + 'px';
    var img = inner.querySelector('img');
    if (img) {
      var src = qrData(it);
      if (img.getAttribute('src') !== src) img.src = src;
    }
  }

  function renderItems() {
    itemsLayer.innerHTML = '';
    itemEls = {};
    state.items.forEach(function (it) {
      var el = document.createElement('div');
      el.className = 'item item-' + it.type;
      el.dataset.id = it.id;
      var inner = document.createElement('div');
      inner.className = 'item-inner';
      el.appendChild(inner);
      if (it.type === 'qr') {
        var img = document.createElement('img');
        img.alt = '二维码';
        img.draggable = false;
        inner.appendChild(img);
      }
      el.addEventListener('pointerdown', onItemDown);
      itemsLayer.appendChild(el);
      itemEls[it.id] = el;
      styleItem(it);
    });
    syncSelection();
    buildLayers();
  }

  /* ---------------- 选区 ---------------- */
  function rectOf(it) {
    if (it.type === 'text') {
      var el = itemEls[it.id];
      var w = el ? el.offsetWidth : 0;
      var h = el ? el.offsetHeight : 0;
      return { x: it.x, y: it.y, w: Math.max(w, 14), h: Math.max(h, 14) };
    }
    return { x: it.x, y: it.y, w: it.w, h: it.h };
  }

  function syncSelection() {
    Object.keys(itemEls).forEach(function (k) {
      itemEls[k].classList.toggle('selected', k === state.selected);
    });
    var it = byId(state.selected);
    if (!it || it.visible === false) {
      selBox.style.display = 'none';
      return;
    }
    var r = rectOf(it);
    selBox.style.display = 'block';
    selBox.style.left = r.x + 'px';
    selBox.style.top = r.y + 'px';
    selBox.style.width = r.w + 'px';
    selBox.style.height = r.h + 'px';
  }

  function select(id) {
    state.selected = id;
    syncSelection();
    buildProps();
    buildLayers();
    // 手机上选中部件时自动切到「部件」标签，属性面板直接可见
    if (id && isMobile()) {
      if (document.body.getAttribute('data-tab') !== 'items') setTab('items');
      setTimeout(scrollPanelToProps, 30);
    }
  }

  /* ---------------- 拖动 / 缩放 ---------------- */
  var drag = null;

  function onItemDown(e) {
    if (e.button !== 0) return;
    var id = e.currentTarget.dataset.id;
    var it = byId(id);
    if (!it) return;
    select(id);
    drag = { mode: 'move', id: id, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y };
    e.currentTarget.classList.add('dragging');
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    e.stopPropagation();
    e.preventDefault();
  }

  function onMove(e) {
    if (!drag) return;
    var it = byId(drag.id);
    if (!it) return;
    var dx = (e.clientX - drag.sx) / viewScale;
    var dy = (e.clientY - drag.sy) / viewScale;
    if (drag.mode === 'move') {
      var r = rectOf(it);
      it.x = Math.round(clamp(drag.ox + dx, 0, Math.max(0, CANVAS.w - r.w)));
      it.y = Math.round(clamp(drag.oy + dy, 0, Math.max(0, CANVAS.h - r.h)));
      styleItem(it);
      syncSelection();
      refreshNumbers();
    } else {
      doResize(it, dx, dy);
    }
  }

  function onUp() {
    if (drag) {
      var el = itemEls[drag.id];
      if (el) el.classList.remove('dragging');
      drag = null;
    }
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
  }

  function startResize(e, handle) {
    var it = byId(state.selected);
    if (!it) return;
    drag = {
      mode: 'resize', id: it.id, handle: handle,
      sx: e.clientX, sy: e.clientY, rect: rectOf(it), baseFont: it.font
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  }

  function doResize(it, dx, dy) {
    var h = drag.handle, r = drag.rect;

    if (it.type === 'text') {
      var dir = (h === 'nw' || h === 'ne') ? -1 : 1;
      it.font = Math.round(clamp(drag.baseFont + dir * dy * 0.6, 6, 160));
      styleItem(it);
      syncSelection();
      refreshNumbers();
      return;
    }

    var nw, nh;
    if (h === 'se') { nw = r.w + dx; nh = r.h + dy; }
    else if (h === 'nw') { nw = r.w - dx; nh = r.h - dy; }
    else if (h === 'ne') { nw = r.w + dx; nh = r.h - dy; }
    else { nw = r.w - dx; nh = r.h + dy; }

    nw = clamp(nw, 20, CANVAS.w);
    nh = clamp(nh, 20, CANVAS.h);

    var locked = it.type === 'qr' || it.lockAspect !== false;
    if (locked && r.w > 0 && r.h > 0) {
      var ratio = r.h / r.w;
      var s = Math.abs(nw - r.w) >= Math.abs(nh - r.h) ? nw : nh / ratio;
      nw = clamp(s, 20, CANVAS.w);
      nh = nw * ratio;
      if (nh > CANVAS.h) { nh = CANVAS.h; nw = nh / ratio; }
    }

    var nx = (h === 'nw' || h === 'sw') ? r.x + (r.w - nw) : r.x;
    var ny = (h === 'nw' || h === 'ne') ? r.y + (r.h - nh) : r.y;

    it.w = Math.round(nw);
    it.h = Math.round(nh);
    it.x = Math.round(clamp(nx, 0, Math.max(0, CANVAS.w - it.w)));
    it.y = Math.round(clamp(ny, 0, Math.max(0, CANVAS.h - it.h)));
    styleItem(it);
    syncSelection();
    refreshNumbers();
  }

  /* ---------------- 属性面板 ---------------- */
  function rangeRow(id, label, val, min, max, outId) {
    return '<div class="slider-field"><label>' + label + ' <output id="' + outId + '">' + val + '</output></label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" value="' + val + '" /></div>';
  }
  function colorRow(id, label, val) {
    return '<div class="field"><label>' + label + '</label><div class="color-inline">' +
      '<input type="color" id="' + id + '" value="' + (val || '#000000') + '" /></div></div>';
  }
  function bindRange(id, outId, fn) {
    var inp = $(id);
    if (!inp) return;
    inp.addEventListener('input', function (e) {
      var v = parseInt(e.target.value, 10);
      fn(v);
      if (outId && $(outId)) $(outId).textContent = v;
    });
  }
  function bindColor(id, fn) {
    var inp = $(id);
    if (!inp) return;
    inp.addEventListener('input', function (e) { fn(e.target.value); });
  }
  function bindSeg(wrapId, attr, current, fn) {
    var wrap = $(wrapId);
    if (!wrap) return;
    var btns = Array.prototype.slice.call(wrap.querySelectorAll('button'));
    btns.forEach(function (b) {
      b.classList.toggle('active', b.getAttribute(attr) === current);
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        fn(b.getAttribute(attr));
      });
    });
  }

  function buildProps() {
    var body = $('propsBody');
    var it = byId(state.selected);
    if (!it) {
      body.innerHTML = '<p class="props-empty">点击画布中的部件进行编辑，或用上方「插入部件」添加文本 / 图片 / 二维码。<br />拖动移动 · 拖四角缩放 · 方向键微调 · Delete 删除。</p>';
      return;
    }

    var html = '<div class="props-head"><span class="tag">' + typeName(it.type) + '</span>' +
      '<span class="hint" style="margin:0" id="pPos">x ' + it.x + ' · y ' + it.y + '</span></div>';

    if (it.type === 'text') {
      html += '<div class="field"><label>文本内容</label><textarea id="pText" rows="2">' + esc(it.text) + '</textarea></div>';
      html += rangeRow('pFont', '字号', it.font, 6, 160, 'pFontOut');
      html += rangeRow('pLh', '行距', Math.round((it.lh || 1.25) * 100), 100, 240, 'pLhOut');
      html += '<div class="field-row">' +
        '<div class="field"><label>字重</label><select id="pWeight">' +
        [['300', '细'], ['400', '常规'], ['600', '中粗'], ['700', '粗体'], ['800', '特粗']].map(function (o) {
          return '<option value="' + o[0] + '"' + (String(it.weight) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></div>' +
        '<div class="field"><label>字体</label><select id="pFamily">' +
        [['sans', '无衬线'], ['serif', '衬线'], ['mono', '等宽']].map(function (o) {
          return '<option value="' + o[0] + '"' + (it.family === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></div></div>';
      html += '<div class="field"><label>对齐方式</label><div class="seg" id="pAlign">' +
        '<button data-align="left" type="button">左</button>' +
        '<button data-align="center" type="button">中</button>' +
        '<button data-align="right" type="button">右</button></div></div>';
      html += colorRow('pColor', '文字颜色', it.color);
    }

    if (it.type === 'image') {
      html += '<label class="btn btn-soft btn-block btn-sm" id="pReplace" for="filePicker">替换图片</label>';
      html += '<div class="field" style="margin-top:13px"><label>填充方式</label><div class="seg" id="pFit">' +
        '<button data-fit="cover" type="button">铺满</button>' +
        '<button data-fit="contain" type="button">完整</button>' +
        '<button data-fit="fill" type="button">拉伸</button></div></div>';
      html += rangeRow('pRadius', '圆角', it.radius || 0, 0, 240, 'pRadiusOut');
      html += rangeRow('pW', '宽度', it.w, 20, CANVAS.w, 'pWOut');
      html += rangeRow('pH', '高度', it.h, 20, CANVAS.h, 'pHOut');
      html += '<div class="toggle-field"><label>锁定比例</label><label class="switch">' +
        '<input type="checkbox" id="pLock"' + (it.lockAspect === false ? '' : ' checked') + ' /><span></span></label></div>';
    }

    if (it.type === 'avatar') {
      html += '<label class="btn btn-soft btn-block btn-sm" id="pReplace" for="filePicker">上传 / 替换头像</label>';
      html += '<div class="field" style="margin-top:13px"><label>形状</label><div class="seg" id="pShape">' +
        '<button data-shape="circle" type="button">圆形</button>' +
        '<button data-shape="round" type="button">圆角</button>' +
        '<button data-shape="square" type="button">方形</button></div></div>';
      if (it.shape === 'round') {
        html += rangeRow('pRadius', '圆角大小', it.radius || 12, 0, 120, 'pRadiusOut');
      }
      html += rangeRow('pSize', '尺寸', it.w, 40, 400, 'pSizeOut');
    }

    if (it.type === 'qr') {
      html += '<div class="field"><label>生成方式</label><div class="seg" id="pQrMode">' +
        '<button data-mode="generated" type="button">自动生成</button>' +
        '<button data-mode="custom" type="button">自定义图片</button></div></div>';
      html += '<div class="field"><label>二维码内容</label><input type="text" id="pQrText" value="' + esc(it.text) + '" /></div>';
      html += '<label class="btn btn-soft btn-block btn-sm" id="pQrUpload" for="filePicker">上传图片替换二维码</label>';
      html += '<div class="field-row" style="margin-top:13px">' +
        '<div class="field"><label>前景色</label><input type="color" id="pQrFg" value="' + it.fg + '" /></div>' +
        '<div class="field"><label>背景色</label><input type="color" id="pQrBg" value="' + it.bg + '" /></div></div>';
      html += rangeRow('pMargin', '留白', it.margin, 0, 8, 'pMarginOut');
      html += rangeRow('pSize', '尺寸', it.w, 40, 400, 'pSizeOut');
    }

    html += '<div class="props-sep"></div>' +
      '<div class="toggle-field"><label>显示该部件</label><label class="switch">' +
      '<input type="checkbox" id="pVis"' + (it.visible === false ? '' : ' checked') + ' /><span></span></label></div>' +
      rangeRow('pOpacity', '不透明度', Math.round((it.opacity == null ? 1 : it.opacity) * 100), 10, 100, 'pOpacityOut') +
      '<button class="btn btn-ghost btn-block btn-sm danger" id="pDelete" type="button">删除该部件</button>';

    body.innerHTML = html;

    /* --- 文本 --- */
    if (it.type === 'text') {
      $('pText').addEventListener('input', function (e) {
        it.text = e.target.value;
        styleItem(it); syncSelection(); buildLayers();
      });
      bindRange('pFont', 'pFontOut', function (v) {
        it.font = v; styleItem(it); syncSelection();
      });
      bindRange('pLh', 'pLhOut', function (v) {
        it.lh = v / 100; styleItem(it); syncSelection();
      });
      $('pWeight').addEventListener('change', function (e) {
        it.weight = parseInt(e.target.value, 10); styleItem(it); syncSelection();
      });
      $('pFamily').addEventListener('change', function (e) {
        it.family = e.target.value; styleItem(it); syncSelection();
      });
      bindSeg('pAlign', 'data-align', it.align, function (v) {
        it.align = v; styleItem(it); syncSelection();
      });
      bindColor('pColor', function (v) { it.color = v; styleItem(it); });
    }

    /* --- 图片 --- */
    if (it.type === 'image') {
      $('pReplace').addEventListener('click', function () {
        pendingUpload = function (url) { it.src = url; styleItem(it); toast('图片已替换'); };
      });
      bindSeg('pFit', 'data-fit', it.fit, function (v) { it.fit = v; styleItem(it); });
      bindRange('pRadius', 'pRadiusOut', function (v) { it.radius = v; styleItem(it); });
      bindRange('pW', 'pWOut', function (v) {
        it.w = v;
        if (it.lockAspect !== false && it.h > 0) {
          var ratio = it.h / (it.w || 1);
          it.h = Math.round(clamp(v * ratio, 20, CANVAS.h));
        }
        it.x = Math.round(clamp(it.x, 0, Math.max(0, CANVAS.w - it.w)));
        it.y = Math.round(clamp(it.y, 0, Math.max(0, CANVAS.h - it.h)));
        styleItem(it); syncSelection(); refreshNumbers();
      });
      bindRange('pH', 'pHOut', function (v) {
        it.h = v;
        if (it.lockAspect !== false && it.w > 0) {
          var ratio = it.w / (it.h || 1);
          it.w = Math.round(clamp(v * ratio, 20, CANVAS.w));
        }
        it.x = Math.round(clamp(it.x, 0, Math.max(0, CANVAS.w - it.w)));
        it.y = Math.round(clamp(it.y, 0, Math.max(0, CANVAS.h - it.h)));
        styleItem(it); syncSelection(); refreshNumbers();
      });
      $('pLock').addEventListener('change', function (e) { it.lockAspect = e.target.checked; });
    }

    /* --- 头像 --- */
    if (it.type === 'avatar') {
      $('pReplace').addEventListener('click', function () {
        pendingUpload = function (url) { it.src = url; styleItem(it); toast('头像已替换'); };
      });
      bindSeg('pShape', 'data-shape', it.shape, function (v) {
        it.shape = v; styleItem(it); syncSelection(); buildProps();
        toast(v === 'circle' ? '已设为圆形' : (v === 'round' ? '已设为圆角' : '已设为方形'));
      });
      bindRange('pRadius', 'pRadiusOut', function (v) { it.radius = v; styleItem(it); });
      bindRange('pSize', 'pSizeOut', function (v) {
        it.w = v; it.h = v;
        clampPos(it);
        styleItem(it); syncSelection();
      });
    }

    /* --- 二维码 --- */
    if (it.type === 'qr') {
      bindSeg('pQrMode', 'data-mode', it.mode, function (v) {
        it.mode = v;
        if (v === 'custom' && !it.custom) {
          pickImage(function (url) {
            it.custom = url; it.mode = 'custom'; styleItem(it); buildProps();
            toast('已替换为自定义二维码图片');
          });
        } else {
          styleItem(it);
        }
      });
      $('pQrText').addEventListener('input', function (e) { it.text = e.target.value; styleItem(it); });
      $('pQrUpload').addEventListener('click', function () {
        pendingUpload = function (url) {
          it.custom = url; it.mode = 'custom'; styleItem(it); buildProps();
          toast('已替换为自定义二维码图片');
        };
      });
      bindColor('pQrFg', function (v) { it.fg = v; styleItem(it); });
      bindColor('pQrBg', function (v) { it.bg = v; styleItem(it); });
      bindRange('pMargin', 'pMarginOut', function (v) { it.margin = v; styleItem(it); });
      bindRange('pSize', 'pSizeOut', function (v) {
        it.w = v; it.h = v;
        clampPos(it);
        styleItem(it); syncSelection();
      });
    }

    /* --- 公共 --- */
    $('pVis').addEventListener('change', function (e) {
      it.visible = e.target.checked;
      styleItem(it); syncSelection(); buildLayers();
      toast(e.target.checked ? '已显示' + typeName(it.type) : '已隐藏' + typeName(it.type));
    });
    bindRange('pOpacity', 'pOpacityOut', function (v) { it.opacity = v / 100; styleItem(it); });
    $('pDelete').addEventListener('click', function () { removeItem(it.id); });
  }

  function refreshNumbers() {
    var it = byId(state.selected);
    if (!it) return;
    var pos = $('pPos');
    if (pos) pos.textContent = 'x ' + it.x + ' · y ' + it.y;
    if (it.type === 'text') {
      var f = $('pFont');
      if (f && document.activeElement !== f) f.value = it.font;
      var fo = $('pFontOut');
      if (fo) fo.textContent = it.font;
      var lhEl = $('pLh'), lhVal = Math.round((it.lh || 1.25) * 100);
      if (lhEl && document.activeElement !== lhEl) lhEl.value = lhVal;
      var lhOut = $('pLhOut');
      if (lhOut) lhOut.textContent = lhVal;
      return;
    }
    var pairs = (it.type === 'qr' || it.type === 'avatar')
      ? [['pSize', 'pSizeOut', it.w]]
      : [['pW', 'pWOut', it.w], ['pH', 'pHOut', it.h]];
    pairs.forEach(function (p) {
      var inp = $(p[0]);
      if (inp && document.activeElement !== inp) inp.value = p[2];
      var out = $(p[1]);
      if (out) out.textContent = p[2];
    });
  }

  /* ---------------- 图层 ---------------- */
  var EYE_ON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 12S5.4 5.6 12 5.6 22.2 12 22.2 12 18.6 18.4 12 18.4 1.8 12 1.8 12Z"/><circle cx="12" cy="12" r="3.1"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 12S5.4 5.6 12 5.6 22.2 12 22.2 12 18.6 18.4 12 18.4 1.8 12 1.8 12Z"/><circle cx="12" cy="12" r="3.1"/><path d="M3.5 3.5l17 17"/></svg>';

  function buildLayers() {
    var wrap = $('layerList');
    if (!wrap) return;
    wrap.innerHTML = '';
    if (!state.items.length) {
      wrap.innerHTML = '<p class="layer-empty">画布是空的，先用上方按钮插入内容。</p>';
      return;
    }
    for (var i = state.items.length - 1; i >= 0; i--) {
      (function (it, idx) {
        var vis = it.visible !== false;
        var row = document.createElement('div');
        row.className = 'layer-row' + (state.selected === it.id ? ' active' : '') + (vis ? '' : ' is-hidden');

        var eye = document.createElement('button');
        eye.type = 'button';
        eye.className = 'layer-eye';
        eye.title = vis ? '隐藏' : '显示';
        eye.innerHTML = vis ? EYE_ON : EYE_OFF;
        eye.addEventListener('click', function (e) {
          e.stopPropagation();
          it.visible = !vis;
          styleItem(it); syncSelection(); buildLayers(); buildProps();
          toast(it.visible ? '已显示' + typeName(it.type) : '已隐藏' + typeName(it.type));
        });

        var pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'layer-pick';
        pick.textContent = labelOf(it);
        pick.title = labelOf(it);
        pick.addEventListener('click', function () {
          if (it.visible === false) { it.visible = true; styleItem(it); }
          select(it.id);
        });

        var up = document.createElement('button');
        up.type = 'button';
        up.className = 'layer-move';
        up.textContent = '▲';
        up.title = '上移一层';
        up.addEventListener('click', function (e) { e.stopPropagation(); moveLayer(idx, 1); });

        var down = document.createElement('button');
        down.type = 'button';
        down.className = 'layer-move';
        down.textContent = '▼';
        down.title = '下移一层';
        down.addEventListener('click', function (e) { e.stopPropagation(); moveLayer(idx, -1); });

        row.appendChild(eye);
        row.appendChild(pick);
        row.appendChild(up);
        row.appendChild(down);
        wrap.appendChild(row);
      })(state.items[i], i);
    }
  }

  function moveLayer(idx, dir) {
    var target = idx + dir;
    if (target < 0 || target >= state.items.length) return;
    var tmp = state.items[idx];
    state.items[idx] = state.items[target];
    state.items[target] = tmp;
    renderItems();
    syncSelection();
  }

  /* ---------------- 增删 ---------------- */
  function addItem(it) {
    state.items.push(it);
    renderItems();
    select(it.id);
    return it;
  }

  function removeItem(id) {
    state.items = state.items.filter(function (x) { return x.id !== id; });
    if (state.selected === id) state.selected = null;
    renderItems();
    buildProps();
    toast('已删除');
  }

  /* ---------------- 插入部件 ---------------- */

  // 文本
  $('addTextBtn').addEventListener('click', function () {
    var it = {
      id: uid(), type: 'text', x: 0, y: 0, font: 26, weight: 600,
      color: '#14181a', align: 'left', family: 'sans', text: '新文本',
      opacity: 1, visible: true
    };
    var estW = Math.min(CANVAS.w - 28, Math.max(110, Math.round(it.text.length * it.font * 0.8)));
    var estH = Math.round(it.font * 1.4);
    var p = freeSpot(estW, estH);
    it.x = p.x; it.y = p.y;
    addItem(it);

    // 渲染后按真实宽高再避让一次，确保不会压在别的部件上
    var el = itemEls[it.id];
    if (el) {
      var w = el.offsetWidth, h = el.offsetHeight;
      var p2 = freeSpot(w, h, it.id);
      if (p2.x !== it.x || p2.y !== it.y) {
        it.x = p2.x; it.y = p2.y;
        styleItem(it); syncSelection(); refreshNumbers();
      }
    }
    revealCanvas();
    var ta = $('pText');
    if (ta) { ta.focus(); ta.select(); }
    toast('已插入文本，直接输入文字即可');
  });

  // 头像
  $('addAvatarBtn').addEventListener('click', function () {
    var size = 118;
    var p = freeSpot(size, size);
    addItem({
      id: uid(), type: 'avatar', x: p.x, y: p.y, w: size, h: size,
      src: AVATAR_PLACEHOLDER, shape: 'circle', radius: 12,
      lockAspect: true, opacity: 1, visible: true
    });
    revealCanvas();
    toast('已插入头像，可切换圆形 / 圆角 / 方形');
  });

  // 图片：label[for=filePicker] 原生触发，click 里只登记用途
  $('addImageBtn').addEventListener('click', function () {
    pendingUpload = function (url) { insertImageItem(url); };
  });

  function insertImageItem(url) {
    var img = new Image();
    img.onload = function () {
      var max = 320;
      var scale = Math.min(max / (img.width || 1), max / (img.height || 1), 1);
      var w = Math.max(40, Math.round((img.width || 240) * scale));
      var h = Math.max(40, Math.round((img.height || 240) * scale));
      var p = freeSpot(w, h);
      addItem({
        id: uid(), type: 'image', x: p.x, y: p.y,
        w: w, h: h, src: url, fit: 'cover', radius: 0,
        lockAspect: true, opacity: 1, visible: true
      });
      revealCanvas();
      toast('已插入图片，可拖动或拖四角缩放');
    };
    img.onerror = function () { toast('图片读取失败，换一张试试'); };
    img.src = url;
  }

  // 二维码
  $('addQrBtn').addEventListener('click', function () {
    var size = 120;
    var p = freeSpot(size, size);
    addItem({
      id: uid(), type: 'qr', x: p.x, y: p.y, w: size, h: size,
      mode: 'generated', text: 'https://github.com/httcup', custom: null,
      fg: '#111111', bg: '#ffffff', margin: 2, radius: 0, lockAspect: true, opacity: 1, visible: true
    });
    revealCanvas();
    toast('已插入二维码，可用「选中部件」改内容或换成自己的图片');
  });

  $('clearAllBtn').addEventListener('click', function () {
    if (!state.items.length) return;
    if (!window.confirm('确定清空画布上的全部部件吗？')) return;
    state.items = [];
    state.selected = null;
    renderItems();
    buildProps();
  });

  /* ---------------- 文件选择 ---------------- */
  var pendingUpload = null;

  function readFileAsDataURL(file, cb) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) { toast('请选择图片文件'); return; }
    var rd = new FileReader();
    rd.onload = function (ev) { cb(ev.target.result); };
    rd.onerror = function () { toast('文件读取失败，请重试'); };
    rd.readAsDataURL(file);
  }

  // 兜底：无法用 label 原生激活时，可程序化触发
  function pickImage(cb) {
    pendingUpload = cb;
    var input = $('filePicker');
    try {
      input.click();
    } catch (e) {
      pendingUpload = null;
      toast('当前环境不支持弹出文件选择，请直接把图片拖进画布');
    }
  }

  $('filePicker').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    var cb = pendingUpload;
    pendingUpload = null;
    if (!f) return;
    if (!cb) cb = function (url) { insertImageItem(url); };
    readFileAsDataURL(f, cb);
  });
  $('filePicker').addEventListener('cancel', function () { pendingUpload = null; });

  /* ---------------- 拖拽 / 粘贴插图 ---------------- */
  (function () {
    var stage = $('stage');
    if (!stage) return;
    stage.addEventListener('dragover', function (e) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      stage.classList.add('is-drop');
    });
    stage.addEventListener('dragleave', function (e) {
      if (!stage.contains(e.relatedTarget)) stage.classList.remove('is-drop');
    });
    stage.addEventListener('drop', function (e) {
      e.preventDefault();
      stage.classList.remove('is-drop');
      var dt = e.dataTransfer;
      var f = dt && dt.files && dt.files[0];
      if (!f) { toast('没有检测到图片文件'); return; }
      readFileAsDataURL(f, insertImageItem);
    });

    document.addEventListener('paste', function (e) {
      var cd = e.clipboardData;
      if (!cd) return;
      var list = cd.items || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].type && list[i].type.indexOf('image/') === 0) {
          var f = list[i].getAsFile();
          if (f) { e.preventDefault(); readFileAsDataURL(f, insertImageItem); return; }
        }
      }
    });
  })();

  /* ---------------- 背景 ---------------- */
  function applyBg() {
    var b = state.bg;
    var layer = $('bgLayer');
    var veil = $('bgVeilLayer');
    var src = b.processed || b.image;

    layer.style.backgroundColor = b.color || 'transparent';
    layer.style.backgroundImage = src ? 'url("' + src + '")' : 'none';
    layer.style.backgroundSize = b.fit === 'repeat' ? 'auto' : (b.fit === 'contain' ? 'contain' : 'cover');
    layer.style.backgroundRepeat = b.fit === 'repeat' ? 'repeat' : 'no-repeat';
    layer.style.backgroundPosition = 'center';

    var pad = b.image ? Math.round((b.blur || 0) * 1.6) : 0;
    layer.style.left = (-pad) + 'px';
    layer.style.top = (-pad) + 'px';
    layer.style.right = (-pad) + 'px';
    layer.style.bottom = (-pad) + 'px';

    veil.style.background = 'rgba(0,0,0,' + ((b.veil || 0) / 100) + ')';

    var th = $('bgThumb');
    if (b.image) {
      th.style.backgroundImage = 'url("' + b.image + '")';
      th.innerHTML = '';
    } else {
      th.style.backgroundImage = 'none';
      th.innerHTML = '<span>图</span>';
    }
  }

  function processBg() {
    var b = state.bg;
    b.processed = null;
    if (!b.image) { applyBg(); return; }
    if (!b.blur) { b.processed = b.image; applyBg(); return; }

    var img = new Image();
    img.onload = function () {
      var scale = Math.min(1, 1400 / Math.max(img.width, img.height));
      var w = Math.max(1, Math.round(img.width * scale));
      var h = Math.max(1, Math.round(img.height * scale));
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      var ctx = c.getContext('2d');
      if ('filter' in ctx) ctx.filter = 'blur(' + (b.blur * scale).toFixed(2) + 'px)';
      ctx.drawImage(img, 0, 0, w, h);
      b.processed = c.toDataURL('image/png');
      applyBg();
    };
    img.onerror = function () { applyBg(); };
    img.src = b.image;
  }

  $('bgImageInput').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function (ev) {
      state.bg.image = ev.target.result;
      processBg();
      toast('背景图已应用');
    };
    rd.readAsDataURL(f);
  });

  $('bgClearBtn').addEventListener('click', function () {
    state.bg.image = null;
    state.bg.processed = null;
    applyBg();
    toast('已清除背景图');
  });

  $('bgColor').addEventListener('input', function (e) {
    state.bg.color = e.target.value;
    applyBg();
  });
  $('bgColorReset').addEventListener('click', function () {
    state.bg.color = '';
    $('bgColor').value = '#ffffff';
    applyBg();
  });
  $('bgVeil').addEventListener('input', function (e) {
    state.bg.veil = parseInt(e.target.value, 10);
    $('bgVeilOut').textContent = e.target.value;
    applyBg();
  });
  $('bgBlur').addEventListener('input', function (e) {
    state.bg.blur = parseInt(e.target.value, 10);
    $('bgBlurOut').textContent = e.target.value;
    processBg();
  });

  var fitBtns = Array.prototype.slice.call($('bgFitSeg').querySelectorAll('button'));
  fitBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      fitBtns.forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      state.bg.fit = b.getAttribute('data-fit');
      applyBg();
    });
  });
  function setFitSeg(fit) {
    fitBtns.forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-fit') === fit); });
  }

  /* ---------------- 手机端标签 ---------------- */
  function isMobile() {
    return window.matchMedia('(max-width: 860px)').matches;
  }
  function setTab(name) {
    document.body.setAttribute('data-tab', name);
    var tabs = document.querySelectorAll('.tab');
    Array.prototype.forEach.call(tabs, function (t) {
      t.classList.toggle('is-active', t.getAttribute('data-tab') === name);
    });
  }
  // 手机上选中部件后，把「选中部件」卡片滚到面板可见处
  function scrollPanelToProps() {
    if (!isMobile()) return;
    var panel = document.querySelector('.panel');
    var card = document.querySelector('.card-props');
    if (!panel || !card) return;
    var pr = panel.getBoundingClientRect(), cr = card.getBoundingClientRect();
    if (cr.top >= pr.top - 4 && cr.top < pr.bottom - 60) return; // 已经可见
    var delta = cr.top - pr.top + panel.scrollTop - 8;
    if (panel.scrollTo) panel.scrollTo({ top: Math.max(0, delta), behavior: 'smooth' });
    else panel.scrollTop = Math.max(0, delta);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.addEventListener('click', function () { setTab(t.getAttribute('data-tab')); });
  });

  /* ---------------- 画布缩放适配 ---------------- */
  function layoutScale() {
    var stage = $('stage');
    var mobile = isMobile();
    var pad = mobile ? 20 : 48;
    var s;

    if (mobile) {
      var vh = window.innerHeight || 640;
      var land = window.innerWidth > window.innerHeight;
      // 竖屏：画布占视口约 48%；横屏：几乎占满高度
      var availH = land
        ? clamp(vh - 152, 150, 520)
        : clamp(Math.round(vh * 0.48), 200, 420);
      var availW = stage.clientWidth - pad;
      s = Math.min(availW / CANVAS.w, availH / CANVAS.h);
      s = Math.max(s, 0.18);
      stage.style.height = Math.round(CANVAS.h * s + pad) + 'px';
    } else {
      stage.style.height = '';
      s = Math.min((stage.clientWidth - pad) / CANVAS.w, (stage.clientHeight - pad) / CANVAS.h, 1);
      s = Math.max(s, 0.2);
    }

    viewScale = s;
    $('canvasHolder').style.width = (CANVAS.w * s) + 'px';
    $('canvasHolder').style.height = (CANVAS.h * s) + 'px';
    zoom.style.transform = 'scale(' + s + ')';
    // 手柄反向补偿，屏幕上始终约 16px（手机 22px），手指好点
    zoom.style.setProperty('--hs', Math.round((mobile ? 22 : 16) / s) + 'px');
  }

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layoutScale, 120);
  });
  window.addEventListener('orientationchange', function () {
    setTimeout(layoutScale, 320);
  });
  window.addEventListener('load', function () {
    layoutScale();
    setTimeout(layoutScale, 260);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(layoutScale, 140);
    });
  }

  /* ---------------- 事件绑定 ---------------- */
  Array.prototype.forEach.call(document.querySelectorAll('.handle'), function (h) {
    h.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      startResize(e, h.getAttribute('data-h'));
    });
  });

  badge.addEventListener('pointerdown', function (e) {
    var t = e.target;
    if (t === badge || t === itemsLayer || t === $('bgLayer') || t === $('bgVeilLayer')) {
      select(null);
    }
  });

  /* ---------------- 键盘 ---------------- */
  window.addEventListener('keydown', function (e) {
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag && /INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (!state.selected) return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeItem(state.selected);
      return;
    }
    var step = e.shiftKey ? 10 : 1, dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();

    var it = byId(state.selected);
    if (!it) return;
    var r = rectOf(it);
    it.x = Math.round(clamp(it.x + dx, 0, Math.max(0, CANVAS.w - r.w)));
    it.y = Math.round(clamp(it.y + dy, 0, Math.max(0, CANVAS.h - r.h)));
    styleItem(it);
    syncSelection();
    refreshNumbers();
  });

  /* ---------------- 重置 ---------------- */
  $('resetBtn').addEventListener('click', function () {
    state.items = starterItems();
    state.selected = isMobile() ? null : state.items[0].id;
    state.bg = { color: '', image: null, processed: null, fit: 'cover', veil: 0, blur: 0 };
    $('bgColor').value = '#ffffff';
    $('bgVeil').value = 0;
    $('bgVeilOut').textContent = '0';
    $('bgBlur').value = 0;
    $('bgBlurOut').textContent = '0';
    setFitSeg('cover');
    applyBg();
    renderItems();
    buildProps();
    toast('已重置为示例布局');
  });

  /* ---------------- 导出 ---------------- */
  $('generateBtn').addEventListener('click', function () {
    var btn = this;
    var original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-ico">⏳</span> 正在生成…';

    var prevTransform = zoom.style.transform;
    zoom.style.transform = 'none';

    var selEl = itemEls[state.selected];
    var hadSel = !!(selEl && selEl.classList.contains('selected'));
    if (hadSel) selEl.classList.remove('selected');

    setTimeout(function () {
      html2canvas(badge, {
        width: CANVAS.w, height: CANVAS.h, scale: 1,
        backgroundColor: null, useCORS: true, logging: false,
        windowWidth: CANVAS.w, windowHeight: CANVAS.h
      }).then(function (canvas) {
        zoom.style.transform = prevTransform;
        if (hadSel && selEl) selEl.classList.add('selected');

        var link = document.createElement('a');
        link.download = 'work-badge-' + Date.now() + '.png';
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        btn.disabled = false;
        btn.innerHTML = original;
        toast('✅ 图片已生成并下载（480 × 800）');
      }).catch(function (err) {
        zoom.style.transform = prevTransform;
        if (hadSel && selEl) selEl.classList.add('selected');
        console.error(err);
        btn.disabled = false;
        btn.innerHTML = original;
        toast('❌ 生成失败，请重试');
      });
    }, 60);
  });

  /* ---------------- Toast ---------------- */
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------------- 初始化 ---------------- */
  $('jsErrClose').addEventListener('click', hideErr);

  try {
    state.items = starterItems();
    // 手机端首次进入不预选，画面更干净；桌面端预选方便直接改属性
    state.selected = isMobile() ? null : state.items[0].id;
    applyBg();
    renderItems();
    layoutScale();
    buildProps();
  } catch (err) {
    if (window.console) console.error(err);
    showErr('初始化失败：' + (err && err.message ? err.message : String(err)));
  }

  // 导出依赖这两个库，缺失时提前说清楚，而不是点"生成图片"没反应
  if (typeof window.html2canvas !== 'function' || typeof window.qrcode !== 'function') {
    showErr('部分组件未加载完成（网络波动），请下拉刷新页面后重试');
  }
})();
