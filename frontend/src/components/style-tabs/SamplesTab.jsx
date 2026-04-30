/**
 * @deprecated This component is no longer used in v3.
 * StyleDetail.jsx (pages/StyleDetail.jsx) now contains all tab logic inline.
 * These files are kept for reference only and will be removed in a future cleanup.
 */
import { useState, useEffect } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, CheckCircle, Clock, XCircle, Package } from "lucide-react";

const STAGES = ["proto", "fit", "pp", "final"];
const STAGE_LABELS = { proto: "Proto Sample", fit: "Fit Sample", pp: "Pre-Production", final: "Final Sample" };
const STATUS_CONFIG = {
  pending: { color: "text-zinc-500", bg: "bg-zinc-100", icon: Clock },
  sent: { color: "text-blue-600", bg: "bg-blue-50", icon: Package },
  received: { color: "text-amber-600", bg: "bg-amber-50", icon: Package },
  approved: { color: "text-emerald-600", bg: "bg-emerald-50", icon: CheckCircle },
  rejected: { color: "text-red-600", bg: "bg-red-50", icon: XCircle },
};

const EMPTY = { stage: "proto", status: "pending", sent_date: "", received_date: "", notes: "" };

export default function SamplesTab({ styleId, canEdit }) {
  const [samples, setSamples] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    client.get(`/styles/${styleId}/samples`).then(r => setSamples(r.data)).catch(() => {});
  }, [styleId]);

  const stageMap = Object.fromEntries(STAGES.map(s => [s, samples.find(x => x.stage === s)]));

  const openCreate = (stage) => { setEditItem(null); setForm({ ...EMPTY, stage }); setShowModal(true); };
  const openEdit = (s) => { setEditItem(s); setForm({ stage: s.stage, status: s.status, sent_date: s.sent_date || "", received_date: s.received_date || "", notes: s.notes || "" }); setShowModal(true); };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, sent_date: form.sent_date || null, received_date: form.received_date || null };
      if (editItem) {
        const res = await client.put(`/styles/${styleId}/samples/${editItem.id}`, payload);
        setSamples(s => s.map(x => x.id === editItem.id ? res.data : x));
      } else {
        const res = await client.post(`/styles/${styleId}/samples`, payload);
        setSamples(s => [...s, res.data]);
      }
      setShowModal(false);
    } catch (e) { console.error(e); }
  };

  const handleDelete = async (id) => {
    await client.delete(`/styles/${styleId}/samples/${id}`);
    setSamples(s => s.filter(x => x.id !== id));
  };

  return (
    <div className="p-6" data-testid="samples-tab">
      <h3 className="font-semibold text-zinc-900 font-heading mb-4">Sample Tracking</h3>

      {/* Stage Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {STAGES.map(stage => {
          const sample = stageMap[stage];
          const cfg = sample ? STATUS_CONFIG[sample.status] : STATUS_CONFIG.pending;
          const Icon = cfg.icon;
          return (
            <div key={stage} className={`bg-white border border-zinc-200 rounded-sm p-4 ${sample ? "hover:border-zinc-400 cursor-pointer" : ""} transition-colors`} data-testid={`stage-card-${stage}`}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">{STAGE_LABELS[stage]}</p>
                {sample && canEdit && (
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(sample)} className="text-zinc-300 hover:text-zinc-700"><Pencil size={11} /></button>
                    <button onClick={() => handleDelete(sample.id)} className="text-zinc-300 hover:text-red-500"><Trash2 size={11} /></button>
                  </div>
                )}
              </div>
              {sample ? (
                <>
                  <div className={`flex items-center gap-1.5 mb-3 ${cfg.color}`}>
                    <Icon size={14} strokeWidth={1.5} />
                    <span className="text-sm font-medium capitalize">{sample.status}</span>
                  </div>
                  {sample.sent_date && <p className="text-xs text-zinc-400">Sent: {sample.sent_date}</p>}
                  {sample.received_date && <p className="text-xs text-zinc-400">Rcvd: {sample.received_date}</p>}
                  {sample.notes && <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{sample.notes}</p>}
                </>
              ) : (
                <div className="text-center py-2">
                  <p className="text-xs text-zinc-400 mb-2">Not started</p>
                  {canEdit && (
                    <button onClick={() => openCreate(stage)} className="text-xs text-zinc-500 hover:text-zinc-900 flex items-center gap-1 mx-auto" data-testid={`add-sample-${stage}`}>
                      <Plus size={11} strokeWidth={2} />Add
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Sample History Table */}
      {samples.length > 0 && (
        <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100">
            <h4 className="text-sm font-semibold text-zinc-900 font-heading">All Samples</h4>
          </div>
          <table className="w-full text-sm" data-testid="samples-table">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50/50">
                {["Stage", "Status", "Sent Date", "Received", "Notes"].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {samples.map(s => (
                <tr key={s.id} className="border-b border-zinc-50" data-testid={`sample-row-${s.id}`}>
                  <td className="px-4 py-2.5 font-medium text-zinc-900">{STAGE_LABELS[s.stage] || s.stage}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${STATUS_CONFIG[s.status]?.bg} ${STATUS_CONFIG[s.status]?.color}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600">{s.sent_date || "—"}</td>
                  <td className="px-4 py-2.5 text-zinc-600">{s.received_date || "—"}</td>
                  <td className="px-4 py-2.5 text-zinc-500 text-xs max-w-xs truncate">{s.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-md rounded-sm" data-testid="sample-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? "Update Sample" : "Add Sample"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Stage</Label>
                <Select value={form.stage} onValueChange={v => setForm(f => ({ ...f, stage: v }))}>
                  <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
                  <SelectContent>{STAGES.map(s => <SelectItem key={s} value={s}>{STAGE_LABELS[s]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
                  <SelectContent>{["pending", "sent", "received", "approved", "rejected"].map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Sent Date</Label><Input value={form.sent_date} onChange={e => setForm(f => ({ ...f, sent_date: e.target.value }))} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Received Date</Label><Input value={form.received_date} onChange={e => setForm(f => ({ ...f, received_date: e.target.value }))} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
            </div>
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-sample-btn">{editItem ? "Update" : "Add Sample"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
