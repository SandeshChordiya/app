import { useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "@/api/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Sparkles } from "lucide-react";

const SEASONS = ["SS25", "AW25", "SS26", "AW26", "Resort 2026", "Pre-Fall 2026"];
const CATEGORIES = ["Tops", "Bottoms", "Outerwear", "Dresses", "Knitwear", "Accessories", "Swimwear", "Footwear"];
const GENDERS = ["men", "women", "unisex", "kids"];
const FIT_TYPES = ["regular", "slim", "oversized", "relaxed", "tailored", "boxy"];
const SAMPLE_STATUSES = [
  ["not_started", "Not Started"],
  ["proto", "Proto"],
  ["fit_sample", "Fit Sample"],
  ["size_set", "Size Set"],
  ["pp_sample", "PP Sample"],
  ["approved", "Approved"],
];

export default function StyleCreate() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    style_name: "", season: "", customer: "", brand: "",
    category: "", sub_category: "", gender: "", fit_type: "",
    fabric_composition: "", target_price: "", sample_status: "not_started",
    dev_start_date: "", dev_end_date: "", tags: "", description: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const preview = form.season ? `LA-${form.season}-###` : "LA-????-???";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.season) { setError("Season is required to generate the style number."); return; }
    if (!form.style_name.trim()) { setError("Style name is required."); return; }

    setLoading(true); setError("");
    try {
      const payload = {
        ...form,
        style_name: form.style_name.trim(),
        target_price: form.target_price ? parseFloat(form.target_price) : null,
        dev_start_date: form.dev_start_date || null,
        dev_end_date: form.dev_end_date || null,
      };
      // strip empties so backend stays clean
      Object.keys(payload).forEach(k => (payload[k] === "" || payload[k] == null) && delete payload[k]);
      payload.season = form.season; payload.style_name = form.style_name.trim();
      const res = await client.post("/styles", payload);
      navigate(`/styles/${res.data.style_no}`);
    } catch (err) {
      setError(err.userMessage || "Failed to create style.");
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto" data-testid="style-create-page">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900 text-sm mb-6 transition-colors">
        <ArrowLeft size={14} />Back
      </button>
      <h1 className="text-2xl font-bold text-zinc-900 font-heading mb-1">Create New Style</h1>
      <p className="text-zinc-500 text-sm mb-7">Style number auto-generated from season. All other fields can be edited later.</p>

      <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-4 mb-6 flex items-center gap-3">
        <Sparkles size={14} className="text-zinc-400" strokeWidth={1.5} />
        <div>
          <p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">Auto-Generated Style Number</p>
          <p className={`font-mono text-lg font-bold transition-colors ${form.season ? "text-zinc-900" : "text-zinc-300"}`} data-testid="style-no-preview">{preview}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6" data-testid="create-style-form">
        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400 border-b border-zinc-100 pb-2">Identity</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Style Name *</Label>
              <Input value={form.style_name} onChange={e => set("style_name", e.target.value)} required placeholder="e.g. Classic Oxford Shirt"
                className="rounded-md h-10 border-zinc-200" data-testid="style-name-input" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Season *</Label>
              <Select value={form.season} onValueChange={v => set("season", v)}>
                <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="season-select"><SelectValue placeholder="Select season" /></SelectTrigger>
                <SelectContent>{SEASONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Brand</Label>
              <Input value={form.brand} onChange={e => set("brand", e.target.value)} placeholder="e.g. Line, H&M Conscious" className="rounded-md h-10 border-zinc-200" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Customer</Label>
              <Input value={form.customer} onChange={e => set("customer", e.target.value)} placeholder="e.g. H&M, Zara" className="rounded-md h-10 border-zinc-200" data-testid="customer-input" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Category</Label>
              <Select value={form.category} onValueChange={v => set("category", v)}>
                <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="category-select"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Sub-Category</Label>
              <Input value={form.sub_category} onChange={e => set("sub_category", e.target.value)} placeholder="e.g. T-Shirt, Hoodie, Jeans" className="rounded-md h-10 border-zinc-200" />
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400 border-b border-zinc-100 pb-2">Spec</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Gender</Label>
              <Select value={form.gender} onValueChange={v => set("gender", v)}>
                <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="gender-select"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{GENDERS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Fit Type</Label>
              <Select value={form.fit_type} onValueChange={v => set("fit_type", v)}>
                <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="fit-select"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{FIT_TYPES.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Fabric Composition</Label>
              <Input value={form.fabric_composition} onChange={e => set("fabric_composition", e.target.value)} placeholder="e.g. 100% Cotton, 60% Cotton 40% Polyester" className="rounded-md h-10 border-zinc-200" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Target FOB Price (USD)</Label>
              <Input value={form.target_price} onChange={e => set("target_price", e.target.value)} type="number" step="0.01" placeholder="e.g. 12.50"
                className="rounded-md h-10 border-zinc-200 text-right font-mono" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Sample Status</Label>
              <Select value={form.sample_status} onValueChange={v => set("sample_status", v)}>
                <SelectTrigger className="rounded-md h-10 border-zinc-200"><SelectValue /></SelectTrigger>
                <SelectContent>{SAMPLE_STATUSES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Dev Start Date</Label>
              <Input value={form.dev_start_date} onChange={e => set("dev_start_date", e.target.value)} type="date" className="rounded-md h-10 border-zinc-200" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Dev End Date (target)</Label>
              <Input value={form.dev_end_date} onChange={e => set("dev_end_date", e.target.value)} type="date" className="rounded-md h-10 border-zinc-200" />
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400 border-b border-zinc-100 pb-2">Description</h3>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Tags <span className="text-zinc-300 font-normal normal-case tracking-normal">(comma separated)</span></Label>
            <Input value={form.tags} onChange={e => set("tags", e.target.value)} placeholder="basics, summer-25, organic-cotton" className="rounded-md h-10 border-zinc-200" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Description</Label>
            <Textarea value={form.description} onChange={e => set("description", e.target.value)} rows={3} className="rounded-md border-zinc-200 resize-none" data-testid="description-input" />
          </div>
        </section>

        {error && <div className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-md px-3 py-2.5" data-testid="error-msg">{error}</div>}

        <div className="flex gap-3 pt-1">
          <button type="submit" disabled={loading} className="h-10 px-6 bg-zinc-900 hover:bg-zinc-700 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50" data-testid="submit-btn">
            {loading ? "Creating…" : "Create Style"}
          </button>
          <button type="button" onClick={() => navigate(-1)} className="h-10 px-4 border border-zinc-200 text-zinc-600 rounded-md text-sm hover:bg-zinc-50 transition-colors">Cancel</button>
        </div>
      </form>
    </div>
  );
}
