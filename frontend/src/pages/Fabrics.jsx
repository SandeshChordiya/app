import { useState, useEffect } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Pencil, Trash2, Search } from "lucide-react";

const FABRIC_TYPES = ["Woven", "Knit", "Denim", "Fleece", "Jersey", "Twill", "Canvas", "Linen", "Silk", "Other"];
const EMPTY = { fabric_code: "", name: "", type: "", composition: "", weight_gsm: "", width_cm: "", color: "", supplier: "", unit: "meters", min_stock_level: "", notes: "" };

export default function Fabrics() {
  const [fabrics, setFabrics] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    const res = await client.get("/fabrics");
    setFabrics(res.data);
  };

  const filtered = fabrics.filter(f =>
    f.name.toLowerCase().includes(search.toLowerCase()) ||
    f.fabric_code.toLowerCase().includes(search.toLowerCase()) ||
    (f.supplier || "").toLowerCase().includes(search.toLowerCase())
  );

  const open = (item) => {
    setEditItem(item || null);
    setForm(item ? { fabric_code: item.fabric_code, name: item.name, type: item.type || "", composition: item.composition || "", weight_gsm: item.weight_gsm || "", width_cm: item.width_cm || "", color: item.color || "", supplier: item.supplier || "", unit: item.unit, min_stock_level: item.min_stock_level || "", notes: item.notes || "" } : EMPTY);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, weight_gsm: parseFloat(form.weight_gsm) || null, width_cm: parseFloat(form.width_cm) || null, min_stock_level: parseFloat(form.min_stock_level) || null };
      if (editItem) {
        await client.put(`/fabrics/${editItem.id}`, payload);
      } else {
        await client.post("/fabrics", payload);
      }
      setShowModal(false);
      load();
    } catch (e) { alert(e.userMessage || "Error saving"); }
    setSaving(false);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this fabric?")) return;
    await client.delete(`/fabrics/${id}`);
    load();
  };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target?.value ?? e }));

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="fabrics-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Fabric Library</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{fabrics.length} fabrics registered</p>
        </div>
        <Button onClick={() => open(null)} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="add-fabric-btn">
          <Plus size={14} strokeWidth={2} />New Fabric
        </Button>
      </div>

      <div className="mb-4 relative max-w-sm">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search fabric code, name, supplier..." className="pl-8 h-9 text-sm rounded-sm border-zinc-200" data-testid="fabric-search" />
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm" data-testid="fabrics-table">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50">
              {["Code", "Name", "Type", "Composition", "GSM", "Width", "Color", "Supplier", "Unit", "Min Stock", ""].map(h => (
                <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={11} className="text-center py-12 text-zinc-400 text-sm">No fabrics found. Create your first fabric.</td></tr>
            ) : filtered.map((f, i) => (
              <tr key={f.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`fabric-row-${f.id}`}>
                <td className="px-4 py-3 font-mono text-xs text-zinc-600">{f.fabric_code}</td>
                <td className="px-4 py-3 font-medium text-zinc-900">{f.name}</td>
                <td className="px-4 py-3 text-zinc-600">{f.type || "—"}</td>
                <td className="px-4 py-3 text-zinc-600 text-xs">{f.composition || "—"}</td>
                <td className="px-4 py-3 text-right font-mono text-zinc-600">{f.weight_gsm || "—"}</td>
                <td className="px-4 py-3 text-right font-mono text-zinc-600">{f.width_cm ? `${f.width_cm}cm` : "—"}</td>
                <td className="px-4 py-3 text-zinc-600">{f.color || "—"}</td>
                <td className="px-4 py-3 text-zinc-600">{f.supplier || "—"}</td>
                <td className="px-4 py-3 text-zinc-600">{f.unit}</td>
                <td className="px-4 py-3 text-right font-mono text-zinc-600">{f.min_stock_level || "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => open(f)} className="text-zinc-400 hover:text-zinc-900"><Pencil size={12} strokeWidth={1.5} /></button>
                    <button onClick={() => handleDelete(f.id)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} strokeWidth={1.5} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-xl rounded-sm" data-testid="fabric-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? "Edit Fabric" : "New Fabric"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Fabric Code *</Label><Input value={form.fabric_code} onChange={set("fabric_code")} required disabled={!!editItem} className="rounded-sm h-8 text-sm border-zinc-200 font-mono" data-testid="fabric-code-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Name *</Label><Input value={form.name} onChange={set("name")} required className="rounded-sm h-8 text-sm border-zinc-200" data-testid="fabric-name-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Type</Label>
                <Select value={form.type} onValueChange={set("type")}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue placeholder="Select type" /></SelectTrigger><SelectContent>{FABRIC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Composition</Label><Input value={form.composition} onChange={set("composition")} placeholder="100% Cotton" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">GSM</Label><Input value={form.weight_gsm} onChange={set("weight_gsm")} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Width (cm)</Label><Input value={form.width_cm} onChange={set("width_cm")} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Color</Label><Input value={form.color} onChange={set("color")} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Supplier</Label><Input value={form.supplier} onChange={set("supplier")} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit</Label>
                <Select value={form.unit} onValueChange={set("unit")}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="meters">Meters</SelectItem><SelectItem value="kg">KG</SelectItem><SelectItem value="yards">Yards</SelectItem></SelectContent></Select>
              </div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Min Stock Level</Label><Input value={form.min_stock_level} onChange={set("min_stock_level")} type="number" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={set("notes")} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-fabric-btn">{saving ? "Saving..." : editItem ? "Save Changes" : "Create Fabric"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
