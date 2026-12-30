// A WebView drops downloads without a word. This hands a text file that the page offers to the app, which asks
// where to save it. build-apk.sh puts this into the packaged index.html.
(function() {
  'use strict';
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function() {
    if (window.TMFiles === undefined || !this.download || this.href.indexOf('blob:') !== 0) {
      click.call(this);
      return;
    }
    var name = this.download;
    // The page may let go of the address right after this call, so it is fetched now.
    fetch(this.href)
      .then(function(response) {
        return response.text();
      })
      .then(function(text) {
        window.TMFiles.saveText(name, text);
      });
  };
})();
