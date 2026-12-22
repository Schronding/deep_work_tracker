// make.ts: writes the four sounds in this folder. Change a note below, then: bun sounds/make.ts
//
// Soft bells, made from numbers, so there's nothing to download and nothing to license.
// Falling notes mean "look away"; rising notes mean "you can look back".
import { join } from "node:path";

const RATE = 44100;

/** One bell: a note, when it starts and how long it rings (seconds). */
type Bell = { hz: number; at: number; ring: number; loud?: number };

const SOUNDS: Record<string, Bell[]> = {
  "look-away": [{ hz: 784, at: 0, ring: 1.4 }, { hz: 523, at: 0.22, ring: 1.8 }],
  "look-back": [{ hz: 523, at: 0, ring: 1.2 }, { hz: 784, at: 0.18, ring: 1.6 }],
  "hour-done": [{ hz: 523, at: 0, ring: 1.6 }, { hz: 659, at: 0.24, ring: 1.6 }, { hz: 784, at: 0.48, ring: 2.4 }],
  "ask": [{ hz: 587, at: 0, ring: 1.2, loud: 0.7 }],
};

function samples(bells: Bell[]): Int16Array {
  const seconds = Math.max(...bells.map((b) => b.at + b.ring));
  const out = new Float64Array(Math.ceil(seconds * RATE));
  for (const { hz, at, ring, loud = 1 } of bells) {
    const from = Math.floor(at * RATE);
    for (let i = 0; i < ring * RATE; i++) {
      const t = i / RATE;
      const attack = Math.min(1, t / 0.008); // a short rise, so it doesn't click
      const release = Math.min(1, (ring - t) / 0.05);
      // A bell is a note plus fainter, faster-fading higher ones.
      const tone =
        Math.sin(2 * Math.PI * hz * t) * Math.exp(-3.2 * t) +
        0.35 * Math.sin(2 * Math.PI * hz * 2 * t) * Math.exp(-5.5 * t) +
        0.12 * Math.sin(2 * Math.PI * hz * 3.01 * t) * Math.exp(-9 * t);
      out[from + i]! += tone * attack * release * loud * 0.32;
    }
  }
  return Int16Array.from(out, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
}

function wav(data: Int16Array): Uint8Array {
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); header.setUint32(4, 36 + data.byteLength, true); text(8, "WAVEfmt ");
  header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true);
  header.setUint32(24, RATE, true); header.setUint32(28, RATE * 2, true);
  header.setUint16(32, 2, true); header.setUint16(34, 16, true);
  text(36, "data"); header.setUint32(40, data.byteLength, true);
  return Buffer.concat([new Uint8Array(header.buffer), new Uint8Array(data.buffer)]);
}

for (const [name, bells] of Object.entries(SOUNDS)) {
  await Bun.write(join(import.meta.dir, `${name}.wav`), wav(samples(bells)));
  console.log(`${name}.wav`);
}
