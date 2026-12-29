// The methods the client uses that a WebView older than Chrome 110 lacks. Without them a page stays blank.
// build-apk.sh puts this into the app's index.html, so it runs before the game's scripts.
(function() {
  'use strict';
  function polyfill(target, name, value) {
    if (typeof target[name] !== 'function') {
      Object.defineProperty(target, name, {value: value, writable: true, configurable: true, enumerable: false});
    }
  }
  function at(index) {
    var i = Math.trunc(index) || 0;
    return this[i < 0 ? this.length + i : i];
  }
  polyfill(Array.prototype, 'at', at);
  polyfill(String.prototype, 'at', at);
  polyfill(Array.prototype, 'toSorted', function(compareFn) {
    return this.slice().sort(compareFn);
  });
  polyfill(Array.prototype, 'toReversed', function() {
    return this.slice().reverse();
  });
  polyfill(Object, 'hasOwn', function(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  });
})();
