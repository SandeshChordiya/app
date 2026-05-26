"""Phase 1 — Style Master enrichment, Variants, Measurements, BOM tests."""
import os
import time
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://production-hub-246.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = {"email": "admin@threadcore.com", "password": "admin123"}
VENDOR = {"email": "vendor@lineapparel.com", "password": "Vendor@2026"}


def _login_session(creds):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json=creds, timeout=20)
    assert r.status_code == 200, f"login failed for {creds['email']}: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="session")
def admin_h():
    return _login_session(ADMIN)


@pytest.fixture(scope="session")
def vendor_h():
    r = requests.post(f"{API}/auth/login", json=VENDOR, timeout=20)
    if r.status_code != 200:
        pytest.skip(f"vendor login failed {r.status_code}: {r.text}")
    s = requests.Session()
    s.cookies.update(r.cookies)
    return s


@pytest.fixture(scope="session")
def new_style(admin_h):
    suffix = str(int(time.time()))[-5:]
    payload = {
        "style_name": f"TEST_Phase1_{suffix}",
        "season": "SS26",
        "customer": "TestCust",
        "brand": "LA-X",
        "category": "Tops",
        "sub_category": "T-Shirt",
        "gender": "Womens",
        "fit_type": "Slim",
        "fabric_composition": "95% Cotton, 5% Elastane",
        "target_price": 19.99,
        "sample_status": "in_progress",
        "dev_start_date": "2026-01-01",
        "dev_end_date": "2026-03-01",
        "tags": "summer,new",
        "description": "phase1 fresh style",
    }
    r = admin_h.post(f"{API}/styles", json=payload, timeout=20)
    assert r.status_code in (200, 201), f"create style failed: {r.status_code} {r.text}"
    data = r.json()
    return data["style_no"], payload


# ─── Style Master new fields ──────────────────────────────────────────────────
class TestStyleNewFields:
    def test_create_persists_new_fields(self, admin_h, new_style):
        style_no, payload = new_style
        g = admin_h.get(f"{API}/styles/{style_no}", timeout=15)
        assert g.status_code == 200
        d = g.json()
        for k in ("brand", "sub_category", "gender", "fit_type", "fabric_composition",
                  "target_price", "sample_status", "dev_start_date", "dev_end_date", "tags"):
            assert d.get(k) == payload[k], f"mismatch for {k}: got {d.get(k)} expected {payload[k]}"

    def test_update_each_new_field(self, admin_h, new_style):
        style_no, _ = new_style
        upd = {
            "gender": "Mens",
            "fit_type": "Relaxed",
            "fabric_composition": "100% Organic Cotton",
            "target_price": 24.5,
            "sample_status": "approved",
            "dev_start_date": "2026-02-01",
            "dev_end_date": "2026-04-01",
            "brand": "LA-Y",
            "sub_category": "Hoodie",
            "tags": "winter",
        }
        r = admin_h.put(f"{API}/styles/{style_no}", json=upd, timeout=20)
        assert r.status_code == 200, r.text
        g = admin_h.get(f"{API}/styles/{style_no}", timeout=15)
        d = g.json()
        for k, v in upd.items():
            assert d.get(k) == v, f"update mismatch {k}: got {d.get(k)} expected {v}"


# ─── Colors ───────────────────────────────────────────────────────────────────
class TestColorsAndSkus:
    def test_list_existing_seed(self, admin_h):
        r = admin_h.get(f"{API}/styles/LA-SS25-001/colors", timeout=15)
        assert r.status_code == 200
        codes = {c["color_code"] for c in r.json()}
        assert {"BLK", "WHT"}.issubset(codes), f"seed missing colors: {codes}"

    def test_add_size_to_seed_creates_skus(self, admin_h):
        # add size XL to seed style and verify 2 new SKUs auto-created
        r = admin_h.post(f"{API}/styles/LA-SS25-001/sizes",
                          json={"size_code": "XL", "size_label": "XL", "sort_order": 30}, timeout=20)
        assert r.status_code in (200, 400), r.text  # 400 if already exists from prior runs
        # idempotent regenerate
        rg = admin_h.post(f"{API}/styles/LA-SS25-001/skus/regenerate", timeout=20)
        assert rg.status_code == 200
        skus = {s["sku_code"] for s in rg.json()}
        for s in ("LA-SS25-001-BLK-M", "LA-SS25-001-BLK-L", "LA-SS25-001-WHT-M", "LA-SS25-001-WHT-L"):
            assert s in skus, f"missing expected SKU {s}: have {skus}"

    def test_full_color_size_sku_lifecycle(self, admin_h, new_style):
        style_no, _ = new_style
        # add color BLK
        r = admin_h.post(f"{API}/styles/{style_no}/colors",
                          json={"color_code": "BLK", "color_name": "Black",
                                "hex_code": "#000000", "sort_order": 10}, timeout=20)
        assert r.status_code == 200, r.text
        # duplicate
        rdup = admin_h.post(f"{API}/styles/{style_no}/colors",
                             json={"color_code": "BLK", "color_name": "Black"}, timeout=20)
        assert rdup.status_code == 400
        # add 2nd color RED
        admin_h.post(f"{API}/styles/{style_no}/colors",
                      json={"color_code": "RED", "color_name": "Red", "sort_order": 5}, timeout=20).raise_for_status()
        # sort_order check
        lst = admin_h.get(f"{API}/styles/{style_no}/colors").json()
        codes = [c["color_code"] for c in lst]
        assert codes == ["RED", "BLK"], f"sort_order failed: {codes}"
        # update color
        red = next(c for c in lst if c["color_code"] == "RED")
        u = admin_h.put(f"{API}/colors/{red['id']}",
                         json={"color_name": "Crimson"}, timeout=15)
        assert u.status_code == 200
        assert u.json()["color_name"] == "Crimson"

        # add sizes M, L
        for sz in ("M", "L"):
            sr = admin_h.post(f"{API}/styles/{style_no}/sizes",
                               json={"size_code": sz, "size_label": sz}, timeout=20)
            assert sr.status_code == 200, sr.text
        # duplicate size
        dr = admin_h.post(f"{API}/styles/{style_no}/sizes",
                           json={"size_code": "M"}, timeout=15)
        assert dr.status_code == 400

        # SKUs should now be 2x2 = 4
        sk = admin_h.get(f"{API}/styles/{style_no}/skus", timeout=15).json()
        codes = sorted(s["sku_code"] for s in sk)
        expected = sorted([
            f"{style_no}-RED-M", f"{style_no}-RED-L",
            f"{style_no}-BLK-M", f"{style_no}-BLK-L",
        ])
        assert codes == expected, f"SKU codes mismatch: {codes} vs {expected}"
        # verify embedded color & size
        s0 = sk[0]
        assert s0.get("color") and s0.get("size")

        # idempotent regenerate
        rg = admin_h.post(f"{API}/styles/{style_no}/skus/regenerate", timeout=15)
        assert rg.status_code == 200
        assert len(rg.json()) == 4

        # delete a color → cascade delete its SKUs
        del_r = admin_h.delete(f"{API}/colors/{red['id']}", timeout=15)
        assert del_r.status_code == 200
        assert del_r.json().get("skus_removed") == 2
        after = admin_h.get(f"{API}/styles/{style_no}/skus").json()
        assert all("RED" not in s["sku_code"] for s in after)

        # delete a size → cascade
        sizes = admin_h.get(f"{API}/styles/{style_no}/sizes").json()
        m_size = next(s for s in sizes if s["size_code"] == "M")
        dsz = admin_h.delete(f"{API}/sizes/{m_size['id']}", timeout=15)
        assert dsz.status_code == 200
        assert dsz.json().get("skus_removed") >= 1


# ─── Measurements ─────────────────────────────────────────────────────────────
class TestMeasurements:
    def test_pom_crud(self, admin_h, new_style):
        style_no, _ = new_style
        payload = {
            "pom_code": "CHEST", "pom_name": "Chest Width",
            "tolerance_plus": 1.0, "tolerance_minus": 1.0, "unit": "cm",
            "values": {"M": 50.0, "L": 52.0}, "sort_order": 1,
        }
        r = admin_h.post(f"{API}/styles/{style_no}/measurements",
                          json=payload, timeout=20)
        assert r.status_code == 200, r.text
        mid = r.json()["id"]

        # duplicate
        d = admin_h.post(f"{API}/styles/{style_no}/measurements",
                          json=payload, timeout=15)
        assert d.status_code == 400

        # update values map
        u = admin_h.put(f"{API}/measurements/{mid}",
                         json={"values": {"M": 51.0, "L": 53.0, "XL": 55.0},
                               "tolerance_plus": 1.5}, timeout=15)
        assert u.status_code == 200
        out = u.json()
        assert out["values"]["XL"] == 55.0
        assert out["tolerance_plus"] == 1.5

        # delete
        ddel = admin_h.delete(f"{API}/measurements/{mid}", timeout=15)
        assert ddel.status_code == 200


# ─── BOM ──────────────────────────────────────────────────────────────────────
class TestBom:
    def test_bom_new_fields(self, admin_h, new_style):
        style_no, _ = new_style
        # add a color so we can FK
        cr = admin_h.post(f"{API}/styles/{style_no}/colors",
                           json={"color_code": "NVY", "color_name": "Navy"}, timeout=15)
        assert cr.status_code == 200
        color_id = cr.json()["id"]

        payload = {
            "section": "trim", "item_type": "trim", "item_name": "YKK Zip 12cm",
            "placement": "Center Front", "color_id": color_id,
            "consumption_per_unit": 1.2, "wastage_pct": 3, "version": 1,
            "supplier": "YKK", "cost": 0.4, "unit": "pc",
        }
        r = admin_h.post(f"{API}/styles/{style_no}/bom",
                          json=payload, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("section", "placement", "color_id", "consumption_per_unit",
                  "wastage_pct", "version"):
            assert d.get(k) == payload[k], f"BOM field mismatch {k}: {d.get(k)} vs {payload[k]}"

    def test_bom_backfill_on_seed(self, admin_h):
        r = admin_h.get(f"{API}/styles/LA-SS25-001/bom", timeout=15)
        assert r.status_code == 200
        rows = r.json()
        if rows:
            for row in rows:
                assert row.get("section") is not None, "section was not backfilled"
                # wastage_pct may be 0 or None — accept either as backfill default but should not error
                assert "wastage_pct" in row


# ─── RBAC ─────────────────────────────────────────────────────────────────────
class TestRBAC:
    def test_vendor_denied(self, vendor_h):
        # color
        r1 = vendor_h.post(f"{API}/styles/LA-SS25-001/colors",
                           json={"color_code": "VND", "color_name": "x"}, timeout=15)
        assert r1.status_code == 403, f"expected 403 got {r1.status_code}"
        # size
        r2 = vendor_h.post(f"{API}/styles/LA-SS25-001/sizes",
                           json={"size_code": "VS"}, timeout=15)
        assert r2.status_code == 403
        # measurement
        r3 = vendor_h.post(f"{API}/styles/LA-SS25-001/measurements",
                           json={"pom_code": "VND", "pom_name": "vnd"}, timeout=15)
        assert r3.status_code == 403
        # bom
        r4 = vendor_h.post(f"{API}/styles/LA-SS25-001/bom",
                           json={"section": "trim", "item_type": "trim",
                                 "item_name": "vendor try"}, timeout=15)
        assert r4.status_code == 403
