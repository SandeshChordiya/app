/**
 * @deprecated This component is no longer used in v3.
 * StyleDetail.jsx (pages/StyleDetail.jsx) now contains all tab logic inline.
 * These files are kept for reference only and will be removed in a future cleanup.
 */
import { useState, useEffect } from "react";
import client from "@/api/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Trash2, Save } from "lucide-react";

const STATUS_COLORS = { pending: "bg-zinc-100 text-zinc-600", accepted: "bg-emerald-50 text-emerald-700", rejected: "bg-red-50 text-red-600" };

export default function CostingTab({ styleId, canEdit }) {
  const [costing, setCosting] = useState(null);
  const [quotes, setQuotes] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [form, setForm] = useState({ target_price: "", final_cost: "", currency: "USD", notes: "" });
  const [quoteForm, setQuoteForm] = useState({ vendor_id: "", quote_price: "", currency: "USD", lead_time_days: "", moq: "", notes: "", status: "pending" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client.get(`/styles/${styleId}/costing`).then(r => { setCosting(r.data); setForm({ target_price: r.data.target_price || "", final_cost: r.data.final_cost || "", currency: r.data.currency || "USD", notes: r.data.notes || "" }); }).catch(() => {});
    client.get(`/styles/${styleId}/quotes`).then(r => setQuotes(r.data)).catch(() => {});
    client.get("/vendors").then(r => setVendors(r.data)).catch(() => {});
  }, [styleId]);

  const saveCosting = async () => {
    setSaving(true);
    try {
      const payload = { ...form, target_price: parseFloat(form.target_price) || null, final_cost: parseFloat(form.final_cost) || null };
      const res = await client.put(`/styles/${styleId}/costing`, payload);
      setCosting(res.data);
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const addQuote = async (e) => {
    e.preventDefault();
    const payload = { ...quoteForm, vendor_id: parseInt(quoteForm.vendor_id), quote_price: parseFloat(quoteForm.quote_price) || null, lead_time_days: parseInt(quoteForm.lead_time_days) || null, moq: parseInt(quoteForm.moq) || null };
    const res = await client.post(`/styles/${styleId}/quotes`, payload);
    setQuotes(q => [...q, res.data]);
    setShowQuoteModal(false);
    setQuoteForm({ vendor_id: "", quote_price: "", currency: "USD", lead_time_days: "", moq: "", notes: "", status: "pending" });
  };

  const updateQuoteStatus = async (id, status) => {
    const res = await client.put(`/styles/${styleId}/quotes/${id}`, { status });
    setQuotes(q => q.map(x => x.id === id ? res.data : x));
  };

  const deleteQuote = async (id) => {
    await client.delete(`/styles/${styleId}/quotes/${id}`);
    setQuotes(q => q.filter(x => x.id !== id));
  };

  const margin = costing?.target_price && costing?.final_cost
    ? (((costing.target_price - costing.final_cost) / costing.target_price) * 100).toFixed(1)
    : null;

  return (
    <div className="p-6 space-y-5" data-testid="costing-tab">
      {/* Costing Summary */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Cost Summary</h3>
          {canEdit && (
            <button onClick={saveCosting} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900" disabled={saving} data-testid="save-costing-btn">
              <Save size={12} strokeWidth={1.5} />{saving ? "Saving..." : "Save"}
            </button>
          )}
        </div>
        <div className="p-4 grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Target Price ({form.currency})</Label>
            <Input value={form.target_price} onChange={e => setForm(f => ({ ...f, target_price: e.target.value }))} type="number" step="0.01" disabled={!canEdit} className="rounded-sm h-9 text-sm border-zinc-200 text-right font-mono" data-testid="target-price-input" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Final Cost ({form.currency})</Label>
            <Input value={form.final_cost} onChange={e => setForm(f => ({ ...f, final_cost: e.target.value }))} type="number" step="0.01" disabled={!canEdit} className="rounded-sm h-9 text-sm border-zinc-200 text-right font-mono" data-testid="final-cost-input" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Currency</Label>
            <Select value={form.currency} onValueChange={v => setForm(f => ({ ...f, currency: v }))} disabled={!canEdit}>
              <SelectTrigger className="rounded-sm h-9 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["USD", "EUR", "GBP", "INR", "CNY"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {margin && (
            <div className="flex items-end pb-1">
              <div>
                <p className="text-xs text-zinc-400 uppercase tracking-widest mb-1">Gross Margin</p>
                <p className={`text-xl font-bold font-mono ${parseFloat(margin) >= 0 ? "text-emerald-600" : "text-red-600"}`} data-testid="margin-display">
                  {margin}%
                </p>
              </div>
            </div>
          )}
          <div className="col-span-2 space-y-1.5">
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} disabled={!canEdit} className="rounded-sm text-sm border-zinc-200 resize-none" />
          </div>
        </div>
      </div>

      {/* Vendor Quotes */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Vendor Quotes (RFQ)</h3>
          {canEdit && (
            <Button onClick={() => setShowQuoteModal(true)} size="sm" className="h-7 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs gap-1" data-testid="add-quote-btn">
              <Plus size={11} strokeWidth={2} />Add Quote
            </Button>
          )}
        </div>
        <table className="w-full text-sm" data-testid="quotes-table">
          <thead>
            <tr className="border-b border-zinc-100 bg-zinc-50/50">
              <th className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Vendor</th>
              <th className="text-right px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Price</th>
              <th className="text-right px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Lead Time</th>
              <th className="text-right px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">MOQ</th>
              <th className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Status</th>
              {canEdit && <th className="px-4 py-2"></th>}
            </tr>
          </thead>
          <tbody>
            {quotes.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-8 text-zinc-400 text-sm">No quotes yet</td></tr>
            ) : quotes.map(q => {
              const vendor = vendors.find(v => v.id === q.vendor_id);
              return (
                <tr key={q.id} className="border-b border-zinc-50" data-testid={`quote-row-${q.id}`}>
                  <td className="px-4 py-2.5 font-medium text-zinc-900">{vendor?.name || `Vendor ${q.vendor_id}`}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-700">{q.quote_price ? `${q.currency} ${q.quote_price}` : "—"}</td>
                  <td className="px-4 py-2.5 text-right text-zinc-600">{q.lead_time_days ? `${q.lead_time_days}d` : "—"}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-600">{q.moq || "—"}</td>
                  <td className="px-4 py-2.5">
                    {canEdit ? (
                      <Select value={q.status} onValueChange={v => updateQuoteStatus(q.id, v)}>
                        <SelectTrigger className={`h-6 text-xs rounded-sm border-0 w-28 ${STATUS_COLORS[q.status]}`}><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="pending">Pending</SelectItem><SelectItem value="accepted">Accepted</SelectItem><SelectItem value="rejected">Rejected</SelectItem></SelectContent>
                      </Select>
                    ) : (
                      <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${STATUS_COLORS[q.status]}`}>{q.status}</span>
                    )}
                  </td>
                  {canEdit && <td className="px-4 py-2.5 text-right"><button onClick={() => deleteQuote(q.id)} className="text-zinc-300 hover:text-red-500"><Trash2 size={12} /></button></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={showQuoteModal} onOpenChange={setShowQuoteModal}>
        <DialogContent className="max-w-md rounded-sm" data-testid="quote-modal">
          <DialogHeader><DialogTitle className="font-heading">Add Vendor Quote</DialogTitle></DialogHeader>
          <form onSubmit={addQuote} className="space-y-3 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-zinc-400 uppercase tracking-widest">Vendor *</Label>
              <Select value={quoteForm.vendor_id} onValueChange={v => setQuoteForm(f => ({ ...f, vendor_id: v }))}>
                <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue placeholder="Select vendor" /></SelectTrigger>
                <SelectContent>{vendors.map(v => <SelectItem key={v.id} value={String(v.id)}>{v.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Price</Label><Input value={quoteForm.quote_price} onChange={e => setQuoteForm(f => ({ ...f, quote_price: e.target.value }))} type="number" step="0.01" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Currency</Label>
                <Select value={quoteForm.currency} onValueChange={v => setQuoteForm(f => ({ ...f, currency: v }))}>
                  <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
                  <SelectContent>{["USD", "EUR", "GBP", "INR"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Lead Time (days)</Label><Input value={quoteForm.lead_time_days} onChange={e => setQuoteForm(f => ({ ...f, lead_time_days: e.target.value }))} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">MOQ</Label><Input value={quoteForm.moq} onChange={e => setQuoteForm(f => ({ ...f, moq: e.target.value }))} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-quote-btn">Add Quote</Button>
              <Button type="button" variant="outline" onClick={() => setShowQuoteModal(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
