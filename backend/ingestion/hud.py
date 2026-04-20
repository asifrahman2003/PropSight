from __future__ import annotations

import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen


HUD_FMR_BASE_URL = "https://www.huduser.gov/hudapi/public/fmr"


def fetch_fair_market_rent_by_zip(
    zip_code: str,
    year: int,
    access_token: str,
) -> dict[str, object]:
    params = urlencode({"year": year})
    request = Request(
        f"{HUD_FMR_BASE_URL}/data/{zip_code}?{params}",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    with urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))
