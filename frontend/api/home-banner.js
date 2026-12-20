// Serve the tag from a real WAVERNRS URL. Keep the provider isolated from the
// account, player and router, including when someone opens this URL directly.
module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "frame-ancestors https://www.wavernrs.com; sandbox allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox");
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const dest = req.headers['sec-fetch-dest'];
  const site = req.headers['sec-fetch-site'];
  if (req.headers.host !== 'ads.wavernrs.com' || (dest && dest !== 'iframe') ||
      (site && site !== 'same-site') ||
      (req.headers.referer && req.headers.referer !== 'https://www.wavernrs.com/')) {
    return res.status(204).end();
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>WAVERNRS banner</title>
<style>body{margin:0;overflow:hidden}iframe{border:0}</style></head><body>
<script>
  function notify(message) {
    parent.postMessage('wv-banner-' + message, 'https://www.wavernrs.com');
  }
  notify('start');
  // The provider creates about:blank and then writes the artwork into it.
  // Only inspect a document if it belongs to this isolated banner origin.
  function hasContent(el) {
    if (el.srcdoc.trim() || (el.getAttribute('src') && el.src !== 'about:blank')) return loaded.has(el);
    var body = el.contentDocument && el.contentDocument.body;
    if (!body) return false;
    return Array.from(body.querySelectorAll('img,iframe,video,canvas,object,a,svg,div')).some(function(item) {
      var r = item.getBoundingClientRect();
      if (r.width < 280 || r.height < 35 || getComputedStyle(item).visibility === 'hidden') return false;
      if (item.tagName === 'IMG') return item.complete && item.naturalWidth > 1;
      if (item.tagName === 'DIV' || item.tagName === 'A')
        return getComputedStyle(item).backgroundImage !== 'none' || !!item.innerText.trim();
      return true;
    });
  }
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
      if (el.tagName === 'IFRAME') return hasContent(el);
      return true;
    });
    if (filled !== visible) {
      visible = filled;
      if (filled) clearInterval(pending);
      notify(filled ? 'ready' : 'empty');
    }
  }
  // Mutations in the nested document don't reach the outer observer.
  var pending = setInterval(checkBanner, 200);
  setTimeout(function() { clearInterval(pending); }, 8000);
  // Collapse a completed empty response promptly. The Home page also has
  // a fallback deadline for requests that never complete.
  window.addEventListener('load', function() {
    setTimeout(function() {
      checkBanner();
      if (!visible && !document.querySelector('iframe,img,video,canvas,object')) {
        notify('empty');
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
<script data-cfasync="false" src="https://bauval.org/22/f55761bcc6d107ae448b97aa362b989e" onload="notify('script')" onerror="notify('error')"></script>
</body></html>`);
};
