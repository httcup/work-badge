/* ============================================================
   Work Badge Studio
   在线工牌生成器 —— 480×800 PNG 导出
   ============================================================ */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  // ---------- 状态 ----------
  var state = {
    avatarData: null,
    avatarRound: true,
    theme: 'classic',
    name: 'PiaJiHoO',
    title: 'AI Developer',
    company: 'XT-Cloud',
    number: '001',
    avatarSize: 210,
    avatarY: 54,
    blockGap: 28,
    nameSize: 40,
    titleSize: 17,
    footerSize: 13,
    paddingX: 42,
    contentOffset: 0,
    qrEnabled: false,
    qrText: 'https://github.com/httcup',
    qrSize: 96,
    qrX: 342,
    qrY: 640,
    qrFg: '#111111',
    qrBg: '#ffffff',
    qrMargin: 2
  };

  var DEFAULT = JSON.parse(JSON.stringify(state));

  // ---------- 示例头像（emoji + 渐变背景 SVG） ----------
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
  var wrap = $('badgeTextWrap');
  var avatarEl = $('badgeAvatar');
  var nameEl = $('badgeName');
  var titleEl = $('badgeTitle');
  var companyEl = $('badgeCompany');
  var numberEl = $('badgeNumber');
  var qrImg = $('badgeQr');
  var avatarThumb = $('avatarThumb');

  // ---------- 渲染 ----------
  function render() {
    // 主题
    badge.setAttribute('data-theme', state.theme);

    // 头像
    avatarEl.style.width = state.avatarSize + 'px';
    avatarEl.style.height = state.avatarSize + 'px';
    avatarEl.style.borderRadius = state.avatarRound ? '50%' : '16px';
    if (state.avatarData) {
      avatarEl.style.backgroundImage = 'url("' + state.avatarData + '")';
      avatarEl.innerHTML = '';
    } else {
      avatarEl.style.backgroundImage = 'none';
      avatarEl.innerHTML = '<span>📷</span>';
    }

    // 文字块定位
    wrap.style.top = state.contentOffset + 'px';
    wrap.style.paddingLeft = state.paddingX + 'px';
    wrap.style.paddingRight = state.paddingX + 'px';
    avatarEl.style.marginTop = state.avatarY + 'px';

    nameEl.textContent = state.name || ' ';
    nameEl.style.fontSize = state.nameSize + 'px';
    nameEl.style.marginTop = state.blockGap + 'px';

    titleEl.textContent = state.title || ' ';
    titleEl.style.fontSize = state.titleSize + 'px';

    // 页脚
    companyEl.textContent = state.company || ' ';
    numberEl.textContent = state.number || ' ';
    companyEl.style.fontSize = state.footerSize + 'px';
    numberEl.style.fontSize = state.footerSize + 'px';
    companyEl.style.left = state.paddingX + 'px';
    // number 由 flex 右对齐，无需改 left

    // 二维码
    renderQR();
  }

  // ---------- 二维码生成 ----------
  var qrCache = { key: '', url: '' };
  function buildQR() {
    var key = [state.qrText, state.qrFg, state.qrBg, state.qrMargin].join('|');
    if (qrCache.key === key) return qrCache.url;
    try {
      var qr = qrcode(0, 'M');
      qr.addData(state.qrText || ' ');
      qr.make();
      var count = qr.getModuleCount();
      var margin = state.qrMargin;
      var total = count + margin * 2;
      var cell = 12; // 每模块像素
      var size = total * cell;
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var ctx = c.getContext('2d');
      ctx.fillStyle = state.qrBg;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = state.qrFg;
      for (var r = 0; r < count; r++) {
        for (var col = 0; col < count; col++) {
          if (qr.isDark(r, col)) {
            ctx.fillRect((col + margin) * cell, (r + margin) * cell, cell, cell);
          }
        }
      }
      var url = c.toDataURL('image/png');
      qrCache.key = key;
      qrCache.url = url;
      return url;
    } catch (e) {
      console.warn('QR build failed', e);
      return '';
    }
  }

  function renderQR() {
    if (!state.qrEnabled) {
      qrImg.classList.remove('show');
      return;
    }
    // 限制二维码始终位于 480×800 画布内
    var maxX = 480 - state.qrSize;
    var maxY = 800 - state.qrSize;
    var px = Math.max(0, Math.min(maxX, state.qrX));
    var py = Math.max(0, Math.min(maxY, state.qrY));
    state.qrX = px; state.qrY = py;
    $('qrX').max = maxX; $('qrY').max = maxY;
    $('qrX').value = px; $('qrY').value = py;
    $('qrXOut').textContent = px; $('qrYOut').textContent = py;

    var url = buildQR();
    if (!url) return;
    qrImg.src = url;
    qrImg.classList.add('show');
    qrImg.style.width = state.qrSize + 'px';
    qrImg.style.height = state.qrSize + 'px';
    qrImg.style.left = px + 'px';
    qrImg.style.top = py + 'px';

    // 依据背景自动给二维码加白色底衬（深色主题时）
    var isDarkTheme = state.theme === 'business';
    qrImg.style.background = isDarkTheme ? '#fff' : 'transparent';
    qrImg.style.padding = isDarkTheme ? '4px' : '0';
    qrImg.style.boxSizing = 'content-box';
  }

  // ---------- 预览缩放 ----------
  function fitPreview() {
    var stage = document.querySelector('.device-stage');
    var zoom = $('previewZoom');
    if (!stage || !zoom) return;
    var availW = stage.clientWidth - 60;   // 左右 padding
    var availH = window.innerHeight - 240; // 视口高度
    var scale = Math.min(availW / 480, availH / 800, 0.62);
    scale = Math.max(scale, 0.28);
    zoom.style.transform = 'scale(' + scale + ')';
    zoom.style.width = '480px';
    zoom.style.height = (800 * scale) + 'px';
    // 用 wrapper 占位高度避免留白
    var frame = zoom.parentElement;
    frame.style.width = (480 * scale + 32) + 'px';
  }

  // ---------- 事件绑定 ----------
  function bindText(id, key) {
    $(id).addEventListener('input', function (e) {
      state[key] = e.target.value;
      render();
    });
  }
  bindText('nameInput', 'name');
  bindText('titleInput', 'title');
  bindText('companyInput', 'company');
  bindText('numberInput', 'number');

  function bindSlider(id, key, outId) {
    var el = $(id), out = $(outId);
    el.addEventListener('input', function (e) {
      state[key] = parseFloat(e.target.value);
      if (out) out.textContent = e.target.value;
      render();
    });
  }
  bindSlider('avatarSize', 'avatarSize', 'avatarSizeOut');
  bindSlider('avatarY', 'avatarY', 'avatarYOut');
  bindSlider('blockGap', 'blockGap', 'blockGapOut');
  bindSlider('nameSize', 'nameSize', 'nameSizeOut');
  bindSlider('titleSize', 'titleSize', 'titleSizeOut');
  bindSlider('footerSize', 'footerSize', 'footerSizeOut');
  bindSlider('paddingX', 'paddingX', 'paddingXOut');
  bindSlider('contentOffset', 'contentOffset', 'contentOffsetOut');
  bindSlider('qrSize', 'qrSize', 'qrSizeOut');

  // 颜色 & 二维码专用（range/color 通用 input 事件）
  $('qrFg').addEventListener('input', function (e) { state.qrFg = e.target.value; qrCache.key=''; render(); });
  $('qrBg').addEventListener('input', function (e) { state.qrBg = e.target.value; qrCache.key=''; render(); });
  $('qrMargin').addEventListener('input', function (e) {
    state.qrMargin = parseInt(e.target.value, 10); qrCache.key=''; render();
  });
  $('qrX').addEventListener('input', function (e) {
    state.qrX = parseInt(e.target.value,10); $('qrXOut').textContent = e.target.value; render();
  });
  $('qrY').addEventListener('input', function (e) {
    state.qrY = parseInt(e.target.value,10); $('qrYOut').textContent = e.target.value; render();
  });
  $('qrText').addEventListener('input', function (e) { state.qrText = e.target.value; qrCache.key=''; render(); });

  // 头像圆形
  $('avatarRound').addEventListener('change', function (e) { state.avatarRound = e.target.checked; render(); });

  // 主题
  document.querySelectorAll('.theme-chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      document.querySelectorAll('.theme-chip').forEach(function (c) { c.classList.remove('active'); });
      chip.classList.add('active');
      state.theme = chip.getAttribute('data-theme');
      render();
    });
  });

  // 二维码开关
  $('qrEnabled').addEventListener('change', function (e) {
    state.qrEnabled = e.target.checked;
    $('qrControls').classList.toggle('disabled', !state.qrEnabled);
    render();
  });

  // 二维码快速位置
  document.querySelectorAll('#qrPresets button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.qrX = parseInt(b.getAttribute('data-x'), 10);
      state.qrY = parseInt(b.getAttribute('data-y'), 10);
      $('qrX').value = state.qrX; $('qrXOut').textContent = state.qrX;
      $('qrY').value = state.qrY; $('qrYOut').textContent = state.qrY;
      render();
    });
  });

  // 头像上传
  $('avatarInput').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      setAvatar(ev.target.result);
      clearSampleActive();
    };
    reader.readAsDataURL(file);
  });
  $('clearAvatarBtn').addEventListener('click', function () {
    state.avatarData = null;
    avatarThumb.innerHTML = '<span>📷</span>';
    $('avatarInput').value = '';
    clearSampleActive();
    render();
  });

  function setAvatar(dataUrl) {
    state.avatarData = dataUrl;
    avatarThumb.innerHTML = '<img src="' + dataUrl + '" alt="头像" />';
    render();
  }
  function clearSampleActive() {
    document.querySelectorAll('.sample-avatars .sample').forEach(function (s) { s.classList.remove('active'); });
  }

  // 示例头像
  var sampleWrap = $('sampleAvatars');
  SAMPLES.forEach(function (s, i) {
    var d = document.createElement('div');
    d.className = 'sample' + (i === 0 ? ' active' : '');
    var url = sampleSvg(s);
    d.innerHTML = '<span><img src="' + url + '" alt="" /></span>';
    d.querySelector('img').style.cssText = 'width:100%;height:100%;object-fit:cover;';
    d.addEventListener('click', function () {
      clearSampleActive();
      d.classList.add('active');
      setAvatar(url);
    });
    sampleWrap.appendChild(d);
  });
  // 默认示例头像
  setAvatar(sampleSvg(SAMPLES[0]));

  // 二维码拖动
  var dragging = false, offX = 0, offY = 0;
  qrImg.addEventListener('mousedown', function (e) {
    if (!state.qrEnabled) return;
    dragging = true;
    qrImg.classList.add('dragging');
    var r = qrImg.getBoundingClientRect();
    // 换算到画布坐标（考虑预览缩放）
    var scale = r.width / state.qrSize;
    offX = (e.clientX - r.left) / scale;
    offY = (e.clientY - r.top) / scale;
    e.preventDefault();
  });
  window.addEventListener('mousemove', function (e) {
    if (!dragging) return;
    var stageRect = badge.getBoundingClientRect();
    var scale = stageRect.width / 480;
    var x = (e.clientX - stageRect.left) / scale - offX;
    var y = (e.clientY - stageRect.top) / scale - offY;
    x = Math.max(0, Math.min(480 - state.qrSize, x));
    y = Math.max(0, Math.min(800 - state.qrSize, y));
    state.qrX = Math.round(x); state.qrY = Math.round(y);
    $('qrX').value = state.qrX; $('qrXOut').textContent = state.qrX;
    $('qrY').value = state.qrY; $('qrYOut').textContent = state.qrY;
    render();
  });
  window.addEventListener('mouseup', function () {
    if (dragging) { dragging = false; qrImg.classList.remove('dragging'); }
  });

  // 恢复默认布局
  $('resetLayoutBtn').addEventListener('click', function () {
    var keys = ['avatarSize','avatarY','blockGap','nameSize','titleSize','footerSize','paddingX','contentOffset','avatarRound'];
    keys.forEach(function (k) { state[k] = DEFAULT[k]; });
    syncUI();
    render();
    toast('布局已恢复默认');
  });

  // 重置全部
  $('resetBtn').addEventListener('click', function () {
    state = JSON.parse(JSON.stringify(DEFAULT));
    syncUI();
    render();
    toast('已重置全部设置');
  });

  function syncUI() {
    $('nameInput').value = state.name;
    $('titleInput').value = state.title;
    $('companyInput').value = state.company;
    $('numberInput').value = state.number;
    var map = {
      avatarSize:['avatarSize','avatarSizeOut'], avatarY:['avatarY','avatarYOut'],
      blockGap:['blockGap','blockGapOut'], nameSize:['nameSize','nameSizeOut'],
      titleSize:['titleSize','titleSizeOut'], footerSize:['footerSize','footerSizeOut'],
      paddingX:['paddingX','paddingXOut'], contentOffset:['contentOffset','contentOffsetOut'],
      qrSize:['qrSize','qrSizeOut'], qrX:['qrX','qrXOut'], qrY:['qrY','qrYOut']
    };
    Object.keys(map).forEach(function (k) {
      $(map[k][0]).value = state[k];
      $(map[k][1]).textContent = state[k];
    });
    $('qrFg').value = state.qrFg;
    $('qrBg').value = state.qrBg;
    $('qrMargin').value = state.qrMargin;
    $('qrText').value = state.qrText;
    $('avatarRound').checked = state.avatarRound;
    $('qrEnabled').checked = state.qrEnabled;
    $('qrControls').classList.toggle('disabled', !state.qrEnabled);
    document.querySelectorAll('.theme-chip').forEach(function (c) {
      c.classList.toggle('active', c.getAttribute('data-theme') === state.theme);
    });
  }

  // ---------- 生成图片 ----------
  $('generateBtn').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    var originalText = btn.innerHTML;
    btn.innerHTML = '<span class="btn-ico">⏳</span> 正在生成…';

    // 临时关闭缩放以保证 480×800 原始像素
    var zoom = $('previewZoom');
    var prevTransform = zoom.style.transform;
    zoom.style.transform = 'none';

    // 等字体/图片就绪
    setTimeout(function () {
      html2canvas(badge, {
        width: 480, height: 800, scale: 1,
        backgroundColor: null, useCORS: true, logging: false,
        windowWidth: 480, windowHeight: 800
      }).then(function (canvas) {
        zoom.style.transform = prevTransform;
        var link = document.createElement('a');
        link.download = 'work-badge-' + Date.now() + '.png';
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        btn.disabled = false;
        btn.innerHTML = originalText;
        toast('✅ 图片已生成并下载（480 × 800）');
      }).catch(function (err) {
        zoom.style.transform = prevTransform;
        console.error(err);
        btn.disabled = false;
        btn.innerHTML = originalText;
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
  window.addEventListener('resize', fitPreview);
  fitPreview();
  render();
})();
