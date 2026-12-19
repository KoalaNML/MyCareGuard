#pragma once

#include <stdint.h>

/*
 * Apple Offline Finding advertisement key (28 bytes, the SECP224R1 public key
 * X coordinate). Base64:
 *   QFOROFOlVAgEoQ355b6bcjGMSASWKtRDGx8QKA==
 *
 * Matching private key (keep secret; used by the Find My bridge / app):
 *   PXmTCERIz2Wotz87le8g/uPOhchGMB6dt3vf1Q==
 *
 * SHA-256(advertisement key), base64 (the `ids` value for Macless Haystack):
 *   7UYI08PXNREVOxx4jZTnkmzDqeEvluhMI8hSKdPt3xc=
 *
 * Static BLE address derived from the key: C0:53:91:38:53:A5
 */
static const uint8_t MCG_ADV_KEY[28] = {
    0x40, 0x53, 0x91, 0x38, 0x53, 0xa5, 0x54, 0x08,
    0x04, 0xa1, 0x0d, 0xf9, 0xe5, 0xbe, 0x9b, 0x72,
    0x31, 0x8c, 0x48, 0x04, 0x96, 0x2a, 0xd4, 0x43,
    0x1b, 0x1f, 0x10, 0x28,
};
