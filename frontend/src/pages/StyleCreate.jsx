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
  const [styleName, setStyleName] = useState("");
  const [season, setSeason] = useState("");
  const [customer, setCustomer] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Preview updates reactively from season state — no side effect inside setState
  const preview = season ? `LA-${season}-###` : "LA-????-???";

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Season is mandatory for auto-number generation — validate explicitly
    // (Radix Select doesn't support native HTML `required`)
    if (!season) {
      setError("Please select a season — it is required to generate the style number.");
      return;
    }
    if (!styleName.trim()) {
      setError("Style name is required.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await client.post("/styles", {
        style_name: styleName.trim(),
        season,
        customer: customer.trim() || undefined,
        category: category || undefined,
        description: description.trim() || undefined,
      });
      // Navigate immediately — no setLoading(false) needed after unmount
      navigate(`/styles/${res.data.style_no}`);
    } catch (err) {
      setError(err.userMessage || "Failed to create style. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto" data-testid="style-create-page">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900 text-sm mb-6 transition-colors">
        <ArrowLeft size={14} />Back
      </button>
      <h1 className="text-2xl font-bold text-zinc-900 font-heading mb-1">Create New Style</h1>
      <p className="text-zinc-500 text-sm mb-7">Style number is auto-generated from season.</p>

      {/* Live auto-number preview */}
      <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-4 mb-6 flex items-center gap-3">
        <Sparkles size={14} className="text-zinc-400" strokeWidth={1.5} />
        <div>
          <p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">Auto-Generated Style Number</p>
          <p className={`font-mono text-lg font-bold transition-colors ${season ? "text-zinc-900" : "text-zinc-300"}`} data-testid="style-no-preview">
            {preview}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" data-testid="create-style-form">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Style Name *</Label>
            <Input
              value={styleName}
              onChange={e => setStyleName(e.target.value)}
              required
              placeholder="e.g. Classic Oxford Shirt"
              className="rounded-md h-10 border-zinc-200"
              data-testid="style-name-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Season * <span className="text-zinc-300 font-normal normal-case tracking-normal">(required for style number)</span>
            </Label>
            <Select value={season} onValueChange={setSeason}>
              <SelectTrigger
                className={`rounded-md h-10 border-zinc-200 ${!season ? "border-zinc-300" : "border-zinc-900"}`}
                data-testid="season-select"
              >
                <SelectValue placeholder="Select season" />
              </SelectTrigger>
              <SelectContent>
                {SEASONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Customer</Label>
            <Input
              value={customer}
              onChange={e => setCustomer(e.target.value)}
              placeholder="e.g. H&M, Zara"
              className="rounded-md h-10 border-zinc-200"
              data-testid="customer-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="rounded-md h-10 border-zinc-200" data-testid="category-select">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Description</Label>
          <Textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={3}
            className="rounded-md border-zinc-200 resize-none"
            data-testid="description-input"
          />
        </div>

        {error && (
          <div className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-md px-3 py-2.5" data-testid="error-msg">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-1">
          <button
            type="submit"
            disabled={loading}
            className="h-10 px-6 bg-zinc-900 hover:bg-zinc-700 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="submit-btn"
          >
            {loading ? "Creating…" : "Create Style"}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="h-10 px-4 border border-zinc-200 text-zinc-600 rounded-md text-sm hover:bg-zinc-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
