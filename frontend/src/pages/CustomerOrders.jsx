import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Search } from "lucide-react";

const STATUS_COLORS = { new: "bg-zinc-100 text-zinc-600", confirmed: "bg-blue-50 text-blue-700", in_production: "bg-amber-50 text-amber-700", ready: "bg-purple-50 text-purple-700", shipped: "bg-cyan-50 text-cyan-700", delivered: "bg-emerald-50 text-emerald-700", cancelled: "bg-red-50 text-red-600" };
const STATUSES = ["new", "confirmed", "in_production", "ready", "shipped", "delivered", "cancelled"];
const EMPTY = { order_number: "", customer_name: "", customer_contact: "", style_id: "", ordered_qty: "", unit_price: "", currency: "USD", etd: "", eta: "", notes: "" };

export default function CustomerOrders() {
  const [orders, setOrders] = useState([]);
  const [styles, setStyles] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const params = {};
    if (statusFilter !== "all") params.status = statusFilter;
    const res = await client.get("/customer-orders", { params });
    setOrders(res.data);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { client.get("/styles").then(r => setStyles(r.data)); }, []);

  const filtered = orders.filter(o =>
    o.order_number.toLowerCase().includes(search.toLowerCase()) ||
    o.customer_name.toLowerCase().includes(search.toLowerCase())
  );

  const open = (item) => {
    setEditItem(item || null);
    setForm(item ? { order_number: item.order_number, customer_name: item.customer_name, customer_contact: item.customer_contact || "", style_id: String(item.style_id), ordered_qty: item.ordered_qty, unit_price: item.unit_price || "", currency: item.currency, etd: item.etd || "", eta: item.eta || "", notes: item.notes || "" } : EMPTY);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, style_id: parseInt(form.style_id), ordered_qty: parseInt(form.ordered_qty), unit_price: parseFloat(form.unit_price) || null, etd: form.etd || null, eta: form.eta || null };
      if (editItem) { await client.put(`/customer-orders/${editItem.id}`, payload); }
      else { await client.post("/customer-orders", payload); }
      setShowModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const updateStatus = async (id, status) => {
    await client.put(`/customer-orders/${id}`, { status }); load();
  };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target?.value ?? e }));

  const totalOrdered = orders.reduce((s, o) => s + o.ordered_qty, 0);
  const totalShipped = orders.reduce((s, o) => s + o.shipped_qty, 0);

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="customer-orders-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Customer Orders</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{orders.length} orders · {totalShipped.toLocaleString()}/{totalOrdered.toLocaleString()} pcs shipped</p>
        </div>
        <Button onClick={() => open(null)} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="new-co-btn">
          <Plus size={14} strokeWidth={2} />New Order
        </Button>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {["all", ...STATUSES].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)} className={`px-3 py-1.5 text-xs font-medium rounded-sm capitalize transition-colors ${statusFilter === s ? "bg-zinc-950 text-white" : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`} data-testid={`co-filter-${s}`}>{s.replace("_"," ")}</button>
        ))}
        <div className="ml-auto relative">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search orders..." className="pl-7 h-8 text-xs rounded-sm border-zinc-200 w-48" data-testid="co-search" />
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm" data-testid="customer-orders-table">
          <thead><tr className="border-b border-zinc-200 bg-zinc-50">
            {["Order #", "Customer", "Style", "Ordered", "Shipped", "Remaining", "Unit Price", "ETD", "ETA", "Status", ""].map(h => (
              <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Ordered","Shipped","Remaining","Unit Price"].includes(h) ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {filtered.length === 0 ? <tr><td colSpan={11} className="text-center py-12 text-zinc-400 text-sm">No customer orders yet</td></tr>
            : filtered.map((o, i) => {
              const remaining = o.ordered_qty - o.shipped_qty;
              return (
                <tr key={o.id} className={`border-b border-zinc-100 hover:bg-zinc-50 cursor-pointer ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} onClick={() => open(o)} data-testid={`co-row-${o.id}`}>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-700 font-medium">{o.order_number}</td>
                  <td className="px-4 py-3 font-medium text-zinc-900">{o.customer_name}</td>
                  <td className="px-4 py-3 text-zinc-600 font-mono text-xs">{o.style?.style_number || `#${o.style_id}`}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-700">{o.ordered_qty.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-700">{o.shipped_qty.toLocaleString()}</td>
                  <td className={`px-4 py-3 text-right font-mono font-medium ${remaining > 0 ? "text-zinc-900" : "text-zinc-400"}`}>{remaining.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-600 text-xs">{o.unit_price ? `${o.currency} ${o.unit_price}` : "—"}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.etd || "—"}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.eta || "—"}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <Select value={o.status} onValueChange={v => updateStatus(o.id, v)}>
                      <SelectTrigger className={`h-6 text-xs rounded-sm border-0 w-32 ${STATUS_COLORS[o.status] || ""}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace("_"," ")}</SelectItem>)}</SelectContent>
                    </Select>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-400">
                    <div className="h-1.5 bg-zinc-100 rounded-sm w-16 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${Math.min((o.shipped_qty / o.ordered_qty) * 100, 100)}%` }} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-xl rounded-sm" data-testid="co-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? `Edit Order: ${editItem.order_number}` : "New Customer Order"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Order Number *</Label><Input value={form.order_number} onChange={set("order_number")} required placeholder="CO-2026-001" className="rounded-sm h-8 text-sm border-zinc-200 font-mono" disabled={!!editItem} data-testid="co-number-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Customer Name *</Label><Input value={form.customer_name} onChange={set("customer_name")} required className="rounded-sm h-8 text-sm border-zinc-200" data-testid="co-customer-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Contact</Label><Input value={form.customer_contact} onChange={set("customer_contact")} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Style *</Label>
                <Select value={form.style_id} onValueChange={set("style_id")}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200" data-testid="co-style-select"><SelectValue placeholder="Select style" /></SelectTrigger><SelectContent>{styles.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.style_number} — {s.name}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Ordered Qty *</Label><Input value={form.ordered_qty} onChange={set("ordered_qty")} required type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" data-testid="co-qty-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit Price</Label><Input value={form.unit_price} onChange={set("unit_price")} type="number" step="0.01" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">ETD</Label><Input value={form.etd} onChange={set("etd")} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">ETA</Label><Input value={form.eta} onChange={set("eta")} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={set("notes")} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-co-btn">{saving ? "Saving..." : editItem ? "Update" : "Create"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
