# File: backend/tests/test_refresh_data.py
# Author: Asifur Rahman
# Purpose: Tests for the data refresh pipeline, quality checks, promotion and history endpoints.

from __future__ import annotations

import csv
import io
import os
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

os.environ.setdefault(
    "PROPSIGHT_DB_PATH",
    str(Path(tempfile.gettempdir()) / "propsight-refresh-test-default.db"),
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import database  # noqa: E402
from database import (  # noqa: E402
    count_source_observations,
    fetch_economic_indicators,
    fetch_latest_backtest,
    fetch_latest_pipeline_run,
    fetch_market_history,
    fetch_mortgage_rate_history,
    fetch_market,
    get_data_source_status,
    seed_database,
)
from ingestion.census import CensusApiError  # noqa: E402
from ingestion.models import SourceObservation  # noqa: E402
from market_seed import MARKET_SEED  # noqa: E402
from quality import check_place_source, check_zillow_metric  # noqa: E402
from refresh_data import run_refresh  # noqa: E402
from tests.support import use_fresh_database  # noqa: E402

MONTHS = ["2026-07-31", "2026-08-31", "2026-09-30"]
TODAY = date(2026, 10, 15)

# City -> monthly values for the three fixture months.
HOME_VALUES = {
    ("Phoenix", "AZ"): [400_000, 401_000, 402_000],
    ("Tucson", "AZ"): [320_000, 321_000, 322_000],
    ("Dallas", "TX"): [300_000, 301_000, 302_000],
    ("Atlanta", "GA"): [380_000, 381_000, 382_000],
}
RENTS = {
    ("Phoenix", "AZ"): [1_570, 1_575, 1_580],
    ("Tucson", "AZ"): [1_420, 1_425, 1_430],
    ("Dallas", "TX"): [1_590, 1_595, 1_600],
    ("Atlanta", "GA"): [1_940, 1_945, 1_950],
}


# (state FIPS, place FIPS, Census name, state name, 2025 population)
PLACES = [
    ("04", "55000", "Phoenix city", "Arizona", 1_665_481),
    ("04", "77000", "Tucson city", "Arizona", 548_371),
    ("48", "19000", "Dallas city", "Texas", 1_329_491),
    ("13", "04000", "Atlanta city", "Georgia", 529_110),
]


def write_population_csv(path: Path, places=PLACES) -> None:
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(
            ["SUMLEV", "STATE", "COUNTY", "PLACE", "NAME", "STNAME",
             "POPESTIMATE2024", "POPESTIMATE2025"]
        )
        writer.writerow(["040", "04", "000", "00000", "Arizona", "Arizona", 1, 1])

        for state, place, name, state_name, population in places:
            writer.writerow(
                ["162", state, "000", place, name, state_name, population - 1, population]
            )
            # County part of the same city; must be ignored.
            writer.writerow(["157", state, "013", place, name, state_name, 5, 5])


def fake_acs(api_key: str) -> list[dict[str, object]]:
    profiles = []

    for state, place, name, state_name, population in PLACES:
        profiles.append(
            {
                "name": f"{name}, {state_name}",
                "stateFips": state,
                "placeFips": place,
                "year": 2024,
                "population": population,
                "medianHouseholdIncome": 72_000,
                "medianGrossRent": 1_500,
                "totalHousingUnits": 700_000,
                "occupiedHousingUnits": 650_000,
                "ownerOccupiedUnits": 350_000,
                "renterOccupiedUnits": 300_000,
                "forRentUnits": 18_000,
                "rentedNotOccupiedUnits": 2_000,
                "medianRentBurden": 31.4,
                # Atlanta's taxes hit the Census $10,000+ cap.
                "medianRealEstateTaxes": 10_001 if place == "04000" else 2_000,
                "medianOwnerHomeValue": 400_000,
            }
        )

    return profiles


# Metro short name -> (days to pending, price-cut share, sale-to-list) per month.
METRO_VALUES = {
    ("Phoenix, AZ", "AZ"): ([40, 44, 47], [0.30, 0.32, 0.33], [0.985, 0.983, 0.982]),
    ("Tucson, AZ", "AZ"): ([38, 41, 43], [0.28, 0.29, 0.30], [0.981, 0.980, 0.979]),
    ("Dallas, TX", "TX"): ([36, 39, 42], [0.31, 0.33, 0.34], [0.975, 0.974, 0.973]),
    # Listed under a different state than its name, like Zillow's DC metro.
    ("Atlanta, GA", "AL"): ([28, 30, 33], [0.25, 0.27, 0.28], [0.990, 0.988, 0.987]),
}
METRO_FILES = {"days_to_pending": 0, "price_cut_share": 1, "sale_to_list": 2}


def write_metro_csvs(directory: Path, values=METRO_VALUES) -> None:
    for metric, index in METRO_FILES.items():
        with (directory / f"metro_{metric}.csv").open("w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(
                ["RegionID", "SizeRank", "RegionName", "RegionType", "StateName", *MONTHS]
            )
            writer.writerow([102001, 0, "United States", "country", "", 1, 1, 1])

            for row_id, ((name, state), series) in enumerate(values.items()):
                writer.writerow([2000 + row_id, row_id + 1, name, "msa", state, *series[index]])


def write_fred_csv(directory: Path, rates=("6.90", ".", "6.85")) -> None:
    """The same weekly rates in both publishers' formats."""
    days = ["2026-09-25", "2026-10-02", "2026-10-09"]

    with (directory / "fred_MORTGAGE30US.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["observation_date", "MORTGAGE30US"])

        for day, rate in zip(days, rates, strict=True):
            writer.writerow([day, rate])

    with (directory / "freddie_mac_pmms.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["date", "pmms30", "pmms30p", "pmms15"])

        for day, rate in zip(days, rates, strict=True):
            year, month, day_of_month = day.split("-")
            us_date = f"{int(month)}/{int(day_of_month)}/{year}"
            writer.writerow([us_date, "" if rate == "." else rate, "", ""])


ACS1_YEARS = [2023, 2025]


def fake_acs1(api_key: str, year: int) -> list[dict[str, object]]:
    """1-year profiles; Tucson has none, so it keeps its 5-year figures."""
    profiles = []

    for profile in fake_acs(api_key):
        if profile["placeFips"] == "77000":
            continue

        newer = year == 2025
        # Dallas: Census withholds the 1-year vacancy detail, as it does for
        # many cities.
        withheld = profile["placeFips"] == "19000"
        profiles.append(
            {
                **profile,
                "year": year,
                "forRentUnits": None if withheld else (15_000 if newer else 12_000),
                "rentedNotOccupiedUnits": None if withheld else 2_000,
                "medianRentBurden": 33.0 if newer else 32.0,
                # Atlanta stays at the Census $10,000+ cap.
                "medianRealEstateTaxes": 10_001 if profile["placeFips"] == "04000" else 2_400,
            }
        )

    return profiles


def write_zillow_csv(path: Path, values: dict[tuple[str, str], list[float]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(
            ["RegionID", "SizeRank", "RegionName", "RegionType", "StateName", *MONTHS]
        )

        for index, ((city, state), series) in enumerate(values.items()):
            writer.writerow([1000 + index, index, city, "city", state, *series])


class RefreshDataTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.reset_database = use_fresh_database()
        seed_database(MARKET_SEED)
        self.temp_dir = tempfile.TemporaryDirectory()
        self.csv_dir = Path(self.temp_dir.name) / "csv"
        self.csv_dir.mkdir()
        self.write_fixtures(HOME_VALUES, RENTS)

    def tearDown(self) -> None:
        self.reset_database()
        self.temp_dir.cleanup()

    def write_fixtures(self, home_values, rents, places=PLACES) -> None:
        write_zillow_csv(self.csv_dir / "zhvi.csv", home_values)
        write_zillow_csv(self.csv_dir / "zori.csv", rents)
        write_population_csv(self.csv_dir / "population.csv", places)
        write_metro_csvs(self.csv_dir)
        write_fred_csv(self.csv_dir)

    def test_successful_refresh_updates_markets_and_records_run(self) -> None:
        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        self.assertEqual(summary["status"], "succeeded")
        self.assertEqual(summary["marketsPromoted"], 4)
        zillow = [s for s in summary["sources"] if s["source"] == "zillow"]
        self.assertEqual({source["latestMonth"] for source in zillow}, {"2026-09"})
        self.assertEqual(summary["skippedSources"][0]["source"], "census_acs")

        phoenix = fetch_market("phoenix-az")
        self.assertEqual(phoenix["metrics"]["typicalHomeValue"], 402_000)
        self.assertEqual(phoenix["metrics"]["typicalRent"], 1_580)
        self.assertEqual(phoenix["population"], 1_665_481)
        # Seed markets never carry vacancy or rent burden, so they stay unavailable
        # until ACS data arrives.
        self.assertFalse(phoenix["dataCoverage"]["vacancyRate"])
        self.assertFalse(phoenix["dataCoverage"]["rentBurden"])

        # The refresh re-runs the forecast backtest.
        self.assertEqual(summary["backtest"]["markets"], 4)
        self.assertIsNotNone(fetch_latest_backtest())

        status = get_data_source_status()
        self.assertEqual(status["lastRun"]["status"], "succeeded")
        self.assertEqual(status["lastSuccessfulRun"]["id"], status["lastRun"]["id"])

    def test_failed_check_changes_nothing(self) -> None:
        run_refresh(csv_dir=self.csv_dir, today=TODAY)
        before = fetch_market("phoenix-az")
        staged_before = count_source_observations("zillow", "zhvi")

        broken = dict(HOME_VALUES)
        broken[("Phoenix", "AZ")] = [400_000, 401_000, 5]
        self.write_fixtures(broken, RENTS)
        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        self.assertEqual(summary["status"], "failed")
        zhvi_errors = summary["sources"][0]["errors"]
        self.assertTrue(any("Phoenix" in error for error in zhvi_errors))
        self.assertEqual(fetch_market("phoenix-az")["metrics"], before["metrics"])
        self.assertEqual(count_source_observations("zillow", "zhvi"), staged_before)
        self.assertEqual(fetch_latest_pipeline_run()["status"], "failed")
        self.assertEqual(
            fetch_latest_pipeline_run("succeeded")["status"], "succeeded"
        )

    def test_missing_cities_block_the_refresh(self) -> None:
        partial = {key: HOME_VALUES[key] for key in list(HOME_VALUES)[:2]}
        self.write_fixtures(partial, RENTS)

        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        self.assertEqual(summary["status"], "failed")
        self.assertIn("Only 2 of 4", summary["sources"][0]["errors"][0])
        self.assertEqual(count_source_observations("zillow", "zhvi"), 0)

    def test_dry_run_checks_without_writing(self) -> None:
        summary = run_refresh(csv_dir=self.csv_dir, dry_run=True, today=TODAY)

        self.assertEqual(summary["status"], "checked")
        self.assertEqual(count_source_observations("zillow", "zhvi"), 0)
        self.assertIsNone(fetch_latest_pipeline_run())

    def test_downloads_when_no_csv_dir_is_given(self) -> None:
        requested: list[str] = []

        def fake_download(url: str, destination: Path) -> None:
            requested.append(url)
            name = destination.name
            destination.write_bytes((self.csv_dir / name).read_bytes())

        summary = run_refresh(today=TODAY, download=fake_download)

        self.assertEqual(summary["status"], "succeeded")
        # Zillow city x2, Zillow metro x3, population, FRED
        self.assertEqual(len(requested), 7)

    def test_mortgage_rate_falls_back_to_fred(self) -> None:
        requested: list[str] = []

        def fake_download(url: str, destination: Path) -> None:
            requested.append(url)

            if "freddiemac.com" in url:
                raise TimeoutError("The read operation timed out")

            destination.write_bytes((self.csv_dir / destination.name).read_bytes())

        summary = run_refresh(today=TODAY, download=fake_download)

        self.assertEqual(summary["status"], "succeeded")
        self.assertTrue(any("freddiemac.com" in url for url in requested))
        self.assertTrue(any("fred.stlouisfed.org" in url for url in requested))
        mortgage = next(s for s in summary["sources"] if s["metric"] == "mortgageRate30")
        self.assertIn("Fell back past Freddie Mac", " ".join(mortgage["warnings"]))
        self.assertEqual(fetch_economic_indicators()["mortgageRate30"]["value"], 6.85)

    def test_refresh_fails_cleanly_when_no_mortgage_source_works(self) -> None:
        def fake_download(url: str, destination: Path) -> None:
            if "freddiemac.com" in url or "stlouisfed.org" in url:
                raise TimeoutError("The read operation timed out")

            destination.write_bytes((self.csv_dir / destination.name).read_bytes())

        with self.assertRaisesRegex(RuntimeError, "mortgage rate from any source"):
            run_refresh(today=TODAY, download=fake_download)

        self.assertEqual(count_source_observations("zillow"), 0)

    def test_market_and_mortgage_history(self) -> None:
        run_refresh(csv_dir=self.csv_dir, today=TODAY)

        history = fetch_market_history("phoenix-az")
        rates = fetch_mortgage_rate_history()

        self.assertEqual([p["month"] for p in history["homeValue"]], ["2026-07", "2026-08", "2026-09"])
        self.assertEqual(history["rent"][-1], {"month": "2026-09", "value": 1_580})
        self.assertIsNone(fetch_market_history("atlantis-xx"))
        # Weekly rates become monthly averages: Sep has one week, Oct one.
        self.assertEqual(rates, [{"month": "2026-09", "value": 6.9}, {"month": "2026-10", "value": 6.85}])

    def test_cities_get_their_metro_market_speed(self) -> None:
        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        self.assertEqual(summary["status"], "succeeded")
        phoenix = fetch_market("phoenix-az")
        self.assertTrue(phoenix["dataCoverage"]["marketSpeed"])
        self.assertEqual(phoenix["marketSpeed"]["metro"], "Phoenix, AZ")
        self.assertEqual(phoenix["marketSpeed"]["daysToPending"], 47)
        self.assertEqual(phoenix["marketSpeed"]["priceCutShare"], 33.0)
        self.assertEqual(phoenix["marketSpeed"]["saleToListRatio"], 98.2)
        self.assertIn("Phoenix, AZ", phoenix["provenance"]["daysToPending"]["methodology"])

    def test_metro_listed_under_another_state_still_counts(self) -> None:
        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        metro = [s for s in summary["sources"] if s["source"] == "zillow_metro"]
        self.assertEqual([s["warnings"] for s in metro], [[], [], []])
        self.assertTrue(fetch_market("atlanta-ga")["dataCoverage"]["marketSpeed"])

    def test_seasonal_swing_does_not_block_refresh(self) -> None:
        swings = dict(METRO_VALUES)
        swings[("Phoenix, AZ", "AZ")] = ([30, 35, 52], [0.20, 0.25, 0.36], [0.99, 0.99, 0.98])
        write_metro_csvs(self.csv_dir, swings)

        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        self.assertEqual(summary["status"], "succeeded")

    def test_mortgage_rate_is_served_as_an_indicator(self) -> None:
        run_refresh(csv_dir=self.csv_dir, today=TODAY)

        rate = fetch_economic_indicators()["mortgageRate30"]

        self.assertEqual(rate["value"], 6.85)
        self.assertEqual(rate["observedAt"], "2026-10-09")
        self.assertEqual(rate["seriesId"], "MORTGAGE30US")

    def test_implausible_mortgage_rate_blocks_refresh(self) -> None:
        write_fred_csv(self.csv_dir, rates=("6.90", "6.88", "68.5"))

        summary = run_refresh(csv_dir=self.csv_dir, today=TODAY)

        self.assertEqual(summary["status"], "failed")
        fred = next(s for s in summary["sources"] if s["source"] == "fred")
        self.assertIn("68.5", fred["errors"][0])

    def test_acs_fills_rental_vacancy_and_rent_burden(self) -> None:
        summary = run_refresh(
            csv_dir=self.csv_dir,
            today=TODAY,
            census_api_key="test-key",
            fetch_acs=fake_acs,
            fetch_acs1=fake_acs1,
            acs1_year_list=ACS1_YEARS,
        )

        self.assertEqual(summary["status"], "succeeded")
        self.assertEqual(summary["skippedSources"], [])
        # Tucson has no 1-year data, so it keeps the 5-year figures.
        tucson = fetch_market("tucson-az")
        self.assertEqual(tucson["provenance"]["vacancyRate"]["source"], "U.S. Census ACS")
        # 18,000 for rent / (300,000 + 18,000 + 2,000) = 5.625%
        self.assertEqual(tucson["metrics"]["vacancyRate"], 5.62)
        self.assertEqual(tucson["yearly"], [])

        phoenix = fetch_market("phoenix-az")
        # Headline vacancy stays on the 5-year survey for every city...
        self.assertEqual(phoenix["metrics"]["vacancyRate"], 5.62)
        self.assertEqual(phoenix["provenance"]["vacancyRate"]["source"], "U.S. Census ACS")
        # ...while rent burden uses the latest 1-year survey (2025).
        self.assertEqual(phoenix["metrics"]["rentBurden"], 33.0)
        self.assertEqual(phoenix["provenance"]["rentBurden"]["source"], "U.S. Census ACS 1-year")
        self.assertEqual(phoenix["provenance"]["rentBurden"]["observedAt"], "2025-01-01")
        # Yearly history: 2023 is 12,000 / 314,000; 2025 is 15,000 / 317,000.
        self.assertEqual(
            phoenix["yearly"],
            [
                {"year": 2023, "rentalVacancy": 3.82, "rentBurden": 32.0},
                {"year": 2025, "rentalVacancy": 4.73, "rentBurden": 33.0},
            ],
        )
        dallas = fetch_market("dallas-tx")
        self.assertEqual(
            [(e["year"], e["rentalVacancy"], e["rentBurden"]) for e in dallas["yearly"]],
            [(2023, None, 32.0), (2025, None, 33.0)],
        )
        self.assertTrue(phoenix["dataCoverage"]["rentBurden"])
        # 1-year: 2,400 taxes / 400,000 value
        self.assertEqual(phoenix["propertyTaxRate"], 0.6)
        self.assertTrue(phoenix["dataCoverage"]["propertyTax"])
        self.assertNotIn("lower bound", phoenix["provenance"]["propertyTaxRate"]["methodology"])
        atlanta = fetch_market("atlanta-ga")
        self.assertIn("lower bound", atlanta["provenance"]["propertyTaxRate"]["methodology"])
        self.assertTrue(phoenix["dataCoverage"]["vacancyRate"])
        # Population estimate (newer) wins over the ACS 5-year population.
        self.assertEqual(phoenix["population"], 1_665_481)
        trend_vacancy = {point["vacancyRate"] for point in phoenix["trend"]}
        # Monthly rows carry the current figure as a flat snapshot.
        self.assertEqual(trend_vacancy, {5.62})

    def test_rejected_census_key_fails_cleanly(self) -> None:
        def rejecting_acs(api_key: str) -> list[dict[str, object]]:
            raise CensusApiError("The Census API rejected CENSUS_API_KEY.")

        summary = run_refresh(
            csv_dir=self.csv_dir,
            today=TODAY,
            census_api_key="inactive-key",
            fetch_acs=rejecting_acs,
            fetch_acs1=fake_acs1,
            acs1_year_list=ACS1_YEARS,
        )

        self.assertEqual(summary["status"], "failed")
        acs = next(s for s in summary["sources"] if s["source"] == "census_acs")
        self.assertIn("rejected", acs["errors"][0])
        self.assertEqual(count_source_observations("zillow", "zhvi"), 0)
        self.assertEqual(fetch_latest_pipeline_run()["status"], "failed")

    def test_bad_acs_data_blocks_the_refresh(self) -> None:
        def broken_acs(api_key: str) -> list[dict[str, object]]:
            profiles = fake_acs(api_key)
            profiles[0]["medianRentBurden"] = 75.0
            return profiles

        summary = run_refresh(
            csv_dir=self.csv_dir,
            today=TODAY,
            census_api_key="test-key",
            fetch_acs=broken_acs,
            fetch_acs1=fake_acs1,
            acs1_year_list=ACS1_YEARS,
        )

        self.assertEqual(summary["status"], "failed")
        acs = next(s for s in summary["sources"] if s["source"] == "census_acs")
        self.assertIn("medianRentBurden", acs["errors"][0])
        self.assertEqual(count_source_observations("census_acs"), 0)

    def test_crash_is_recorded_as_failed_run(self) -> None:
        def broken_download(url: str, destination: Path) -> None:
            raise ConnectionError("network down")

        with self.assertRaises(ConnectionError):
            run_refresh(today=TODAY, download=broken_download)

        run = fetch_latest_pipeline_run()
        self.assertEqual(run["status"], "failed")
        self.assertIn("network down", run["summary"]["error"])


class ConcurrentInitializationTestCase(unittest.TestCase):
    """The API and the refresh job may both set up the database at once."""

    def setUp(self) -> None:
        self.cleanup = use_fresh_database()

        # Opening a connection creates the test's own Postgres schema; do that
        # once up front so only the setup itself runs concurrently.
        with database.database_connection():
            pass

    def tearDown(self) -> None:
        self.cleanup()

    def test_simultaneous_setup_does_not_fail(self) -> None:
        from concurrent.futures import ThreadPoolExecutor

        with ThreadPoolExecutor(max_workers=4) as pool:
            for future in [pool.submit(database.initialize_database) for _ in range(4)]:
                future.result()

        self.assertEqual(database.count_source_observations("zillow"), 0)


class RentBurdenMigrationTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.reset_database = use_fresh_database()
        seed_database(MARKET_SEED)

    def tearDown(self) -> None:
        self.reset_database()

    def test_old_affordability_columns_are_renamed_and_cleared(self) -> None:
        # Recreate the pre-rename layout with an old index value in place.
        with database.database_connection() as connection:
            connection.execute(
                "ALTER TABLE markets RENAME COLUMN rent_burden TO affordability_index"
            )
            connection.execute(
                "ALTER TABLE markets RENAME COLUMN has_rent_burden_data "
                "TO has_affordability_data"
            )
            connection.execute(
                "ALTER TABLE market_trends RENAME COLUMN rent_burden TO affordability"
            )
            connection.execute(
                "UPDATE markets SET affordability_index = 100, has_affordability_data = 1"
            )

        database.initialize_database()

        with database.database_connection() as connection:
            columns = database.table_columns(connection, "markets")

        self.assertIn("rent_burden", columns)
        self.assertNotIn("affordability_index", columns)
        phoenix = fetch_market("phoenix-az")
        self.assertEqual(phoenix["metrics"]["rentBurden"], 0)
        self.assertFalse(phoenix["dataCoverage"]["rentBurden"])


    def test_partly_migrated_database_finishes_cleanly(self) -> None:
        # An interrupted run: markets renamed, both flag columns present,
        # trends still old, and an old provenance row left behind.
        with database.database_connection() as connection:
            connection.execute(
                "ALTER TABLE markets ADD COLUMN has_affordability_data INTEGER "
                "NOT NULL DEFAULT 1"
            )
            connection.execute(
                "ALTER TABLE market_trends RENAME COLUMN rent_burden TO affordability"
            )
            connection.execute("UPDATE markets SET rent_burden = 100, has_rent_burden_data = 1")
            connection.execute(
                "INSERT INTO market_metric_sources (market_id, metric_key, source, "
                "methodology) VALUES ('phoenix-az', 'affordabilityIndex', 'old', 'old')"
            )

        database.initialize_database()
        database.initialize_database()  # and again: nothing left to do

        with database.database_connection() as connection:
            markets = database.table_columns(connection, "markets")
            trends = database.table_columns(connection, "market_trends")

        self.assertNotIn("has_affordability_data", markets)
        self.assertIn("rent_burden", trends)
        self.assertNotIn("affordability", trends)
        phoenix = fetch_market("phoenix-az")
        self.assertEqual(phoenix["metrics"]["rentBurden"], 0)
        self.assertNotIn("affordabilityIndex", phoenix["provenance"])


class QualityCheckTestCase(unittest.TestCase):
    catalog = {(f"city{index}", "az") for index in range(10)}

    def observations(self, values: dict[str, list[float]]) -> list[SourceObservation]:
        return [
            SourceObservation(
                source="zillow",
                metric="zori",
                region_id=city,
                region_name=city,
                region_type="city",
                state="AZ",
                date=month,
                value=value,
            )
            for city, series in values.items()
            for month, value in zip(MONTHS, series, strict=True)
        ]

    def test_one_month_jump_is_an_error(self) -> None:
        values = {city: [1500, 1500, 1500] for city, _ in self.catalog}
        values["city3"] = [1500, 1500, 2000]

        report = check_zillow_metric(
            self.observations(values), "zori", self.catalog, 0, TODAY
        )

        self.assertFalse(report.ok)
        self.assertIn("+33.3%", report.errors[0])

    def test_one_missing_city_is_only_a_warning(self) -> None:
        values = {city: [1500, 1510, 1520] for city, _ in self.catalog}
        del values["city9"]

        report = check_zillow_metric(
            self.observations(values), "zori", self.catalog, 0, TODAY
        )

        self.assertTrue(report.ok)
        self.assertIn("City9", report.warnings[0])

    def test_stale_data_is_a_warning(self) -> None:
        values = {city: [1500, 1510, 1520] for city, _ in self.catalog}

        report = check_zillow_metric(
            self.observations(values), "zori", self.catalog, 0, date(2027, 6, 1)
        )

        self.assertTrue(report.ok)
        self.assertTrue(any("months old" in warning for warning in report.warnings))

    def test_implausible_rental_vacancy_is_an_error(self) -> None:
        catalog = {("phoenix", "az")}
        observations = [
            SourceObservation("census_acs", metric, "place:04:55000", "Phoenix",
                              "place", "AZ", "2024-01-01", value)
            for metric, value in {
                "population": 1_600_000,
                "medianHouseholdIncome": 70_000,
                "medianGrossRent": 1_400,
                "renterOccupiedUnits": 1_000,
                "forRentUnits": 900,
                "rentedNotOccupiedUnits": 0,
            }.items()
        ]

        report = check_place_source(
            "acs",
            observations,
            ["population", "medianHouseholdIncome", "medianGrossRent",
             "renterOccupiedUnits", "forRentUnits", "rentedNotOccupiedUnits"],
            catalog,
            0,
        )

        self.assertFalse(report.ok)
        self.assertIn("rental vacancy", report.errors[0])

    def test_much_smaller_file_is_an_error(self) -> None:
        values = {city: [1500, 1510, 1520] for city, _ in self.catalog}

        report = check_zillow_metric(
            self.observations(values), "zori", self.catalog, 1000, TODAY
        )

        self.assertFalse(report.ok)
        self.assertIn("truncated", report.errors[0])


if __name__ == "__main__":
    unittest.main()


class DownloadRetryTestCase(unittest.TestCase):
    def test_retries_a_stalled_download(self) -> None:
        from unittest import mock

        import refresh_data

        class Response(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

        calls = {"count": 0}

        def flaky_urlopen(request, timeout):
            calls["count"] += 1

            if calls["count"] < 3:
                raise TimeoutError("The read operation timed out")

            return Response(b"date,pmms30\n")

        with tempfile.TemporaryDirectory() as directory, \
                mock.patch.object(refresh_data, "urlopen", flaky_urlopen), \
                mock.patch.object(refresh_data.time, "sleep") as sleep:
            target = Path(directory) / "file.csv"
            refresh_data.download_file("https://example.test/file.csv", target)

            self.assertEqual(target.read_bytes(), b"date,pmms30\n")

        self.assertEqual(calls["count"], 3)
        self.assertEqual(sleep.call_count, 2)

    def test_gives_up_after_the_last_attempt(self) -> None:
        from unittest import mock

        import refresh_data

        def dead_urlopen(request, timeout):
            raise TimeoutError("The read operation timed out")

        with tempfile.TemporaryDirectory() as directory, \
                mock.patch.object(refresh_data, "urlopen", dead_urlopen), \
                mock.patch.object(refresh_data.time, "sleep"):
            with self.assertRaises(TimeoutError):
                refresh_data.download_file("https://example.test/x", Path(directory) / "x")
