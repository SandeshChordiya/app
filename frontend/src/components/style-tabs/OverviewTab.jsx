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
import { Plus, Trash2, Pencil, Check, X } from "lucide-react";

export default function OverviewTab({ styleId, style, canEdit, onStyleUpdate }) {
  const [colorways, setColorways] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [images, setImages] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: style.name, season: style.season || "", category: style.category || "", description: style.description || "" });
  const [newColorway, setNewColorway] = useState({ name: "", color_code: "" });
  const [newSize, setNewSize] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    client.get(`/styles/${styleId}/colorways`).then(r => setColorways(r.data)).catch(() => {});
    client.get(`/styles/${styleId}/sizes`).then(r => setSizes(r.data)).catch(() => {});
    client.get(`/styles/${styleId}/images`).then(r => setImages(r.data)).catch(() => {});
  }, [styleId]);

  const saveEdit = async () => {
    setSaving(true);
    try {
      const res = await client.put(`/styles/${styleId}`, form);
      onStyleUpdate(res.data);
      setEditing(false);
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const addColorway = async () => {
    if (!newColorway.name.trim()) return;
    const res = await client.post(`/styles/${styleId}/colorways`, newColorway);
    setColorways(c => [...c, res.data]);
    setNewColorway({ name: "", color_code: "" });
  };

  const deleteColorway = async (id) => {
    await client.delete(`/styles/${styleId}/colorways/${id}`);
    setColorways(c => c.filter(x => x.id !== id));
  };

  const addSize = async () => {
    if (!newSize.trim()) return;
    const res = await client.post(`/styles/${styleId}/sizes`, { name: newSize, sort_order: sizes.length });
    setSizes(s => [...s, res.data]);
    setNewSize("");
  };

  const deleteSize = async (id) => {
    await client.delete(`/styles/${styleId}/sizes/${id}`);
    setSizes(s => s.filter(x => x.id !== id));
  };

  const addImage = async () => {
    if (!newImageUrl.trim()) return;
    const res = await client.post(`/styles/${styleId}/images`, { url: newImageUrl, is_primary: images.length === 0 });
    setImages(i => [...i, res.data]);
    setNewImageUrl("");
  };

  const deleteImage = async (id) => {
    await client.delete(`/styles/${styleId}/images/${id}`);
    setImages(i => i.filter(x => x.id !== id));
  };

  return (
    <div className="p-6 space-y-6" data-testid="overview-tab">
      {/* Basic Details */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Basic Details</h3>
          {canEdit && !editing && (
            <button onClick={() => setEditing(true)} className="text-zinc-400 hover:text-zinc-900" data-testid="edit-details-btn">
              <Pencil size={13} strokeWidth={1.5} />
            </button>
          )}
          {editing && (
            <div className="flex gap-2">
              <button onClick={saveEdit} className="text-emerald-600 hover:text-emerald-700" data-testid="save-details-btn"><Check size={14} /></button>
              <button onClick={() => setEditing(false)} className="text-zinc-400"><X size={14} /></button>
            </div>
          )}
        </div>
        <div className="p-4 grid grid-cols-2 gap-4">
          {editing ? (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Name</Label>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Season</Label>
                <Input value={form.season} onChange={e => setForm(f => ({ ...f, season: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Category</Label>
                <Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Description</Label>
                <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" />
              </div>
            </>
          ) : (
            <>
              <InfoRow label="Style Number" value={style.style_number} mono />
              <InfoRow label="Season" value={style.season} />
              <InfoRow label="Category" value={style.category} />
              <InfoRow label="Status" value={style.status} />
              {style.description && <div className="col-span-2"><InfoRow label="Description" value={style.description} /></div>}
              <InfoRow label="Created" value={new Date(style.created_at).toLocaleDateString()} />
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Colorways */}
        <div className="bg-white border border-zinc-200 rounded-sm">
          <div className="px-4 py-3 border-b border-zinc-100">
            <h3 className="font-semibold text-zinc-900 text-sm font-heading">Colorways</h3>
          </div>
          <div className="p-4 space-y-2">
            {colorways.map(cw => (
              <div key={cw.id} className="flex items-center justify-between text-sm" data-testid={`colorway-${cw.id}`}>
                <div className="flex items-center gap-2">
                  {cw.color_code && <div className="w-4 h-4 rounded-sm border border-zinc-200" style={{ backgroundColor: cw.color_code }} />}
                  <span className="text-zinc-900">{cw.name}</span>
                  {cw.color_code && <span className="font-mono text-xs text-zinc-400">{cw.color_code}</span>}
                </div>
                {canEdit && <button onClick={() => deleteColorway(cw.id)} className="text-zinc-300 hover:text-red-500"><Trash2 size={12} /></button>}
              </div>
            ))}
            {canEdit && (
              <div className="flex gap-1.5 pt-1">
                <Input value={newColorway.name} onChange={e => setNewColorway(c => ({ ...c, name: e.target.value }))} placeholder="Color name" className="rounded-sm h-7 text-xs border-zinc-200 flex-1" />
                <Input value={newColorway.color_code} onChange={e => setNewColorway(c => ({ ...c, color_code: e.target.value }))} placeholder="#hex" className="rounded-sm h-7 text-xs border-zinc-200 w-20" />
                <button onClick={addColorway} className="text-zinc-500 hover:text-zinc-900 px-1" data-testid="add-colorway-btn"><Plus size={14} /></button>
              </div>
            )}
          </div>
        </div>

        {/* Sizes */}
        <div className="bg-white border border-zinc-200 rounded-sm">
          <div className="px-4 py-3 border-b border-zinc-100">
            <h3 className="font-semibold text-zinc-900 text-sm font-heading">Size Run</h3>
          </div>
          <div className="p-4">
            <div className="flex flex-wrap gap-1.5 mb-3">
              {sizes.map(s => (
                <div key={s.id} className="flex items-center gap-1 bg-zinc-100 text-zinc-700 text-xs px-2 py-1 rounded-sm" data-testid={`size-${s.id}`}>
                  {s.name}
                  {canEdit && <button onClick={() => deleteSize(s.id)} className="text-zinc-400 hover:text-red-500 ml-0.5"><X size={10} /></button>}
                </div>
              ))}
            </div>
            {canEdit && (
              <div className="flex gap-1.5">
                <Input value={newSize} onChange={e => setNewSize(e.target.value)} onKeyDown={e => e.key === "Enter" && addSize()} placeholder="Add size (e.g. S, M, L)" className="rounded-sm h-7 text-xs border-zinc-200 flex-1" />
                <button onClick={addSize} className="text-zinc-500 hover:text-zinc-900 px-1" data-testid="add-size-btn"><Plus size={14} /></button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Images */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="px-4 py-3 border-b border-zinc-100">
          <h3 className="font-semibold text-zinc-900 text-sm font-heading">Style Images</h3>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-4 gap-3 mb-3">
            {images.map(img => (
              <div key={img.id} className="relative group rounded-sm overflow-hidden border border-zinc-200 aspect-square bg-zinc-50" data-testid={`image-${img.id}`}>
                <img src={img.url} alt={img.name || "style"} className="w-full h-full object-cover" onError={e => e.target.style.display = "none"} />
                {canEdit && (
                  <button onClick={() => deleteImage(img.id)} className="absolute top-1 right-1 bg-white rounded-sm p-0.5 opacity-0 group-hover:opacity-100 transition-opacity text-red-500 shadow-sm">
                    <Trash2 size={10} />
                  </button>
                )}
                {img.is_primary && <span className="absolute bottom-1 left-1 bg-zinc-950 text-white text-xs px-1 rounded-sm">Primary</span>}
              </div>
            ))}
          </div>
          {canEdit && (
            <div className="flex gap-2">
              <Input value={newImageUrl} onChange={e => setNewImageUrl(e.target.value)} placeholder="Image URL (https://...)" className="rounded-sm h-8 text-sm border-zinc-200 flex-1" />
              <button onClick={addImage} className="px-3 text-sm bg-zinc-100 hover:bg-zinc-200 rounded-sm transition-colors" data-testid="add-image-btn">Add</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, mono }) {
  return (
    <div>
      <p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">{label}</p>
      <p className={`text-sm text-zinc-900 ${mono ? "font-mono" : ""}`}>{value || "—"}</p>
    </div>
  );
}
