// The collector circle page's Light / Dark button (IA-ART-SITE-REPO#18). The page is dark unless the visitor chose
// light; the choice is the site's own (theme.js keeps it in localStorage 'theme'), so the header switch agrees.
(function () {
  var b = document.querySelector('[data-circle-theme]');
  if (!b) return;
  var d = document.documentElement;
  var light = function () {
    return d.getAttribute('data-theme') === 'light';
  };
  var label = function () {
    b.textContent = light() ? 'Dark' : 'Light';
    b.setAttribute('aria-pressed', light() ? 'true' : 'false');
  };
  b.hidden = false;
  label();
  b.addEventListener('click', function () {
    var n = light() ? 'dark' : 'light';
    d.setAttribute('data-theme', n);
    try {
      localStorage.setItem('theme', n);
    } catch (e) {}
    label();
  });
  new MutationObserver(label).observe(d, {attributes: true, attributeFilter: ['data-theme']});
})();
