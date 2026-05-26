import { useState, useEffect, useMemo } from "react";
import client from "@/api/client";
import { Plus, Pencil, Trash2, Palette, Ruler, RefreshCw, X, Tag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STATUS_DOT = { active: "bg-emerald-500", inactive: "bg-zinc-300" };

/**
 * VariantsPanel — manages Colors, Sizes, and shows the auto-generated SKU matrix.
 * SKUs are auto-created on the backend whenever a color/size is added (cartesian product).
 */
export default function VariantsPanel({ styleNo, canEdit }) {
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [skus, setSkus] = useState([]);
  const [loading, setLoading] = useState(true);

  const [colorModal, setColorModal] = useState(null); // null | {} (new) | obj (edit)
  const [sizeModal, setSizeModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [c, s, k] = await Promise.all([
        client.get(`/styles/${styleNo}/colors`),
        client.get(`/styles/${styleNo}/sizes`),
        client.get(`/styles/${styleNo}/skus`),
      ]);
      setColors(c.data); setSizes(s.data); setSkus(k.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [styleNo]);

  // Map (color_id, size_id) → SKU for fast matrix lookup
  const skuByPair = useMemo(() => {
    const map = new Map();
    skus.forEach(s => map.set(`${s.color_id}-${s.size_id}`, s));
    return map;
  }, [skus]);

  const saveColor = async (form) => {
    setBusy(true);
    try {
      const payload = {
        color_code: form.color_code.trim().toUpperCase(),
        color_name: form.color_name.trim(),
        hex_code: form.hex_code || null,
        pantone: form.pantone || null,
        sort_order: parseInt(form.sort_order || 0),
        status: form.status || "active",
      };
      if (form.id) await client.put(`/colors/${form.id}`, payload);
      else await client.post(`/styles/${styleNo}/colors`, payload);
      setColorModal(null);
      await load();
    } catch (e) { alert(e.userMessage || e.response?.data?.detail || "Failed to save color"); }
    finally { setBusy(false); }
  };

  const saveSize = async (form) => {
    setBusy(true);
    try {
      const payload = {
        size_code: form.size_code.trim().toUpperCase(),
        size_label: form.size_label || null,
        size_group: form.size_group || null,
        sort_order: parseInt(form.sort_order || 0),
        status: form.status || "active",
      };
      if (form.id) await client.put(`/sizes/${form.id}`, payload);
      else await client.post(`/styles/${styleNo}/sizes`, payload);
      setSizeModal(null);
      await load();
    } catch (e) { alert(e.userMessage || e.response?.data?.detail || "Failed to save size"); }
    finally { setBusy(false); }
  };

  const deleteColor = async (c) => {
    if (!window.confirm(`Delete color ${c.color_code} and all its SKUs?`)) return;
    await client.delete(`/colors/${c.id}`); load();
  };
  const deleteSize = async (s) => {
    if (!window.confirm(`Delete size ${s.size_code} and all its SKUs?`)) return;
    await client.delete(`/sizes/${s.id}`); load();
  };

  const regenerate = async () => {
    setBusy(true);
    try {
      await client.post(`/styles/${styleNo}/skus/regenerate`);
      await load();
    } finally { setBusy(false); }
  };

  if (loading) return <div className="text-zinc-400 text-sm py-10 text-center">Loading variants…</div>;

  return (
    <div className="space-y-6" data-testid="variants-panel">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Colors */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
            <div className="flex items-center gap-2"><Palette size={14} className="text-zinc-400" />
              <h4 className="font-semibold text-zinc-900 text-sm font-heading">Colors <span className="text-zinc-400 font-normal">({colors.length})</span></h4>
            </div>
            {canEdit && (
              <button onClick={() => setColorModal({ status: "active", sort_order: colors.length })}
                className="flex items-center gap-1 h-7 px-2.5 bg-zinc-900 text-white rounded-md text-xs"
                data-testid="add-color-btn"><Plus size={11} />Add Color</button>
            )}
          </div>
          <div className="divide-y divide-zinc-100">
            {colors.length === 0 ? (
              <div className="px-4 py-10 text-center text-zinc-400 text-sm">No colors yet</div>
            ) : colors.map(c => (
              <div key={c.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-zinc-50" data-testid={`color-row-${c.color_code}`}>
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md border border-zinc-200 shrink-0" style={{ background: c.hex_code || "#f4f4f5" }} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-900">{c.color_code}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[c.status] || "bg-zinc-300"}`} />
                    </div>
                    <p className="text-xs text-zinc-500">{c.color_name}{c.pantone ? ` · ${c.pantone}` : ""}</p>
                  </div>
                </div>
                {canEdit && (
                  <div className="flex gap-1.5">
                    <button onClick={() => setColorModal(c)} className="text-zinc-400 hover:text-zinc-900" data-testid={`edit-color-${c.color_code}`}><Pencil size={12} /></button>
                    <button onClick={() => deleteColor(c)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Sizes */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
            <div className="flex items-center gap-2"><Ruler size={14} className="text-zinc-400" />
              <h4 className="font-semibold text-zinc-900 text-sm font-heading">Sizes <span className="text-zinc-400 font-normal">({sizes.length})</span></h4>
            </div>
            {canEdit && (
              <button onClick={() => setSizeModal({ status: "active", sort_order: sizes.length })}
                className="flex items-center gap-1 h-7 px-2.5 bg-zinc-900 text-white rounded-md text-xs"
                data-testid="add-size-btn"><Plus size={11} />Add Size</button>
            )}
          </div>
          <div className="divide-y divide-zinc-100">
            {sizes.length === 0 ? (
              <div className="px-4 py-10 text-center text-zinc-400 text-sm">No sizes yet</div>
            ) : sizes.map(s => (
              <div key={s.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-zinc-50" data-testid={`size-row-${s.size_code}`}>
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-md bg-zinc-100 border border-zinc-200 flex items-center justify-center font-mono text-xs font-bold text-zinc-900 shrink-0">{s.size_code}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-700">{s.size_label || s.size_code}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[s.status] || "bg-zinc-300"}`} />
                    </div>
                    {s.size_group && <p className="text-xs text-zinc-500">{s.size_group}</p>}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex gap-1.5">
                    <button onClick={() => setSizeModal(s)} className="text-zinc-400 hover:text-zinc-900" data-testid={`edit-size-${s.size_code}`}><Pencil size={12} /></button>
                    <button onClick={() => deleteSize(s)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SKU Matrix */}
      <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
          <div className="flex items-center gap-2"><Tag size={14} className="text-zinc-400" />
            <h4 className="font-semibold text-zinc-900 text-sm font-heading">SKU Matrix <span className="text-zinc-400 font-normal">({skus.length})</span></h4>
          </div>
          {canEdit && (
            <button onClick={regenerate} disabled={busy}
              className="flex items-center gap-1 h-7 px-2.5 border border-zinc-200 text-zinc-600 rounded-md text-xs hover:bg-zinc-50"
              data-testid="regenerate-skus-btn"><RefreshCw size={11} className={busy ? "animate-spin" : ""} />Regenerate</button>
          )}
        </div>
        {colors.length === 0 || sizes.length === 0 ? (
          <div className="px-4 py-12 text-center text-zinc-400 text-sm">
            Add at least one color and one size to auto-generate SKUs.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="sku-matrix">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400 sticky left-0 bg-zinc-50">Color</th>
                  {sizes.map(s => (
                    <th key={s.id} className="text-center px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400">{s.size_code}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {colors.map(c => (
                  <tr key={c.id} className="border-b border-zinc-100 last:border-0">
                    <td className="px-4 py-2 sticky left-0 bg-white">
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-sm border border-zinc-200 shrink-0" style={{ background: c.hex_code || "#f4f4f5" }} />
                        <span className="font-mono text-xs font-bold text-zinc-900">{c.color_code}</span>
                      </div>
                    </td>
                    {sizes.map(s => {
                      const sku = skuByPair.get(`${c.id}-${s.id}`);
                      return (
                        <td key={s.id} className="px-2 py-2 text-center">
                          {sku
                            ? <span className="font-mono text-[10px] text-zinc-600 px-1.5 py-0.5 bg-zinc-50 rounded-sm border border-zinc-100" data-testid={`sku-${sku.sku_code}`}>{sku.sku_code}</span>
                            : <span className="text-zinc-300 text-xs">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {colorModal !== null && (
        <ColorDialog initial={colorModal} onClose={() => setColorModal(null)} onSave={saveColor} busy={busy} />
      )}
      {sizeModal !== null && (
        <SizeDialog initial={sizeModal} onClose={() => setSizeModal(null)} onSave={saveSize} busy={busy} />
      )}
    </div>
  );
}

function ColorDialog({ initial, onClose, onSave, busy }) {
  const [form, setForm] = useState({
    color_code: initial.color_code || "",
    color_name: initial.color_name || "",
    hex_code: initial.hex_code || "#000000",
    pantone: initial.pantone || "",
    sort_order: initial.sort_order ?? 0,
    status: initial.status || "active",
    id: initial.id,
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-lg" data-testid="color-modal">
        <DialogHeader><DialogTitle className="font-heading">{initial.id ? "Edit Color" : "Add Color"}</DialogTitle></DialogHeader>
        <form onSubmit={e => { e.preventDefault(); onSave(form); }} className="space-y-3 mt-2">
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Code *</Label>
              <Input value={form.color_code} onChange={e => setForm(f => ({ ...f, color_code: e.target.value.toUpperCase() }))}
                placeholder="BLK" required maxLength={10} className="rounded-md h-9 border-zinc-200 mt-1 font-mono uppercase" data-testid="color-code-input" />
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Name *</Label>
              <Input value={form.color_name} onChange={e => setForm(f => ({ ...f, color_name: e.target.value }))}
                placeholder="Jet Black" required className="rounded-md h-9 border-zinc-200 mt-1" data-testid="color-name-input" />
            </div>
            <div className="col-span-2 flex items-end gap-3">
              <div className="flex-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Hex</Label>
                <Input value={form.hex_code} onChange={e => setForm(f => ({ ...f, hex_code: e.target.value }))} placeholder="#000000" className="rounded-md h-9 border-zinc-200 mt-1 font-mono" />
              </div>
              <input type="color" value={form.hex_code || "#000000"} onChange={e => setForm(f => ({ ...f, hex_code: e.target.value }))} className="w-9 h-9 border border-zinc-200 rounded-md cursor-pointer" />
              <div className="flex-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Pantone</Label>
                <Input value={form.pantone} onChange={e => setForm(f => ({ ...f, pantone: e.target.value }))} placeholder="19-4005 TPX" className="rounded-md h-9 border-zinc-200 mt-1 font-mono" />
              </div>
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={busy} className="h-9 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-color-btn">{busy ? "Saving…" : "Save"}</button>
            <button type="button" onClick={onClose} className="h-9 px-3 border border-zinc-200 rounded-md text-sm flex items-center gap-1"><X size={12} />Cancel</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SizeDialog({ initial, onClose, onSave, busy }) {
  const [form, setForm] = useState({
    size_code: initial.size_code || "",
    size_label: initial.size_label || "",
    size_group: initial.size_group || "",
    sort_order: initial.sort_order ?? 0,
    status: initial.status || "active",
    id: initial.id,
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-lg" data-testid="size-modal">
        <DialogHeader><DialogTitle className="font-heading">{initial.id ? "Edit Size" : "Add Size"}</DialogTitle></DialogHeader>
        <form onSubmit={e => { e.preventDefault(); onSave(form); }} className="space-y-3 mt-2">
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Code *</Label>
              <Input value={form.size_code} onChange={e => setForm(f => ({ ...f, size_code: e.target.value.toUpperCase() }))}
                placeholder="M / 32" required maxLength={10} className="rounded-md h-9 border-zinc-200 mt-1 font-mono uppercase" data-testid="size-code-input" />
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Label</Label>
              <Input value={form.size_label} onChange={e => setForm(f => ({ ...f, size_label: e.target.value }))}
                placeholder="Medium" className="rounded-md h-9 border-zinc-200 mt-1" />
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Size Group</Label>
              <Input value={form.size_group} onChange={e => setForm(f => ({ ...f, size_group: e.target.value }))}
                placeholder="tops / bottoms / kids" className="rounded-md h-9 border-zinc-200 mt-1" />
            </div>
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Sort Order</Label>
              <Input type="number" value={form.sort_order} onChange={e => setForm(f => ({ ...f, sort_order: e.target.value }))}
                className="rounded-md h-9 border-zinc-200 mt-1 font-mono" />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={busy} className="h-9 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-size-btn">{busy ? "Saving…" : "Save"}</button>
            <button type="button" onClick={onClose} className="h-9 px-3 border border-zinc-200 rounded-md text-sm flex items-center gap-1"><X size={12} />Cancel</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
