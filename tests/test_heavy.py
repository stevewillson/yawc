"""Regression checks for the benchmark correctness gate."""
import unittest

from heavy import check_results


class BenchmarkTests(unittest.TestCase):
    def setUp(self):
        self.reference = {"combat": {"hits": 0, "medianMs": 1, "p95Ms": 2}, "portals": {}}

    def test_missing_scene_fails(self):
        with self.assertRaisesRegex(ValueError, "portals"):
            check_results({"combat": self.reference["combat"]}, self.reference)

    def test_changed_or_missing_hits_fail_even_for_zero_baseline(self):
        for result in ({"hits": 1}, {}):
            with self.subTest(result=result), self.assertRaisesRegex(ValueError, "combat"):
                check_results({"combat": result, "portals": {}}, self.reference)

    def test_slow_timings_do_not_fail(self):
        check_results({"combat": {"hits": 0, "medianMs": 9, "p95Ms": 20}, "portals": {}},
                      self.reference)


if __name__ == "__main__":
    unittest.main()
