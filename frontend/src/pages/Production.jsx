import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

const STATUS_STAGES = ["planned", "cutting", "sewing", "finishing", "qc", "completed", "cancelled"];
const STATUS_COLORS = { planned: "bg-zinc-100 text-zinc-600", cutting: "bg-blue-50 text-blue-700", sewing: "bg-amber-50 text-amber-700", finishing: "bg-purple-50 text-purple-700", qc: "bg-cyan-50 text-cyan-700", completed: "bg-emerald-50 text-emerald-700", cancelled: "bg-red-50 text-red-600" };
const EMPTY = { style_id: "", order_number: "", planned_qty: "", yield_ratio: "", fabric_required: "", start_date: "", end_date: "", notes: "" };

export default function Production() {
  const [orders, setOrders] = useState([]);
  const [styles, setStyles] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [statusFilter, setStatusFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    const params = statusFilter !== "all" ? { status: statusFilter } : {};
    const res = await client.get("/production", { params });
    setOrders(res.data);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { client.get("/styles").then(r => setStyles(r.data)); }, []);

  const open = (item) => {
    setEditItem(item || null);
    setForm(item ? { style_id: String(item.style_id), order_number: item.order_number, planned_qty: item.planned_qty, yield_ratio: item.yield_ratio || "", fabric_required: item.fabric_required || "", start_date: item.start_date || "", end_date: item.end_date || "", notes: item.notes || "" } : EMPTY);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { ...form, style_id: parseInt(form.style_id), planned_qty: parseInt(form.planned_qty), yield_ratio: parseFloat(form.yield_ratio) || null, fabric_required: parseFloat(form.fabric_required) || null, start_date: form.start_date || null, end_date: form.end_date || null };
      if (editItem) { await client.put(`/production/${editItem.id}`, payload); }
      else { await client.post("/production", payload); }
      setShowModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const updateStatus = async (id, status) => {
    try { await client.put(`/production/${id}`, { status }); load(); }
    catch (e) { alert(e.userMessage || "Invalid status transition"); }
  };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target?.value ?? e }));

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="production-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Production Orders</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{orders.length} orders · {orders.filter(o => ["cutting","sewing","finishing","qc"].includes(o.status)).length} active</p>
        </div>
        <Button onClick={() => open(null)} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="new-prod-btn">
          <Plus size={14} strokeWidth={2} />New Order
        </Button>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {["all", ...STATUS_STAGES].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)} className={`px-3 py-1.5 text-xs font-medium rounded-sm capitalize transition-colors ${statusFilter === s ? "bg-zinc-950 text-white" : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`} data-testid={`prod-filter-${s}`}>{s}</button>
        ))}
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm" data-testid="production-table">
          <thead><tr className="border-b border-zinc-200 bg-zinc-50">
            {["Order #", "Style", "Planned", "Cut", "Sewing", "Finished", "Rejected", "Cut Loss %", "Start", "End", "Status", ""].map(h => (
              <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Planned","Cut","Sewing","Finished","Rejected","Cut Loss %"].includes(h) ? "text-right" : "text-left"} whitespace-nowrap`}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {orders.length === 0 ? <tr><td colSpan={12} className="text-center py-12 text-zinc-400 text-sm">No production orders yet</td></tr>
            : orders.map((o, i) => {
              const cutLoss = o.cut_qty > 0 ? (((o.cut_qty - o.finished_qty) / o.cut_qty) * 100).toFixed(1) : "—";
              return (
                <tr key={o.id} className={`border-b border-zinc-100 hover:bg-zinc-50 cursor-pointer ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} onClick={() => open(o)} data-testid={`prod-row-${o.id}`}>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-700 font-medium">{o.order_number}</td>
                  <td className="px-4 py-3 text-zinc-600">{o.style?.style_number || `#${o.style_id}`}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-700">{o.planned_qty}</td>
                  <td className="px-4 py-3 text-right font-mono text-blue-700">{o.cut_qty}</td>
                  <td className="px-4 py-3 text-right font-mono text-amber-700">{o.sewing_qty}</td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-700 font-semibold">{o.finished_qty}</td>
                  <td className="px-4 py-3 text-right font-mono text-red-600">{o.rejected_qty}</td>
                  <td className={`px-4 py-3 text-right font-mono font-medium ${parseFloat(cutLoss) > 5 ? "text-red-600" : "text-zinc-500"}`}>{cutLoss}{cutLoss !== "—" ? "%" : ""}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.start_date || "—"}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">{o.end_date || "—"}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <Select value={o.status} onValueChange={v => updateStatus(o.id, v)}>
                      <SelectTrigger className={`h-6 text-xs rounded-sm border-0 w-28 ${STATUS_COLORS[o.status] || ""}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{STATUS_STAGES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                  </td>
                  <td className="px-4 py-3"><ChevronRight size={13} className="text-zinc-300" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg rounded-sm" data-testid="prod-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? `Edit: ${editItem.order_number}` : "New Production Order"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Style *</Label>
                <Select value={form.style_id} onValueChange={set("style_id")}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200" data-testid="prod-style-select"><SelectValue placeholder="Select style" /></SelectTrigger><SelectContent>{styles.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.style_number} — {s.name}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Order Number *</Label><Input value={form.order_number} onChange={set("order_number")} required placeholder="PO-2026-001" className="rounded-sm h-8 text-sm border-zinc-200 font-mono" data-testid="prod-order-number" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Planned Qty *</Label><Input value={form.planned_qty} onChange={set("planned_qty")} required type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" data-testid="prod-planned-qty" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Yield (m/pc)</Label><Input value={form.yield_ratio} onChange={set("yield_ratio")} type="number" step="0.0001" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Fabric Required (m)</Label><Input value={form.fabric_required} onChange={set("fabric_required")} type="number" step="0.001" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              {editItem && <>
                <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Cut Qty</Label><Input value={editItem.cut_qty} onChange={e => client.put(`/production/${editItem.id}`, { cut_qty: parseInt(e.target.value) })} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              </>}
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Start Date</Label><Input value={form.start_date} onChange={set("start_date")} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">End Date</Label><Input value={form.end_date} onChange={set("end_date")} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={set("notes")} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-prod-btn">{saving ? "Saving..." : editItem ? "Update" : "Create"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
