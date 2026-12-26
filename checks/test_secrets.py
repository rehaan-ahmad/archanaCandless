"""Build synthetic patterns in memory. Never print their values."""
import unittest

from scan_secrets import findings


class CredentialTest(unittest.TestCase):
    def test_reject_credentials_in_docs_and_code(self):
        for prefix in (b"sk_" + b"live_", b"rk_" + b"test_", b"whsec" + b"_"):
            self.assertEqual(list(findings(b"\n" + prefix + b"a" * 24)), [("Payment key", 2)])
        url = b"postgresql:" + b"//user:" + b"placeholder" + b"@host.invalid/db"
        self.assertEqual(list(findings(url)), [("PostgreSQL credentials", 1)])
        self.assertEqual(len(list(findings(b"POSTGRES_PASSWORD=" + b"x" * 18))), 1)

    def test_allow_empty_configuration(self):
        self.assertFalse(list(findings(b"SESSION_SECRET=\nPOSTGRES_PASSWORD=\n")))
        self.assertFalse(list(findings(b"process.env.RAZORPAY_KEY_SECRET")))


if __name__ == "__main__":
    unittest.main()
