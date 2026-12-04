# File: backend/tests/test_catalog.py
# Author: Asifur Rahman
# Purpose: Tests for building catalog markets from Zillow and Census inputs.

from __future__ import annotations

import csv
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ingestion.catalog import build_catalog_markets  # noqa: E402
from ingestion.names import census_city_name, place_match_key  # noqa: E402


def census_key(census_name: str, state: str) -> tuple[str, str]:
    return place_match_key(census_city_name(census_name), state)


class PlaceMatchKeyTestCase(unittest.TestCase):
    def test_census_and_zillow_spellings_match(self) -> None:
        pairs = [
            ("Nashville-Davidson metropolitan government (balance)", "TN", "Nashville"),
            ("Louisville/Jefferson County metro government (balance)", "KY", "Louisville"),
            ("Lexington-Fayette urban county", "KY", "Lexington"),
            ("Augusta-Richmond County consolidated government (balance)", "GA", "Augusta"),
            ("Macon-Bibb County", "GA", "Macon"),
            ("Athens-Clarke County unified government (balance)", "GA", "Athens"),
            ("St. Paul city", "MN", "Saint Paul"),
            ("Port St. Lucie city", "FL", "Port Saint Lucie"),
            ("Boise City city", "ID", "Boise"),
            ("San Buenaventura (Ventura) city", "CA", "Ventura"),
            ("Urban Honolulu CDP", "HI", "Honolulu"),
            ("Lee's Summit city", "MO", "Lees Summit"),
            ("Oklahoma City city", "OK", "Oklahoma City"),
            ("Winston-Salem city", "NC", "Winston-Salem"),
        ]

        for census_name, state, zillow_name in pairs:
            with self.subTest(census_name):
                self.assertEqual(
                    census_key(census_name, state),
                    place_match_key(zillow_name, state),
                )

    def test_different_cities_stay_different(self) -> None:
        self.assertNotEqual(
            place_match_key("Kansas City", "MO"), place_match_key("Kansas City", "KS")
        )
        self.assertNotEqual(
            place_match_key("Winston-Salem", "NC"), place_match_key("Winston", "NC")
        )


MONTHS = ["2025-10-31", "2026-09-30", "2026-10-31"]


def write_csv(path: Path, header: list[str], rows: list[list[object]], delimiter=",") -> None:
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file, delimiter=delimiter)
        writer.writerow(header)
        writer.writerows(rows)


class BuildCatalogTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        root = Path(self.temp_dir.name)
        zillow_header = ["RegionID", "SizeRank", "RegionName", "RegionType", "StateName",
                         "Metro", "CountyName", *MONTHS]
        cities = [
            # name, state, rank, home values, rents
            ("Saint Paul", "MN", 1, [290_000, 295_000, 296_000], [1_400, 1_450, 1_455]),
            ("Waukesha", "WI", 2, [330_000, 340_000, 341_000], [1_500, 1_550, 1_560]),
            ("Tinyville", "WI", 3, [200_000, 205_000, 206_000], [1_100, 1_120, 1_125]),
        ]
        write_csv(root / "zhvi.csv", zillow_header, [
            [i, rank, name, "city", st, "Metro", "County", *homes]
            for i, (name, st, rank, homes, _) in enumerate(cities)
        ])
        write_csv(root / "zori.csv", zillow_header, [
            [i, rank, name, "city", st, "Metro", "County", *rents]
            for i, (name, st, rank, _, rents) in enumerate(cities)
        ])
        gazetteer_header = ["USPS", "GEOID", "NAME", "ALAND_SQMI", "INTPTLAT", "INTPTLONG"]
        write_csv(root / "gaz.txt", gazetteer_header, [
            ["MN", "2758000", "St. Paul city", 52, 44.95, -93.09],
            ["WI", "5584250", "Waukesha city", 25, 43.01, -88.23],
            ["WI", "5584275", "Waukesha village", 9, 42.99, -88.25],
            ["WI", "5599999", "Tinyville city", 3, 44.0, -89.0],
        ], delimiter="|")
        write_csv(root / "pop.csv", ["SUMLEV", "STATE", "PLACE", "NAME", "POPESTIMATE2025"], [
            ["162", "27", "58000", "St. Paul city", 306_684],
            ["162", "55", "84250", "Waukesha city", 70_872],
            ["162", "55", "84275", "Waukesha village", 8_507],
            ["162", "55", "99999", "Tinyville city", 4_000],
        ])
        self.paths = [root / name for name in ("zhvi.csv", "zori.csv", "gaz.txt", "pop.csv")]

    def tearDown(self) -> None:
        self.temp_dir.cleanup()

    def test_population_cutoff_and_name_matching(self) -> None:
        markets = build_catalog_markets(*self.paths, limit=None, min_population=50_000)

        self.assertEqual([m["id"] for m in markets], ["saint-paul-mn", "waukesha-wi"])
        self.assertEqual(markets[0]["population"], 306_684)
        # The larger Waukesha (the city, not the village) is the one used.
        self.assertEqual(markets[1]["population"], 70_872)
        self.assertEqual(markets[0]["metrics"]["typicalRent"], 1_455)

    def test_no_cutoff_includes_small_cities(self) -> None:
        markets = build_catalog_markets(*self.paths, limit=None, min_population=0)

        self.assertEqual(len(markets), 3)


class SearchTextTestCase(unittest.TestCase):
    def test_st_and_saint_are_the_same(self) -> None:
        from database import search_text

        self.assertEqual(search_text("St. Paul"), search_text("Saint Paul"))
        self.assertEqual(search_text("Lee's Summit"), "lees summit")
        self.assertEqual(search_text("West Valley"), "west valley")
        self.assertIn(search_text("st. paul"), search_text("Minneapolis-St. Paul-Bloomington"))

