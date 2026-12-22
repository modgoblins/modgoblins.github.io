// Pictures open enlarged on top of the page instead of leaving it.
// Without this script (or with Ctrl / middle click) the link still opens the picture file.
// Load it before site.js: closing with the Back button must not move the guide page.
(function () {
  if (!window.HTMLDialogElement || !window.PointerEvent) return;
  var LINKS = 'main a[href$=".webp"], main a[href$=".png"], main a[href$=".jpg"]';
  var FIT_MAX = 1.5, ZOOM_MAX = 4, MOVE_MIN = 8, SWIPE_MIN = 50;
  var box, stage, img, cap, count, prev, next;
  var list = [], at = 0, isOpen = false, opener = null, place = 0;
  var fit = 1, scale = 1, x = 0, y = 0;
  var fingers = {}, start = null, moved = false;

  function build() {
    box = document.createElement('dialog');
    box.className = 'zoom';
    box.setAttribute('aria-label', 'Picture');
    box.innerHTML = '<div class="zoom-stage"><img alt="" draggable="false"></div>' +
      '<button type="button" class="zoom-x" aria-label="Close">&#10005;</button>' +
      '<button type="button" class="zoom-prev" aria-label="Previous picture">&#8249;</button>' +
      '<button type="button" class="zoom-next" aria-label="Next picture">&#8250;</button>' +
      '<div class="zoom-bar"><span class="zoom-cap" aria-live="polite"></span><span class="zoom-count"></span></div>';
    document.body.appendChild(box);
    stage = box.querySelector('.zoom-stage'); img = box.querySelector('img');
    cap = box.querySelector('.zoom-cap'); count = box.querySelector('.zoom-count');
    prev = box.querySelector('.zoom-prev'); next = box.querySelector('.zoom-next');
    box.querySelector('.zoom-x').addEventListener('click', close);
    prev.addEventListener('click', function () { go(-1); });
    next.addEventListener('click', function () { go(1); });
    img.addEventListener('load', function () { img.style.visibility = ''; toFit(); });
    box.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    box.addEventListener('close', function () { if (isOpen) close(); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else return;
      e.preventDefault();
    });
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', function (e) { delete fingers[e.pointerId]; moved = true; begin(); });
    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomTo(scale * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('resize', function () { if (isOpen) toFit(); });
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function draw() {
    var w = img.naturalWidth * scale, h = img.naturalHeight * scale, sw = stage.clientWidth, sh = stage.clientHeight;
    x = w <= sw ? (sw - w) / 2 : clamp(x, sw - w, 0);
    y = h <= sh ? (sh - h) / 2 : clamp(y, sh - h, 0);
    img.style.width = img.naturalWidth + 'px';
    img.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    stage.classList.toggle('is-zoomed', scale > fit * 1.01);
  }
  function toFit() {
    if (!img.naturalWidth) return;
    fit = Math.min(stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight, FIT_MAX);
    scale = fit;
    draw();
  }
  function zoomTo(s, cx, cy) {
    s = clamp(s, fit, Math.max(ZOOM_MAX, fit));
    var r = stage.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
    x = px - (px - x) * s / scale;
    y = py - (py - y) * s / scale;
    scale = s;
    draw();
  }

  // One finger or the mouse drags, two fingers zoom, a tap toggles, a swipe turns to the next picture.
  function points() { return Object.keys(fingers).map(function (k) { return fingers[k]; }); }
  function begin() {
    var p = points();
    start = !p.length ? null : { x: x, y: y, scale: scale, px: p[0].x, py: p[0].y,
      gap: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  }
  function down(e) {
    if (e.button) return;
    if (!points().length) moved = false;
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    stage.setPointerCapture(e.pointerId);
    begin();
  }
  function move(e) {
    if (!fingers[e.pointerId] || !start) return;
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var p = points();
    if (p.length > 1) {
      moved = true;
      if (start.gap) zoomTo(start.scale * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / start.gap,
        (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      return;
    }
    var dx = p[0].x - start.px, dy = p[0].y - start.py;
    if (Math.hypot(dx, dy) > MOVE_MIN) moved = true;
    if (moved && scale > fit * 1.01) { x = start.x + dx; y = start.y + dy; draw(); }
  }
  function up(e) {
    if (!fingers[e.pointerId]) return;
    var dx = e.clientX - start.px, dy = e.clientY - start.py, single = points().length === 1;
    delete fingers[e.pointerId];
    begin();
    if (!single) return;
    if (moved) {
      if (e.pointerType !== 'mouse' && !start && scale <= fit * 1.01 &&
          Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > 2 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
      return;
    }
    var r = img.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    else if (scale > fit * 1.01) toFit();
    else zoomTo(fit < 0.8 ? 1 : fit * 2, e.clientX, e.clientY);
  }

  function pick(i) {
    at = i;
    var a = list[i], pic = a.querySelector('img'), fig = a.closest('figure'), text = fig && fig.querySelector('figcaption');
    img.style.visibility = 'hidden';
    img.alt = pic ? pic.alt : '';
    img.src = a.href;
    cap.textContent = text ? text.textContent : img.alt;
    count.textContent = list.length > 1 ? (i + 1) + ' / ' + list.length : '';
    prev.hidden = i === 0;
    next.hidden = i === list.length - 1;
  }
  function go(d) {
    var i = at + d;
    if (i < 0 || i >= list.length) return;
    pick(i);
    if (document.activeElement === document.body || document.activeElement.hidden) box.querySelector('.zoom-x').focus();
  }
  function open(a) {
    if (!box) build();
    list = [].slice.call(document.querySelectorAll(LINKS)).filter(function (n) { return n.offsetParent; });
    opener = a; isOpen = true; fingers = {}; start = null;
    place = window.scrollY;
    document.documentElement.classList.add('zoom-open');
    box.showModal();
    pick(list.indexOf(a));
    // the page is put back by hand: the browser's own scroll memory can be older than this click
    history.scrollRestoration = 'manual';
    history.pushState({ mgZoom: 1 }, '');
  }
  function hide() {
    isOpen = false;
    document.documentElement.classList.remove('zoom-open');
    if (box.open) box.close();
    img.removeAttribute('src');
    if (opener) opener.focus({ preventScroll: true });
    window.scrollTo(0, place);
  }
  function close() {
    if (!isOpen) return;
    hide();
    if (history.state && history.state.mgZoom) { skip = true; history.back(); }
  }
  var skip = false;

  window.addEventListener('popstate', function (e) {
    if (!skip && !isOpen && !(e.state && e.state.mgZoom)) return;
    skip = false;
    if (isOpen) hide();
    history.scrollRestoration = 'auto';
    if (!(e.state && e.state.mgZoom)) window.scrollTo(0, place);
    e.stopImmediatePropagation();
  }, true);
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest ? e.target.closest(LINKS) : null;
    if (!a) return;
    e.preventDefault();
    open(a);
  });
})();
