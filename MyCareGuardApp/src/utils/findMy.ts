import { Buffer } from 'buffer';
import { gcm } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { ec as EC } from 'elliptic';

const curve = new EC('p224');

/** Seconds between the Unix epoch and Apple's 2001-01-01 epoch. */
const APPLE_EPOCH_OFFSET = 978_307_200;

export interface AppleFindMyLocation {
  latitude: number;
  longitude: number;
  /** Horizontal accuracy in metres (decrypted payload byte 8). */
  accuracy: number;
  /** Absolute Unix timestamp in milliseconds. */
  timestamp: number;
  /** Finder confidence 0-100 (plaintext payload byte 4). */
  confidence: number;
  status: number;
}

function decodeBase64(value: string): Buffer | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const buffer = Buffer.from(trimmed, 'base64');
    return buffer.length > 0 ? buffer : null;
  } catch {
    return null;
  }
}

/**
 * Decrypts one Apple Offline Finding location report.
 *
 * Wire format (88 bytes, sometimes with a spurious byte at index 4):
 *   [0..4)   uint32 seconds since 2001-01-01
 *   [4]      finder confidence
 *   [5..62)  ephemeral SECP224R1 public key (uncompressed, 0x04 || X || Y)
 *   [62..72) AES-GCM ciphertext (10 bytes)
 *   [72..88) AES-GCM tag (16 bytes)
 *
 * The AES key/IV come from an ANSI X9.63 KDF over the ECDH shared secret and
 * the ephemeral public key, matching OpenHaystack / Macless Haystack.
 */
export function decryptFindMyReport(
  payloadBase64: string,
  privateKeyBase64: string,
): AppleFindMyLocation | null {
  const privateKey = decodeBase64(privateKeyBase64);
  if (!privateKey || privateKey.length !== 28) {
    return null;
  }

  let payload = decodeBase64(payloadBase64);
  if (!payload) {
    return null;
  }

  // Some Apple payloads carry a duplicate length byte that must be dropped.
  if (payload.length > 88) {
    payload = Buffer.concat([payload.subarray(0, 4), payload.subarray(5)]);
  }

  if (payload.length < 88) {
    return null;
  }

  const timestampSeconds = payload.readUInt32BE(0);
  const confidence = payload[4];
  const ephemeralKey = payload.subarray(5, 62);
  const ciphertext = payload.subarray(62, 72);
  const tag = payload.subarray(72);

  try {
    const key = curve.keyFromPrivate(privateKey);
    const ephemeralPoint = curve.keyFromPublic(ephemeralKey).getPublic();
    const sharedPoint = key.derive(ephemeralPoint);
    const sharedSecret = Buffer.from(sharedPoint.toArray('be', 28));

    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(1, 0);
    const derived = Buffer.from(
      sha256(Buffer.concat([sharedSecret, counter, ephemeralKey])),
    );

    const aesKey = derived.subarray(0, 16);
    const iv = derived.subarray(16, 32);
    const plaintext = Buffer.from(
      gcm(aesKey, iv).decrypt(Buffer.concat([ciphertext, tag])),
    );

    if (plaintext.length < 10) {
      return null;
    }

    const latitude = plaintext.readInt32BE(0) / 10_000_000;
    const longitude = plaintext.readInt32BE(4) / 10_000_000;
    const accuracy = plaintext[8];
    const status = plaintext[9];

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return null;
    }

    return {
      latitude,
      longitude,
      accuracy: accuracy > 0 ? accuracy : 12,
      timestamp: (timestampSeconds + APPLE_EPOCH_OFFSET) * 1000,
      confidence,
      status,
    };
  } catch {
    return null;
  }
}
