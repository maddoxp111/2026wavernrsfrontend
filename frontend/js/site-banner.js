// Compatibility cleanup for cached pages that still request the retired loader.
(function () {
  function clean() { document.querySelectorAll('.hm-banner,.hm-check,iframe[src*="ads.wavernrs.com/api/home-banner"]').forEach(function (el) { el.remove(); }); }
  clean();
  document.addEventListener('DOMContentLoaded', clean);
  window.addEventListener('wv-navigate', clean);
})();
