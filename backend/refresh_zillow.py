from __future__ import annotations

import json
import shutil
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen

from database import (
    delete_source_observations,
    fetch_all_markets,
    promote_zillow_observations,
    upsert_source_observations,
)
from ingestion.zillow import parse_zillow_csv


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


def download_file(url: str, destination: Path) -> None:
    request = Request(url, headers={"User-Agent": "PropSight data ingestion/1.0"})

    with urlopen(request, timeout=120) as response:
        with destination.open("wb") as output:
            shutil.copyfileobj(response, output)


def main() -> None:
    markets = fetch_all_markets()

    if not markets:
        raise SystemExit("No catalog markets found. Seed or import the catalog first.")

    region_names = {
        f"{market['city']}:{market['state']}".lower() for market in markets
    }
    ingestion_results: list[dict[str, object]] = []

    with tempfile.TemporaryDirectory(prefix="propsight-zillow-") as temp_directory:
        temp_path = Path(temp_directory)

        for metric, url in ZILLOW_EXPORTS.items():
            csv_path = temp_path / f"{metric}.csv"
            print(f"Downloading official Zillow {metric.upper()} city history...")
            download_file(url, csv_path)
            observations, result = parse_zillow_csv(
                csv_path,
                metric=metric,
                region_type="city",
                region_names=region_names,
            )
            deleted = delete_source_observations("zillow", metric)
            upserted = upsert_source_observations(observations)
            ingestion_results.append(
                {
                    **result.__dict__,
                    "deleted": deleted,
                    "upserted": upserted,
                }
            )

    promotion = promote_zillow_observations()
    print(
        json.dumps(
            {
                "catalogMarkets": len(markets),
                "ingestion": ingestion_results,
                "promotion": promotion,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
