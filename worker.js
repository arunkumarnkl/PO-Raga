/**
 * Ragasaan Purchase Order — Cloudflare Worker & D1 Backend
 * Implements uniform base-unit conversion:
 * - Soft drinks / water / mixers: CEIL rounding to full supplier cases/packs
 * - Alcohol / spirits: EXACT individual bottle counts
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

/**
 * Uniform conversion from total base units (ml, g, pc) to orderable units.
 */
function calculateOrderQuantity(totalBaseQty, item) {
  const unitSize = Number(item.unit_size) || 0;
  const packQty = Number(item.pack_qty) || 1;
  const yieldPct = Number(item.yield_pct) || 1.0;

  if (unitSize <= 0 || packQty <= 0 || totalBaseQty <= 0) {
    return {
      order_qty: 0,
      raw_singles: 0,
      supplied_singles: 0,
      order_unit: item.order_unit_label || (packQty > 1 ? "Case" : "Bottle"),
    };
  }

  const effectiveUnitSize = unitSize * yieldPct;
  const individualUnits = totalBaseQty / effectiveUnitSize;

  const isAlcohol = ["spirits", "liqueur", "wines", "beer", "sparkling wine / champagne", "prosecco"].includes(
    String(item.category || "").trim().toLowerCase()
  );

  // Soft drinks / water / mixers round UP to full cases; alcohol orders by exact bottle count
  const useCeilCase = item.rounding_mode === "CEIL" || (!isAlcohol && packQty > 1);

  let orderQty = 0;
  if (useCeilCase) {
    orderQty = Math.ceil(individualUnits / packQty - 1e-10);
  } else {
    // Alcohol by bottles: round up to whole bottle if pack_qty === 1, otherwise exact bottle count
    orderQty = packQty === 1 ? Math.ceil(individualUnits - 1e-10) : Math.ceil(individualUnits - 1e-10);
  }

  return {
    order_qty: orderQty,
    raw_singles: Number(individualUnits.toFixed(3)),
    supplied_singles: orderQty * packQty,
    order_unit: isAlcohol && packQty === 1 ? "Bottle" : (item.order_unit_label || (packQty > 1 ? "Case" : "Bottle")),
  };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // Health check
    if (url.pathname === "/api/health") {
      return jsonResponse({ status: "healthy", service: "ragasaan-po-live", timestamp: new Date().toISOString() });
    }

    // Fetch Master Catalog from D1
    if (url.pathname === "/api/ingredients" && request.method === "GET") {
      if (!env.DB) return jsonResponse({ error: "D1 binding 'DB' not configured" }, 500);
      const { results } = await env.DB.prepare("SELECT * FROM ingredients ORDER BY category, name").all();
      return jsonResponse({ success: true, ingredients: results });
    }

    // Calculate Purchase Order
    if (url.pathname === "/api/calculate-po" && request.method === "POST") {
      try {
        const payload = await request.json();
        const demands = payload.demands || []; // [{ ingredient_id, total_base_qty, rounding_mode, source_override, qty_override }]

        // Load catalog from D1 if available, otherwise accept inline item definitions
        let catalogMap = {};
        if (env.DB) {
          const { results } = await env.DB.prepare("SELECT * FROM ingredients").all();
          for (const row of results) {
            catalogMap[String(row.id)] = row;
          }
        }

        // Consolidate demand by ingredient_id first
        const consolidated = {};
        for (const d of demands) {
          const id = String(d.ingredient_id);
          if (!consolidated[id]) {
            consolidated[id] = {
              total_base_qty: 0,
              rounding_mode: d.rounding_mode || null,
              source_override: d.source_override || null,
              qty_override: d.qty_override !== undefined ? d.qty_override : null,
              inline_item: d.item || null,
            };
          }
          consolidated[id].total_base_qty += Number(d.total_base_qty) || 0;
        }

        const poLines = [];
        for (const [id, entry] of Object.entries(consolidated)) {
          const master = catalogMap[id] || entry.inline_item;
          if (!master) continue;

          const itemSpec = { ...master, rounding_mode: entry.rounding_mode || master.rounding_mode };
          const calc = calculateOrderQuantity(entry.total_base_qty, itemSpec);
          const finalQty = entry.qty_override !== null ? Number(entry.qty_override) : calc.order_qty;

          const unitPrice = Number(master.unit_price) || 0;
          const packQty = Number(master.pack_qty) || 1;
          const netCost =
            String(master.price_basis).toLowerCase() === "pack"
              ? finalQty * unitPrice
              : finalQty * packQty * unitPrice;

          poLines.push({
            ingredient_id: Number(id),
            name: master.name,
            category: master.category,
            size_display: `${master.unit_size}${master.base_unit}`,
            pack_qty: packQty,
            source: entry.source_override || master.source,
            raw_singles: calc.raw_singles,
            calculated_qty: calc.order_qty,
            order_qty: finalQty,
            order_unit: calc.order_unit,
            supplied_singles: finalQty * packQty,
            unit_price: unitPrice,
            net_total: Number(netCost.toFixed(2)),
          });
        }

        return jsonResponse({ success: true, lines: poLines });
      } catch (err) {
        return jsonResponse({ success: false, error: err.message }, 400);
      }
    }

    return jsonResponse({
      message: "Ragasaan PO Live API is active.",
      endpoints: ["GET /api/health", "GET /api/ingredients", "POST /api/calculate-po"],
    });
  },
};
