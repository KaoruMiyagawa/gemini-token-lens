import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

// Rasterized from GeminiCat.tsx with status=live, action=stand, facing=right and frame=0.
const standingCat = [
  'T..........T..',
  'PP........PP..',
  'HHHHHHHHHHHH..',
  'PPPPPPPPPPPP..',
  'PPEPPPPPPEPP.T',
  'PPEPPPPPPEPP.T',
  'PPPPPPPPPPPPDT',
  'PPPPPPPPPPPPP.',
  'SSSSSSSSSSSS..',
  '.P.T....P.T...',
  '.P.T....P.T...',
];

const palette = {
  T: Buffer.from('a798f6ff', 'hex'),
  P: Buffer.from('9f8ff2ff', 'hex'),
  H: Buffer.from('a697f6ff', 'hex'),
  S: Buffer.from('9685eaff', 'hex'),
  E: Buffer.from('1c1917ff', 'hex'),
  D: Buffer.from('8878deff', 'hex'),
  '.': Buffer.alloc(4),
};

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function pngChunk(type, data) {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 'ascii');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  return chunk;
}

function encodeIcon(size) {
  const scale = size / 16;
  const left = Math.floor((size - standingCat[0].length * scale) / 2);
  const top = Math.floor((size - standingCat.length * scale) / 2);
  const stride = 1 + size * 4;
  // Each scanline starts with a zero filter byte. Untouched pixels are transparent.
  const scanlines = Buffer.alloc(size * stride);

  for (const [row, cells] of standingCat.entries()) {
    for (let y = 0; y < scale; y++) {
      const start = (top + row * scale + y) * stride + 1 + left * 4;
      for (let col = 0; col < cells.length; col++) {
        const pixel = palette[cells[col]];
        for (let x = 0; x < scale; x++) {
          pixel.copy(scanlines, start + (col * scale + x) * 4);
        }
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // Bits per channel
  header[9] = 6; // RGBA
  return Buffer.concat([
    pngSignature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(scanlines)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const output = new URL('../public/icons/', import.meta.url);
mkdirSync(output, { recursive: true });
for (const size of [16, 48, 128]) {
  writeFileSync(new URL(`icon${size}.png`, output), encodeIcon(size));
}
