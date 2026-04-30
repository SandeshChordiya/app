"""PLM v3.0 Backend Tests - Styles, BOM, Costing, Orders, History"""
import pytest
import requests
import os

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def auth_session(session):
    resp = session.post(f"{BASE_URL}/api/auth/login", json={"email": "admin@threadcore.com", "password": "admin123"})
    assert resp.status_code == 200, f"Login failed: {resp.text}"
    return session


@pytest.fixture(scope="module")
def created_style_no(auth_session):
    resp = auth_session.post(f"{BASE_URL}/api/styles", json={
        "style_name": "TEST_Shirt_PLMv3",
        "season": "SS26",
        "customer": "H&M",
        "category": "Tops"
    })
    assert resp.status_code == 200, f"Create style failed: {resp.text}"
    data = resp.json()
    assert "style_no" in data
    assert data["style_no"].startswith("LA-SS26-")
    print(f"Created style: {data['style_no']}")
    return data["style_no"]


class TestAuth:
    def test_login_success(self, session):
        resp = session.post(f"{BASE_URL}/api/auth/login", json={"email": "admin@threadcore.com", "password": "admin123"})
        assert resp.status_code == 200
        data = resp.json()
        assert data.get("role") == "admin"

    def test_login_invalid(self, session):
        resp = session.post(f"{BASE_URL}/api/auth/login", json={"email": "bad@bad.com", "password": "wrong"})
        assert resp.status_code in [401, 403]


class TestStyleCreate:
    def test_create_style_auto_number(self, auth_session, created_style_no):
        """Style is created and returns LA-SS26-XXX format"""
        assert created_style_no.startswith("LA-SS26-")

    def test_create_style_missing_season_handled(self, auth_session):
        """Season is required - backend should handle"""
        resp = auth_session.post(f"{BASE_URL}/api/styles", json={"style_name": "No Season Style"})
        # Either 200 with MISC or 422 validation error - both acceptable
        assert resp.status_code in [200, 422]

    def test_get_style(self, auth_session, created_style_no):
        resp = auth_session.get(f"{BASE_URL}/api/styles/{created_style_no}")
        assert resp.status_code == 200
        data = resp.json()
        assert data["style_no"] == created_style_no
        assert data["style_name"] == "TEST_Shirt_PLMv3"

    def test_list_styles(self, auth_session):
        resp = auth_session.get(f"{BASE_URL}/api/styles")
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        assert len(data) >= 1


class TestBOM:
    def test_add_bom_item(self, auth_session, created_style_no):
        resp = auth_session.post(f"{BASE_URL}/api/styles/{created_style_no}/bom", json={
            "item_type": "fabric",
            "item_name": "TEST_Cotton",
            "supplier": "TestCo",
            "cost": 5.50,
            "quantity": 1.5,
            "unit": "meters"
        })
        assert resp.status_code == 200, f"BOM add failed: {resp.text}"
        data = resp.json()
        assert data["item_name"] == "TEST_Cotton"
        return data["id"]

    def test_list_bom(self, auth_session, created_style_no):
        resp = auth_session.get(f"{BASE_URL}/api/styles/{created_style_no}/bom")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


class TestCosting:
    def test_get_costing(self, auth_session, created_style_no):
        resp = auth_session.get(f"{BASE_URL}/api/styles/{created_style_no}/costing")
        assert resp.status_code == 200

    def test_update_costing(self, auth_session, created_style_no):
        resp = auth_session.put(f"{BASE_URL}/api/styles/{created_style_no}/costing", json={
            "fabric_cost": 5.50,
            "trim_cost": 1.20,
            "labor_cost": 3.00,
            "overhead_cost": 0.80,
            "currency": "USD"
        })
        assert resp.status_code == 200, f"Costing update failed: {resp.text}"
        data = resp.json()
        assert data["fabric_cost"] == 5.50


class TestOrders:
    def test_create_order(self, auth_session, created_style_no):
        resp = auth_session.post(f"{BASE_URL}/api/orders", json={
            "style_no": created_style_no,
            "customer": "H&M",
            "quantity": 1000,
            "order_date": "2026-02-01",
            "planned_ship_date": "2026-06-01"
        })
        assert resp.status_code == 200, f"Order creation failed: {resp.text}"
        data = resp.json()
        assert data["customer"] == "H&M"
        assert data["quantity"] == 1000

    def test_list_orders_for_style(self, auth_session, created_style_no):
        resp = auth_session.get(f"{BASE_URL}/api/orders", params={"style_no": created_style_no})
        assert resp.status_code == 200
        data = resp.json()
        assert any(o["customer"] == "H&M" for o in data)


class TestHistory:
    def test_history_has_entries(self, auth_session, created_style_no):
        resp = auth_session.get(f"{BASE_URL}/api/styles/{created_style_no}/history")
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        assert len(data) >= 1, "History should have at least the creation entry"


class TestRefreshToken:
    def test_refresh_endpoint_exists(self, auth_session):
        """Refresh token endpoint should return valid response"""
        resp = auth_session.post(f"{BASE_URL}/api/auth/refresh")
        # 200 means token refreshed, 401 means no refresh token cookie (expected in test context)
        assert resp.status_code in [200, 401]
