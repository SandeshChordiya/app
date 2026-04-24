import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Truck, ChevronDown, ChevronRight } from "lucide-react";

const STATUS_COLORS = { pending: "bg-zinc-100 text-zinc-600", partial: "bg-amber-50 text-amber-700", received: "bg-emerald-50 text-emerald-700", cancelled: "bg-red-50 text-red-600" };

export default function FabricOrders() {
  const [orders, setOrders] = useState([]);
  const [fabrics, setFabrics] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [form, setForm] = useState({ fabric_id: "", po_number: "", supplier: "", ordered_qty: "", unit: "meters", unit_price: "", currency: "USD", order_date: "", expected_delivery: "", notes: "" });
  const [receiptForm, setReceiptForm] = useState({ fabric_order_id: "", received_qty: "", received_date: "", warehouse_location: "", batch_number: "", quality_status: "pending", notes: "" });
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    const params = statusFilter !== "all" ? { status: statusFilter } : {};
    const res = await client.get("/fabric-orders", { params });
    setOrders(res.data);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { client.get("/fabrics").then(r => setFabrics(r.data)); }, []);

  const handleCreate = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, fabric_id: parseInt(form.fabric_id), ordered_qty: parseFloat(form.ordered_qty), unit_price: parseFloat(form.unit_price) || null, order_date: form.order_date || null, expected_delivery: form.expected_delivery || null };
      await client.post("/fabric-orders", payload);
      setShowModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const handleReceive = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...receiptForm, fabric_order_id: parseInt(receiptForm.fabric_order_id), received_qty: parseFloat(receiptForm.received_qty), received_date: receiptForm.received_date || null };
      await client.post(`/fabric-orders/${receiptForm.fabric_order_id}/receipts`, payload);
      setShowReceiptModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const toggleRow = (id) => setExpandedRows(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const total_value = orders.reduce((sum, o) => sum + (parseFloat(o.ordered_qty) * (o.unit_price || 0)), 0);

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="fabric-orders-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Fabric Orders</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{orders.length} purchase orders · Total value: ${total_value.toFixed(2)}</p>
        </div>
        <Button onClick={() => setShowModal(true)} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="new-po-btn">
          <Plus size={14} strokeWidth={2} />New PO
        </Button>
      </div>

      <div className="flex gap-2 mb-4">
        {["all", "pending", "partial", "received", "cancelled"].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)} className={`px-3 py-1.5 text-xs font-medium rounded-sm capitalize transition-colors ${statusFilter === s ? "bg-zinc-950 text-white" : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`} data-testid={`filter-${s}`}>{s}</button>
        ))}
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm" data-testid="fabric-orders-table">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50">
              <th className="w-8 px-4 py-3"></th>
              {["PO Number", "Fabric", "Supplier", "Ordered Qty", "Received Qty", "Shortage", "Unit Price", "Order Date", "Expected", "Status", ""].map(h => (
                <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Ordered Qty","Received Qty","Shortage","Unit Price"].includes(h) ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td colSpan={12} className="text-center py-12 text-zinc-400 text-sm">No fabric orders yet. Create your first PO.</td></tr>
            ) : orders.map((o, i) => {
              const shortage = Math.max(0, parseFloat(o.ordered_qty) - parseFloat(o.received_qty));
              const isExpanded = expandedRows.has(o.id);
              return <>
                <tr key={o.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`fo-row-${o.id}`}>
                  <td className="px-3 py-3"><button onClick={() => toggleRow(o.id)} className="text-zinc-400 hover:text-zinc-900">{isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button></td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-700 font-medium">{o.po_number}</td>
                  <td className="px-4 py-3 text-zinc-900">{o.fabric?.name || `Fabric #${o.fabric_id}`}</td>
                  <td className="px-4 py-3 text-zinc-600">{o.supplier}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-700">{parseFloat(o.ordered_qty).toFixed(2)} {o.unit}</td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-700">{parseFloat(o.received_qty).toFixed(2)}</td>
                  <td className={`px-4 py-3 text-right font-mono font-medium ${shortage > 0 ? "text-red-600" : "text-zinc-400"}`}>{shortage.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-600">{o.unit_price ? `${o.currency} ${o.unit_price}` : "—"}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.order_date || "—"}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.expected_delivery || "—"}</td>
                  <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${STATUS_COLORS[o.status] || "bg-zinc-100 text-zinc-600"}`}>{o.status}</span></td>
                  <td className="px-4 py-3"><button onClick={() => { setReceiptForm(f => ({ ...f, fabric_order_id: String(o.id) })); setShowReceiptModal(true); }} className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1 whitespace-nowrap" data-testid={`receive-btn-${o.id}`}><Truck size={11} />Receive</button></td>
                </tr>
                {isExpanded && <tr key={`exp-${o.id}`} className="bg-zinc-50/50"><td colSpan={12} className="px-8 py-3"><p className="text-xs text-zinc-500 font-mono">{o.notes || "No notes"}</p></td></tr>}
              </>;
            })}
          </tbody>
        </table>
      </div>

      {/* New PO Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg rounded-sm" data-testid="new-po-modal">
          <DialogHeader><DialogTitle className="font-heading">New Fabric Purchase Order</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Fabric *</Label>
                <Select value={form.fabric_id} onValueChange={v => setForm(f => ({ ...f, fabric_id: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200" data-testid="po-fabric-select"><SelectValue placeholder="Select fabric" /></SelectTrigger><SelectContent>{fabrics.map(f => <SelectItem key={f.id} value={String(f.id)}>{f.name} ({f.fabric_code})</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">PO Number *</Label><Input value={form.po_number} onChange={e => setForm(f => ({ ...f, po_number: e.target.value }))} required placeholder="PO-2026-001" className="rounded-sm h-8 text-sm border-zinc-200 font-mono" data-testid="po-number-input" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Supplier *</Label><Input value={form.supplier} onChange={e => setForm(f => ({ ...f, supplier: e.target.value }))} required className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Ordered Qty *</Label><Input value={form.ordered_qty} onChange={e => setForm(f => ({ ...f, ordered_qty: e.target.value }))} required type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" data-testid="ordered-qty-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit</Label>
                <Select value={form.unit} onValueChange={v => setForm(f => ({ ...f, unit: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="meters">Meters</SelectItem><SelectItem value="kg">KG</SelectItem><SelectItem value="yards">Yards</SelectItem></SelectContent></Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit Price</Label><Input value={form.unit_price} onChange={e => setForm(f => ({ ...f, unit_price: e.target.value }))} type="number" step="0.0001" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Currency</Label><Select value={form.currency} onValueChange={v => setForm(f => ({ ...f, currency: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger><SelectContent>{["USD","EUR","GBP","INR"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Order Date</Label><Input value={form.order_date} onChange={e => setForm(f => ({ ...f, order_date: e.target.value }))} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Expected Delivery</Label><Input value={form.expected_delivery} onChange={e => setForm(f => ({ ...f, expected_delivery: e.target.value }))} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-po-btn">{saving ? "Saving..." : "Create PO"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Receive Goods Modal */}
      <Dialog open={showReceiptModal} onOpenChange={setShowReceiptModal}>
        <DialogContent className="max-w-sm rounded-sm" data-testid="receive-modal">
          <DialogHeader><DialogTitle className="font-heading">Receive Goods</DialogTitle></DialogHeader>
          <form onSubmit={handleReceive} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Received Qty *</Label><Input value={receiptForm.received_qty} onChange={e => setReceiptForm(f => ({ ...f, received_qty: e.target.value }))} required type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" data-testid="received-qty-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Date</Label><Input value={receiptForm.received_date} onChange={e => setReceiptForm(f => ({ ...f, received_date: e.target.value }))} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Warehouse Location</Label><Input value={receiptForm.warehouse_location} onChange={e => setReceiptForm(f => ({ ...f, warehouse_location: e.target.value }))} placeholder="Rack A1" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Batch Number</Label><Input value={receiptForm.batch_number} onChange={e => setReceiptForm(f => ({ ...f, batch_number: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200 font-mono" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Quality</Label>
                <Select value={receiptForm.quality_status} onValueChange={v => setReceiptForm(f => ({ ...f, quality_status: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pending">Pending Inspection</SelectItem><SelectItem value="passed">Passed</SelectItem><SelectItem value="failed">Failed</SelectItem></SelectContent></Select>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="confirm-receive-btn">{saving ? "Processing..." : "Confirm Receipt"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowReceiptModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
