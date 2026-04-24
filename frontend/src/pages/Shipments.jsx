import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Ship, Package } from "lucide-react";

const STATUS_COLORS = { draft: "bg-zinc-100 text-zinc-600", booked: "bg-blue-50 text-blue-700", in_transit: "bg-amber-50 text-amber-700", arrived: "bg-purple-50 text-purple-700", delivered: "bg-emerald-50 text-emerald-700" };
const STATUSES = ["draft", "booked", "in_transit", "arrived", "delivered"];
const EMPTY = { shipment_number: "", container_number: "", bill_of_lading: "", origin_port: "", destination_port: "", carrier: "", etd: "", eta: "", notes: "" };

export default function Shipments() {
  const [shipments, setShipments] = useState([]);
  const [custOrders, setCustOrders] = useState([]);
  const [styles, setStyles] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showItemModal, setShowItemModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [itemForm, setItemForm] = useState({ customer_order_id: "", style_id: "", quantity: "", cartons: "", gross_weight_kg: "", cbm: "" });
  const [statusFilter, setStatusFilter] = useState("all");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const params = statusFilter !== "all" ? { status: statusFilter } : {};
    const res = await client.get("/shipments", { params });
    setShipments(res.data);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    client.get("/customer-orders").then(r => setCustOrders(r.data));
    client.get("/styles").then(r => setStyles(r.data));
  }, []);

  const open = (item) => {
    setEditItem(item || null);
    setForm(item ? { shipment_number: item.shipment_number, container_number: item.container_number || "", bill_of_lading: item.bill_of_lading || "", origin_port: item.origin_port || "", destination_port: item.destination_port || "", carrier: item.carrier || "", etd: item.etd || "", eta: item.eta || "", notes: item.notes || "" } : EMPTY);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, etd: form.etd || null, eta: form.eta || null };
      if (editItem) { await client.put(`/shipments/${editItem.id}`, payload); }
      else { await client.post("/shipments", payload); }
      setShowModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const handleAddItem = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { customer_order_id: parseInt(itemForm.customer_order_id), style_id: parseInt(itemForm.style_id), quantity: parseInt(itemForm.quantity), cartons: parseInt(itemForm.cartons) || null, gross_weight_kg: parseFloat(itemForm.gross_weight_kg) || null, cbm: parseFloat(itemForm.cbm) || null };
      await client.post(`/shipments/${editItem.id}/items`, payload);
      setShowItemModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const updateStatus = async (id, status) => {
    await client.put(`/shipments/${id}`, { status }); load();
  };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target?.value ?? e }));

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="shipments-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Shipments</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{shipments.length} shipments · {shipments.filter(s => s.status === "in_transit").length} in transit</p>
        </div>
        <Button onClick={() => open(null)} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="new-shipment-btn">
          <Plus size={14} strokeWidth={2} />New Shipment
        </Button>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {["all", ...STATUSES].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)} className={`px-3 py-1.5 text-xs font-medium rounded-sm capitalize transition-colors ${statusFilter === s ? "bg-zinc-950 text-white" : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`} data-testid={`ship-filter-${s}`}>{s.replace("_"," ")}</button>
        ))}
      </div>

      <div className="space-y-3">
        {shipments.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-sm flex items-center justify-center h-32 text-zinc-400 text-sm" data-testid="empty-shipments">No shipments yet</div>
        ) : shipments.map(s => (
          <div key={s.id} className="bg-white border border-zinc-200 rounded-sm p-4 hover:border-zinc-400 transition-colors cursor-pointer" onClick={() => open(s)} data-testid={`ship-card-${s.id}`}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-sm flex items-center justify-center ${s.status === "in_transit" ? "bg-amber-50" : s.status === "delivered" ? "bg-emerald-50" : "bg-zinc-100"}`}>
                  <Ship size={14} className={s.status === "in_transit" ? "text-amber-600" : s.status === "delivered" ? "text-emerald-600" : "text-zinc-400"} strokeWidth={1.5} />
                </div>
                <div>
                  <p className="font-mono text-sm font-bold text-zinc-900">{s.shipment_number}</p>
                  {s.container_number && <p className="text-xs text-zinc-400 font-mono">CTN: {s.container_number}</p>}
                </div>
              </div>
              <div className="flex items-center gap-3" onClick={e => e.stopPropagation()}>
                <Select value={s.status} onValueChange={v => updateStatus(s.id, v)}>
                  <SelectTrigger className={`h-7 text-xs rounded-sm border-0 w-28 font-medium ${STATUS_COLORS[s.status] || ""}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map(st => <SelectItem key={st} value={st}>{st.replace("_"," ")}</SelectItem>)}</SelectContent>
                </Select>
                <button onClick={() => { setEditItem(s); setShowItemModal(true); }} className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1">
                  <Plus size={11} />Add Item
                </button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div><span className="text-zinc-400 block uppercase tracking-widest mb-0.5">Route</span><span className="text-zinc-700 font-medium">{s.origin_port || "—"} → {s.destination_port || "—"}</span></div>
              <div><span className="text-zinc-400 block uppercase tracking-widest mb-0.5">Carrier</span><span className="text-zinc-700">{s.carrier || "—"}</span></div>
              <div><span className="text-zinc-400 block uppercase tracking-widest mb-0.5">ETD</span><span className="font-mono text-zinc-700">{s.etd || "—"}</span></div>
              <div><span className="text-zinc-400 block uppercase tracking-widest mb-0.5">ETA</span><span className="font-mono text-zinc-700">{s.eta || "—"}</span></div>
            </div>
            {s.items?.length > 0 && (
              <div className="mt-3 pt-3 border-t border-zinc-100 flex gap-4">
                {s.items.map(item => (
                  <span key={item.id} className="text-xs text-zinc-500 flex items-center gap-1">
                    <Package size={10} className="text-zinc-300" />Style #{item.style_id}: {item.quantity.toLocaleString()} pcs
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Shipment Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg rounded-sm" data-testid="shipment-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? `Edit: ${editItem.shipment_number}` : "New Shipment"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Shipment # *</Label><Input value={form.shipment_number} onChange={set("shipment_number")} required placeholder="SH-2026-001" disabled={!!editItem} className="rounded-sm h-8 text-sm border-zinc-200 font-mono" data-testid="shipment-number-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Container #</Label><Input value={form.container_number} onChange={set("container_number")} className="rounded-sm h-8 text-sm border-zinc-200 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Bill of Lading</Label><Input value={form.bill_of_lading} onChange={set("bill_of_lading")} className="rounded-sm h-8 text-sm border-zinc-200 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Carrier</Label><Input value={form.carrier} onChange={set("carrier")} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Origin Port</Label><Input value={form.origin_port} onChange={set("origin_port")} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Destination Port</Label><Input value={form.destination_port} onChange={set("destination_port")} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">ETD</Label><Input value={form.etd} onChange={set("etd")} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">ETA</Label><Input value={form.eta} onChange={set("eta")} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={set("notes")} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-shipment-btn">{saving ? "Saving..." : editItem ? "Update" : "Create"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Item Modal */}
      <Dialog open={showItemModal} onOpenChange={setShowItemModal}>
        <DialogContent className="max-w-sm rounded-sm" data-testid="add-item-modal">
          <DialogHeader><DialogTitle className="font-heading">Add Shipment Item</DialogTitle></DialogHeader>
          <form onSubmit={handleAddItem} className="space-y-3 mt-2">
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Customer Order *</Label>
              <Select value={itemForm.customer_order_id} onValueChange={v => setItemForm(f => ({ ...f, customer_order_id: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue placeholder="Select order" /></SelectTrigger><SelectContent>{custOrders.map(o => <SelectItem key={o.id} value={String(o.id)}>{o.order_number} - {o.customer_name}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Style *</Label>
              <Select value={itemForm.style_id} onValueChange={v => setItemForm(f => ({ ...f, style_id: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue placeholder="Select style" /></SelectTrigger><SelectContent>{styles.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.style_number}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Quantity *</Label><Input value={itemForm.quantity} onChange={e => setItemForm(f => ({ ...f, quantity: e.target.value }))} required type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Cartons</Label><Input value={itemForm.cartons} onChange={e => setItemForm(f => ({ ...f, cartons: e.target.value }))} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-item-btn">{saving ? "..." : "Add Item"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowItemModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
