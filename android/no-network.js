// smoke-test.sh preloads this into the app's server: a phone may be offline, so the
// server and its threads may reach nothing but the device itself.
'use strict';

const net = require('net');

const LOCAL = /^(localhost$|127\.|::1$|0\.0\.0\.0$)/;
const connect = net.Socket.prototype.connect;

net.Socket.prototype.connect = function(...args) {
  // net.connect passes its arguments on as one array; otherwise they are (options) or (port, host).
  const [first, second] = Array.isArray(args[0]) ? args[0] : args;
  const host = typeof first === 'object' ? first.host : second;
  if (typeof host === 'string' && !LOCAL.test(host)) {
    process.stderr.write(`network: the server tried to reach ${host}\n`);
    process.nextTick(() => this.destroy(new Error('no network in the app')));
    return this;
  }
  return connect.apply(this, args);
};
