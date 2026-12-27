// M28 am4 test only (NODE_OPTIONS=--import): the name `two-dead.test` resolves to the two loopback addresses, so a connection to a closed port on it fails the way a real host with more
// than one address does: node throws an AggregateError whose own message is empty, with the two reasons inside. No network.
import dns from 'node:dns';

const real = dns.lookup;
dns.lookup = function lookup(hostname, options, callback) {
  if (hostname !== 'two-dead.test') return real.call(this, hostname, options, callback);
  const done = typeof options === 'function' ? options : callback;
  const both = [{ address: '127.0.0.1', family: 4 }, { address: '::1', family: 6 }];
  return process.nextTick(() => (options?.all ? done(null, both) : done(null, both[0].address, 4)));
};
