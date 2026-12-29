// The app works without a network, so nothing in it may lead off the phone.
// build-apk.sh puts this into the packaged index.html. Links to other sites, and to
// the pages that only the public server has, are taken away: a link made of words
// is hidden, and one around a picture stays as the picture. New links are covered
// without a change here.
(function() {
  var ONLINE_PAGES = /^\/(proposal|rulings)\/?$/;

  function leadsOut(link) {
    var url = new URL(link.getAttribute('href'), location.href);
    return url.origin === location.origin ? ONLINE_PAGES.test(url.pathname) : !/^(blob|data|javascript):$/.test(url.protocol);
  }

  function disarm(link) {
    if (link.hasAttribute('href') && leadsOut(link)) {
      link.removeAttribute('href');
      if (!link.querySelector('div, img, svg')) {
        link.style.display = 'none';
      }
    }
  }

  new MutationObserver(function() {
    document.querySelectorAll('a[href]').forEach(disarm);
  }).observe(document.documentElement, {childList: true, subtree: true, attributes: true, attributeFilter: ['href']});

  // The help page's tab of rulebooks holds nothing but links to them. The game's own
  // styles load after this one.
  var style = document.createElement('style');
  style.textContent = '#radio-rulebooks, label[for="radio-rulebooks"] { display: none !important; }';
  document.head.appendChild(style);
})();
