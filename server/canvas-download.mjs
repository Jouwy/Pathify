import { lookup } from 'node:dns/promises';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { Readable } from 'node:stream';

const nonPublic = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) nonPublic.addSubnet(address, prefix, 'ipv4');

const globalIPv6 = new BlockList();
globalIPv6.addSubnet('2000::', 3, 'ipv6');
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
]) nonPublic.addSubnet(address, prefix, 'ipv6');

function publicAddress({ address, family }) {
  if (isIP(address) !== family) return false;
  if (family === 4) return !nonPublic.check(address, 'ipv4');
  return globalIPv6.check(address, 'ipv6') && !nonPublic.check(address, 'ipv6');
}

export class UnsafeDownloadAddress extends Error {}

function lookupPublic(hostname, options, callback) {
  // The HTTPS connection uses these same resolved addresses with the original hostname for TLS.
  lookup(hostname, { all: true }).then((addresses) => {
    if (!addresses.length || !addresses.every(publicAddress)) {
      callback(new UnsafeDownloadAddress());
      return;
    }
    const eligible = options.family ? addresses.filter(({ family }) => family === options.family) : addresses;
    if (!eligible.length) {
      callback(new UnsafeDownloadAddress());
      return;
    }
    if (options.all) callback(null, eligible);
    else callback(null, eligible[0].address, eligible[0].family);
  }, callback);
}

export function getCanvasFileResponse(url, { canvasOrigin, token, signal }) {
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      isIP(url.hostname.replace(/^\[|\]$/g, ''))) {
    return Promise.reject(new UnsafeDownloadAddress());
  }
  const headers = { Accept: 'application/pdf, application/octet-stream', 'Accept-Encoding': 'identity' };
  if (token && url.origin === canvasOrigin) headers.Authorization = `Bearer ${token}`;

  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: 'GET',
      headers,
      signal,
      agent: false,
      lookup: lookupPublic,
      rejectUnauthorized: true,
      maxHeaderSize: 16 * 1024,
    }, (incoming) => {
      const headers = new Headers();
      for (const name of ['location', 'content-type', 'content-length', 'content-encoding']) {
        const values = incoming.headersDistinct[name];
        if (values?.length === 1) headers.set(name, values[0]);
        else if (values?.length > 1) {
          incoming.destroy();
          reject(new UnsafeDownloadAddress());
          return;
        }
      }
      resolve({
        status: incoming.statusCode,
        headers,
        body: Readable.toWeb(incoming, {
          strategy: { highWaterMark: incoming.readableHighWaterMark, size: (chunk) => chunk.length },
        }),
      });
    });
    request.once('error', reject);
    request.end();
  });
}
