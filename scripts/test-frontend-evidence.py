"""Fast policy checks; no GitHub calls required."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location(
    "evidence", Path(__file__).with_name("check-frontend-evidence.py")
)
evidence = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evidence)
ui = ("D", "apps/banking/src/components/ExportButton.tsx")
before = ("A", "docs/pr-screenshots/wallet-export-button-before.webp")
after = ("A", "docs/pr-screenshots/wallet-export-button-after.webp")
body = "## Frontend evidence\r\n\r\n- wallet-export-button: Removed Export.\r\n"
valid = lambda path: None


class EvidencePolicy(unittest.TestCase):
    def test_non_frontend_and_tests_are_exempt(self):
        self.assertEqual(evidence.check([
            ("M", "README.md"), ("M", "apps/banking/src/banking/solana.test.ts")
        ], "", valid), [])

    def test_deletion_requires_images(self):
        self.assertTrue(evidence.check([ui], body, valid))
        self.assertTrue(evidence.check([ui, before], body, valid))

    def test_pair_and_description_pass(self):
        self.assertEqual(evidence.check([ui, before, after], body, valid), [])

    def test_missing_description_or_placeholder_fails(self):
        self.assertTrue(evidence.check([ui, before, after], "", valid))
        commented = "## Frontend evidence\n<!--\n- wallet-export-button: Example.\n-->"
        self.assertTrue(evidence.check([ui, before, after], commented, valid))

    def test_bad_image_fails(self):
        self.assertTrue(evidence.check(
            [ui, before, after], body, lambda path: "exceeds 300 KiB"
        ))

    def test_reusing_old_pairs_fails(self):
        self.assertTrue(evidence.check(
            [ui, ("M", before[1]), ("M", after[1])], body, valid
        ))

    def test_uncompressed_evidence_format_fails(self):
        self.assertTrue(evidence.check([ui, ("A", before[1] + ".png")], body, valid))


if __name__ == "__main__":
    unittest.main()
