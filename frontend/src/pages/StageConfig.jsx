import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Plus, Trash2, GripVertical, Save } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Default expected days for a new stage — avoids magic number in JSX. */
const DEFAULT_STAGE_DAYS = 7;
const STAGE_ICON_SIZE = 11;

export default function StageConfig() {
  const [templates, setTemplates] = useState([]);
  const [selected, setSelected] = useState(null);
  const [stages, setStages] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const load = useCallback(async () => {
    const r = await client.get("/stage-templates");
    setTemplates(r.data);
    if (!selected && r.data.length > 0) { setSelected(r.data[0]); setStages(r.data[0].stages || []); }
  }, [selected]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const selectTemplate = (t) => { setSelected(t); setStages(t.stages || []); };

  const moveStage = (idx, dir) => {
    const next = [...stages];
    const swap = idx + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    next.forEach((s, i) => s.order = i + 1);
    setStages(next);
  };

  const updateStage = (idx, key, val) => {
    const next = [...stages];
    next[idx] = { ...next[idx], [key]: val };
    setStages(next);
  };

  const addStage = () => {
    setStages(s => [...s, { name: "New Stage", order: s.length + 1, is_required: true, expected_days: DEFAULT_STAGE_DAYS }]);
  };

  const removeStage = (idx) => {
    const next = stages.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i + 1 }));
    setStages(next);
  };

  const saveTemplate = async () => {
    if (!selected) return;
    setSaving(true);
    setSaveError(false);
    setSaveSuccess(false);
    try {
      await client.put(`/stage-templates/${selected.id}`, { stages });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      load();
    } catch {
      setSaveError(true);
    }
    setSaving(false);
  };

  const createTemplate = async (e) => {
    e.preventDefault();
    await client.post("/stage-templates", { template_name: newName, stages: [], is_default: false });
    setShowModal(false); setNewName(""); load();
  };

  const deleteTemplate = async (id) => {
    if (!window.confirm("Delete this template?")) return;
    try { await client.delete(`/stage-templates/${id}`); load(); }
    catch (e) { alert(e.userMessage || "Cannot delete default template"); }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto" data-testid="stage-config-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 font-heading">Stage Configuration</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Manage production workflow stage templates</p>
        </div>
        <button onClick={() => setShowModal(true)} className="flex items-center gap-1.5 h-9 px-4 bg-zinc-900 text-white rounded-md text-sm font-medium" data-testid="new-template-btn">
          <Plus size={14} />New Template
        </button>
      </div>

      <div className="flex gap-5">
        {/* Template list */}
        <div className="w-52 shrink-0 space-y-1.5">
          {templates.map(t => (
            <div key={t.id} className={`flex items-center justify-between px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${selected?.id === t.id ? "bg-zinc-900 text-white border-zinc-900" : "bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-700"}`}
              onClick={() => selectTemplate(t)} data-testid={`template-${t.id}`}>
              <div>
                <p className="text-sm font-medium">{t.template_name}</p>
                {t.is_default && <p className="text-xs text-zinc-400">Default</p>}
              </div>
              {!t.is_default && (
                <button onClick={e => { e.stopPropagation(); deleteTemplate(t.id); }} className={`${selected?.id === t.id ? "text-zinc-500 hover:text-red-300" : "text-zinc-300 hover:text-red-500"}`} data-testid={`delete-template-${t.id}`}>
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Stage editor */}
        {selected && (
          <div className="flex-1">
            <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200">
                <div>
                  <h3 className="font-semibold text-zinc-900 font-heading">{selected.template_name} — {stages.length} stages</h3>
                  {saveSuccess && <p className="text-xs text-emerald-600 mt-0.5" data-testid="save-success">Saved successfully</p>}
                  {saveError && <p className="text-xs text-red-600 mt-0.5" data-testid="save-error">Save failed — please try again</p>}
                </div>
                <div className="flex gap-2">
                  <button onClick={addStage} className="flex items-center gap-1 h-7 px-3 border border-zinc-200 hover:bg-zinc-50 rounded-md text-xs" data-testid="add-stage-btn"><Plus size={11} />Add Stage</button>
                  <button onClick={saveTemplate} disabled={saving} className="flex items-center gap-1 h-7 px-3 bg-zinc-900 text-white rounded-md text-xs" data-testid="save-template-btn"><Save size={11} />{saving ? "Saving…" : "Save"}</button>
                </div>
              </div>
              <table className="w-full text-sm" data-testid="stages-config-table">
                <thead><tr className="border-b border-zinc-200 bg-zinc-50">
                  {["", "#", "Stage Name", "Required", "Expected Days", ""].map(h => <th key={h} className="text-left px-3 py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-400">{h}</th>)}
                </tr></thead>
                <tbody>
                  {stages.map((stage, idx) => (
                    <tr key={`${stage.name}-${idx}`} className="border-b border-zinc-100 hover:bg-zinc-50" data-testid={`stage-config-${idx}`}>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-col gap-0.5">
                          <button onClick={() => moveStage(idx, -1)} disabled={idx === 0} className="text-zinc-300 hover:text-zinc-700 disabled:opacity-20 text-xs">▲</button>
                          <button onClick={() => moveStage(idx, 1)} disabled={idx === stages.length - 1} className="text-zinc-300 hover:text-zinc-700 disabled:opacity-20 text-xs">▼</button>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-zinc-400">{stage.order}</td>
                      <td className="px-3 py-2.5">
                        <Input value={stage.name} onChange={e => updateStage(idx, "name", e.target.value)} className="h-7 text-sm rounded-md border-zinc-200 font-medium" />
                      </td>
                      <td className="px-3 py-2.5">
                        <input type="checkbox" checked={stage.is_required} onChange={e => updateStage(idx, "is_required", e.target.checked)} className="w-4 h-4 rounded border-zinc-300" />
                      </td>
                      <td className="px-3 py-2.5">
                        <Input value={stage.expected_days} onChange={e => updateStage(idx, "expected_days", parseInt(e.target.value) || 0)} type="number" className="h-7 text-sm rounded-md border-zinc-200 w-20 text-right font-mono" />
                      </td>
                      <td className="px-3 py-2.5">
                        <button onClick={() => removeStage(idx)} className="text-zinc-300 hover:text-red-500"><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-sm rounded-lg" data-testid="new-template-modal">
          <DialogHeader><DialogTitle className="font-heading">New Template</DialogTitle></DialogHeader>
          <form onSubmit={createTemplate} className="space-y-3 mt-2">
            <div><Label className="text-xs text-zinc-400 uppercase tracking-widest">Template Name *</Label><Input value={newName} onChange={e => setNewName(e.target.value)} required placeholder="e.g. Quick Turnaround Workflow" className="rounded-md h-9 border-zinc-200 mt-1" /></div>
            <div className="flex gap-2 pt-1">
              <button type="submit" className="h-8 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="create-template-btn">Create</button>
              <button type="button" onClick={() => setShowModal(false)} className="h-8 px-3 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
