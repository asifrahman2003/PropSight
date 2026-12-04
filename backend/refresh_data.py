# File: backend/refresh_data.py
# Author: Asifur Rahman
# Purpose: The data refresh pipeline: download each source, check it, and apply everything at once or nothing.

"""Refresh PropSight's market data in one safe, repeatable step.

    npm run refresh:data               download, check, and apply
    npm run refresh:data -- --dry-run  download and check only; change nothing
    npm run refresh:data -- --csv-dir DIR   use files already downloaded to DIR
                                            (any that are missing are downloaded)

Sources:
    Zillow ZHVI / ZORI          home values and rents (monthly, by city)
    Zillow metro market speed   days to pending, price cuts, sale-to-list
                                (monthly, by metro; each city gets its metro's)
    Census Population Estimates city population (yearly, no key needed)
    Census ACS 5-year           rental vacancy, rent burden, property tax
                                (yearly; needs CENSUS_API_KEY, skipped without it)
    Census ACS 1-year           the same, more current, for cities of 65,000+,
                                plus their yearly history since 2015 (same key)
    Freddie Mac PMMS            30-year mortgage rate (weekly, no key needed;
                                FRED's copy is the fallback)

Every source is fetched and checked before anything is written. If any check
fails, the database is left exactly as it was and the command exits with
status 1, so a scheduled job can alert on it. Each run is recorded in the
pipeline_runs table and shown on the Data Sources page.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import tempfile
import time
from collections import defaultdict
from collections.abc import Callable
from dataclasses import replace
from datetime import date
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

from backtest import load_and_store as run_and_store_backtest
from database import (
    count_source_observations,
    promote_acs1_history,
    fetch_all_markets,
    finish_pipeline_run,
    initialize_database,
    promote_census_observations,
    promote_metro_market_speed,
    promote_population_estimates,
    promote_zillow_observations,
    replace_source_observations,
    start_pipeline_run,
)
from ingestion.census import (
    CensusApiError,
    acs1_years,
    build_acs_place_observations,
    fetch_acs_places,
    latest_acs1_year,
)
from ingestion.fred import (
    FRED_CSV_URL,
    FRED_SERIES,
    FREDDIE_MAC_PMMS_URL,
    parse_fred_csv,
    parse_freddie_mac_csv,
)
from ingestion.models import SourceObservation
from ingestion.names import metro_short_name
from ingestion.population import (
    POPULATION_ESTIMATES_URL,
    parse_population_estimates,
)
from ingestion.zillow import parse_zillow_csv
from quality import (
    ACS1_REQUIRED_METRICS,
    ACS_REQUIRED_METRICS,
    QualityReport,
    check_national_series,
    check_place_source,
    check_zillow_metric,
    region_key,
)


ZILLOW_EXPORTS = {
    "zhvi": (
        "https://files.zillowstatic.com/research/public_csvs/zhvi/"
        "City_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv"
    ),
    "zori": (
        "https://files.zillowstatic.com/research/public_csvs/zori/"
        "City_zori_uc_sfrcondomfr_sm_month.csv"
    ),
}

ZILLOW_METRO_EXPORTS = {
    "days_to_pending": (
        "https://files.zillowstatic.com/research/public_csvs/med_doz_pending/"
        "Metro_med_doz_pending_uc_sfrcondo_sm_month.csv"
    ),
    "price_cut_share": (
        "https://files.zillowstatic.com/research/public_csvs/perc_listings_price_cut/"
        "Metro_perc_listings_price_cut_uc_sfrcondo_sm_month.csv"
    ),
    "sale_to_list": (
        "https://files.zillowstatic.com/research/public_csvs/median_sale_to_list/"
        "Metro_median_sale_to_list_uc_sfrcondo_sm_month.csv"
    ),
}

# Share of catalog cities that must appear in the latest ACS 1-year survey.
ACS1_MIN_COVERAGE = 0.5

# The weekly mortgage rate is reported as stale after this many days.
MORTGAGE_RATE_STALE_DAYS = 21

Downloader = Callable[[str, Path], None]
AcsFetcher = Callable[[str], list[dict[str, Any]]]
Acs1Fetcher = Callable[[str, int], list[dict[str, Any]]]


def fetch_acs1_places(api_key: str, year: int) -> list[dict[str, Any]]:
    return fetch_acs_places(api_key, year, dataset="acs1")
StagedRows = dict[tuple[str, str], list[SourceObservation]]


DOWNLOAD_ATTEMPTS = 3
DOWNLOAD_TIMEOUT_SECONDS = 60
DOWNLOAD_RETRY_DELAYS = (5, 20)  # seconds to wait before the 2nd and 3rd attempts


def download_file(url: str, destination: Path) -> None:
    """Download ``url``, retrying a stalled or failed request a few times."""
    request = Request(url, headers={"User-Agent": "PropSight data refresh/1.0"})

    for attempt in range(1, DOWNLOAD_ATTEMPTS + 1):
        try:
            with urlopen(request, timeout=DOWNLOAD_TIMEOUT_SECONDS) as response:
                with destination.open("wb") as output:
                    shutil.copyfileobj(response, output)
            return
        except OSError as error:  # URLError, HTTPError and timeouts are all OSErrors
            if attempt == DOWNLOAD_ATTEMPTS:
                raise

            delay = DOWNLOAD_RETRY_DELAYS[attempt - 1]
            print(
                f"  attempt {attempt} failed ({error}); retrying in {delay}s...",
                file=sys.stderr,
            )
            time.sleep(delay)


def source_file(
    name: str,
    url: str,
    csv_dir: Path | None,
    temp_dir: Path,
    download: Downloader,
) -> Path:
    if csv_dir is not None and (csv_dir / name).exists():
        return csv_dir / name

    path = temp_dir / name
    print(f"Downloading {name}...", file=sys.stderr)
    download(url, path)
    return path


def in_catalog(
    observations: list[SourceObservation],
    catalog: set[tuple[str, str]],
) -> list[SourceObservation]:
    return [
        observation
        for observation in observations
        if region_key(observation.region_name, observation.state) in catalog
    ]


def collect_zillow(
    catalog: set[tuple[str, str]],
    csv_dir: Path | None,
    temp_dir: Path,
    download: Downloader,
    today: date,
) -> tuple[StagedRows, list[QualityReport]]:
    staged: StagedRows = {}
    reports = []

    for metric, url in ZILLOW_EXPORTS.items():
        path = source_file(f"{metric}.csv", url, csv_dir, temp_dir, download)
        observations, _ = parse_zillow_csv(
            path,
            metric=metric,
            region_type="city",
            region_keys=catalog,
        )
        staged[("zillow", metric)] = observations
        reports.append(
            check_zillow_metric(
                observations,
                metric,
                catalog,
                previous_count=count_source_observations("zillow", metric),
                today=today,
            )
        )

    return staged, reports


def collect_metro_market_speed(
    markets: list[dict[str, Any]],
    csv_dir: Path | None,
    temp_dir: Path,
    download: Downloader,
    today: date,
) -> tuple[StagedRows, list[QualityReport]]:
    metro_names = {
        metro_short_name(market["metro"], market["state"]) for market in markets
    }
    metro_keys = {region_key(*name.rsplit(", ", 1)) for name in metro_names}
    staged: StagedRows = {}
    reports = []

    for metric, url in ZILLOW_METRO_EXPORTS.items():
        path = source_file(f"metro_{metric}.csv", url, csv_dir, temp_dir, download)
        observations, _ = parse_zillow_csv(
            path,
            metric=metric,
            region_type="msa",
            region_names={name.lower() for name in metro_names},
        )
        observations = [
            replace(
                observation,
                source="zillow_metro",
                # Zillow lists multi-state metros under one of their states
                # (the DC metro under VA); use the state in the metro's name,
                # which is how cities are matched to metros.
                state=observation.region_name.rsplit(", ", 1)[-1],
            )
            for observation in observations
        ]
        staged[("zillow_metro", metric)] = observations
        reports.append(
            check_zillow_metric(
                observations,
                metric,
                metro_keys,
                previous_count=count_source_observations("zillow_metro", metric),
                today=today,
                # Seasonal series: large month-to-month moves are normal.
                max_monthly_change=None,
            )
        )

    return staged, reports


def collect_fred(
    csv_dir: Path | None,
    temp_dir: Path,
    download: Downloader,
    today: date,
) -> tuple[StagedRows, list[QualityReport]]:
    staged: StagedRows = {}
    reports = []

    for metric, series_id in FRED_SERIES.items():
        # Same series from two publishers: Freddie Mac's own file first, then
        # FRED's copy if that download fails or its format has changed.
        candidates = [
            ("freddie_mac_pmms.csv", FREDDIE_MAC_PMMS_URL, parse_freddie_mac_csv, "Freddie Mac"),
            (
                f"fred_{series_id}.csv",
                FRED_CSV_URL.format(series_id=series_id),
                parse_fred_csv,
                "FRED",
            ),
        ]

        # Local CSVs (``--csv-dir``) win, in the same order.
        if csv_dir is not None:
            candidates.sort(key=lambda candidate: not (csv_dir / candidate[0]).exists())

        failures: list[str] = []
        observations = None

        for name, url, parse, publisher in candidates:
            try:
                path = source_file(name, url, csv_dir, temp_dir, download)
                observations = parse(path, metric, series_id)
                break
            except (OSError, ValueError) as error:
                failures.append(f"{publisher}: {error}")
                print(f"  {publisher} mortgage rate unavailable ({error})", file=sys.stderr)

        if observations is None:
            raise RuntimeError(
                "Could not get the 30-year mortgage rate from any source: "
                + "; ".join(failures)
            )

        staged[("fred", metric)] = observations
        report = check_national_series(
            metric,
            observations,
            value_range=(1.0, 20.0),
            today=today,
            stale_after_days=MORTGAGE_RATE_STALE_DAYS,
        )
        report.warnings.extend(f"Fell back past {failure}" for failure in failures)
        reports.append(report)

    return staged, reports


def collect_population(
    catalog: set[tuple[str, str]],
    csv_dir: Path | None,
    temp_dir: Path,
    download: Downloader,
) -> tuple[StagedRows, QualityReport]:
    path = source_file(
        "population.csv", POPULATION_ESTIMATES_URL, csv_dir, temp_dir, download
    )
    observations = in_catalog(parse_population_estimates(path), catalog)
    report = check_place_source(
        "population",
        observations,
        ["population"],
        catalog,
        previous_count=count_source_observations("census_pep", "population"),
    )
    return {("census_pep", "population"): observations}, report


def collect_acs(
    catalog: set[tuple[str, str]],
    api_key: str,
    fetch_acs: AcsFetcher,
) -> tuple[StagedRows, QualityReport]:
    print("Fetching Census ACS for all U.S. places...", file=sys.stderr)
    observations = in_catalog(
        [
            observation
            for profile in fetch_acs(api_key)
            for observation in build_acs_place_observations(profile)
        ],
        catalog,
    )
    by_metric: dict[str, list[SourceObservation]] = defaultdict(list)

    for observation in observations:
        by_metric[observation.metric].append(observation)

    report = check_place_source(
        "acs",
        observations,
        ACS_REQUIRED_METRICS,
        catalog,
        previous_count=count_source_observations("census_acs"),
    )
    return {("census_acs", metric): rows for metric, rows in by_metric.items()}, report


def collect_acs1(
    catalog: set[tuple[str, str]],
    api_key: str,
    fetch_acs1: Acs1Fetcher,
    years: list[int],
) -> tuple[StagedRows, QualityReport]:
    """Every 1-year survey since 2015; the latest year is quality-checked."""
    by_metric: dict[str, list[SourceObservation]] = defaultdict(list)
    latest: list[SourceObservation] = []

    for year in years:
        print(f"Fetching Census ACS 1-year {year}...", file=sys.stderr)
        observations = in_catalog(
            [
                observation
                for profile in fetch_acs1(api_key, year)
                for observation in build_acs_place_observations(profile, source="census_acs1")
            ],
            catalog,
        )

        for observation in observations:
            by_metric[observation.metric].append(observation)

        if year == max(years):
            latest = observations

    report = check_place_source(
        f"acs1 {max(years)}",
        latest,
        ACS1_REQUIRED_METRICS,
        catalog,
        # Compare like with like: the latest year's rows only.
        previous_count=count_source_observations("census_acs1") // max(len(years), 1),
        # Cities without 1-year data keep their 5-year figures; only a
        # near-total gap points to a broken download.
        min_coverage=ACS1_MIN_COVERAGE,
    )
    return {("census_acs1", metric): rows for metric, rows in by_metric.items()}, report


def run_refresh(
    csv_dir: Path | None = None,
    dry_run: bool = False,
    today: date | None = None,
    download: Downloader = download_file,
    census_api_key: str | None = None,
    fetch_acs: AcsFetcher = fetch_acs_places,
    fetch_acs1: Acs1Fetcher = fetch_acs1_places,
    acs1_year_list: list[int] | None = None,
) -> dict[str, Any]:
    """Run the refresh and return its summary; ``summary["status"]`` says how it went."""
    initialize_database()
    today = today or date.today()
    markets = fetch_all_markets()
    catalog = {region_key(market["city"], market["state"]) for market in markets}
    run_id = None if dry_run else start_pipeline_run()
    summary: dict[str, Any] = {"dryRun": dry_run, "catalogMarkets": len(markets)}

    try:
        staged: StagedRows = {}
        reports: list[tuple[str, QualityReport]] = []
        skipped_sources: list[dict[str, str]] = []

        with tempfile.TemporaryDirectory(prefix="propsight-refresh-") as temp_name:
            temp_dir = Path(temp_name)

            zillow_rows, zillow_reports = collect_zillow(
                catalog, csv_dir, temp_dir, download, today
            )
            staged.update(zillow_rows)
            reports.extend(("zillow", report) for report in zillow_reports)

            metro_rows, metro_reports = collect_metro_market_speed(
                markets, csv_dir, temp_dir, download, today
            )
            staged.update(metro_rows)
            reports.extend(("zillow_metro", report) for report in metro_reports)

            population_rows, population_report = collect_population(
                catalog, csv_dir, temp_dir, download
            )
            staged.update(population_rows)
            reports.append(("census_pep", population_report))

            fred_rows, fred_reports = collect_fred(csv_dir, temp_dir, download, today)
            staged.update(fred_rows)
            reports.extend(("fred", report) for report in fred_reports)

        if census_api_key:
            try:
                acs_rows, acs_report = collect_acs(catalog, census_api_key, fetch_acs)
            except CensusApiError as error:
                acs_rows = {}
                acs_report = QualityReport(metric="acs", errors=[str(error)])

            staged.update(acs_rows)
            reports.append(("census_acs", acs_report))

            if acs_report.ok:
                try:
                    years = acs1_year_list or acs1_years(latest_acs1_year(today.year))
                    acs1_rows, acs1_report = collect_acs1(
                        catalog, census_api_key, fetch_acs1, years
                    )
                except CensusApiError as error:
                    acs1_rows = {}
                    acs1_report = QualityReport(metric="acs1", errors=[str(error)])

                staged.update(acs1_rows)
                reports.append(("census_acs1", acs1_report))
        else:
            skipped_sources.append(
                {
                    "source": "census_acs",
                    "reason": "CENSUS_API_KEY is not set; rental vacancy and "
                    "rent burden were not refreshed.",
                }
            )

        summary["sources"] = [
            {"source": source, **report.to_dict()} for source, report in reports
        ]
        summary["skippedSources"] = skipped_sources

        if not all(report.ok for _, report in reports):
            summary["status"] = "failed"
            summary["error"] = "Quality checks failed; no data was changed."
        elif dry_run:
            summary["status"] = "checked"
        else:
            replace_source_observations(staged)
            promotions = [promote_zillow_observations(), promote_metro_market_speed()]

            if census_api_key:
                promotions.append(promote_census_observations("census_acs"))
                # 1-year figures replace 5-year ones where a city has them.
                promotions.append(promote_census_observations("census_acs1"))
                promotions.append(promote_acs1_history())

            # Last, so the current population estimate wins over ACS.
            promotions.append(promote_population_estimates())
            summary["marketsPromoted"] = len(
                {market_id for result in promotions for market_id in result["marketIds"]}
            )
            summary["skipped"] = [
                item for result in promotions for item in result["skipped"]
            ]
            # Re-measure forecast accuracy on the refreshed history.
            backtest = run_and_store_backtest()
            summary["backtest"] = {
                "markets": backtest["summary"]["markets"],
                "flaggedMarkets": sum(
                    1 for market in backtest["markets"].values() if market["warnings"]
                ),
            }
            summary["status"] = "succeeded"
    except BaseException as error:  # also record Ctrl+C as a failed run
        summary["status"] = "failed"
        summary["error"] = f"{type(error).__name__}: {error}"

        if run_id is not None:
            finish_pipeline_run(run_id, "failed", summary)

        raise

    if run_id is not None:
        finish_pipeline_run(run_id, summary["status"], summary)

    return summary


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Download, check, and apply fresh market data.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Download and run quality checks without changing the database.",
    )
    parser.add_argument(
        "--csv-dir",
        type=Path,
        help=(
            "Read zhvi.csv, zori.csv, and population.csv from this folder "
            "instead of downloading them."
        ),
    )
    args = parser.parse_args()
    initialize_database()

    if not fetch_all_markets():
        raise SystemExit("No catalog markets found. Seed or import the catalog first.")

    summary = run_refresh(
        csv_dir=args.csv_dir,
        dry_run=args.dry_run,
        census_api_key=os.environ.get("CENSUS_API_KEY") or None,
    )
    print(json.dumps(summary, indent=2))

    if summary["status"] == "failed":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
