#!/usr/bin/env python3
"""Scan for the MyCareGuard ESP32-C3 Apple Offline Finding beacon.

Usage:
    python -m pip install --user bleak
    python scan_beacon.py                  # 15 s scan, MCG test key
    python scan_beacon.py --key <base64>   # different 28-byte adv key
    python scan_beacon.py --seconds 30

Prints every matching advertisement with RSSI, so you can confirm the beacon
is alive before debugging the phone app.

bleak's ``manufacturer_data`` strips the 2-byte company ID, so the payload
arrives as ``12 19 <status> <22 key bytes> <key[0] >> 6> <hint>``.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import sys

DEFAULT_KEY = "QFOROFOlVAgEoQ355b6bcjGMSASWKtRDGx8QKA=="
APPLE_COMPANY_ID = 0x004C
OFFLINE_FINDING_TYPE = 0x12
OFFLINE_FINDING_LENGTH = 0x19


def decode_key(value: str) -> bytes:
    key = base64.b64decode(value)
    if len(key) != 28:
        raise SystemExit(f"Advertisement key must be 28 bytes, got {len(key)}.")
    return key


def derived_address(key: bytes) -> str:
    return ":".join(
        f"{byte:02X}" for byte in (key[0] | 0xC0, key[1], key[2], key[3], key[4], key[5])
    )


def payload_matches(payload: bytes, key: bytes) -> bool:
    if len(payload) < 27:
        return False
    if payload[0] != OFFLINE_FINDING_TYPE or payload[1] != OFFLINE_FINDING_LENGTH:
        return False
    if payload[3:25] != key[6:28]:
        return False
    return (payload[25] & 0x03) == (key[0] >> 6)


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--key", default=DEFAULT_KEY)
    parser.add_argument("--seconds", type=float, default=15.0)
    args = parser.parse_args()

    try:
        from bleak import BleakScanner
    except ImportError:
        print("bleak is not installed. Run: python -m pip install --user bleak")
        return 2

    key = decode_key(args.key)
    address = derived_address(key)
    print(f"Advertisement key: {base64.b64encode(key).decode()}")
    print(f"Expecting BLE address: {address}")
    print(f"Scanning for {args.seconds:.0f}s...\n")

    found = 0

    def on_detection(device, advertisement) -> None:
        nonlocal found
        payload = advertisement.manufacturer_data.get(APPLE_COMPANY_ID)
        address_match = device.address.upper() == address
        data_match = payload is not None and payload_matches(payload, key)
        if not address_match and not data_match:
            return

        found += 1
        name = advertisement.local_name or device.name or "(no name)"
        print(
            f"[{found:3d}] {device.address}  RSSI {advertisement.rssi:4d} dBm  "
            f"{name}"
        )
        if payload is not None:
            print(f"      manufacturer data: {payload.hex(' ')}")

    scanner = BleakScanner(detection_callback=on_detection)
    await scanner.start()
    await asyncio.sleep(args.seconds)
    await scanner.stop()

    if found == 0:
        print("No matching advertisements. Check power, the flashed key, and the adapter.")
        return 1

    print(f"\nOK — {found} matching advertisement(s).")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    except KeyboardInterrupt:
        sys.exit(130)
