import { useState, useRef } from "react";
import client from "@/api/client";
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertTriangle, ShoppingBag, Package, Layers } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const IMPORTERS = [
  {
    id: "styles",
    label: "Styles",
    icon: Package,
    description: "Bulk-create styles with all metadata (gender, fit, target price, dev dates, etc.). Style numbers are auto-generated per row from the season column.",
    endpoint: "/imports/styles",
    template: "/imports/styles/template",
    fields: ["style_name *", "season *", "customer", "brand", "category", "sub_category", "gender", "fit_type", "fabric_composition", "target_price", "sample_status", "dev_start_date", "dev_end_date", "tags", "description", "image_url", "status"],
    resultKey: "style_nos",
  },
  {
    id: "orders",
    label: "Orders",
    icon: ShoppingBag,
    description: "Create production orders against existing styles. Each row gets auto-numbered (ORD-{YEAR}-NNN) and is wired to the default stage template.",
    endpoint: "/imports/orders",
    template: "/imports/orders/template",
    fields: ["style_no *", "customer *", "quantity *", "order_date", "planned_ship_date", "ex_factory_date", "destination", "notes"],
    resultKey: "order_ids",
  },
  {
    id: "bom",
    label: "BOM Lines",
    icon: Layers,
    description: "Add BOM lines to existing styles. If color_code is provided, it must exist on the style (add colors first via Variants tab).",
    endpoint: "/imports/bom",
    template: "/imports/bom/template",
    fields: ["style_no *", "section", "item_name *", "placement", "color_code", "supplier", "cost", "quantity", "consumption_per_unit", "wastage_pct", "unit", "status", "notes"],
    resultKey: null,
  },
];

export default function Imports() {
  const { user } = useAuth();
  const canImport = ["admin", "designer", "merchandiser"].includes(user?.role);
  const [activeId, setActiveId] = useState("styles");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();

  const active = IMPORTERS.find(i => i.id === activeId);

  const downloadTemplate = async () => {
    const res = await client.get(active.template, { responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url; a.download = `${active.id}_import_template.xlsx`; a.click();
    URL.revokeObjectURL(url);
  };

  const onUpload = async (file) => {
    if (!file) return;
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await client.post(active.endpoint, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(res.data);
    } catch (e) {
      setResult({ created: 0, skipped: 0, errors: [{ row: "-", field: "_upload", message: e.userMessage || e.response?.data?.detail || "Upload failed" }] });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  if (!canImport) {
    return <div className="p-6 max-w-3xl mx-auto text-zinc-500 text-sm">You don't have permission to import data.</div>;
  }

  return (
    <div className="p-6 max-w-5xl mx-auto" data-testid="imports-page">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-900 font-heading">Bulk Import</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Upload xlsx files to create styles, orders, or BOM lines in bulk. Download the template first, fill it in, then upload.</p>
      </div>

      <div className="flex gap-1 mb-5 border-b border-zinc-200">
        {IMPORTERS.map(imp => {
          const Icon = imp.icon;
          const isActive = imp.id === activeId;
          return (
            <button key={imp.id} onClick={() => { setActiveId(imp.id); setResult(null); }}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm border-b-2 -mb-px transition-colors ${isActive ? "border-zinc-900 text-zinc-900 font-medium" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}
              data-testid={`import-tab-${imp.id}`}>
              <Icon size={14} />{imp.label}
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-zinc-200 rounded-lg p-6 mb-5">
        <p className="text-zinc-600 text-sm mb-4">{active.description}</p>

        <div className="flex items-center gap-3 mb-5">
          <button onClick={downloadTemplate} className="flex items-center gap-1.5 h-9 px-4 border border-zinc-200 hover:bg-zinc-50 rounded-md text-sm transition-colors" data-testid={`download-template-${active.id}`}>
            <Download size={14} />Download Template
          </button>
          <span className="text-xs text-zinc-400">Blank xlsx with all column headers + 1 example row</span>
        </div>

        {/* Drop / pick zone */}
        <label className="block border-2 border-dashed border-zinc-200 rounded-lg p-8 text-center hover:border-zinc-400 hover:bg-zinc-50/50 transition-colors cursor-pointer"
          data-testid={`upload-zone-${active.id}`}>
          <input ref={fileRef} type="file" accept=".xlsx,.xlsm" className="hidden"
            onChange={e => onUpload(e.target.files?.[0])} disabled={busy} />
          {busy ? (
            <div className="flex items-center justify-center gap-2 text-zinc-500">
              <div className="w-4 h-4 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" />
              <span className="text-sm">Processing…</span>
            </div>
          ) : (
            <>
              <Upload size={28} className="mx-auto mb-2 text-zinc-400" strokeWidth={1.5} />
              <p className="text-sm font-medium text-zinc-900 mb-1">Click to upload {active.label} xlsx</p>
              <p className="text-xs text-zinc-400">or drag-and-drop here</p>
            </>
          )}
        </label>

        <details className="mt-4 text-xs text-zinc-500">
          <summary className="cursor-pointer hover:text-zinc-900 font-medium">Expected columns</summary>
          <div className="mt-2 flex flex-wrap gap-1">
            {active.fields.map(f => <span key={f} className="font-mono bg-zinc-100 text-zinc-700 px-1.5 py-0.5 rounded text-xs">{f}</span>)}
          </div>
        </details>
      </div>

      {result && (
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden" data-testid="import-result">
          <div className="px-5 py-3 border-b border-zinc-100 flex items-center justify-between">
            <h3 className="font-semibold text-zinc-900 text-sm font-heading">Import Result</h3>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 text-emerald-700"><CheckCircle2 size={12} />{result.created} created</span>
              {result.skipped > 0 && <span className="flex items-center gap-1 text-amber-700"><AlertTriangle size={12} />{result.skipped} skipped</span>}
            </div>
          </div>

          {result.errors?.length > 0 && (
            <div className="px-5 py-4 border-b border-zinc-100">
              <p className="text-xs text-zinc-500 mb-2 font-semibold uppercase tracking-widest">Errors</p>
              <div className="space-y-1.5 max-h-60 overflow-auto">
                {result.errors.map((e, i) => (
                  <div key={i} className="flex items-start gap-3 text-xs bg-red-50 border border-red-100 rounded-md px-3 py-2" data-testid={`import-error-${i}`}>
                    <span className="font-mono text-red-600 font-bold shrink-0">Row {e.row}</span>
                    <span className="text-zinc-500 font-mono">{e.field}</span>
                    <span className="text-zinc-700">{e.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result[active.resultKey]?.length > 0 && (
            <div className="px-5 py-4">
              <p className="text-xs text-zinc-500 mb-2 font-semibold uppercase tracking-widest">Created {active.resultKey?.replace(/_/g, " ")}</p>
              <div className="flex flex-wrap gap-1">
                {result[active.resultKey].map(id => (
                  <span key={id} className="font-mono text-xs bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded">{id}</span>
                ))}
              </div>
            </div>
          )}

          {result.created === 0 && (!result.errors || result.errors.length === 0) && (
            <div className="px-5 py-8 text-center text-zinc-400 text-sm">No data rows found in the uploaded file.</div>
          )}
        </div>
      )}

      <div className="mt-6 bg-zinc-50 border border-zinc-200 rounded-lg p-4 text-xs text-zinc-500 flex gap-2 items-start">
        <FileSpreadsheet size={14} className="text-zinc-400 mt-0.5 shrink-0" />
        <div>
          <p className="font-medium text-zinc-700 mb-0.5">Import tips</p>
          <ul className="list-disc list-inside space-y-0.5 mt-1">
            <li>Row 1 must be the header row matching the template column names.</li>
            <li>Date columns accept ISO format (YYYY-MM-DD) or native Excel dates.</li>
            <li>Failed rows do NOT block subsequent rows — fix and re-upload only those rows.</li>
            <li>Style numbers are auto-generated; do not include a style_no column in the Styles importer.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
