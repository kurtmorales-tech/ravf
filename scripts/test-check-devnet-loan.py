#!/usr/bin/env python3
"""Offline tests for the finalized Devnet loan check."""
import base64
import contextlib
import importlib.util
import io
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("loan_check", Path(__file__).with_name("check-devnet-loan.py"))
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)
PDA = "5T2ftCtzTGC3NGnKYSJZ3UTofxRWvenDXMvMKFR3J1Cf"


def account(remaining=0, owner=check.PROGRAM, discriminator=check.DISCRIMINATOR, trim=0):
    # Independent offsets from the Rust Loan account and LiteSVM fixture.
    data = bytearray(153)
    data[:8] = discriminator
    for offset, value in ((104, 7), (112, 100), (120, 101), (136, remaining)):
        data[offset:offset + 8] = value.to_bytes(8, "little")
    return {"owner": owner, "executable": False,
            "data": [base64.b64encode(data[:153 - trim]).decode(), "base64"]}


def envelope(value):
    return {"id": 1, "result": {"context": {"slot": 123}, "value": value}}


class LoanCheckTests(unittest.TestCase):
    def test_cli_accepts_matching_finalized_balance(self):
        with patch.object(check, "read_loan", return_value=envelope(account())) as rpc:
            with contextlib.redirect_stdout(io.StringIO()) as output:
                self.assertEqual(check.main([PDA, "--expect-remaining", "0"]), 0)
            rpc.assert_called_once_with(PDA)
            self.assertIn('"remaining_lamports": 0', output.getvalue())
            self.assertIn('"finalized_slot": 123', output.getvalue())

    def test_cli_rejects_nonzero_balance_when_expectation_is_zero(self):
        with patch.object(check, "read_loan", return_value=envelope(account(1))):
            with contextlib.redirect_stderr(io.StringIO()) as output:
                self.assertEqual(check.main([PDA, "--expect-remaining", "0"]), 1)
            self.assertIn("found 1", output.getvalue())

    def test_rejects_bad_owner_discriminator_length_and_amount(self):
        for value in (account(owner="other"), account(discriminator=b"not loan"), account(trim=1), account(102)):
            with self.subTest(value=value), self.assertRaises(ValueError):
                check.verify(envelope(value))

    def test_rejects_missing_account_and_rpc_error(self):
        for payload in (envelope(None), {"id": 1, "error": {"message": "unavailable"}}):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                check.verify(payload)

    def test_rpc_request_is_read_only_and_finalized(self):
        with patch.object(check, "urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value.read.return_value = b"{}"
            check.read_loan(PDA)
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, check.DEVNET)
        self.assertEqual(check.json.loads(request.data),
                         {"jsonrpc":"2.0","id":1,"method":"getAccountInfo",
                          "params":[PDA,{"commitment":"finalized","encoding":"base64"}]})


if __name__ == "__main__":
    unittest.main()
