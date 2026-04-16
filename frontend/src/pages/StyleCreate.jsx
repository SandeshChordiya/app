import { useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft } from "lucide-react";

const CATEGORIES = ["Tops", "Bottoms", "Outerwear", "Dresses", "Knitwear", "Accessories", "Swimwear", "Footwear"];
const SEASONS = ["SS25", "AW25", "SS26", "AW26", "Resort 2026", "Pre-Fall 2026"];

export default function StyleCreate() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    style_number: "", name: "", season: "", category: "", description: "", status: "draft"
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target?.value ?? e }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await client.post("/styles", form);
      navigate(`/styles/${res.data.id}`);
    } catch (err) {
      setError(err.userMessage || "Failed to create style");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto animate-fade-in" data-testid="style-create-page">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900 text-sm mb-6 transition-colors">
        <ArrowLeft size={14} strokeWidth={1.5} />
        Back
      </button>

      <h1 className="text-2xl font-bold text-zinc-950 font-heading mb-1">Create New Style</h1>
      <p className="text-zinc-500 text-sm mb-8">Define the basic details to initialize this style's workspace.</p>

      <form onSubmit={handleSubmit} className="space-y-5" data-testid="create-style-form">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Style Number *</Label>
            <Input
              value={form.style_number}
              onChange={set("style_number")}
              placeholder="e.g., TC-2026-001"
              required
              className="rounded-sm border-zinc-200 h-10 font-mono text-sm"
              data-testid="style-number-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Style Name *</Label>
            <Input
              value={form.name}
              onChange={set("name")}
              placeholder="e.g., Classic Oxford Shirt"
              required
              className="rounded-sm border-zinc-200 h-10"
              data-testid="style-name-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Season</Label>
            <Select value={form.season} onValueChange={(v) => setForm(f => ({ ...f, season: v }))}>
              <SelectTrigger className="rounded-sm border-zinc-200 h-10" data-testid="season-select">
                <SelectValue placeholder="Select season" />
              </SelectTrigger>
              <SelectContent>
                {SEASONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Category</Label>
            <Select value={form.category} onValueChange={(v) => setForm(f => ({ ...f, category: v }))}>
              <SelectTrigger className="rounded-sm border-zinc-200 h-10" data-testid="category-select">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Initial Status</Label>
          <Select value={form.status} onValueChange={(v) => setForm(f => ({ ...f, status: v }))}>
            <SelectTrigger className="rounded-sm border-zinc-200 h-10 w-40" data-testid="status-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="active">Active</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Description</Label>
          <Textarea
            value={form.description}
            onChange={set("description")}
            placeholder="Brief description of the style, inspiration, or key details..."
            rows={3}
            className="rounded-sm border-zinc-200 text-sm resize-none"
            data-testid="description-input"
          />
        </div>

        {error && (
          <div className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-sm px-3 py-2" data-testid="create-error">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <Button
            type="submit"
            disabled={loading}
            className="h-10 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm px-6 font-medium"
            data-testid="submit-create-button"
          >
            {loading ? "Creating..." : "Create Style"}
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate(-1)} className="h-10 rounded-sm border-zinc-200">
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
