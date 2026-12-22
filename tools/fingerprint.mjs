import {createHash} from 'node:crypto';

// Asset URLs change with the bytes a browser consumes, independently of
// the page revision. One format for artwork, audio and per-venue data.
export const fingerprint=data=>createHash('sha256').update(data).digest('hex').slice(0,14);
