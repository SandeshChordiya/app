"""Phase 2 backend tests: Bulk Excel Import (Styles/Orders/BOM) + Tech Pack PDF."""
import os
import io
import pytest
import requests
from openpyxl import Workbook, load_workbook

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # fallback: read from frontend/.env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

ADMIN = {"email": "admin@threadcore.com", "password": "admin123"}
VENDOR = {"email": "vendor@lineapparel.com", "password": "Vendor@2026"}


def _login(creds):
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json=creds, timeout=15)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="session")
def admin_token():
    return _login(ADMIN)


@pytest.fixture(scope="session")
def vendor_token():
    try:
        return _login(VENDOR)
    except AssertionError as e:
        pytest.skip(str(e))


def H(_sess):
    return {}


# ─── Templates ────────────────────────────────────────────────────────────────

class TestTemplates:
    def test_styles_template(self, admin_token):
        r = admin_token.get(f"{BASE_URL}/api/imports/styles/template", timeout=15)
        assert r.status_code == 200
        wb = load_workbook(io.BytesIO(r.content))
        ws = wb.active
        headers = [c.value for c in ws[1]]
        assert len(headers) == 17, f"expected 17, got {len(headers)}: {headers}"
        assert "style_name" in headers and "season" in headers

    def test_orders_template(self, admin_token):
        r = admin_token.get(f"{BASE_URL}/api/imports/orders/template", timeout=15)
        assert r.status_code == 200
        wb = load_workbook(io.BytesIO(r.content))
        headers = [c.value for c in wb.active[1]]
        assert len(headers) == 8, f"expected 8, got {len(headers)}"
        assert "style_no" in headers and "quantity" in headers

    def test_bom_template(self, admin_token):
        r = admin_token.get(f"{BASE_URL}/api/imports/bom/template", timeout=15)
        assert r.status_code == 200
        wb = load_workbook(io.BytesIO(r.content))
        headers = [c.value for c in wb.active[1]]
        assert len(headers) == 13, f"expected 13, got {len(headers)}"
        assert "color_code" in headers and "section" in headers


# ─── Helper: build xlsx in memory ─────────────────────────────────────────────

def _make_xlsx(headers, rows):
    wb = Workbook()
    ws = wb.active
    ws.append(headers)
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


STYLES_HEADERS = [
    "style_name", "season", "customer", "brand", "category", "sub_category",
    "gender", "fit_type", "fabric_composition", "target_price",
    "sample_status", "dev_start_date", "dev_end_date", "tags",
    "description", "image_url", "status",
]


# ─── Styles import ────────────────────────────────────────────────────────────

class TestStylesImport:
    def test_import_styles_mixed(self, admin_token):
        rows = [
            ["TEST_Hoodie A", "SS27", "H&M", "Line", "Tops", "Hoodie",
             "unisex", "oversized", "100% Cotton", 24.99,
             "proto", "2026-01-15", "2026-03-30", "tag", "desc", "", "draft"],
            ["TEST_Hoodie B", "SS27", "Zara", "Line", "Tops", "Hoodie",
             "men", "regular", "100% Cotton", 19.99,
             "proto", "2026-01-15", "2026-03-30", "", "", "", "draft"],
            # Invalid: missing style_name (row 4 in sheet)
            [None, "SS27", "Zara", "Line", "Tops", "Hoodie",
             "men", "regular", "100% Cotton", 19.99,
             "proto", "2026-01-15", "2026-03-30", "", "", "", "draft"],
        ]
        buf = _make_xlsx(STYLES_HEADERS, rows)
        r = admin_token.post(f"{BASE_URL}/api/imports/styles",
            files={"file": ("styles.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            timeout=30,
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["created"] == 2, data
        assert data["skipped"] == 1
        assert len(data["errors"]) == 1
        err = data["errors"][0]
        assert err["row"] == 4
        assert "required" in err["message"].lower()
        assert len(data["style_nos"]) == 2
        # Verify persistence: GET one of the styles
        sn = data["style_nos"][0]
        g = admin_token.get(f"{BASE_URL}/api/styles/{sn}", timeout=10)
        assert g.status_code == 200, g.text
        assert g.json()["style_no"] == sn

    def test_vendor_forbidden(self, vendor_token):
        buf = _make_xlsx(STYLES_HEADERS, [])
        r = vendor_token.post(f"{BASE_URL}/api/imports/styles",
            files={"file": ("styles.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            timeout=15,
        )
        assert r.status_code == 403, f"expected 403, got {r.status_code}"


# ─── Orders import ────────────────────────────────────────────────────────────

class TestOrdersImport:
    def test_import_orders_mixed(self, admin_token):
        # Find a valid style_no
        list_r = admin_token.get(f"{BASE_URL}/api/styles", timeout=15)
        assert list_r.status_code == 200
        items = list_r.json()
        if isinstance(items, dict):
            items = items.get("items", items.get("data", []))
        assert len(items) > 0, "no styles to use"
        valid_sn = items[0]["style_no"]

        headers = ["style_no", "customer", "quantity", "order_date",
                   "planned_ship_date", "ex_factory_date", "destination", "notes"]
        rows = [
            [valid_sn, "TEST_Customer", 100, "2026-02-01", "2026-04-15",
             "2026-04-01", "USA", "test"],
            ["LA-NOPE-999", "TEST_Customer", 50, "2026-02-01", "2026-04-15",
             "2026-04-01", "USA", "missing style"],
        ]
        buf = _make_xlsx(headers, rows)
        r = admin_token.post(f"{BASE_URL}/api/imports/orders",
            files={"file": ("orders.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            timeout=30,
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["created"] == 1, data
        assert data["skipped"] == 1
        assert any("not found" in e["message"].lower() for e in data["errors"])
        assert len(data["order_ids"]) == 1


# ─── BOM import ───────────────────────────────────────────────────────────────

class TestBomImport:
    def test_import_bom_invalid_color(self, admin_token):
        list_r = admin_token.get(f"{BASE_URL}/api/styles", timeout=15)
        items = list_r.json()
        if isinstance(items, dict):
            items = items.get("items", items.get("data", []))
        # Pick a style that has at least one color defined for valid line; fallback any
        style_no = items[0]["style_no"]

        headers = ["style_no", "section", "item_name", "placement", "color_code",
                   "supplier", "cost", "quantity", "consumption_per_unit", "wastage_pct",
                   "unit", "status", "notes"]
        rows = [
            # No color_code: should be valid (color_id stays None)
            [style_no, "fabric", "TEST_Cotton 140gsm", "Body", "",
             "Mills", 3.5, 1, 1.2, 5, "mtr", "approved", ""],
            # Invalid color
            [style_no, "trim", "TEST_Zipper", "CF", "ZZZ_NOPE",
             "YKK", 0.5, 1, 1, 0, "pc", "approved", ""],
        ]
        buf = _make_xlsx(headers, rows)
        r = admin_token.post(f"{BASE_URL}/api/imports/bom",
            files={"file": ("bom.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            timeout=30,
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["created"] == 1, data
        assert data["skipped"] == 1
        assert any(e["field"] == "color_code" for e in data["errors"])


# ─── Tech Pack PDF ────────────────────────────────────────────────────────────

class TestTechPackPDF:
    def test_techpack_rich_style(self, admin_token):
        # LA-SS26-010 seeded per task context
        r = admin_token.get(f"{BASE_URL}/api/styles/LA-SS26-010/techpack/pdf", timeout=30,
        )
        if r.status_code == 404:
            pytest.skip("LA-SS26-010 not seeded; skipping rich-style test")
        assert r.status_code == 200, r.text[:300]
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert len(r.content) > 2048
        assert r.content[:4] == b"%PDF"

    def test_techpack_sparse_style(self, admin_token):
        # Use a less-populated style
        list_r = admin_token.get(f"{BASE_URL}/api/styles", timeout=15)
        items = list_r.json()
        if isinstance(items, dict):
            items = items.get("items", items.get("data", []))
        # pick a style other than LA-SS26-010 — try LA-SS25-002 if exists
        sparse = None
        for s in items:
            if s["style_no"] != "LA-SS26-010":
                sparse = s["style_no"]
                break
        if not sparse:
            pytest.skip("No sparse style available")
        r = admin_token.get(f"{BASE_URL}/api/styles/{sparse}/techpack/pdf", timeout=30,
        )
        assert r.status_code == 200, r.text[:300]
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 1024

    def test_techpack_not_found(self, admin_token):
        r = admin_token.get(f"{BASE_URL}/api/styles/LA-NOPE-999/techpack/pdf", timeout=15,
        )
        assert r.status_code == 404
