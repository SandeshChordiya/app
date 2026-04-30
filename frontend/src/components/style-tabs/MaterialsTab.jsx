/**
 * @deprecated This component is no longer used in v3.
 * StyleDetail.jsx (pages/StyleDetail.jsx) now contains all tab logic inline.
 * These files are kept for reference only and will be removed in a future cleanup.
 */
import { useState, useEffect } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Pencil } from "lucide-react";

const MATERIAL_TYPES = ["fabric", "trim", "label", "packaging", "other"];
const TYPE_COLORS = { fabric: "bg-blue-50 text-blue-700", trim: "bg-amber-50 text-amber-700", label: "bg-purple-50 text-purple-700", packaging: "bg-emerald-50 text-emerald-700", other: "bg-zinc-100 text-zinc-600" };

const EMPTY = { name: "", type: "fabric", supplier: "", composition: "", weight: "", unit: "m", quantity: "", color: "", notes: "" };

export default function MaterialsTab({ styleId, canEdit }) {
  const [materials, setMaterials] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client.get(`/styles/${styleId}/materials`).then(r => setMaterials(r.data)).catch(() => {});
  }, [styleId]);

  const openCreate = () => { setEditItem(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (m) => { setEditItem(m); setForm({ name: m.name, type: m.type, supplier: m.supplier || "", composition: m.composition || "", weight: m.weight || "", unit: m.unit || "", quantity: m.quantity || "", color: m.color || "", notes: m.notes || "" }); setShowModal(true); };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, quantity: parseFloat(form.quantity) || null };
      if (editItem) {
        const res = await client.put(`/styles/${styleId}/materials/${editItem.id}`, payload);
        setMaterials(m => m.map(x => x.id === editItem.id ? res.data : x));
      } else {
        const res = await client.post(`/styles/${styleId}/materials`, payload);
        setMaterials(m => [...m, res.data]);
      }
      setShowModal(false);
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this material?")) return;
    await client.delete(`/styles/${styleId}/materials/${id}`);
    setMaterials(m => m.filter(x => x.id !== id));
  };

  return (
    <div className="p-6" data-testid="materials-tab">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-zinc-900 font-heading">Materials & Trims</h3>
        {canEdit && (
          <Button onClick={openCreate} size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs gap-1.5" data-testid="add-material-btn">
            <Plus size={12} strokeWidth={2} />Add Material
          </Button>
        )}
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm" data-testid="materials-table">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50">
              {["Name", "Type", "Supplier", "Composition", "Color", "Qty", ""].map(h => (
                <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${h === "Qty" ? "text-right" : "text-left"}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {materials.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-10 text-zinc-400 text-sm">No materials added yet</td></tr>
            ) : materials.map((m, idx) => (
              <tr key={m.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${idx % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`material-row-${m.id}`}>
                <td className="px-4 py-3 font-medium text-zinc-900">{m.name}</td>
                <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${TYPE_COLORS[m.type] || "bg-zinc-100 text-zinc-600"}`}>{m.type}</span></td>
                <td className="px-4 py-3 text-zinc-600">{m.supplier || "—"}</td>
                <td className="px-4 py-3 text-zinc-600 text-xs">{m.composition || "—"}</td>
                <td className="px-4 py-3 text-zinc-600">{m.color || "—"}</td>
                <td className="px-4 py-3 text-right font-mono text-zinc-700">{m.quantity ? `${m.quantity} ${m.unit || ""}` : "—"}</td>
                <td className="px-4 py-3">
                  {canEdit && (
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => openEdit(m)} className="text-zinc-400 hover:text-zinc-900"><Pencil size={12} strokeWidth={1.5} /></button>
                      <button onClick={() => handleDelete(m.id)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} strokeWidth={1.5} /></button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg rounded-sm" data-testid="material-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? "Edit Material" : "Add Material"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Type</Label>
                <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
                  <SelectContent>{MATERIAL_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Supplier</Label><Input value={form.supplier} onChange={e => setForm(f => ({ ...f, supplier: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Composition</Label><Input value={form.composition} onChange={e => setForm(f => ({ ...f, composition: e.target.value }))} placeholder="e.g. 100% Cotton" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Color</Label><Input value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Qty</Label><Input value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right" /></div>
                <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit</Label><Input value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} placeholder="m, pcs" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              </div>
            </div>
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-material-btn">{saving ? "Saving..." : editItem ? "Save" : "Add"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
