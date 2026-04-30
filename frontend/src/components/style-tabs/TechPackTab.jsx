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
import { Plus, Trash2, Save } from "lucide-react";

export default function TechPackTab({ styleId, canEdit }) {
  const [techpack, setTechpack] = useState(null);
  const [bom, setBom] = useState([]);
  const [form, setForm] = useState({ construction_notes: "", packaging_notes: "", wash_care: "" });
  const [measurements, setMeasurements] = useState([]);
  const [newMeasure, setNewMeasure] = useState({ position: "", value: "", tolerance: "" });
  const [newBom, setNewBom] = useState({ description: "", quantity: "", unit: "", supplier: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client.get(`/styles/${styleId}/techpack`).then(r => {
      setTechpack(r.data);
      setForm({ construction_notes: r.data.construction_notes || "", packaging_notes: r.data.packaging_notes || "", wash_care: r.data.wash_care || "" });
      setMeasurements(r.data.measurements || []);
    }).catch(() => {});
    client.get(`/styles/${styleId}/bom`).then(r => setBom(r.data)).catch(() => {});
  }, [styleId]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await client.put(`/styles/${styleId}/techpack`, { ...form, measurements });
      setTechpack(res.data);
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const addMeasurement = () => {
    if (!newMeasure.position.trim()) return;
    setMeasurements(m => [...m, { ...newMeasure, value: parseFloat(newMeasure.value) || 0, tolerance: parseFloat(newMeasure.tolerance) || 0 }]);
    setNewMeasure({ position: "", value: "", tolerance: "" });
  };

  const removeMeasure = (i) => setMeasurements(m => m.filter((_, idx) => idx !== i));

  const addBom = async () => {
    if (!newBom.description.trim()) return;
    const payload = { ...newBom, quantity: parseFloat(newBom.quantity) || null };
    const res = await client.post(`/styles/${styleId}/bom`, payload);
    setBom(b => [...b, res.data]);
    setNewBom({ description: "", quantity: "", unit: "", supplier: "" });
  };

  const deleteBom = async (id) => {
    await client.delete(`/styles/${styleId}/bom/${id}`);
    setBom(b => b.filter(x => x.id !== id));
  };

  return (
    <div className="p-6 space-y-5" data-testid="techpack-tab">
      {/* Notes */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Construction & Packaging</h3>
          {canEdit && (
            <button onClick={save} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 transition-colors" data-testid="save-techpack-btn" disabled={saving}>
              <Save size={12} strokeWidth={1.5} />
              {saving ? "Saving..." : "Save"}
            </button>
          )}
        </div>
        <div className="p-4 grid grid-cols-1 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Construction Notes</Label>
            <Textarea value={form.construction_notes} onChange={e => setForm(f => ({ ...f, construction_notes: e.target.value }))} rows={3} disabled={!canEdit} className="rounded-sm text-sm border-zinc-200 resize-none" data-testid="construction-notes" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-zinc-400 uppercase tracking-widest">Packaging Notes</Label>
              <Textarea value={form.packaging_notes} onChange={e => setForm(f => ({ ...f, packaging_notes: e.target.value }))} rows={2} disabled={!canEdit} className="rounded-sm text-sm border-zinc-200 resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-zinc-400 uppercase tracking-widest">Wash Care</Label>
              <Input value={form.wash_care} onChange={e => setForm(f => ({ ...f, wash_care: e.target.value }))} disabled={!canEdit} placeholder="e.g. Machine wash 30°C" className="rounded-sm h-9 text-sm border-zinc-200" />
            </div>
          </div>
        </div>
      </div>

      {/* Measurements */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Measurements</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="measurements-table">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50/50">
                <th className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Position</th>
                <th className="text-right px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Value (cm)</th>
                <th className="text-right px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Tolerance</th>
                {canEdit && <th className="px-4 py-2"></th>}
              </tr>
            </thead>
            <tbody>
              {measurements.map((m, i) => (
                <tr key={m.position || `measure-${i}`} className="border-b border-zinc-50">
                  <td className="px-4 py-2.5 text-zinc-900">{m.position}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-700">{m.value}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-500">±{m.tolerance}</td>
                  {canEdit && <td className="px-4 py-2.5 text-right"><button onClick={() => removeMeasure(i)} className="text-zinc-300 hover:text-red-500"><Trash2 size={12} /></button></td>}
                </tr>
              ))}
              {canEdit && (
                <tr className="bg-zinc-50/30">
                  <td className="px-2 py-2"><Input value={newMeasure.position} onChange={e => setNewMeasure(m => ({ ...m, position: e.target.value }))} placeholder="e.g. Chest" className="rounded-sm h-7 text-xs border-zinc-200" /></td>
                  <td className="px-2 py-2"><Input value={newMeasure.value} onChange={e => setNewMeasure(m => ({ ...m, value: e.target.value }))} placeholder="45.0" type="number" className="rounded-sm h-7 text-xs border-zinc-200 text-right" /></td>
                  <td className="px-2 py-2"><Input value={newMeasure.tolerance} onChange={e => setNewMeasure(m => ({ ...m, tolerance: e.target.value }))} placeholder="1.0" type="number" className="rounded-sm h-7 text-xs border-zinc-200 text-right" /></td>
                  <td className="px-2 py-2"><button onClick={addMeasurement} className="text-zinc-500 hover:text-zinc-900 px-2" data-testid="add-measurement-btn"><Plus size={14} /></button></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* BOM */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Bill of Materials (BOM)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="bom-table">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50/50">
                <th className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Description</th>
                <th className="text-right px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Qty</th>
                <th className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Unit</th>
                <th className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">Supplier</th>
                {canEdit && <th className="px-4 py-2"></th>}
              </tr>
            </thead>
            <tbody>
              {bom.map(item => (
                <tr key={item.id} className="border-b border-zinc-50">
                  <td className="px-4 py-2.5 text-zinc-900">{item.description}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-700">{item.quantity || "—"}</td>
                  <td className="px-4 py-2.5 text-zinc-600">{item.unit || "—"}</td>
                  <td className="px-4 py-2.5 text-zinc-600">{item.supplier || "—"}</td>
                  {canEdit && <td className="px-4 py-2.5 text-right"><button onClick={() => deleteBom(item.id)} className="text-zinc-300 hover:text-red-500"><Trash2 size={12} /></button></td>}
                </tr>
              ))}
              {canEdit && (
                <tr className="bg-zinc-50/30">
                  <td className="px-2 py-2"><Input value={newBom.description} onChange={e => setNewBom(b => ({ ...b, description: e.target.value }))} placeholder="Item description" className="rounded-sm h-7 text-xs border-zinc-200" /></td>
                  <td className="px-2 py-2"><Input value={newBom.quantity} onChange={e => setNewBom(b => ({ ...b, quantity: e.target.value }))} placeholder="0" type="number" className="rounded-sm h-7 text-xs border-zinc-200 text-right" /></td>
                  <td className="px-2 py-2"><Input value={newBom.unit} onChange={e => setNewBom(b => ({ ...b, unit: e.target.value }))} placeholder="pcs" className="rounded-sm h-7 text-xs border-zinc-200" /></td>
                  <td className="px-2 py-2"><Input value={newBom.supplier} onChange={e => setNewBom(b => ({ ...b, supplier: e.target.value }))} placeholder="Supplier" className="rounded-sm h-7 text-xs border-zinc-200" /></td>
                  <td className="px-2 py-2"><button onClick={addBom} className="text-zinc-500 hover:text-zinc-900 px-2" data-testid="add-bom-btn"><Plus size={14} /></button></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
