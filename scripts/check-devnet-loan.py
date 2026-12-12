#!/usr/bin/env python3
"""Read a RavF Devnet loan at finalized commitment. No wallet or signing."""
import argparse
import base64
import binascii
import hashlib
import json
import struct
import sys
from urllib.request import Request, urlopen

DEVNET = "https://api.devnet.solana.com"
PROGRAM = "Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD"
DISCRIMINATOR = hashlib.sha256(b"account:Loan").digest()[:8]
LAYOUT = struct.Struct("<8s32s32s32sQQQqQqB")
BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def public_key(text):
    if not 32 <= len(text) <= 44 or any(c not in BASE58 for c in text):
        raise argparse.ArgumentTypeError("expected a base58 public key (loan PDA)")
    value = 0
    for c in text:
        value = value * 58 + BASE58.index(c)
    if (value.bit_length() + 7) // 8 + len(text) - len(text.lstrip("1")) != 32:
        raise argparse.ArgumentTypeError("expected a 32-byte public key (loan PDA)")
    return text


def amount(text):
    if not text.isascii() or not text.isdecimal() or len(text) > 20 or int(text) >= 2**64:
        raise argparse.ArgumentTypeError("expected an unsigned lamport amount")
    return int(text)


def read_loan(pda):
    payload = {"jsonrpc": "2.0", "id": 1, "method": "getAccountInfo",
               "params": [pda, {"commitment": "finalized", "encoding": "base64"}]}
    request = Request(DEVNET, json.dumps(payload).encode(),
                      {"Content-Type": "application/json"}, method="POST")
    with urlopen(request, timeout=15) as response:
        raw = response.read(65537)
    if len(raw) > 65536:
        raise ValueError("unexpectedly large RPC response")
    return json.loads(raw)


def verify(payload):
    if not isinstance(payload, dict) or payload.get("id") != 1 or "error" in payload:
        raise ValueError("Devnet RPC did not return a successful account response")
    try:
        result = payload["result"]
        slot = result["context"]["slot"]
        account = result["value"]
    except (KeyError, TypeError):
        raise ValueError("missing account or slot in RPC response") from None
    if type(slot) is not int or slot < 0:
        raise ValueError("invalid finalized slot")
    if account is None:
        raise ValueError("account not found at finalized commitment on Devnet")
    if not isinstance(account, dict) or account.get("owner") != PROGRAM or account.get("executable") is not False:
        raise ValueError("account is not a data account owned by the RavF Devnet program")
    data = account.get("data")
    if not isinstance(data, list) or len(data) != 2 or data[1] != "base64" or not isinstance(data[0], str):
        raise ValueError("expected base64 account data")
    try:
        decoded = base64.b64decode(data[0], validate=True)
    except binascii.Error:
        raise ValueError("invalid base64 account data") from None
    if len(decoded) != LAYOUT.size or decoded[:8] != DISCRIMINATOR:
        raise ValueError("account does not match the current RavF Loan layout")
    _, _, _, _, loan_id, principal, total_due, _, remaining, _, _ = LAYOUT.unpack(decoded)
    if not 0 < principal <= total_due or remaining > total_due:
        raise ValueError("invalid loan amounts in the account")
    return {"finalized_slot": slot, "loan_id": loan_id, "principal_lamports": principal,
            "total_due_lamports": total_due, "remaining_lamports": remaining}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("loan_pda", type=public_key, help="loan account address, not a wallet or transaction signature")
    parser.add_argument("--expect-remaining", required=True, type=amount, metavar="LAMPORTS")
    args = parser.parse_args(argv)
    try:
        evidence = verify(read_loan(args.loan_pda))
        if evidence["remaining_lamports"] != args.expect_remaining:
            raise ValueError(f"expected {args.expect_remaining} remaining lamports; found {evidence['remaining_lamports']}")
    except (OSError, ValueError) as exc:
        print(f"Devnet loan check failed: {exc}", file=sys.stderr)
        return 1
    print(json.dumps({"cluster": "devnet", "program": PROGRAM, "loan_pda": args.loan_pda, **evidence}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
