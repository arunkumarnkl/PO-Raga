"""Ragasaan Purchase Order | Streamlit Client + Cloudflare D1/Worker Backend.
Refactored for uniform unit/size/name separation, consolidated conversions,
rounded cases for soft drinks/water, and bottle-level ordering for alcohol.
"""
from __future__ import annotations
import math
import json
import urllib.request
from dataclasses import dataclass
from typing import Any

# Configure your live Cloudflare Worker endpoint
CLOUDFLARE_WORKER_URL = "https://ragasaan-po-live.arunkumarnkl.workers.dev"


@dataclass
class NormalizedIngredient:
    id: int
    name: str
    category: str
    base_unit: str       # 'ml', 'g', or 'pc'
    unit_size: float     # e.g., 1750 for 1.75L, 750 for 750ml, 1 for 1pc
    yield_pct: float     # 1.0 default
    pack_qty: int        # 6 for soft drink cases, 24 for 330ml water, 1 for alcohol bottles
    order_unit_label: str
    unit_price: float
    price_basis: str     # 'Pack' or 'Single'
    source: str

    @property
    def display_label(self) -> str:
        """Consistent UI formatting: Name (Size + Unit) [Pack info]"""
        size_str = f"{int(self.unit_size)}{self.base_unit}" if self.unit_size.is_integer() else f"{self.unit_size}{self.base_unit}"
        if self.pack_qty > 1:
            return f"{self.name} ({size_str} x {self.pack_qty})"
        return f"{self.name} ({size_str})"


def uniform_convert_demand(total_base_qty: float, item: NormalizedIngredient, source_override: str | None = None) -> dict[str, Any]:
    """
    Uniform conversion pipeline:
    1. Consolidate all meal, recipe, and alcohol demands in base_unit (ml, g, pc).
    2. Convert to individual units via (unit_size * yield_pct).
    3. Soft drinks / water / mixers -> CEIL to complete cases (pack_qty).
       Alcohol -> Ordered by individual bottles (pack_qty = 1, CEIL to whole bottle).
    """
    if item.unit_size <= 0 or item.pack_qty <= 0 or total_base_qty <= 0:
        return {
            "ingredient_id": item.id,
            "Ingredient": item.display_label,
            "Category": item.category,
            "Source": source_override or item.source,
            "Raw demand": 0.0,
            "Case size": item.pack_qty,
            "Computed": 0.0,
            "Quantity": 0,
            "Unit": item.order_unit_label,
            "Net": 0.0,
        }

    effective_size = item.unit_size * (item.yield_pct or 1.0)
    raw_singles = total_base_qty / effective_size
    active_source = source_override or item.source

    # If Source is explicitly overridden to 'Unit', order individual singles/bottles
    effective_pack = 1 if active_source.strip().casefold() == "unit" else item.pack_qty

    is_alcohol = item.category.strip().casefold() in {
        "spirits", "liqueur", "wines", "beer", "sparkling wine / champagne", "prosecco"
    }

    if is_alcohol and effective_pack == 1:
        # Alcohol ordered by bottles
        order_qty = math.ceil(raw_singles - 1e-10)
        unit_label = "Bottle"
    elif effective_pack > 1:
        # Soft drinks, water, juices, mixers -> rounded UP to full cases
        order_qty = math.ceil(raw_singles / effective_pack - 1e-10)
        unit_label = item.order_unit_label or "Case"
    else:
        order_qty = math.ceil(raw_singles - 1e-10)
        unit_label = item.order_unit_label or "Unit"

    if item.price_basis.strip().title() == "Pack" and item.pack_qty > 0:
        single_price = item.unit_price / item.pack_qty
    else:
        single_price = item.unit_price

    net_total = round(order_qty * effective_pack * single_price, 2)

    return {
        "ingredient_id": item.id,
        "Ingredient": item.display_label,
        "Category": item.category,
        "Source": active_source,
        "Raw demand": round(raw_singles, 3),
        "Case size": effective_pack,
        "Computed": round(raw_singles / effective_pack, 3),
        "Quantity": order_qty,
        "Unit": unit_label,
        "Net": net_total,
    }


def sync_calculate_via_cloudflare(demands: list[dict[str, Any]]) -> dict[str, Any]:
    """Optional helper to delegate PO calculation directly to your live Cloudflare Worker."""
    req = urllib.request.Request(
        f"{CLOUDFLARE_WORKER_URL}/api/calculate-po",
        data=json.dumps({"demands": demands}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))
