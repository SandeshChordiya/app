import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import client from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Pencil, Check, X, Plus, Trash2, Save, ExternalLink, AlertTriangle, RefreshCw, FileDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import VariantsPanel from "@/components/style-panels/VariantsPanel";
import MeasurementsPanel from "@/components/style-panels/MeasurementsPanel";

const TABS = ["Overview", "Variants", "BOM", "Measurements", "Costing", "Orders", "History"];
const STATUS_TAG = { draft: "bg-zinc-100 text-zinc-600", active: "bg-emerald-50 text-emerald-700", discontinued: "bg-red-50 text-red-600" };
const BOM_SECTIONS = ["fabric", "trim", "embellishment", "care", "packaging"];
const BOM_STATUS = { pending: "bg-amber-50 text-amber-700", approved: "bg-emerald-50 text-emerald-700", rejected: "bg-red-50 text-red-600" };
const ORDER_STATUS_TAG = { new: "bg-zinc-100 text-zinc-600", confirmed: "bg-blue-50 text-blue-700", in_production: "bg-amber-50 text-amber-700", shipped: "bg-cyan-50 text-cyan-700", delivered: "bg-emerald-50 text-emerald-700" };
const GENDERS = ["men", "women", "unisex", "kids"];
const FIT_TYPES = ["regular", "slim", "oversized", "relaxed", "tailored", "boxy"];
const SAMPLE_STATUSES = [
  ["not_started", "Not Started"], ["proto", "Proto"], ["fit_sample", "Fit Sample"],
  ["size_set", "Size Set"], ["pp_sample", "PP Sample"], ["approved", "Approved"],
];

const HISTORY_LIMIT = 30;

export default function StyleDetail() {
  const { styleNo } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [style, setStyle] = useState(null);
  const [bom, setBom] = useState([]);
  const [costing, setCosting] = useState(null);
  const [orders, setOrders] = useState([]);
  const [history, setHistory] = useState([]);
  const [colors, setColors] = useState([]);
  const [tab, setTab] = useState("Overview");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [showBomModal, setShowBomModal] = useState(false);
  const [editBom, setEditBom] = useState(null);
  const [bomForm, setBomForm] = useState({});
  const [bomFilterSection, setBomFilterSection] = useState("all");
  const [bomFilterColor, setBomFilterColor] = useState("all");
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({ customer: "", order_date: "", planned_ship_date: "", ex_factory_date: "", destination: "", quantity: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState("");

  const canEdit = ["admin", "designer", "merchandiser"].includes(user?.role);
  const canCosting = ["admin", "merchandiser"].includes(user?.role);
  const canOrders = ["admin", "merchandiser"].includes(user?.role);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const [s, b, c, o, h, cl] = await Promise.all([
        client.get(`/styles/${styleNo}`),
        client.get(`/styles/${styleNo}/bom`),
        client.get(`/styles/${styleNo}/costing`).catch(() => ({ data: null })),
        client.get("/orders", { params: { style_no: styleNo } }),
        client.get(`/styles/${styleNo}/history`, { params: { limit: HISTORY_LIMIT } }),
        client.get(`/styles/${styleNo}/colors`).catch(() => ({ data: [] })),
      ]);
      setStyle(s.data); setBom(b.data); setCosting(c.data); setOrders(o.data); setHistory(h.data); setColors(cl.data);
      setEditForm({
        style_name: s.data.style_name, customer: s.data.customer || "", brand: s.data.brand || "",
        category: s.data.category || "", sub_category: s.data.sub_category || "",
        gender: s.data.gender || "", fit_type: s.data.fit_type || "",
        fabric_composition: s.data.fabric_composition || "", target_price: s.data.target_price || "",
        sample_status: s.data.sample_status || "not_started",
        dev_start_date: s.data.dev_start_date || "", dev_end_date: s.data.dev_end_date || "",
        tags: s.data.tags || "", description: s.data.description || "", status: s.data.status,
      });
    } catch { setLoadError(true); }
    setLoading(false);
  }, [styleNo]);

  useEffect(() => { load(); }, [load]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const totalBomCost = useMemo(() => bom.reduce((sum, b) => sum + (b.cost || 0) * (b.quantity || 1), 0), [bom]);

  const filteredBom = useMemo(() => bom.filter(b =>
    (bomFilterSection === "all" || (b.section || b.item_type) === bomFilterSection) &&
    (bomFilterColor === "all" || (bomFilterColor === "none" ? !b.color_id : String(b.color_id) === bomFilterColor))
  ), [bom, bomFilterSection, bomFilterColor]);

  const colorMap = useMemo(() => Object.fromEntries(colors.map(c => [c.id, c])), [colors]);

  const saveStyle = async () => {
    const payload = { ...editForm };
    payload.target_price = payload.target_price !== "" ? parseFloat(payload.target_price) : null;
    payload.dev_start_date = payload.dev_start_date || null;
    payload.dev_end_date = payload.dev_end_date || null;
    const res = await client.put(`/styles/${styleNo}`, payload);
    setStyle(res.data); setEditMode(false);
  };

  const openBomNew = () => {
    setEditBom(null);
    setBomForm({ section: "fabric", item_type: "fabric", item_name: "", placement: "", color_id: "", supplier: "", cost: "", quantity: "", consumption_per_unit: "", wastage_pct: "0", unit: "", status: "pending", notes: "" });
    setShowBomModal(true);
  };

  const openBomEdit = (b) => {
    setEditBom(b);
    setBomForm({
      section: b.section || b.item_type || "fabric",
      item_type: b.item_type || b.section || "fabric",
      item_name: b.item_name || "", placement: b.placement || "", color_id: b.color_id || "",
      supplier: b.supplier || "", cost: b.cost ?? "", quantity: b.quantity ?? "",
      consumption_per_unit: b.consumption_per_unit ?? "", wastage_pct: b.wastage_pct ?? "0",
      unit: b.unit || "", status: b.status || "pending", notes: b.notes || "",
    });
    setShowBomModal(true);
  };

  const saveBom = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = {
        section: bomForm.section || "fabric",
        item_type: bomForm.item_type || bomForm.section || "fabric",
        item_name: bomForm.item_name.trim(),
        placement: bomForm.placement || null,
        color_id: bomForm.color_id ? parseInt(bomForm.color_id) : null,
        supplier: bomForm.supplier || null,
        cost: bomForm.cost !== "" ? parseFloat(bomForm.cost) : null,
        quantity: bomForm.quantity !== "" ? parseFloat(bomForm.quantity) : null,
        consumption_per_unit: bomForm.consumption_per_unit !== "" ? parseFloat(bomForm.consumption_per_unit) : null,
        wastage_pct: bomForm.wastage_pct !== "" ? parseFloat(bomForm.wastage_pct) : 0,
        unit: bomForm.unit || null,
        status: bomForm.status || "pending",
        notes: bomForm.notes || null,
      };
      if (editBom) await client.put(`/bom/${editBom.id}`, payload);
      else await client.post(`/styles/${styleNo}/bom`, payload);
      setShowBomModal(false); load();
    } catch (err) { console.error("BOM save failed:", err); alert(err.userMessage || "BOM save failed"); }
    setSaving(false);
  };

  const deleteBom = async (id) => { if (!window.confirm("Delete?")) return; await client.delete(`/bom/${id}`); load(); };

  const saveCosting = async (data) => {
    const payload = { fabric_cost: parseFloat(data.fabric_cost) || null, trim_cost: parseFloat(data.trim_cost) || null, labor_cost: parseFloat(data.labor_cost) || null, overhead_cost: parseFloat(data.overhead_cost) || null, currency: data.currency || "USD", notes: data.notes || null };
    const res = await client.put(`/styles/${styleNo}/costing`, payload);
    setCosting(res.data);
  };

  const createOrder = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await client.post("/orders", { ...orderForm, style_no: styleNo, quantity: parseInt(orderForm.quantity), order_date: orderForm.order_date || null, planned_ship_date: orderForm.planned_ship_date || null, ex_factory_date: orderForm.ex_factory_date || null });
      setShowOrderModal(false); load();
    } catch (err) { alert(err.userMessage || "Error"); }
    setSaving(false);
  };

  const postComment = async (e) => {
    e.preventDefault(); if (!comment.trim()) return;
    await client.post(`/styles/${styleNo}/history`, { action: comment, module: "general" });
    setComment(""); load();
  };

  const downloadTechPack = async () => {
    try {
      const res = await client.get(`/styles/${styleNo}/techpack/pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url; a.download = `techpack_${styleNo}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { alert(e.userMessage || "Failed to generate tech pack PDF"); }
  };

  if (loading) return <div className="flex items-center justify-center h-64 text-zinc-400 text-sm">Loading…</div>;

  if (loadError) return (
    <div className="flex flex-col items-center justify-center h-64 gap-4" data-testid="style-load-error">
      <AlertTriangle size={28} className="text-amber-400" strokeWidth={1.5} />
      <p className="text-zinc-600 text-sm font-medium">Failed to load style details.</p>
      <div className="flex gap-3">
        <button onClick={load} className="flex items-center gap-1.5 h-8 px-4 bg-zinc-900 text-white rounded-md text-xs" data-testid="retry-btn"><RefreshCw size={12} />Retry</button>
        <button onClick={() => navigate("/styles")} className="h-8 px-4 border border-zinc-200 rounded-md text-xs text-zinc-600 hover:bg-zinc-50">Back to Styles</button>
      </div>
    </div>
  );

  const styleMeta = [style.category, style.sub_category, style.season, style.gender].filter(Boolean).join(" · ");

  return (
    <div className="h-full flex flex-col" data-testid="style-detail-page">
      {/* Header */}
      <div className="bg-white border-b border-zinc-200 px-6 py-4 shrink-0">
        <button onClick={() => navigate("/styles")} className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-900 text-xs mb-2 transition-colors">
          <ArrowLeft size={12} />Back to Styles
        </button>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-1 flex-wrap">
              <span className="font-mono text-sm font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-md" data-testid="style-no">{style.style_no}</span>
              <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${STATUS_TAG[style.status] || "bg-zinc-100 text-zinc-600"}`}>{style.status}</span>
              {style.sample_status && <span className="text-xs px-2 py-0.5 rounded-md font-medium bg-blue-50 text-blue-700">Sample: {style.sample_status.replace(/_/g, " ")}</span>}
              {style.customer && <span className="text-sm text-zinc-500">· {style.customer}</span>}
            </div>
            <h1 className="text-xl font-bold text-zinc-900 font-heading" data-testid="style-name">{style.style_name}</h1>
            {styleMeta && <p className="text-zinc-400 text-xs mt-0.5">{styleMeta}</p>}
          </div>
          {canEdit && (
            editMode ? (
              <div className="flex gap-2">
                <button onClick={saveStyle} className="flex items-center gap-1 h-8 px-3 bg-zinc-900 text-white rounded-md text-xs" data-testid="save-style-btn"><Check size={12} />Save</button>
                <button onClick={() => setEditMode(false)} className="h-8 px-3 border border-zinc-200 rounded-md text-xs"><X size={12} /></button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button onClick={downloadTechPack} className="flex items-center gap-1 h-8 px-3 border border-zinc-200 hover:bg-zinc-50 rounded-md text-xs transition-colors" data-testid="techpack-btn"><FileDown size={12} />Tech Pack PDF</button>
                <button onClick={() => setEditMode(true)} className="flex items-center gap-1 h-8 px-3 border border-zinc-200 hover:bg-zinc-50 rounded-md text-xs transition-colors" data-testid="edit-style-btn"><Pencil size={12} />Edit</button>
              </div>
            )
          )}
          {!canEdit && (
            <button onClick={downloadTechPack} className="flex items-center gap-1 h-8 px-3 border border-zinc-200 hover:bg-zinc-50 rounded-md text-xs transition-colors" data-testid="techpack-btn"><FileDown size={12} />Tech Pack PDF</button>
          )}
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Vertical tabs */}
        <aside className="w-36 shrink-0 bg-white border-r border-zinc-200 py-2">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${tab === t ? "bg-zinc-900 text-white font-medium" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"}`}
              data-testid={`tab-${t.toLowerCase()}`}>{t}</button>
          ))}
        </aside>

        <div className="flex-1 overflow-auto bg-zinc-50 p-5">
          {/* OVERVIEW */}
          {tab === "Overview" && (
            <div className="max-w-3xl space-y-5">
              <div className="bg-white border border-zinc-200 rounded-lg p-5">
                <h3 className="font-semibold text-zinc-900 mb-4 font-heading">Style Details</h3>
                {editMode ? (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Style Name"><Input value={editForm.style_name} onChange={e => setEditForm(f => ({ ...f, style_name: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Customer"><Input value={editForm.customer} onChange={e => setEditForm(f => ({ ...f, customer: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Brand"><Input value={editForm.brand} onChange={e => setEditForm(f => ({ ...f, brand: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Sub-Category"><Input value={editForm.sub_category} onChange={e => setEditForm(f => ({ ...f, sub_category: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Gender">
                      <Select value={editForm.gender} onValueChange={v => setEditForm(f => ({ ...f, gender: v }))}>
                        <SelectTrigger className="rounded-md h-9 border-zinc-200 mt-1"><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>{GENDERS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field label="Fit Type">
                      <Select value={editForm.fit_type} onValueChange={v => setEditForm(f => ({ ...f, fit_type: v }))}>
                        <SelectTrigger className="rounded-md h-9 border-zinc-200 mt-1"><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>{FIT_TYPES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field label="Fabric Composition" className="col-span-2"><Input value={editForm.fabric_composition} onChange={e => setEditForm(f => ({ ...f, fabric_composition: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Target FOB (USD)"><Input type="number" step="0.01" value={editForm.target_price} onChange={e => setEditForm(f => ({ ...f, target_price: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1 text-right font-mono" /></Field>
                    <Field label="Sample Status">
                      <Select value={editForm.sample_status} onValueChange={v => setEditForm(f => ({ ...f, sample_status: v }))}>
                        <SelectTrigger className="rounded-md h-9 border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>{SAMPLE_STATUSES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field label="Dev Start"><Input type="date" value={editForm.dev_start_date || ""} onChange={e => setEditForm(f => ({ ...f, dev_start_date: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Dev End"><Input type="date" value={editForm.dev_end_date || ""} onChange={e => setEditForm(f => ({ ...f, dev_end_date: e.target.value }))} className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Tags" className="col-span-2"><Input value={editForm.tags} onChange={e => setEditForm(f => ({ ...f, tags: e.target.value }))} placeholder="comma,separated,keywords" className="rounded-md h-9 border-zinc-200 mt-1" /></Field>
                    <Field label="Status">
                      <Select value={editForm.status} onValueChange={v => setEditForm(f => ({ ...f, status: v }))}>
                        <SelectTrigger className="rounded-md h-9 border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="draft">Draft</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="discontinued">Discontinued</SelectItem></SelectContent>
                      </Select>
                    </Field>
                    <Field label="Description" className="col-span-2"><Textarea value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))} rows={3} className="rounded-md border-zinc-200 resize-none mt-1" /></Field>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    {[
                      ["Style Number", style.style_no, true], ["Style Name", style.style_name],
                      ["Customer", style.customer || "—"], ["Brand", style.brand || "—"],
                      ["Season", style.season || "—"], ["Category", style.category || "—"],
                      ["Sub-Category", style.sub_category || "—"], ["Gender", style.gender || "—"],
                      ["Fit Type", style.fit_type || "—"],
                      ["Target FOB", style.target_price ? `$${parseFloat(style.target_price).toFixed(2)}` : "—"],
                      ["Sample Status", (style.sample_status || "—").replace(/_/g, " ")],
                      ["Status", style.status],
                      ["Dev Start", style.dev_start_date || "—"], ["Dev End", style.dev_end_date || "—"],
                    ].map(([label, value, mono]) => (
                      <div key={label}><p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">{label}</p><p className={`text-zinc-900 ${mono ? "font-mono font-bold" : ""}`}>{value}</p></div>
                    ))}
                    {style.fabric_composition && <div className="col-span-3"><p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">Fabric Composition</p><p className="text-zinc-700">{style.fabric_composition}</p></div>}
                    {style.tags && <div className="col-span-3"><p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">Tags</p>
                      <div className="flex gap-1.5 flex-wrap">{style.tags.split(",").map(t => t.trim()).filter(Boolean).map(t => (
                        <span key={t} className="text-xs bg-zinc-100 text-zinc-600 px-2 py-0.5 rounded-sm">{t}</span>
                      ))}</div>
                    </div>}
                    {style.description && <div className="col-span-3"><p className="text-xs text-zinc-400 uppercase tracking-widest mb-0.5">Description</p><p className="text-zinc-600 text-sm">{style.description}</p></div>}
                  </div>
                )}
              </div>

              {/* BOM Summary */}
              <div className="bg-white border border-zinc-200 rounded-lg p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-zinc-900 font-heading">BOM Summary</h3>
                  <span className="text-xs text-zinc-400">{bom.length} items · Total: ${totalBomCost.toFixed(2)}</span>
                </div>
                <div className="space-y-1">
                  {bom.slice(0, 5).map(b => (
                    <div key={b.id} className="flex items-center justify-between text-sm py-1.5 border-b border-zinc-50 last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs bg-zinc-100 text-zinc-500 px-1.5 py-0.5 rounded-sm font-mono uppercase">{b.section || b.item_type}</span>
                        <span className="text-zinc-700">{b.item_name}</span>
                        {b.placement && <span className="text-xs text-zinc-400">· {b.placement}</span>}
                      </div>
                      <span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium ${BOM_STATUS[b.status] || ""}`}>{b.status}</span>
                    </div>
                  ))}
                  {bom.length === 0 && <p className="text-zinc-400 text-sm text-center py-4">No BOM items yet</p>}
                </div>
              </div>
            </div>
          )}

          {/* VARIANTS TAB */}
          {tab === "Variants" && <VariantsPanel styleNo={styleNo} canEdit={canEdit} />}

          {/* MEASUREMENTS TAB */}
          {tab === "Measurements" && <MeasurementsPanel styleNo={styleNo} canEdit={canEdit} />}

          {/* BOM TAB */}
          {tab === "BOM" && (
            <div>
              <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
                <div>
                  <h3 className="font-semibold text-zinc-900 font-heading">Bill of Materials</h3>
                  <p className="text-zinc-400 text-xs mt-0.5">Grouped by section. Filter by color to view color-specific lines.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Select value={bomFilterSection} onValueChange={setBomFilterSection}>
                    <SelectTrigger className="h-8 px-3 rounded-md border-zinc-200 text-xs w-32" data-testid="bom-section-filter"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Sections</SelectItem>
                      {BOM_SECTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={bomFilterColor} onValueChange={setBomFilterColor}>
                    <SelectTrigger className="h-8 px-3 rounded-md border-zinc-200 text-xs w-32" data-testid="bom-color-filter"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Colors</SelectItem>
                      <SelectItem value="none">No Color</SelectItem>
                      {colors.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.color_code} — {c.color_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {canEdit && <button onClick={openBomNew} className="flex items-center gap-1.5 h-8 px-3 bg-zinc-900 text-white rounded-md text-xs" data-testid="add-bom-btn"><Plus size={12} />Add Item</button>}
                </div>
              </div>
              <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm" data-testid="bom-table">
                  <thead><tr className="border-b border-zinc-200 bg-zinc-50">{["Section", "Name", "Placement", "Color", "Supplier", "Cost", "Qty", "Cons.", "Waste%", "Unit", "Status", ""].map(h => <th key={h} className="text-left px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400">{h}</th>)}</tr></thead>
                  <tbody>
                    {filteredBom.length === 0 ? <tr><td colSpan={12} className="text-center py-10 text-zinc-400 text-sm">No BOM items match filters.</td></tr>
                    : filteredBom.map((b, i) => {
                      const col = b.color_id ? colorMap[b.color_id] : null;
                      return (
                        <tr key={b.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`bom-row-${b.id}`}>
                          <td className="px-3 py-2.5"><span className="text-xs font-mono bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded-sm uppercase">{b.section || b.item_type}</span></td>
                          <td className="px-3 py-2.5 font-medium text-zinc-900">{b.item_name}</td>
                          <td className="px-3 py-2.5 text-zinc-500 text-xs">{b.placement || "—"}</td>
                          <td className="px-3 py-2.5">
                            {col ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded-sm border border-zinc-200" style={{ background: col.hex_code || "#f4f4f5" }} />
                                <span className="font-mono text-xs text-zinc-700">{col.color_code}</span>
                              </span>
                            ) : <span className="text-zinc-300 text-xs">—</span>}
                          </td>
                          <td className="px-3 py-2.5 text-zinc-500">{b.supplier || "—"}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-700">{b.cost ? `$${b.cost}` : "—"}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-700">{b.quantity || "—"}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-700">{b.consumption_per_unit ?? "—"}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-700">{b.wastage_pct != null ? `${b.wastage_pct}%` : "—"}</td>
                          <td className="px-3 py-2.5 text-zinc-500">{b.unit || "—"}</td>
                          <td className="px-3 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-md font-medium ${BOM_STATUS[b.status] || ""}`}>{b.status}</span></td>
                          <td className="px-3 py-2.5">
                            {canEdit && <div className="flex gap-2">
                              <button onClick={() => openBomEdit(b)} className="text-zinc-400 hover:text-zinc-900" data-testid={`edit-bom-${b.id}`}><Pencil size={12} /></button>
                              <button onClick={() => deleteBom(b.id)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} /></button>
                            </div>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* COSTING TAB */}
          {tab === "Costing" && costing && (
            <CostingPanel costing={costing} canEdit={canCosting} onSave={saveCosting} />
          )}

          {/* ORDERS TAB */}
          {tab === "Orders" && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-zinc-900 font-heading">Orders ({orders.length})</h3>
                {canOrders && <button onClick={() => { setOrderForm({ customer: style.customer || "", order_date: "", planned_ship_date: "", ex_factory_date: "", destination: "", quantity: "", notes: "" }); setShowOrderModal(true); }} className="flex items-center gap-1.5 h-8 px-3 bg-zinc-900 text-white rounded-md text-xs" data-testid="add-order-btn"><Plus size={12} />New Order</button>}
              </div>
              <div className="space-y-2">
                {orders.length === 0 ? <div className="bg-white border border-zinc-200 rounded-lg p-8 text-center text-zinc-400 text-sm">No orders yet</div>
                : orders.map(o => (
                  <div key={o.id} className="bg-white border border-zinc-200 rounded-lg p-4 hover:border-zinc-400 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-900">{o.order_id}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${ORDER_STATUS_TAG[o.status] || "bg-zinc-100 text-zinc-600"}`}>{o.status}</span>
                      </div>
                      <Link to={`/orders/${o.id}`} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700" data-testid={`view-order-${o.id}`}><ExternalLink size={11} />View WIP</Link>
                    </div>
                    <div className="grid grid-cols-4 gap-3 text-xs text-zinc-500">
                      <span><span className="text-zinc-400 uppercase tracking-widest text-xs block mb-0.5">Customer</span>{o.customer}</span>
                      <span><span className="text-zinc-400 uppercase tracking-widest text-xs block mb-0.5">Qty</span>{o.quantity.toLocaleString()}</span>
                      <span><span className="text-zinc-400 uppercase tracking-widest text-xs block mb-0.5">Plan Ship</span>{o.planned_ship_date || "—"}</span>
                      <span><span className="text-zinc-400 uppercase tracking-widest text-xs block mb-0.5">Ex-Factory</span>{o.ex_factory_date || "—"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* HISTORY TAB */}
          {tab === "History" && (
            <div className="max-w-2xl">
              <h3 className="font-semibold text-zinc-900 mb-4 font-heading">Activity & Comments</h3>
              <form onSubmit={postComment} className="flex gap-2 mb-5">
                <Input value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment…" className="flex-1 rounded-md border-zinc-200 h-9 text-sm" data-testid="comment-input" />
                <button type="submit" className="h-9 px-4 bg-zinc-900 text-white rounded-md text-xs font-medium" data-testid="post-comment-btn">Post</button>
              </form>
              <div className="space-y-2">
                {history.map(h => (
                  <div key={h.id} className="bg-white border border-zinc-200 rounded-lg px-4 py-3" data-testid={`history-${h.id}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-zinc-700">{h.user?.name || "System"}</span>
                      <span className="text-xs bg-zinc-100 text-zinc-500 px-1.5 py-0.5 rounded-sm font-mono uppercase">{h.module}</span>
                      <span className="ml-auto text-xs text-zinc-400 font-mono">{new Date(h.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-sm text-zinc-700">{h.action}</p>
                  </div>
                ))}
                {history.length === 0 && <div className="text-center py-8 text-zinc-400 text-sm">No activity yet</div>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BOM Modal */}
      <Dialog open={showBomModal} onOpenChange={setShowBomModal}>
        <DialogContent className="max-w-xl rounded-lg" data-testid="bom-modal">
          <DialogHeader><DialogTitle className="font-heading">{editBom ? "Edit BOM Item" : "Add BOM Item"}</DialogTitle></DialogHeader>
          <form onSubmit={saveBom} className="space-y-3 mt-2">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Section *</Label>
                <Select value={bomForm.section} onValueChange={v => setBomForm(f => ({ ...f, section: v, item_type: v }))}>
                  <SelectTrigger className="rounded-md h-9 text-sm border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{BOM_SECTIONS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Item Name *</Label>
                <Input value={bomForm.item_name} onChange={e => setBomForm(f => ({ ...f, item_name: e.target.value }))} required className="rounded-md h-9 text-sm border-zinc-200 mt-1" data-testid="bom-item-name" />
              </div>
              <div className="col-span-2">
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Placement</Label>
                <Input value={bomForm.placement} onChange={e => setBomForm(f => ({ ...f, placement: e.target.value }))} placeholder="e.g. Center Front, Sleeve Hem" className="rounded-md h-9 text-sm border-zinc-200 mt-1" />
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Color</Label>
                <Select value={String(bomForm.color_id || "none")} onValueChange={v => setBomForm(f => ({ ...f, color_id: v === "none" ? "" : v }))}>
                  <SelectTrigger className="rounded-md h-9 text-sm border-zinc-200 mt-1"><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">All / None</SelectItem>
                    {colors.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.color_code} — {c.color_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Supplier</Label>
                <Input value={bomForm.supplier} onChange={e => setBomForm(f => ({ ...f, supplier: e.target.value }))} className="rounded-md h-9 text-sm border-zinc-200 mt-1" data-testid="bom-supplier" />
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Status</Label>
                <Select value={bomForm.status} onValueChange={v => setBomForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger className="rounded-md h-9 text-sm border-zinc-200 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="pending">Pending</SelectItem><SelectItem value="approved">Approved</SelectItem><SelectItem value="rejected">Rejected</SelectItem></SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit Cost ($)</Label>
                <Input value={bomForm.cost} onChange={e => setBomForm(f => ({ ...f, cost: e.target.value }))} type="number" step="0.0001" className="rounded-md h-9 text-sm border-zinc-200 mt-1 text-right font-mono" />
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Cons./Unit</Label>
                <Input value={bomForm.consumption_per_unit} onChange={e => setBomForm(f => ({ ...f, consumption_per_unit: e.target.value }))} type="number" step="0.0001" className="rounded-md h-9 text-sm border-zinc-200 mt-1 text-right font-mono" />
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Wastage %</Label>
                <Input value={bomForm.wastage_pct} onChange={e => setBomForm(f => ({ ...f, wastage_pct: e.target.value }))} type="number" step="0.01" className="rounded-md h-9 text-sm border-zinc-200 mt-1 text-right font-mono" />
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Order Qty</Label>
                <Input value={bomForm.quantity} onChange={e => setBomForm(f => ({ ...f, quantity: e.target.value }))} type="number" step="0.01" className="rounded-md h-9 text-sm border-zinc-200 mt-1 text-right font-mono" />
              </div>
              <div>
                <Label className="text-xs text-zinc-400 uppercase tracking-widest">Unit</Label>
                <Input value={bomForm.unit} onChange={e => setBomForm(f => ({ ...f, unit: e.target.value }))} placeholder="m, pcs, kg" className="rounded-md h-9 text-sm border-zinc-200 mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label>
              <Textarea value={bomForm.notes} onChange={e => setBomForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="rounded-md border-zinc-200 resize-none mt-1" />
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="h-9 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-bom-btn">{saving ? "Saving…" : editBom ? "Save" : "Add"}</button>
              <button type="button" onClick={() => setShowBomModal(false)} className="h-9 px-3 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Order Modal */}
      <Dialog open={showOrderModal} onOpenChange={setShowOrderModal}>
        <DialogContent className="max-w-md rounded-lg" data-testid="order-modal">
          <DialogHeader><DialogTitle className="font-heading">New Order for {style.style_no}</DialogTitle></DialogHeader>
          <form onSubmit={createOrder} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Customer *</Label><Input value={orderForm.customer} onChange={e => setOrderForm(f => ({ ...f, customer: e.target.value }))} required className="rounded-md h-8 text-sm border-zinc-200 mt-1" data-testid="order-customer-input" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Quantity *</Label><Input value={orderForm.quantity} onChange={e => setOrderForm(f => ({ ...f, quantity: e.target.value }))} required type="number" className="rounded-md h-8 text-sm border-zinc-200 mt-1 text-right font-mono" data-testid="order-qty-input" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Destination</Label><Input value={orderForm.destination} onChange={e => setOrderForm(f => ({ ...f, destination: e.target.value }))} placeholder="e.g. USA, EU" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Order Date</Label><Input value={orderForm.order_date} onChange={e => setOrderForm(f => ({ ...f, order_date: e.target.value }))} type="date" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Plan Ship Date</Label><Input value={orderForm.planned_ship_date} onChange={e => setOrderForm(f => ({ ...f, planned_ship_date: e.target.value }))} type="date" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Ex-Factory</Label><Input value={orderForm.ex_factory_date} onChange={e => setOrderForm(f => ({ ...f, ex_factory_date: e.target.value }))} type="date" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="h-8 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-order-btn">{saving ? "Creating…" : "Create Order"}</button>
              <button type="button" onClick={() => setShowOrderModal(false)} className="h-8 px-3 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, className, children }) {
  return (
    <div className={className}>
      <Label className="text-xs text-zinc-400 uppercase tracking-widest">{label}</Label>
      {children}
    </div>
  );
}

function CostingPanel({ costing, canEdit, onSave }) {
  const [form, setForm] = useState({ fabric_cost: costing?.fabric_cost || "", trim_cost: costing?.trim_cost || "", labor_cost: costing?.labor_cost || "", overhead_cost: costing?.overhead_cost || "", currency: costing?.currency || "USD", notes: costing?.notes || "" });
  const [saving, setSaving] = useState(false);
  const total = ["fabric_cost", "trim_cost", "labor_cost", "overhead_cost"].reduce((s, k) => s + (parseFloat(form[k]) || 0), 0);
  const handleSave = async () => { setSaving(true); await onSave(form); setSaving(false); };
  return (
    <div className="max-w-lg space-y-5">
      <div className="bg-white border border-zinc-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-zinc-900 font-heading">Costing Breakdown</h3>
          {canEdit && <button onClick={handleSave} disabled={saving} className="flex items-center gap-1 h-8 px-3 bg-zinc-900 text-white rounded-md text-xs" data-testid="save-costing-btn"><Save size={12} />{saving ? "Saving…" : "Save"}</button>}
        </div>
        {[["Fabric Cost", "fabric_cost"], ["Trim Cost", "trim_cost"], ["Labor Cost", "labor_cost"], ["Overhead Cost", "overhead_cost"]].map(([label, key]) => (
          <div key={key} className="flex items-center justify-between py-2.5 border-b border-zinc-100 last:border-0">
            <span className="text-sm text-zinc-700">{label}</span>
            {canEdit ? (
              <Input value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} type="number" step="0.01" className="w-32 h-7 text-right text-sm font-mono border-zinc-200 rounded-md" />
            ) : (
              <span className="font-mono text-sm text-zinc-900">{form[key] ? `${form.currency} ${parseFloat(form[key]).toFixed(2)}` : "—"}</span>
            )}
          </div>
        ))}
        <div className="flex items-center justify-between pt-3 mt-1">
          <span className="font-semibold text-zinc-900">Total Cost</span>
          <span className="font-mono text-lg font-bold text-zinc-900" data-testid="total-cost">{form.currency} {total.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
