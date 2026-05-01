import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Plus, Trash2, Pencil, AlertTriangle, Package, Layers, CheckCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const INV_TYPES = ["fabric", "trim", "label", "accessory"];
const UNITS = ["meters", "kg", "yards", "pcs", "rolls"];

/** Returns stock level indicator color. */
function stockClass(onHand, minQty) {
  if (minQty && onHand < minQty) return "text-red-700 font-bold";
  if (minQty && onHand < minQty * 1.2) return "text-amber-600 font-bold";
  return "text-emerald-700";
}

export default function Inventory() {
  const [dashboard, setDashboard] = useState(null);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [wip, setWip] = useState([]);
  const [finished, setFinished] = useState([]);
  const [movements, setMovements] = useState([]);
  const [styles, setStyles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showGrnModal, setShowGrnModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [grnTarget, setGrnTarget] = useState(null);
  const [form, setForm] = useState({ style_no: "", item_name: "", item_type: "fabric", color: "", size: "", warehouse_location: "", on_hand_qty: "", unit: "meters", min_qty: "" });
  const [grnForm, setGrnForm] = useState({ quantity: "", reference_no: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, rm, w, fg, mv] = await Promise.all([
        client.get("/inventory/dashboard"),
        client.get("/inventory/raw-materials"),
        client.get("/inventory/wip"),
        client.get("/inventory/finished-goods"),
        client.get("/inventory/movements"),
      ]);
      setDashboard(dash.data);
      setRawMaterials(rm.data);
      setWip(w.data);
      setFinished(fg.data);
      setMovements(mv.data);
    } catch { /* handled by error state */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); client.get("/styles").then(r => setStyles(r.data)); }, [load]);

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, on_hand_qty: parseFloat(form.on_hand_qty) || 0, min_qty: parseFloat(form.min_qty) || null };
      if (editItem) { await client.put(`/inventory/raw-materials/${editItem.id}`, payload); }
      else { await client.post("/inventory/raw-materials", payload); }
      setShowModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const handleGrn = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await client.post(`/inventory/raw-materials/${grnTarget.id}/grn`, { ...grnForm, quantity: parseFloat(grnForm.quantity) });
      setShowGrnModal(false); setGrnForm({ quantity: "", reference_no: "", notes: "" }); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const lowStockItems = rawMaterials.filter(r => r.min_qty && r.on_hand_qty < r.min_qty);

  return (
    <div className="p-6 max-w-7xl mx-auto" data-testid="inventory-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 font-heading">Inventory Management</h1>
          <p className="text-zinc-500 text-sm mt-0.5">3-level tracking: Raw Materials → WIP → Finished Goods</p>
        </div>
        <button onClick={() => { setEditItem(null); setForm({ style_no: "", item_name: "", item_type: "fabric", color: "", size: "", warehouse_location: "", on_hand_qty: "", unit: "meters", min_qty: "" }); setShowModal(true); }}
          className="flex items-center gap-1.5 h-9 px-4 bg-zinc-900 text-white rounded-md text-sm font-medium" data-testid="add-raw-material-btn">
          <Plus size={14} />Add Raw Material
        </button>
      </div>

      {/* KPI Cards */}
      {dashboard && (
        <div className="grid grid-cols-4 gap-3 mb-5">
          {[
            { label: "Raw Materials", value: dashboard.raw_materials.items, sub: `${dashboard.raw_materials.total_qty.toFixed(0)} units on hand`, icon: Layers, alert: dashboard.raw_materials.low_stock_alerts > 0, alertMsg: `${dashboard.raw_materials.low_stock_alerts} LOW STOCK`, testid: "kpi-raw" },
            { label: "WIP Inventory", value: dashboard.wip.total_qty, sub: `${dashboard.wip.items} style-lines in progress`, icon: Package, testid: "kpi-wip" },
            { label: "Finished Goods", value: dashboard.finished_goods.total_qty, sub: `${dashboard.finished_goods.available} available to ship`, icon: CheckCircle, testid: "kpi-fg" },
            { label: "Low Stock Alerts", value: dashboard.raw_materials.low_stock_alerts, icon: AlertTriangle, alert: dashboard.raw_materials.low_stock_alerts > 0, testid: "kpi-low-stock" },
          ].map(({ label, value, sub, icon: Icon, alert, alertMsg, testid }) => (
            <div key={label} className={`bg-white border rounded-lg p-4 ${alert ? "border-red-200 bg-red-50" : "border-zinc-200"}`} data-testid={testid}>
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">{label}</p>
                <Icon size={14} className={alert ? "text-red-400" : "text-zinc-300"} strokeWidth={1.5} />
              </div>
              <p className={`text-2xl font-bold font-mono ${alert ? "text-red-700" : "text-zinc-900"}`}>{value}</p>
              {sub && <p className="text-xs text-zinc-400 mt-0.5">{sub}</p>}
              {alertMsg && <p className="text-xs text-red-600 font-medium mt-0.5">{alertMsg}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Low stock banner */}
      {lowStockItems.length > 0 && (
        <div className="mb-4 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-center gap-2 text-amber-700 text-sm" data-testid="low-stock-banner">
          <AlertTriangle size={14} strokeWidth={1.5} />
          <strong>Low Stock:</strong> {lowStockItems.map(i => `${i.item_name} (${parseFloat(i.on_hand_qty).toFixed(1)} ${i.unit})`).join(" · ")}
        </div>
      )}

      <Tabs defaultValue="raw">
        <TabsList className="mb-4 bg-zinc-100 rounded-md p-0.5 h-auto">
          <TabsTrigger value="raw" className="rounded-md text-xs px-4 py-2 data-[state=active]:bg-white" data-testid="tab-raw">Raw Materials ({rawMaterials.length})</TabsTrigger>
          <TabsTrigger value="wip" className="rounded-md text-xs px-4 py-2 data-[state=active]:bg-white" data-testid="tab-wip">WIP ({wip.length})</TabsTrigger>
          <TabsTrigger value="finished" className="rounded-md text-xs px-4 py-2 data-[state=active]:bg-white" data-testid="tab-finished">Finished Goods ({finished.length})</TabsTrigger>
          <TabsTrigger value="movements" className="rounded-md text-xs px-4 py-2 data-[state=active]:bg-white" data-testid="tab-movements">Movements ({movements.length})</TabsTrigger>
        </TabsList>

        {/* RAW MATERIALS */}
        <TabsContent value="raw">
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm" data-testid="raw-materials-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">
                {["Style No", "Item", "Type", "Color", "On Hand", "Min Qty", "Location", "Status", ""].map(h => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["On Hand","Min Qty"].includes(h) ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={9} className="text-center py-10 text-zinc-400 text-sm">Loading…</td></tr>
                : rawMaterials.length === 0 ? <tr><td colSpan={9} className="text-center py-12 text-zinc-400 text-sm">No raw materials. Add fabric, trims, or labels.</td></tr>
                : rawMaterials.map((r, i) => {
                  const isLow = r.min_qty && r.on_hand_qty < r.min_qty;
                  return (
                    <tr key={r.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`rm-row-${r.id}`}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-700">{r.style_no}</td>
                      <td className="px-4 py-3 font-medium text-zinc-900">{r.item_name}</td>
                      <td className="px-4 py-3"><span className="text-xs bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded-sm font-mono uppercase">{r.item_type}</span></td>
                      <td className="px-4 py-3 text-zinc-500">{r.color || "—"}</td>
                      <td className={`px-4 py-3 text-right font-mono ${stockClass(r.on_hand_qty, r.min_qty)}`}>{parseFloat(r.on_hand_qty).toFixed(2)} {r.unit}</td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-400">{r.min_qty ? `${parseFloat(r.min_qty).toFixed(2)} ${r.unit}` : "—"}</td>
                      <td className="px-4 py-3 text-zinc-500">{r.warehouse_location || "—"}</td>
                      <td className="px-4 py-3">{isLow ? <span className="text-xs bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-sm font-medium">LOW</span> : <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-sm font-medium">OK</span>}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button onClick={() => { setGrnTarget(r); setShowGrnModal(true); }} className="text-xs text-blue-600 hover:text-blue-700 font-medium" data-testid={`grn-btn-${r.id}`}>+GRN</button>
                          <button onClick={() => { setEditItem(r); setForm({ style_no: r.style_no, item_name: r.item_name, item_type: r.item_type, color: r.color||"", size: r.size||"", warehouse_location: r.warehouse_location||"", on_hand_qty: r.on_hand_qty, unit: r.unit, min_qty: r.min_qty||"" }); setShowModal(true); }} className="text-zinc-400 hover:text-zinc-900"><Pencil size={12} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* WIP */}
        <TabsContent value="wip">
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm" data-testid="wip-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">{["Style No", "Order", "Stage", "Color", "Size", "Qty", "Location", "Last Updated"].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>
                {wip.length === 0 ? <tr><td colSpan={8} className="text-center py-10 text-zinc-400 text-sm">No WIP inventory yet. Updates automatically when production stages are approved.</td></tr>
                : wip.map((w, i) => (
                  <tr key={w.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`wip-row-${w.id}`}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-700">{w.style_no}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500">{w.order_id ? `#${w.order_id}` : "—"}</td>
                    <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${w.stage === "cut" ? "bg-blue-50 text-blue-700" : w.stage === "sewn" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{w.stage}</span></td>
                    <td className="px-4 py-3 text-zinc-500">{w.color || "—"}</td>
                    <td className="px-4 py-3 text-zinc-500">{w.size || "—"}</td>
                    <td className="px-4 py-3 font-mono text-zinc-900 font-semibold text-right">{w.quantity}</td>
                    <td className="px-4 py-3 text-zinc-500">{w.warehouse_location || "—"}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{new Date(w.updated_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* FINISHED GOODS */}
        <TabsContent value="finished">
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm" data-testid="fg-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">{["Style No", "Order", "Color", "Size", "Total Qty", "Shipped", "Available", "Location"].map(h => <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Total Qty","Shipped","Available"].includes(h) ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>)}</tr></thead>
              <tbody>
                {finished.length === 0 ? <tr><td colSpan={8} className="text-center py-10 text-zinc-400 text-sm">No finished goods yet. Add via Inventory or complete production orders.</td></tr>
                : finished.map((f, i) => (
                  <tr key={f.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`fg-row-${f.id}`}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-700">{f.style_no}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500">{f.order_id ? `#${f.order_id}` : "—"}</td>
                    <td className="px-4 py-3 text-zinc-500">{f.color || "—"}</td>
                    <td className="px-4 py-3 text-zinc-500">{f.size || "—"}</td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-700">{f.quantity}</td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-500">{f.shipped_qty}</td>
                    <td className={`px-4 py-3 text-right font-mono font-bold ${f.quantity - f.shipped_qty > 0 ? "text-emerald-700" : "text-zinc-400"}`}>{f.quantity - f.shipped_qty}</td>
                    <td className="px-4 py-3 text-zinc-500">{f.warehouse_location || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* MOVEMENTS */}
        <TabsContent value="movements">
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm" data-testid="movements-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">{["Style No", "Level", "Movement", "Qty", "Ref", "Date"].map(h => <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${h === "Qty" ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>)}</tr></thead>
              <tbody>
                {movements.length === 0 ? <tr><td colSpan={6} className="text-center py-10 text-zinc-400 text-sm">No movements recorded yet</td></tr>
                : movements.map((m, i) => (
                  <tr key={m.id} className={`border-b border-zinc-100 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`mv-row-${m.id}`}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-700">{m.style_no}</td>
                    <td className="px-4 py-3"><span className="text-xs bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded-sm">{m.inventory_type?.replace("_"," ")}</span></td>
                    <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${m.movement_type === "grn_in" ? "bg-emerald-50 text-emerald-700" : m.movement_type === "shipment" ? "bg-blue-50 text-blue-700" : "bg-zinc-100 text-zinc-600"}`}>{m.movement_type?.replace("_"," ")}</span></td>
                    <td className={`px-4 py-3 text-right font-mono font-bold ${parseFloat(m.quantity) > 0 ? "text-emerald-700" : "text-red-700"}`}>{parseFloat(m.quantity) > 0 ? "+" : ""}{parseFloat(m.quantity).toFixed(2)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-400">{m.reference_no || "—"}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{new Date(m.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Add/Edit Raw Material Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg rounded-lg" data-testid="rm-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? "Edit Item" : "Add Raw Material"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Style No *</Label>
                <Select value={form.style_no} onValueChange={v => setForm(f => ({ ...f, style_no: v }))}>
                  <SelectTrigger className="rounded-md h-8 text-sm border-zinc-200 mt-1" data-testid="rm-style-select"><SelectValue placeholder="Select style" /></SelectTrigger>
                  <SelectContent>{styles.map(s => <SelectItem key={s.style_no} value={s.style_no}>{s.style_no} — {s.style_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Item Name *</Label><Input value={form.item_name} onChange={e => setForm(f => ({ ...f, item_name: e.target.value }))} required className="rounded-md h-8 text-sm border-zinc-200 mt-1" data-testid="rm-name-input" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Type</Label>
                <Select value={form.item_type} onValueChange={v => setForm(f => ({ ...f, item_type: v }))}>
                  <SelectTrigger className="rounded-md h-8 text-sm border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{INV_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit</Label>
                <Select value={form.unit} onValueChange={v => setForm(f => ({ ...f, unit: v }))}>
                  <SelectTrigger className="rounded-md h-8 text-sm border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Color</Label><Input value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Warehouse Location</Label><Input value={form.warehouse_location} onChange={e => setForm(f => ({ ...f, warehouse_location: e.target.value }))} placeholder="e.g. Rack A1" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">On Hand Qty</Label><Input value={form.on_hand_qty} onChange={e => setForm(f => ({ ...f, on_hand_qty: e.target.value }))} type="number" step="0.001" className="rounded-md h-8 text-sm border-zinc-200 mt-1 text-right font-mono" data-testid="rm-qty-input" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Min Stock (Alert)</Label><Input value={form.min_qty} onChange={e => setForm(f => ({ ...f, min_qty: e.target.value }))} type="number" step="0.001" className="rounded-md h-8 text-sm border-zinc-200 mt-1 text-right font-mono" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="h-8 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-rm-btn">{saving ? "Saving…" : editItem ? "Save" : "Add"}</button>
              <button type="button" onClick={() => setShowModal(false)} className="h-8 px-3 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* GRN Modal */}
      <Dialog open={showGrnModal} onOpenChange={setShowGrnModal}>
        <DialogContent className="max-w-sm rounded-lg" data-testid="grn-modal">
          <DialogHeader><DialogTitle className="font-heading">Goods Receipt — {grnTarget?.item_name}</DialogTitle></DialogHeader>
          <form onSubmit={handleGrn} className="space-y-3 mt-2">
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Received Qty *</Label><Input value={grnForm.quantity} onChange={e => setGrnForm(f => ({ ...f, quantity: e.target.value }))} required type="number" step="0.001" className="rounded-md h-9 text-sm border-zinc-200 mt-1 text-right font-mono text-xl font-bold" data-testid="grn-qty-input" /></div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Reference No (PO/DN)</Label><Input value={grnForm.reference_no} onChange={e => setGrnForm(f => ({ ...f, reference_no: e.target.value }))} placeholder="e.g. PO-2026-001" className="rounded-md h-8 text-sm border-zinc-200 mt-1 font-mono" /></div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Input value={grnForm.notes} onChange={e => setGrnForm(f => ({ ...f, notes: e.target.value }))} className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="h-8 px-4 bg-emerald-700 text-white rounded-md text-sm font-medium" data-testid="confirm-grn-btn">{saving ? "Processing…" : "Confirm Receipt"}</button>
              <button type="button" onClick={() => setShowGrnModal(false)} className="h-8 px-3 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
