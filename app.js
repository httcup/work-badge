/* ============================================================
   Work Badge Studio — 画布式工牌编辑器
   所有部件可拖动 / 缩放，二维码可上传替换，导出 480×800 PNG
   ============================================================ */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var CANVAS = { w: 480, h: 800 };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // ---------- 默认状态 ----------
  var DEFAULT = {
    theme: 'classic',
    selected: 'avatar',
    elements: {
      avatar: { x: 42, y: 54, size: 210, round: true, src: null, visible: true },
      name: { x: 42, y: 300, font: 40, weight: 800, text: 'PiaJiHoO', color: '' },
      title: { x: 42, y: 356, font: 17, weight: 600, text: 'AI Developer', color: '' },
      company: { x: 42, y: 744, font: 13, weight: 700, text: 'XT-Cloud', color: '' },
      number: { x: 392, y: 744, font: 13, weight: 700, text: '001', color: '' },
      qr: {
        x: 342, y: 640, size: 96, visible: false, mode: 'generated',
        text: 'https://github.com/httcup', custom: null,
        fg: '#111111', bg: '#ffffff', margin: 2
      }
    }
  };
  var state = clone(DEFAULT);
  var viewScale = 1;

  // ---------- 示例头像 ----------
  var SAMPLES = [
    { emoji: '🐱', c1: '#fde6c8', c2: '#f3c98a' },
    { emoji: '🐶', c1: '#d9e9ff', c2: '#a9c9f5' },
    { emoji: '🦊', c1: '#ffe0d6', c2: '#f4a98f' },
    { emoji: '🐼', c1: '#e8ecef', c2: '#b9c4cc' },
    { emoji: '🐰', c1: '#fbe4ef', c2: '#eda9c9' },
    { emoji: '🦁', c1: '#fff0cc', c2: '#f0c460' },
    { emoji: '🐻', c1: '#e7dbc9', c2: '#bfa078' },
    { emoji: '🤖', c1: '#d9f2ea', c2: '#8fd9c3' }
  ];
  function sampleSvg(s) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + s.c1 + '"/><stop offset="1" stop-color="' + s.c2 + '"/>' +
      '</linearGradient></defs><rect width="320" height="320" fill="url(#g)"/>' +
      '<text x="160" y="205" font-size="150" text-anchor="middle">' + s.emoji + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  // ---------- DOM ----------
  var badge = $('badge');
  var zoom = $('previewZoom');
  var holder = $('canvasHolder');
  var selBox = $('selBox');
  var elById = {
    avatar: $('el-avatar'), name: $('el-name'), title: $('el-title'),
    company: $('el-company'), number: $('el-number'), qr: $('el-qr')
  };
  var QR_KEY = { avatar: '头像', name: '姓名', title: '职务', company: '公司', number: '编号', qr: '二维码' };

  // ---------- 二维码生成 ----------
  var qrCache = { key: '', url: '' };
  function buildQR() {
    var q = state.elements.qr;
    var key = [q.text, q.fg, q.bg, q.margin].join('|');
    if (qrCache.key === key) return qrCache.url;
    try {
      var qr = qrcode(0, 'M');
      qr.addData(q.text || ' ');
      qr.make();
      var count = qr.getModuleCount();
      var margin = q.margin;
      var total = count + margin * 2;
      var cell = 12;
      var size = total * cell;
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var ctx = c.getContext('2d');
      ctx.fillStyle = q.bg; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = q.fg;
      for (var r = 0; r < count; r++) {
        for (var col = 0; col < count; col++) {
          if (qr.isDark(r, col)) ctx.fillRect((col + margin) * cell, (r + margin) * cell, cell, cell);
        }
      }
      var url = c.toDataURL('image/png');
      qrCache.key = key; qrCache.url = url;
      return url;
    } catch (e) { console.warn('QR build failed', e); return ''; }
  }

  // ---------- 应用单个元素 ----------
  function applyElement(id) {
    var el = elById[id];
    if (id === 'avatar') {
      var a = state.elements.avatar;
      el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
      el.style.width = a.size + 'px'; el.style.height = a.size + 'px';
      el.style.borderRadius = a.round ? '50%' : '16px';
      el.style.display = a.visible ? 'grid' : 'none';
      if (a.src) { el.style.backgroundImage = 'url("' + a.src + '")'; el.innerHTML = ''; }
      else { el.style.backgroundImage = 'none'; el.innerHTML = '<span>📷</span>'; }
    } else if (id === 'qr') {
      var q = state.elements.qr;
      el.style.left = q.x + 'px'; el.style.top = q.y + 'px';
      el.style.width = q.size + 'px'; el.style.height = q.size + 'px';
      el.style.display = q.visible ? 'block' : 'none';
      el.classList.toggle('show', q.visible);
      var img = $('qrImg');
      img.src = (q.mode === 'custom' && q.custom) ? q.custom : buildQR();
      el.style.background = (state.theme === 'business') ? '#fff' : '#fff';
      el.style.padding = '0';
    } else {
      var t = state.elements[id];
      el.textContent = t.text || ' ';
      el.style.left = t.x + 'px'; el.style.top = t.y + 'px';
      el.style.fontSize = t.font + 'px';
      el.style.fontWeight = t.weight;
      el.style.color = t.color || '';
      el.style.maxWidth = (CANVAS.w - t.x) + 'px';
    }
  }

  // ---------- 选中框 ----------
  function isVisible(id) {
    if (id === 'qr') return state.elements.qr.visible;
    if (id === 'avatar') return state.elements.avatar.visible;
    return true;
  }
  function elRect(id) {
    if (id === 'avatar') { var a = state.elements.avatar; return { x: a.x, y: a.y, w: a.size, h: a.size }; }
    if (id === 'qr') { var q = state.elements.qr; return { x: q.x, y: q.y, w: q.size, h: q.size }; }
    var el = elById[id];
    return { x: state.elements[id].x, y: state.elements[id].y, w: el.offsetWidth, h: el.offsetHeight };
  }
  function updateSelection() {
    var id = state.selected;
    if (!id || !isVisible(id)) { selBox.style.display = 'none'; return; }
    var r = elRect(id);
    selBox.style.display = 'block';
    selBox.style.left = r.x + 'px'; selBox.style.top = r.y + 'px';
    selBox.style.width = r.w + 'px'; selBox.style.height = r.h + 'px';
  }

  // ---------- 渲染 ----------
  function render() {
    badge.setAttribute('data-theme', state.theme);
    Object.keys(elById).forEach(applyElement);
    updateSelection();
    buildProps();
    buildLayers();
    syncQrUi();
  }

  // ---------- 选择 ----------
  function select(id) {
    state.selected = id;
    Object.keys(elById).forEach(function (k) { elById[k].classList.toggle('selected', k === id); });
    updateSelection();
    buildProps();
    buildLayers();
  }

  // ---------- 属性面板（随选中部件变化） ----------
  function buildProps() {
    var body = $('propsBody');
    var id = state.selected;
    if (!id) {
      body.innerHTML = '<p class="hint">点击画布中的任意部件进行编辑。拖动移动，拖动四角缩放。</p>';
      return;
    }
    if (id === 'avatar') {
      body.innerHTML =
        '<p class="hint">在「头像」卡片里可上传图片、调整大小与形状。也可直接在画布拖动 / 拖角缩放。</p>';
      refreshPropsValues();
      return;
    }
    if (id === 'qr') {
      var q = state.elements.qr;
      body.innerHTML =
        '<div class="slider-field"><label>二维码大小 <output id="pQrSizeOut">' + Math.round(q.size) + '</output></label>' +
        '<input type="range" id="pQrSize" min="48" max="300" value="' + Math.round(q.size) + '" /></div>' +
        '<div class="field-row color-row">' +
        '<div class="field"><label>前景色</label><input type="color" id="pQrFg" value="' + q.fg + '" /></div>' +
        '<div class="field"><label>背景色</label><input type="color" id="pQrBg" value="' + q.bg + '" /></div>' +
        '</div>' +
        '<div class="slider-field"><label>留白 <output id="pQrMarginOut">' + q.margin + '</output></label>' +
        '<input type="range" id="pQrMargin" min="0" max="8" value="' + q.margin + '" /></div>' +
        (q.mode === 'custom' ? '<p class="hint">当前为自定义图片，颜色 / 留白仅对自动生成有效。</p>' : '');
      $('pQrSize').addEventListener('input', function (e) {
        state.elements.qr.size = parseInt(e.target.value, 10);
        $('pQrSizeOut').textContent = e.target.value;
        keepInBounds('qr'); applyElement('qr'); updateSelection();
      });
      $('pQrFg').addEventListener('input', function (e) { state.elements.qr.fg = e.target.value; qrCache.key = ''; applyElement('qr'); });
      $('pQrBg').addEventListener('input', function (e) { state.elements.qr.bg = e.target.value; qrCache.key = ''; applyElement('qr'); });
      $('pQrMargin').addEventListener('input', function (e) {
        state.elements.qr.margin = parseInt(e.target.value, 10); qrCache.key = '';
        $('pQrMarginOut').textContent = e.target.value; applyElement('qr');
      });
      return;
    }
    // 文本
    var t = state.elements[id];
    body.innerHTML =
      '<div class="slider-field"><label>字号 <output id="pFontOut">' + t.font + '</output></label>' +
      '<input type="range" id="pFont" min="8" max="120" value="' + t.font + '" /></div>' +
      '<div class="field"><label>字重</label><select id="pWeight">' +
      '<option value="400"' + (t.weight == 400 ? ' selected' : '') + '>常规</option>' +
      '<option value="600"' + (t.weight == 600 ? ' selected' : '') + '>中粗</option>' +
      '<option value="700"' + (t.weight == 700 ? ' selected' : '') + '>粗体</option>' +
      '<option value="800"' + (t.weight == 800 ? ' selected' : '') + '>特粗</option>' +
      '</select></div>' +
      '<div class="field"><label>文字颜色</label><div class="color-inline">' +
      '<input type="color" id="pColor" value="' + (t.color || '#222222') + '" />' +
      '<button class="mini-link" id="pColorReset" type="button">跟随主题</button></div></div>';
    $('pFont').addEventListener('input', function (e) {
      state.elements[id].font = parseInt(e.target.value, 10);
      $('pFontOut').textContent = e.target.value; applyElement(id); updateSelection();
    });
    $('pWeight').addEventListener('change', function (e) {
      state.elements[id].weight = parseInt(e.target.value, 10); applyElement(id); updateSelection();
    });
    $('pColor').addEventListener('input', function (e) {
      state.elements[id].color = e.target.value; applyElement(id);
    });
    $('pColorReset').addEventListener('click', function () {
      state.elements[id].color = ''; applyElement(id); buildProps();
    });
  }

  function refreshPropsValues() {
    var id = state.selected;
    if (!id) return;
    if (id === 'avatar') {
      var s = $('avSize');
      if (s) { s.value = state.elements.avatar.size; var o = $('avSizeOut'); if (o) o.textContent = Math.round(state.elements.avatar.size); }
    }
  }

  // ---------- 图层 ----------
  function buildLayers() {
    var wrap = $('layerList');
    if (!wrap) return;
    wrap.innerHTML = '';
    ['avatar', 'name', 'title', 'company', 'number', 'qr'].forEach(function (id) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'layer-chip' + (state.selected === id ? ' active' : '') + (isVisible(id) ? '' : ' hidden-layer');
      b.innerHTML = '<span class="dot-i"></span>' + QR_KEY[id];
      b.addEventListener('click', function () { select(id); });
      wrap.appendChild(b);
    });
  }

  // ---------- 边界限制 ----------
  function keepInBounds(id) {
    var t = state.elements[id];
    var r = elRect(id);
    t.x = clamp(t.x, 0, CANVAS.w - r.w);
    t.y = clamp(t.y, 0, CANVAS.h - r.h);
  }

  // ---------- 拖拽 / 缩放 ----------
  var drag = null;

  function startDrag(e, id) {
    var t = state.elements[id];
    drag = { mode: 'move', id: id, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y };
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    elById[id].classList.add('dragging');
  }

  function onPointerMove(e) {
    if (!drag) return;
    var dx = (e.clientX - drag.sx) / viewScale;
    var dy = (e.clientY - drag.sy) / viewScale;
    if (drag.mode === 'move') {
      var t = state.elements[drag.id];
      var r = elRect(drag.id);
      t.x = clamp(drag.ox + dx, 0, CANVAS.w - r.w);
      t.y = clamp(drag.oy + dy, 0, CANVAS.h - r.h);
      applyElement(drag.id); updateSelection(); refreshPropsValues();
    } else {
      doResize(e);
    }
  }

  function onPointerUp() {
    if (!drag) return;
    elById[drag.id].classList.remove('dragging');
    drag = null;
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
  }

  function startResize(e, handle) {
    var id = state.selected;
    if (!id) return;
    var t = state.elements[id];
    var r = elRect(id);
    drag = {
      mode: 'resize', id: id, handle: handle, sx: e.clientX, sy: e.clientY,
      rect: r, baseSize: (id === 'avatar' || id === 'qr') ? t.size : t.font
    };
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
  }

  function doResize(e) {
    var id = drag.id, h = drag.handle, r = drag.rect;
    var dx = (e.clientX - drag.sx) / viewScale;
    var dy = (e.clientY - drag.sy) / viewScale;

    if (id === 'avatar' || id === 'qr') {
      var s, ax, ay;
      if (h === 'se') { ax = r.x; ay = r.y; s = Math.max(r.w + dx, r.h + dy); }
      else if (h === 'nw') { ax = r.x + r.w; ay = r.y + r.h; s = Math.max(r.w - dx, r.h - dy); }
      else if (h === 'ne') { ax = r.x; ay = r.y + r.h; s = Math.max(r.w + dx, r.h - dy); }
      else { ax = r.x + r.w; ay = r.y; s = Math.max(r.w - dx, r.h + dy); }
      var minS = id === 'qr' ? 48 : 40;
      s = clamp(s, minS, CANVAS.h);
      var nx, ny;
      if (h === 'se') { nx = ax; ny = ay; }
      else if (h === 'nw') { nx = ax - s; ny = ay - s; }
      else if (h === 'ne') { nx = ax; ny = ay - s; }
      else { nx = ax - s; ny = ay; }
      state.elements[id].size = Math.round(s);
      state.elements[id].x = clamp(nx, 0, CANVAS.w - s);
      state.elements[id].y = clamp(ny, 0, CANVAS.h - s);
      applyElement(id); updateSelection(); refreshPropsValues();
      if (id === 'qr') { var po = $('pQrSizeOut'); if (po) { po.textContent = Math.round(s); var pi = $('pQrSize'); if (pi) pi.value = Math.round(s); } }
    } else {
      var dir = (h === 'nw' || h === 'ne') ? -1 : 1;
      var size = drag.baseSize + dir * dy * 0.5;
      size = clamp(size, 8, 120);
      state.elements[id].font = Math.round(size);
      var po2 = $('pFontOut'); if (po2) po2.textContent = Math.round(size);
      var pi2 = $('pFont'); if (pi2) pi2.value = Math.round(size);
      applyElement(id); updateSelection();
    }
  }

  // ---------- 画布缩放适配 ----------
  function layoutScale() {
    var stage = $('stage');
    var pad = 48;
    var availW = stage.clientWidth - pad;
    var availH = stage.clientHeight - pad;
    var s = Math.min(availW / CANVAS.w, availH / CANVAS.h, 1);
    s = Math.max(s, 0.2);
    viewScale = s;
    holder.style.width = (CANVAS.w * s) + 'px';
    holder.style.height = (CANVAS.h * s) + 'px';
    zoom.style.transform = 'scale(' + s + ')';
  }

  // ---------- 事件绑定 ----------
  // 元素：点选 + 拖动
  Object.keys(elById).forEach(function (id) {
    var el = elById[id];
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      if (id === 'qr' && !state.elements.qr.visible) return;
      select(id);
      startDrag(e, id);
      e.stopPropagation();
      e.preventDefault();
    });
  });
  // 点空白取消选择
  badge.addEventListener('pointerdown', function (e) {
    if (e.target === badge) select(null);
  });
  // 缩放手柄
  document.querySelectorAll('.handle').forEach(function (h) {
    h.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      startResize(e, h.getAttribute('data-h'));
    });
  });

  // 文字输入
  [['nameInput', 'name'], ['titleInput', 'title'], ['companyInput', 'company'], ['numberInput', 'number']]
    .forEach(function (pair) {
      $(pair[0]).addEventListener('input', function (e) {
        state.elements[pair[1]].text = e.target.value;
        applyElement(pair[1]); updateSelection();
      });
    });

  // 主题
  document.querySelectorAll('.theme-chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      document.querySelectorAll('.theme-chip').forEach(function (c) { c.classList.remove('active'); });
      chip.classList.add('active');
      state.theme = chip.getAttribute('data-theme');
      render();
    });
  });

  // 头像大小 / 圆形
  $('avSize').addEventListener('input', function (e) {
    state.elements.avatar.size = parseInt(e.target.value, 10);
    $('avSizeOut').textContent = e.target.value;
    keepInBounds('avatar'); applyElement('avatar'); updateSelection();
  });
  $('avatarRound').addEventListener('change', function (e) {
    state.elements.avatar.round = e.target.checked; applyElement('avatar');
  });

  // 头像上传
  $('avatarInput').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) { setAvatar(ev.target.result); clearSampleActive(); };
    reader.readAsDataURL(file);
  });
  $('clearAvatarBtn').addEventListener('click', function () {
    state.elements.avatar.src = null;
    $('avatarThumb').innerHTML = '<span>📷</span>';
    $('avatarInput').value = '';
    clearSampleActive(); applyElement('avatar');
  });
  function setAvatar(dataUrl) {
    state.elements.avatar.src = dataUrl;
    $('avatarThumb').innerHTML = '<img src="' + dataUrl + '" alt="头像" />';
    applyElement('avatar');
  }
  function clearSampleActive() {
    document.querySelectorAll('.sample-avatars .sample').forEach(function (s) { s.classList.remove('active'); });
  }
  // 示例头像
  var sampleWrap = $('sampleAvatars');
  SAMPLES.forEach(function (s, i) {
    var d = document.createElement('button');
    d.type = 'button';
    d.className = 'sample' + (i === 0 ? ' active' : '');
    var url = sampleSvg(s);
    d.innerHTML = '<img src="' + url + '" alt="" />';
    d.addEventListener('click', function () {
      clearSampleActive(); d.classList.add('active'); setAvatar(url);
    });
    sampleWrap.appendChild(d);
  });

  // 二维码开关
  $('qrEnabled').addEventListener('change', function (e) {
    state.elements.qr.visible = e.target.checked;
    $('qrControls').classList.toggle('disabled', !e.target.checked);
    if (e.target.checked) select('qr');
    applyElement('qr'); updateSelection(); buildLayers();
  });

  // 二维码模式
  document.querySelectorAll('#qrModeSeg button').forEach(function (b) {
    b.addEventListener('click', function () {
      setQrMode(b.getAttribute('data-mode'));
    });
  });
  function setQrMode(mode) {
    state.elements.qr.mode = mode;
    document.querySelectorAll('#qrModeSeg button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    $('qrTextWrap').style.display = mode === 'generated' ? '' : 'none';
    $('qrUploadWrap').style.display = mode === 'custom' ? '' : 'none';
    applyElement('qr'); buildProps();
  }
  $('qrText').addEventListener('input', function (e) {
    state.elements.qr.text = e.target.value; qrCache.key = ''; applyElement('qr');
  });
  $('qrImageInput').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      state.elements.qr.custom = ev.target.result;
      setQrMode('custom');
      toast('已替换为自定义二维码图片');
    };
    reader.readAsDataURL(file);
  });
  $('qrClearImage').addEventListener('click', function () {
    state.elements.qr.custom = null;
    setQrMode('generated');
    toast('已恢复自动生成的二维码');
  });

  function syncQrUi() {
    $('qrEnabled').checked = state.elements.qr.visible;
    $('qrControls').classList.toggle('disabled', !state.elements.qr.visible);
    var mode = state.elements.qr.mode;
    document.querySelectorAll('#qrModeSeg button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    $('qrTextWrap').style.display = mode === 'generated' ? '' : 'none';
    $('qrUploadWrap').style.display = mode === 'custom' ? '' : 'none';
    $('qrText').value = state.elements.qr.text;
  }

  // ---------- 键盘微调 ----------
  window.addEventListener('keydown', function (e) {
    if (!state.selected) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag && /INPUT|TEXTAREA|SELECT/.test(tag)) return;
    var step = e.shiftKey ? 10 : 1, dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    var id = state.selected; var t = state.elements[id]; var r = elRect(id);
    t.x = clamp(t.x + dx, 0, CANVAS.w - r.w);
    t.y = clamp(t.y + dy, 0, CANVAS.h - r.h);
    applyElement(id); updateSelection(); refreshPropsValues();
  });

  // ---------- 重置 ----------
  $('resetBtn').addEventListener('click', function () {
    state = clone(DEFAULT);
    state.elements.avatar.src = sampleSvg(SAMPLES[0]);
    $('avatarThumb').innerHTML = '<img src="' + state.elements.avatar.src + '" alt="头像" />';
    $('nameInput').value = state.elements.name.text;
    $('titleInput').value = state.elements.title.text;
    $('companyInput').value = state.elements.company.text;
    $('numberInput').value = state.elements.number.text;
    $('avSize').value = state.elements.avatar.size;
    $('avSizeOut').textContent = state.elements.avatar.size;
    $('avatarRound').checked = state.elements.avatar.round;
    document.querySelectorAll('.theme-chip').forEach(function (c) {
      c.classList.toggle('active', c.getAttribute('data-theme') === state.theme);
    });
    render(); toast('已重置全部设置');
  });

  // ---------- 导出图片 ----------
  $('generateBtn').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    var original = btn.innerHTML;
    btn.innerHTML = '<span class="btn-ico">⏳</span> 正在生成…';

    var prevTransform = zoom.style.transform;
    zoom.style.transform = 'none';

    setTimeout(function () {
      html2canvas(badge, {
        width: CANVAS.w, height: CANVAS.h, scale: 1,
        backgroundColor: null, useCORS: true, logging: false,
        windowWidth: CANVAS.w, windowHeight: CANVAS.h
      }).then(function (canvas) {
        zoom.style.transform = prevTransform;
        var link = document.createElement('a');
        link.download = 'work-badge-' + Date.now() + '.png';
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        btn.disabled = false; btn.innerHTML = original;
        toast('✅ 图片已生成并下载（480 × 800）');
      }).catch(function (err) {
        zoom.style.transform = prevTransform;
        console.error(err);
        btn.disabled = false; btn.innerHTML = original;
        toast('❌ 生成失败，请重试');
      });
    }, 60);
  });

  // ---------- Toast ----------
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  // ---------- 初始化 ----------
  window.addEventListener('resize', layoutScale);
  state.elements.avatar.src = sampleSvg(SAMPLES[0]);
  $('avatarThumb').innerHTML = '<img src="' + state.elements.avatar.src + '" alt="头像" />';
  layoutScale();
  render();
})();
