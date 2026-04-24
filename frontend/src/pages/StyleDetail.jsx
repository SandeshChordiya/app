import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import client from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Pencil, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import OverviewTab from "@/components/style-tabs/OverviewTab";
import TechPackTab from "@/components/style-tabs/TechPackTab";
import MaterialsTab from "@/components/style-tabs/MaterialsTab";
import CostingTab from "@/components/style-tabs/CostingTab";
import SamplesTab from "@/components/style-tabs/SamplesTab";
import TimelineTab from "@/components/style-tabs/TimelineTab";
import VendorsTab from "@/components/style-tabs/VendorsTab";
import FilesTab from "@/components/style-tabs/FilesTab";
import CommentsTab from "@/components/style-tabs/CommentsTab";
import ActivityTab from "@/components/style-tabs/ActivityTab";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "techpack", label: "Tech Pack" },
  { id: "materials", label: "Materials" },
  { id: "costing", label: "Costing" },
  { id: "samples", label: "Samples" },
  { id: "timeline", label: "Timeline" },
  { id: "vendors", label: "Vendors" },
  { id: "files", label: "Files" },
  { id: "comments", label: "Comments" },
  { id: "activity", label: "Activity" },
];

const STATUS_COLORS = {
  draft: "bg-zinc-100 text-zinc-600",
  active: "bg-emerald-50 text-emerald-700",
  archived: "bg-red-50 text-red-600",
};

export default function StyleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [style, setStyle] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [editStatus, setEditStatus] = useState(false);
  const [newStatus, setNewStatus] = useState("");

  useEffect(() => {
    client.get(`/styles/${id}`)
      .then(r => { setStyle(r.data); setNewStatus(r.data.status); })
      .catch(() => navigate("/dashboard"))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  // Memoize to avoid re-running filter+join on every render.
  const styleMeta = useMemo(
    () => [style.category, style.season].filter(Boolean).join(" · "),
    [style?.category, style?.season]
  );

  const canEdit = ["admin", "designer", "merchandiser"].includes(user?.role);

  const handleStatusSave = async () => {
    try {
      const res = await client.put(`/styles/${id}`, { status: newStatus });
      setStyle(res.data);
      setEditStatus(false);
    } catch (e) { console.error(e); }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-zinc-400 text-sm" data-testid="style-loading">
      Loading style...
    </div>
  );

  if (!style) return null;

  const tabContent = { overview: OverviewTab, techpack: TechPackTab, materials: MaterialsTab, costing: CostingTab, samples: SamplesTab, timeline: TimelineTab, vendors: VendorsTab, files: FilesTab, comments: CommentsTab, activity: ActivityTab };
  const ActiveComponent = tabContent[activeTab];

  return (
    <div className="h-full flex flex-col" data-testid="style-detail-page">
      {/* Style Header */}
      <div className="bg-white border-b border-zinc-200 px-6 py-4">
        <button onClick={() => navigate("/dashboard")} className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900 text-xs mb-3 transition-colors">
          <ArrowLeft size={12} strokeWidth={1.5} />
          Back to Library
        </button>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="font-mono text-xs text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-sm" data-testid="style-number">
                {style.style_number}
              </span>
              {editStatus ? (
                <div className="flex items-center gap-1.5">
                  <Select value={newStatus} onValueChange={setNewStatus}>
                    <SelectTrigger className="h-6 text-xs rounded-sm border-zinc-200 w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                  <button onClick={handleStatusSave} className="text-emerald-600 hover:text-emerald-700"><Check size={14} /></button>
                  <button onClick={() => setEditStatus(false)} className="text-zinc-400 hover:text-zinc-600"><X size={14} /></button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${STATUS_COLORS[style.status] || "bg-zinc-100 text-zinc-600"}`} data-testid="style-status">
                    {style.status}
                  </span>
                  {canEdit && (
                    <button onClick={() => setEditStatus(true)} className="text-zinc-300 hover:text-zinc-600 ml-1">
                      <Pencil size={11} strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              )}
            </div>
            <h1 className="text-xl font-bold text-zinc-950 font-heading" data-testid="style-name">{style.name}</h1>
              {styleMeta && <p className="text-zinc-500 text-xs mt-0.5">{styleMeta}</p>}
          </div>
        </div>
      </div>

      {/* Main content with vertical tab layout */}
      <div className="flex flex-1 min-h-0">
        {/* Vertical Tab Sidebar */}
        <aside className="w-44 shrink-0 bg-white border-r border-zinc-200 flex flex-col py-2" data-testid="style-tab-sidebar">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`text-left px-4 py-2.5 text-sm transition-all duration-150 ${
                activeTab === tab.id
                  ? "bg-zinc-950 text-white font-medium"
                  : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
              }`}
              data-testid={`tab-${tab.id}`}
            >
              {tab.label}
            </button>
          ))}
        </aside>

        {/* Tab Content */}
        <div className="flex-1 overflow-auto bg-zinc-50 animate-fade-in" data-testid={`tab-content-${activeTab}`}>
          <ActiveComponent styleId={id} style={style} canEdit={canEdit} onStyleUpdate={setStyle} />
        </div>
      </div>
    </div>
  );
}
