"""Iteration 5 - Test new features: Inventory, Sales Orders, AI Assistant"""
import pytest
import requests
import os

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")

def get_auth_headers():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "admin@threadcore.com", "password": "admin123"}, timeout=10)
    assert r.status_code == 200, f"Login failed: {r.text}"
    token = r.cookies.get("access_token") or r.json().get("access_token")
    if token:
        return {"Authorization": f"Bearer {token}"}
    # Try cookie-based
    return {}

@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"email": "admin@threadcore.com", "password": "admin123"}, timeout=10)
    assert r.status_code == 200, f"Login failed: {r.text}"
    return s


# ─── INVENTORY DASHBOARD ──────────────────────────────────────────────────────

class TestInventoryDashboard:
    def test_dashboard_returns_keys(self, session):
        r = session.get(f"{BASE_URL}/api/inventory/dashboard", timeout=10)
        assert r.status_code == 200, f"Dashboard failed: {r.text}"
        data = r.json()
        assert "raw_materials" in data
        assert "wip" in data
        assert "finished_goods" in data
        print(f"Dashboard: {data}")

    def test_dashboard_structure(self, session):
        r = session.get(f"{BASE_URL}/api/inventory/dashboard", timeout=10)
        data = r.json()
        assert "items" in data["raw_materials"]
        assert "low_stock_alerts" in data["raw_materials"]
        assert "items" in data["wip"]
        assert "items" in data["finished_goods"]
        print("Dashboard structure OK")


# ─── RAW MATERIALS ────────────────────────────────────────────────────────────

class TestRawMaterials:
    created_id = None

    def test_list_raw_materials(self, session):
        r = session.get(f"{BASE_URL}/api/inventory/raw-materials", timeout=10)
        assert r.status_code == 200
        print(f"Raw materials count: {len(r.json())}")

    def test_create_raw_material(self, session):
        payload = {
            "style_no": "LA-SS26-005",
            "item_name": "TEST_Cotton Poplin",
            "item_type": "fabric",
            "on_hand_qty": 500,
            "unit": "m",
            "min_qty": 50
        }
        r = session.post(f"{BASE_URL}/api/inventory/raw-materials", json=payload, timeout=10)
        assert r.status_code == 200, f"Create failed: {r.text}"
        data = r.json()
        assert data["item_name"] == "TEST_Cotton Poplin"
        assert float(data["on_hand_qty"]) == 500
        TestRawMaterials.created_id = data["id"]
        print(f"Created raw material id={data['id']}")

    def test_grn_adds_stock(self, session):
        if not TestRawMaterials.created_id:
            pytest.skip("No item created")
        item_id = TestRawMaterials.created_id
        # Get current qty
        r = session.get(f"{BASE_URL}/api/inventory/raw-materials", timeout=10)
        items = r.json()
        item = next((i for i in items if i["id"] == item_id), None)
        assert item is not None
        old_qty = item["on_hand_qty"]

        # GRN
        r2 = session.post(f"{BASE_URL}/api/inventory/raw-materials/{item_id}/grn", json={"quantity": 200, "reference_no": "TEST-GRN-001"}, timeout=10)
        assert r2.status_code == 200, f"GRN failed: {r2.text}"
        new_qty = r2.json()["on_hand_qty"]
        assert float(new_qty) == float(old_qty) + 200
        print(f"GRN OK: {old_qty} → {new_qty}")

    def test_low_stock_filter(self, session):
        r = session.get(f"{BASE_URL}/api/inventory/raw-materials?low_stock_only=true", timeout=10)
        assert r.status_code == 200
        print(f"Low stock items: {len(r.json())}")


# ─── SALES ORDERS ─────────────────────────────────────────────────────────────

class TestSalesOrders:
    created_id = None
    created_so_number = None

    def test_list_sales_orders(self, session):
        r = session.get(f"{BASE_URL}/api/sales-orders", timeout=10)
        assert r.status_code == 200
        print(f"Sales orders count: {len(r.json())}")

    def test_create_sales_order(self, session):
        payload = {
            "style_no": "LA-SS26-005",
            "customer": "H&M",
            "quantity": 2000,
            "delivery_date": "2026-09-01",
            "currency": "USD",
            "unit_price": 12.50
        }
        r = session.post(f"{BASE_URL}/api/sales-orders", json=payload, timeout=10)
        assert r.status_code == 200, f"Create SO failed: {r.text}"
        data = r.json()
        so_number = data["so_number"]
        assert so_number.startswith("SO-2026-"), f"SO number format wrong: {so_number}"
        assert data["customer"] == "H&M"
        assert data["quantity"] == 2000
        TestSalesOrders.created_id = data["id"]
        TestSalesOrders.created_so_number = so_number
        print(f"Created SO: {so_number}")

    def test_get_sales_order(self, session):
        if not TestSalesOrders.created_id:
            pytest.skip("No SO created")
        r = session.get(f"{BASE_URL}/api/sales-orders/{TestSalesOrders.created_id}", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert data["so_number"] == TestSalesOrders.created_so_number
        print(f"GET SO: {data['so_number']}")

    def test_invoice_preview(self, session):
        if not TestSalesOrders.created_id:
            pytest.skip("No SO created")
        r = session.get(f"{BASE_URL}/api/sales-orders/{TestSalesOrders.created_id}/invoice-preview", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert "document_type" in data
        assert data["document_type"] == "INVOICE"
        assert "edi_version" in data
        assert "line_items" in data
        print(f"Invoice preview OK: {data['document_type']} {data['edi_version']}")

    def test_update_so_status(self, session):
        if not TestSalesOrders.created_id:
            pytest.skip("No SO created")
        r = session.put(f"{BASE_URL}/api/sales-orders/{TestSalesOrders.created_id}", json={"status": "confirmed"}, timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "confirmed"
        print(f"SO status updated to: {data['status']}")


# ─── AI ASSISTANT ─────────────────────────────────────────────────────────────

class TestAIAssistant:
    session_id = None

    def test_ai_chat_returns_reply(self, session):
        r = session.post(f"{BASE_URL}/api/ai/chat", json={"message": "Which orders are delayed?"}, timeout=60)
        assert r.status_code == 200, f"AI chat failed: {r.text}"
        data = r.json()
        assert "reply" in data
        assert "session_id" in data
        assert len(data["reply"]) > 10
        TestAIAssistant.session_id = data["session_id"]
        print(f"AI reply (truncated): {data['reply'][:200]}")

    def test_ai_inventory_query(self, session):
        r = session.post(f"{BASE_URL}/api/ai/chat", json={"message": "What is current inventory status?", "session_id": TestAIAssistant.session_id}, timeout=60)
        assert r.status_code == 200
        data = r.json()
        assert len(data["reply"]) > 10
        print(f"Inventory AI reply: {data['reply'][:200]}")

    def test_chat_history(self, session):
        if not TestAIAssistant.session_id:
            pytest.skip("No session_id")
        r = session.get(f"{BASE_URL}/api/ai/chat/history/{TestAIAssistant.session_id}", timeout=10)
        assert r.status_code == 200
        messages = r.json()
        assert len(messages) >= 2
        print(f"Chat history count: {len(messages)}")


# ─── WIP INVENTORY ────────────────────────────────────────────────────────────

class TestWIPInventory:
    def test_list_wip(self, session):
        r = session.get(f"{BASE_URL}/api/inventory/wip", timeout=10)
        assert r.status_code == 200
        print(f"WIP items: {len(r.json())}")

    def test_movements(self, session):
        r = session.get(f"{BASE_URL}/api/inventory/movements", timeout=10)
        assert r.status_code == 200
        print(f"Movements: {len(r.json())}")
