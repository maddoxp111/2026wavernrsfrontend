// Serve the tag from a real WAVERNRS URL. Keep the provider isolated from the
// account, player and router, including when someone opens this URL directly.
module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox");
  const dest = req.headers['sec-fetch-dest'];
  const site = req.headers['sec-fetch-site'];
  if ((dest && dest !== 'iframe') || (site && site !== 'same-origin')) {
    return res.status(204).end();
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>WAVERNRS banner</title>
<style>body{margin:0;overflow:hidden}iframe{border:0}</style></head><body>
<script>
  // Ignore pixels, empty frames and failed images. A frame's contents may
  // be cross-origin, so only inspect its element and load event here.
  var loaded = new WeakSet();
  var visible = false;
  function checkBanner() {
    var filled = Array.from(document.querySelectorAll('iframe,img,video,canvas,object')).some(function(el) {
      var rect = el.getBoundingClientRect();
      if (rect.width < 300 || rect.height < 40 || rect.right < 300 || rect.bottom < 40 ||
          rect.left > 20 || rect.top > 10) return false;
      var style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.opacity === '0') return false;
      if (el.tagName === 'IMG') return el.complete && el.naturalWidth > 1 && el.naturalHeight > 1;
      if (el.tagName === 'IFRAME') {
        return loaded.has(el) && (el.srcdoc.trim() || (el.getAttribute('src') && el.src !== 'about:blank'));
      }
      return true;
    });
    if (filled !== visible) {
      visible = filled;
      parent.postMessage(filled ? 'wv-banner-ready' : 'wv-banner-empty', '*');
    }
  }
  // Collapse a completed empty response promptly. The Home page also has
  // a fallback deadline for requests that never complete.
  window.addEventListener('load', function() {
    setTimeout(function() {
      checkBanner();
      if (!visible && !document.querySelector('iframe,img,video,canvas,object')) {
        parent.postMessage('wv-banner-empty','*');
      }
    }, 2500);
  });
  document.addEventListener('load', function(event) {
    loaded.add(event.target);
    checkBanner();
  }, true);
  new MutationObserver(checkBanner).observe(document.body, {
    childList:true, subtree:true, attributes:true, attributeFilter:['style','class','hidden','src','srcdoc','width','height']
  });
</script>
<script>
  atOptions = {
    'key' : 'f55761bcc6d107ae448b97aa362b989e',
    'format' : 'iframe',
    'height' : 50,
    'width' : 320,
    'params' : {}
  };
</script>
<script data-cfasync="false" src="https://bauval.org/22/f55761bcc6d107ae448b97aa362b989e" onerror="parent.postMessage('wv-banner-error','*')"></script>
</body></html>`);
};
