// The booth display: one piece at a time, the next every DWELL seconds; swipe, the arrow keys or the buttons move it,
// a tap anywhere pauses it for a while. The screen stays awake where the browser allows. After IDLE minutes with no
// touch it starts again from the first piece, and while nobody touches it, it reloads every RELOAD minutes so a sale
// or a new piece shows. The Ask sheet (opened by "Ask about this piece") pauses it; when idle the sheet is closed.
// Fair wifi comes and goes, so the display never depends on it once loaded: every picture is fetched up front, a reload
// happens only after the page answered a check (so the screen never turns into the browser's offline page), and
// while the iPad is offline the Ask buttons step back (the QR codes keep working on visitors' own phones).
(function () {
  var root = document.querySelector('[data-kiosk]');
  if (!root) return;
  var slides = [].slice.call(root.querySelectorAll('.k-slide'));
  if (!slides.length) return;
  var DWELL = 12000;
  var IDLE = 2 * 60000;
  var RELOAD = 20 * 60000;
  var i = 0;
  var playing = true;
  var timer = null;
  var lastTouch = Date.now();
  var loadedAt = Date.now();
  var count = root.querySelector('[data-k=n]');
  var play = root.querySelector('[data-k=play]');

  root.classList.add('on');
  // Pictures past the first load lazily; in the slideshow they are hidden, so ask for the next one ahead of time.
  function warm(n) {
    var img = slides[n] && slides[n].querySelector('img');
    if (img && img.loading === 'lazy') img.loading = 'eager';
  }
  function show(n) {
    i = (n + slides.length) % slides.length;
    slides.forEach(function (s, k) {
      s.classList.toggle('is-on', k === i);
      s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
      if ('inert' in s) s.inert = k !== i;
    });
    if (count) count.textContent = String(i + 1);
    warm((i + 1) % slides.length);
  }
  function sheetOpen() {
    return !!document.querySelector('.sheet-back');
  }
  // Reload only when the page is reachable right now; otherwise try again at the next tick.
  var checking = false;
  function reloadIfOnline() {
    if (checking || navigator.onLine === false) return;
    checking = true;
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var t = setTimeout(function () {
      if (ctl) ctl.abort();
    }, 8000);
    fetch(location.href, {cache: 'no-store', credentials: 'same-origin', signal: ctl ? ctl.signal : undefined}).then(
      function (r) {
        clearTimeout(t);
        checking = false;
        if (r.ok && Date.now() - lastTouch > IDLE) location.reload();
      },
      function () {
        clearTimeout(t);
        checking = false;
      },
    );
  }
  function tick() {
    var now = Date.now();
    if (now - lastTouch > IDLE) {
      if (sheetOpen() && window.StudioSheet && window.StudioSheet.close) window.StudioSheet.close();
      if (now - loadedAt > RELOAD) reloadIfOnline();
      if (!playing) setPlaying(true);
    }
    if (playing && !sheetOpen() && !document.hidden) show(i + 1);
  }
  function restart() {
    clearInterval(timer);
    timer = setInterval(tick, DWELL);
  }
  function setPlaying(on) {
    playing = on;
    if (play) {
      play.textContent = on ? play.getAttribute('data-pause') || 'Pause' : play.getAttribute('data-play') || 'Play';
      play.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    restart();
  }
  function touched() {
    lastTouch = Date.now();
    restart();
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-k]');
    touched();
    if (!b) return;
    var k = b.getAttribute('data-k');
    if (k === 'next') show(i + 1);
    else if (k === 'prev') show(i - 1);
    else if (k === 'play') setPlaying(!playing);
  });
  document.addEventListener('keydown', function (e) {
    if (sheetOpen()) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      touched();
      show(e.key === 'ArrowRight' ? i + 1 : i - 1);
    } else if (e.key === ' ' && e.target === document.body) {
      e.preventDefault();
      touched();
      setPlaying(!playing);
    }
  });
  var x0 = null;
  var y0 = 0;
  root.addEventListener(
    'touchstart',
    function (e) {
      touched();
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    },
    {passive: true},
  );
  root.addEventListener(
    'touchend',
    function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      var dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) show(dx < 0 ? i + 1 : i - 1);
    },
    {passive: true},
  );

  // Keep the screen on (Safari 16.4+, Chrome); asked again whenever the page comes back into view.
  var lock = null;
  function wake() {
    if (!navigator.wakeLock || document.hidden || lock) return;
    navigator.wakeLock.request('screen').then(
      function (l) {
        lock = l;
        l.addEventListener('release', function () {
          lock = null;
        });
      },
      function () {},
    );
  }
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('click', wake);
  wake();

  // Every picture, once the first piece is on screen: then a slide never waits on the network.
  function warmAll() {
    slides.forEach(function (s, k) {
      warm(k);
    });
  }
  if (document.readyState === 'complete') setTimeout(warmAll, 1000);
  else
    window.addEventListener('load', function () {
      setTimeout(warmAll, 1000);
    });
  function online() {
    root.classList.toggle('offline', navigator.onLine === false);
  }
  window.addEventListener('online', online);
  window.addEventListener('offline', online);
  online();

  show(0);
  // The fade only from here on, so the first piece is simply there.
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      root.classList.add('ready');
    });
  });
  restart();
})();
