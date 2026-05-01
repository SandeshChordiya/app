import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import client from "@/api/client";
import { Plus, ExternalLink, FileText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const STATUS_FLOW = ["draft", "confirmed", "in_production", "completed", "shipped", "invoiced"];
const STATUS_COLORS = { draft: "bg-zinc-100 text-zinc-600", confirmed: "bg-blue-50 text-blue-700", in_production: "bg-amber-50 text-amber-700", completed: "bg-purple-50 text-purple-700", shipped: "bg-cyan-50 text-cyan-700", invoiced: "bg-emerald-50 text-emerald-700" };

/** Returns color class for days-until-delivery. */
function deliveryDaysClass(deliveryDate) {
  if (!deliveryDate) return "text-zinc-400";
  const days = Math.floor((new Date(deliveryDate) - new Date()) / 86400000);
  if (days < 0) return "text-red-700 font-bold";
  if (days < 14) return "text-amber-600 font-bold";
  return "text-zinc-600";
}

export default function SalesOrders() {
  const [orders, setOrders] = useState([]);
  const [styles, setStyles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ style_no: "", customer: "", customer_contact: "", quantity: "", unit_price: "", currency: "USD", order_date: "", delivery_date: "", destination: "", notes: "" });
  const [showInvoice, setShowInvoice] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== "all") params.status = statusFilter;
      if (q) params.q = q;
      const r = await client.get("/sales-orders", { params });
      setOrders(r.data);
    } catch { /* error state */ }
    setLoading(false);
  }, [statusFilter, q]);

  useEffect(() => { load(); client.get("/styles").then(r => setStyles(r.data)); }, [load]);

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, quantity: parseInt(form.quantity), unit_price: parseFloat(form.unit_price) || null, order_date: form.order_date || null, delivery_date: form.delivery_date || null };
      if (editItem) { await client.put(`/sales-orders/${editItem.id}`, payload); }
      else { await client.post("/sales-orders", payload); }
      setShowModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const updateStatus = async (id, status) => {
    await client.put(`/sales-orders/${id}`, { status }); load();
  };

  const openInvoice = async (id) => {
    try {
      const r = await client.get(`/sales-orders/${id}/invoice-preview`);
      setInvoiceData(r.data); setShowInvoice(id);
    } catch (e) { alert("Could not load invoice"); }
  };

  const set = k => e => setForm(f => ({ ...f, [k]: e.target?.value ?? e }));

  const totalValue = orders.reduce((sum, o) => sum + (o.invoice_ready?.total_value || 0), 0);

  return (
    <div className="p-6 max-w-7xl mx-auto" data-testid="sales-orders-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 font-heading">Sales Orders</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{orders.length} orders · Total value: ${totalValue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
        </div>
        <button onClick={() => { setEditItem(null); setForm({ style_no: "", customer: "", customer_contact: "", quantity: "", unit_price: "", currency: "USD", order_date: "", delivery_date: "", destination: "", notes: "" }); setShowModal(true); }}
          className="flex items-center gap-1.5 h-9 px-4 bg-zinc-900 text-white rounded-md text-sm font-medium" data-testid="new-so-btn">
          <Plus size={14} />New Sales Order
        </button>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {["all", ...STATUS_FLOW].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${statusFilter === s ? "bg-zinc-900 text-white" : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`}
            data-testid={`so-filter-${s}`}>{s.replace("_", " ")}</button>
        ))}
        <div className="ml-auto relative">
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search order no, customer…" className="w-52 h-8 text-xs rounded-md border-zinc-200" data-testid="so-search" />
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm" data-testid="sales-orders-table">
          <thead><tr className="border-b border-zinc-200 bg-zinc-50">
            {["SO Number", "Style", "Customer", "Qty", "Total Value", "Order Date", "Delivery", "Days Left", "Status", ""].map(h => (
              <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Qty","Total Value"].includes(h) ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={10} className="text-center py-10 text-zinc-400 text-sm">Loading…</td></tr>
            : orders.length === 0 ? <tr><td colSpan={10} className="text-center py-12 text-zinc-400 text-sm">No sales orders yet. Create your first B2B order.</td></tr>
            : orders.map((o, i) => {
              const daysLeft = o.delivery_date ? Math.floor((new Date(o.delivery_date) - new Date()) / 86400000) : null;
              return (
                <tr key={o.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`so-row-${o.id}`}>
                  <td className="px-4 py-3 font-mono text-sm font-bold text-zinc-900">{o.so_number}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-600">{o.style_no}</td>
                  <td className="px-4 py-3 font-medium text-zinc-900">{o.customer}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-700">{o.quantity?.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-700 font-semibold">{o.currency} {(o.invoice_ready?.total_value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.order_date || "—"}</td>
                  <td className="px-4 py-3 text-zinc-600 text-xs font-mono">{o.delivery_date || "—"}</td>
                  <td className={`px-4 py-3 text-xs font-mono ${deliveryDaysClass(o.delivery_date)}`}>{daysLeft != null ? `${daysLeft}d` : "—"}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <Select value={o.status} onValueChange={v => updateStatus(o.id, v)}>
                      <SelectTrigger className={`h-6 text-xs rounded-md border-0 w-32 font-medium ${STATUS_COLORS[o.status] || ""}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{STATUS_FLOW.map(s => <SelectItem key={s} value={s}>{s.replace("_"," ")}</SelectItem>)}</SelectContent>
                    </Select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2 items-center">
                      <button onClick={() => openInvoice(o.id)} className="text-zinc-400 hover:text-blue-600" title="Invoice Preview" data-testid={`invoice-btn-${o.id}`}><FileText size={13} strokeWidth={1.5} /></button>
                      <button onClick={() => { setEditItem(o); setForm({ style_no: o.style_no, customer: o.customer, customer_contact: o.customer_contact||"", quantity: o.quantity, unit_price: o.unit_price||"", currency: o.currency, order_date: o.order_date||"", delivery_date: o.delivery_date||"", destination: o.destination||"", notes: o.notes||"" }); setShowModal(true); }} className="text-zinc-400 hover:text-zinc-900" data-testid={`edit-so-${o.id}`}><ExternalLink size={12} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-xl rounded-lg" data-testid="so-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? `Edit SO: ${editItem.so_number}` : "New Sales Order"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Style *</Label>
                <Select value={form.style_no} onValueChange={set("style_no")}><SelectTrigger className="rounded-md h-9 text-sm border-zinc-200" data-testid="so-style-select"><SelectValue placeholder="Select style" /></SelectTrigger><SelectContent>{styles.map(s => <SelectItem key={s.style_no} value={s.style_no}>{s.style_no} — {s.style_name}</SelectItem>)}</SelectContent></Select>
              </div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Customer *</Label><Input value={form.customer} onChange={set("customer")} required className="rounded-md h-9 border-zinc-200 mt-1 text-sm" data-testid="so-customer-input" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Contact</Label><Input value={form.customer_contact} onChange={set("customer_contact")} className="rounded-md h-9 border-zinc-200 mt-1 text-sm" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Quantity *</Label><Input value={form.quantity} onChange={set("quantity")} required type="number" className="rounded-md h-9 border-zinc-200 mt-1 text-sm text-right font-mono" data-testid="so-qty-input" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit Price</Label><Input value={form.unit_price} onChange={set("unit_price")} type="number" step="0.01" className="rounded-md h-9 border-zinc-200 mt-1 text-sm text-right font-mono" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Order Date</Label><Input value={form.order_date} onChange={set("order_date")} type="date" className="rounded-md h-9 border-zinc-200 mt-1 text-sm" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Delivery Date</Label><Input value={form.delivery_date} onChange={set("delivery_date")} type="date" className="rounded-md h-9 border-zinc-200 mt-1 text-sm" data-testid="so-delivery-input" /></div>
              <div className="col-span-2"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Destination</Label><Input value={form.destination} onChange={set("destination")} placeholder="e.g. USA, UK, EU" className="rounded-md h-9 border-zinc-200 mt-1 text-sm" /></div>
              <div className="col-span-2"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={set("notes")} rows={2} className="rounded-md border-zinc-200 resize-none mt-1 text-sm" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="h-9 px-5 bg-zinc-900 text-white rounded-md text-sm font-medium" data-testid="save-so-btn">{saving ? "Saving…" : editItem ? "Update" : "Create SO"}</button>
              <button type="button" onClick={() => setShowModal(false)} className="h-9 px-4 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Preview Modal */}
      <Dialog open={!!showInvoice} onOpenChange={() => setShowInvoice(null)}>
        <DialogContent className="max-w-md rounded-lg" data-testid="invoice-modal">
          <DialogHeader><DialogTitle className="font-heading">Invoice Preview · EDI-Ready</DialogTitle></DialogHeader>
          {invoiceData && (
            <div className="space-y-3 mt-2">
              <div className="bg-zinc-50 rounded-md p-3 text-xs font-mono space-y-1">
                <p><span className="text-zinc-400">Document Type:</span> <span className="font-bold">{invoiceData.document_type}</span></p>
                <p><span className="text-zinc-400">EDI Version:</span> {invoiceData.edi_version}</p>
                <p><span className="text-zinc-400">SO Number:</span> {invoiceData.so_number}</p>
                <p><span className="text-zinc-400">Customer:</span> {invoiceData.customer}</p>
                <p><span className="text-zinc-400">Style:</span> {invoiceData.style_no}</p>
                <p><span className="text-zinc-400">Qty:</span> {invoiceData.line_items?.[0]?.quantity}</p>
                <p><span className="text-zinc-400">Unit Price:</span> {invoiceData.currency} {invoiceData.line_items?.[0]?.unit_price}</p>
                <p><span className="text-zinc-400 font-bold">Total:</span> <span className="text-zinc-900 font-bold text-sm">{invoiceData.currency} {invoiceData.total_amount?.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></p>
                <p><span className="text-zinc-400">Delivery:</span> {invoiceData.delivery_date || "TBD"}</p>
              </div>
              <p className="text-xs text-zinc-400 italic">{invoiceData.notes}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
