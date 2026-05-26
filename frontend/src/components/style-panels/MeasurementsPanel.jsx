import { useState, useEffect } from "react";
import client from "@/api/client";
import { Plus, Pencil, Trash2, X, Ruler } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * MeasurementsPanel — Point-of-Measure (POM) chart per style.
 * Rows = measurement points (CHEST, WAIST...). Cols = sizes.
 * Sizes are pulled from the style's variant sizes so the chart auto-syncs.
 */
export default function MeasurementsPanel({ styleNo, canEdit }) {
  const [measurements, setMeasurements] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | {} (new) | obj
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [m, s] = await Promise.all([
        client.get(`/styles/${styleNo}/measurements`),
        client.get(`/styles/${styleNo}/sizes`),
      ]);
      setMeasurements(m.data); setSizes(s.data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [styleNo]);

  const save = async (form) => {
    setBusy(true);
    try {
      const payload = {
        pom_code: form.pom_code.trim().toUpperCase(),
        pom_name: form.pom_name.trim(),
        tolerance_minus: form.tolerance_minus !== "" ? parseFloat(form.tolerance_minus) : null,
        tolerance_plus: form.tolerance_plus !== "" ? parseFloat(form.tolerance_plus) : null,
        unit: form.unit || "cm",
        values: form.values || {},
        sort_order: parseInt(form.sort_order || 0),
        notes: form.notes || null,
      };
      if (form.id) await client.put(`/measurements/${form.id}`, payload);
      else await client.post(`/styles/${styleNo}/measurements`, payload);
      setModal(null); await load();
    } catch (e) { alert(e.userMessage || e.response?.data?.detail || "Failed to save measurement"); }
    finally { setBusy(false); }
  };

  const remove = async (m) => {
    if (!window.confirm(`Delete measurement ${m.pom_code}?`)) return;
    await client.delete(`/measurements/${m.id}`); load();
  };

  if (loading) return <div className="text-zinc-400 text-sm py-10 text-center">Loading measurements…</div>;

  return (
    <div className="space-y-4" data-testid="measurements-panel">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-zinc-900 font-heading flex items-center gap-2"><Ruler size={14} className="text-zinc-400" />Measurement Chart (POM)</h3>
          <p className="text-zinc-400 text-xs mt-0.5">Per-size measurements with tolerances. Sizes pulled from Variants tab.</p>
        </div>
        {canEdit && (
          <button onClick={() => setModal({ unit: "cm", sort_order: measurements.length, values: {} })}
            className="flex items-center gap-1.5 h-8 px-3 bg-zinc-900 text-white rounded-md text-xs"
            data-testid="add-measurement-btn"><Plus size={12} />Add POM</button>
        )}
      </div>

      {sizes.length === 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-700">
          Add sizes in the Variants tab first to enable per-size measurements.
        </div>
      ) : measurements.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-lg p-10 text-center text-zinc-400 text-sm">No measurement points yet. Click "Add POM" to start.</div>
      ) : (
        <div className="bg-white border border-zinc-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm" data-testid="measurements-table">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50">
                <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400 sticky left-0 bg-zinc-50">POM</th>
                <th className="text-center px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400">Tol</th>
                {sizes.map(s => (
                  <th key={s.id} className="text-center px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400">{s.size_code}</th>
                ))}
                <th className="px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400 text-center">Unit</th>
                {canEdit && <th className="w-16"></th>}
              </tr>
            </thead>
            <tbody>
              {measurements.map(m => (
                <tr key={m.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50/50" data-testid={`pom-row-${m.pom_code}`}>
                  <td className="px-4 py-2.5 sticky left-0 bg-white">
                    <div className="flex flex-col">
                      <span className="font-mono text-xs font-bold text-zinc-900">{m.pom_code}</span>
                      <span className="text-xs text-zinc-500">{m.pom_name}</span>
                    </div>
                  </td>
                  <td className="text-center px-3 py-2.5 font-mono text-xs text-zinc-600">
                    {m.tolerance_plus != null || m.tolerance_minus != null ? `±${(m.tolerance_plus ?? m.tolerance_minus ?? 0)}` : "—"}
                  </td>
                  {sizes.map(s => (
                    <td key={s.id} className="text-center px-3 py-2.5 font-mono text-sm text-zinc-900">
                      {m.values?.[s.size_code] ?? <span className="text-zinc-300">—</span>}
                    </td>
                  ))}
                  <td className="text-center px-3 py-2.5 text-xs text-zinc-500 font-mono">{m.unit}</td>
                  {canEdit && (
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5 justify-end">
                        <button onClick={() => setModal(m)} className="text-zinc-400 hover:text-zinc-900" data-testid={`edit-pom-${m.pom_code}`}><Pencil size={12} /></button>
                        <button onClick={() => remove(m)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal !== null && (
        <MeasurementDialog initial={modal} sizes={sizes} onClose={() => setModal(null)} onSave={save} busy={busy} />
      )}
    </div>
  );
}

function MeasurementDialog({ initial, sizes, onClose, onSave, busy }) {
  const [form, setForm] = useState({
    pom_code: initial.pom_code || "",
    pom_name: initial.pom_name || "",
    tolerance_minus: initial.tolerance_minus ?? "",
    tolerance_plus: initial.tolerance_plus ?? "",
    unit: initial.unit || "cm",
    values: { ...(initial.values || {}) },
    sort_order: initial.sort_order ?? 0,
    notes: initial.notes || "",
    id: initial.id,
  });
  const setValue = (sizeCode, val) => setForm(f => ({ ...f, values: { ...f.values, [sizeCode]: val === "" ? undefined : parseFloat(val) } }));
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl rounded-lg" data-testid="pom-modal">
        <DialogHeader><DialogTitle className="font-heading">{initial.id ? "Edit POM" : "Add Point of Measure"}</DialogTitle></DialogHeader>
        <form onSubmit={e => { e.preventDefault(); onSave(form); }} className="space-y-3 mt-2">
          <div className="grid grid-cols-3 gap-3">
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Code *</Label>
              <Input value={form.pom_code} onChange={e => setForm(f => ({ ...f, pom_code: e.target.value.toUpperCase() }))}
                placeholder="CHEST" required className="rounded-md h-9 border-zinc-200 mt-1 font-mono uppercase" data-testid="pom-code-input" />
            </div>
            <div className="col-span-2"><Label className="text-xs text-zinc-400 uppercase tracking-widest">POM Name *</Label>
              <Input value={form.pom_name} onChange={e => setForm(f => ({ ...f, pom_name: e.target.value }))}
                placeholder='Chest 1" below armhole' required className="rounded-md h-9 border-zinc-200 mt-1" data-testid="pom-name-input" />
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit</Label>
              <Select value={form.unit} onValueChange={v => setForm(f => ({ ...f, unit: v }))}>
                <SelectTrigger className="rounded-md h-9 border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="cm">cm</SelectItem><SelectItem value="inch">inch</SelectItem></SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Tol −</Label>
              <Input type="number" step="0.01" value={form.tolerance_minus} onChange={e => setForm(f => ({ ...f, tolerance_minus: e.target.value }))}
                placeholder="0.5" className="rounded-md h-9 border-zinc-200 mt-1 text-right font-mono" />
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Tol +</Label>
              <Input type="number" step="0.01" value={form.tolerance_plus} onChange={e => setForm(f => ({ ...f, tolerance_plus: e.target.value }))}
                placeholder="0.5" className="rounded-md h-9 border-zinc-200 mt-1 text-right font-mono" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Per-Size Values</Label>
            <div className="grid grid-cols-4 gap-2 mt-1.5">
              {sizes.map(s => (
                <div key={s.id} className="space-y-1">
                  <span className="text-xs font-mono font-bold text-zinc-700">{s.size_code}</span>
                  <Input type="number" step="0.01" value={form.values[s.size_code] ?? ""}
                    onChange={e => setValue(s.size_code, e.target.value)}
                    className="rounded-md h-9 border-zinc-200 text-right font-mono"
                    data-testid={`pom-value-${s.size_code}`} />
                </div>
              ))}
              {sizes.length === 0 && <p className="col-span-4 text-zinc-400 text-xs">Add sizes in Variants tab first.</p>}
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="rounded-md border-zinc-200 resize-none mt-1" />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={busy} className="h-9 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-pom-btn">{busy ? "Saving…" : "Save POM"}</button>
            <button type="button" onClick={onClose} className="h-9 px-3 border border-zinc-200 rounded-md text-sm flex items-center gap-1"><X size={12} />Cancel</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
