// The app's round menu button lies in the bottom right corner of the screen, where the history and replay panel
// of the game is too. This moves the panel above the button. build-apk.sh puts this into the packaged index.html.
(function() {
  'use strict';
  var style = document.createElement('style');
  // The button reaches 52 dp up, under 15% of the shorter side of a phone 360 dp wide or more. The panel is zoomed 1.8 times
  // on a phone held upright (replay.less), and so are the lengths in it. The game's own styles load after this one.
  style.textContent = '.replay-panel { bottom: 15vmin !important; max-height: calc(100vh - 116px - 15vmin) !important; }' +
    ' @media (hover: none) and (pointer: coarse) and (orientation: portrait) and (min-width: 768px) {' +
    ' .replay-panel { bottom: calc(15vmin / 1.8) !important; max-height: calc((100vh - 116px - 15vmin) / 1.8) !important; } }';
  document.head.appendChild(style);
})();
