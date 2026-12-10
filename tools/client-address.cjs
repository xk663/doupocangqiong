'use strict';
const { isIP } = require('node:net');

function normalize(address) {
 if (typeof address !== 'string' || address.length > 80) return '';
 const value = address.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
 if (!isIP(value)) return '';
 try{return isIP(value) === 6 ? new URL('http://[' + value + ']').hostname.slice(1, -1) : value;}catch{return '';}
}
function clientAddress(req, trustedProxies = []) {
 const peer = normalize(req.socket?.remoteAddress);
 if (!peer) return '';
 const trusted = new Set(trustedProxies.map(normalize));
 if (!trusted.has(peer)) return peer;
 const forwarded = req.headers['x-forwarded-for'];
 if (typeof forwarded !== 'string' || forwarded.length > 1024) return '';
 const chain = forwarded.split(',').map(normalize);
 if (!chain.length || chain.length > 16 || chain.some(ip => !ip)) return '';
 // Walk from the socket towards the client; ignore attacker-supplied leftmost hops.
 chain.push(peer);
 while (chain.length > 1 && trusted.has(chain.at(-1))) chain.pop();
 return chain.at(-1);
}
function trustedProxyConfiguration(value = '') {
 const entries = value.split(',').map(x => x.trim()).filter(Boolean);
 if (entries.some(x => !normalize(x))) throw Error('TRUSTED_PROXY_IPS must contain explicit IP addresses');
 return entries.map(normalize);
}
module.exports = { clientAddress, normalize, trustedProxyConfiguration };
