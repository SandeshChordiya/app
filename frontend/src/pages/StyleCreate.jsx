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

export default function StyleCreate() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ style_name: "", season: "", customer: "", category: "", description: "" });
  const [preview, setPreview] = useState("LA-????-???");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k) => (v) => {
    const val = typeof v === "string" ? v : v?.target?.value;
    setForm(f => {
      const next = { ...f, [k]: val };
      if (next.season) setPreview(`LA-${next.season}-###`);
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const res = await client.post("/styles", form);
      navigate(`/styles/${res.data.style_no}`);
    } catch (err) {
      setError(err.userMessage || "Failed to create style");
    }
    setLoading(false);
  };

  return (
    <div className="p-6 max-w-2xl mx-auto" data-testid="style-create-page">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900 text-sm mb-6 transition-colors">
        <ArrowLeft size={14} />Back
      </button>
      <h1 className="text-2xl font-bold text-zinc-900 font-heading mb-1">Create New Style</h1>
      <p className="text-zinc-500 text-sm mb-7">Style number is auto-generated from season.</p>

      {/* Auto-number preview */}
      <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-4 mb-6 flex items-center gap-3">
        <Sparkles size={14} className="text-zinc-400" strokeWidth={1.5} />
        <div>
          <p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">Auto-Generated Style Number</p>
          <p className="font-mono text-lg font-bold text-zinc-900" data-testid="style-no-preview">{preview}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" data-testid="create-style-form">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Style Name *</Label>
            <Input value={form.style_name} onChange={e => set("style_name")(e.target.value)} required placeholder="e.g. Classic Oxford Shirt" className="rounded-md h-10 border-zinc-200" data-testid="style-name-input" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Season *</Label>
            <Select value={form.season} onValueChange={set("season")} required>
              <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="season-select"><SelectValue placeholder="Select season" /></SelectTrigger>
              <SelectContent>{SEASONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Customer</Label>
            <Input value={form.customer} onChange={e => set("customer")(e.target.value)} placeholder="e.g. H&M, Zara" className="rounded-md h-10 border-zinc-200" data-testid="customer-input" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Category</Label>
            <Select value={form.category} onValueChange={set("category")}>
              <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="category-select"><SelectValue placeholder="Select category" /></SelectTrigger>
              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Description</Label>
          <Textarea value={form.description} onChange={e => set("description")(e.target.value)} rows={3} className="rounded-md border-zinc-200 resize-none" data-testid="description-input" />
        </div>
        {error && <div className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-md px-3 py-2" data-testid="error-msg">{error}</div>}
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
