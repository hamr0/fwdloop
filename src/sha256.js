// M21 item 12: the ONE sha256 of a piece of data, as lower-case hex. Bytes (a Buffer) hash as they are; a string hashes as its UTF-8 bytes.
// A frozen input's recorded hash is of its BYTES: check it on the bytes (src/inside.js `readBytesInside`), never on text decoded from them.
import { createHash } from 'node:crypto';

/** @param {Buffer|Uint8Array|string} data @returns {string} */
export const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
