import { useState, useEffect } from "react";
import client from "@/api/client";
import { Activity, Plus, Edit, Trash } from "lucide-react";

const ACTION_CONFIG = {
  CREATE: { color: "text-emerald-600", bg: "bg-emerald-50", icon: Plus, label: "Created" },
  UPDATE: { color: "text-blue-600", bg: "bg-blue-50", icon: Edit, label: "Updated" },
  DELETE: { color: "text-red-600", bg: "bg-red-50", icon: Trash, label: "Deleted" },
};

export default function ActivityTab({ styleId }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client.get(`/styles/${styleId}/activity`, { params: { limit: 100 } })
      .then(r => setLogs(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [styleId]);

  return (
    <div className="p-6" data-testid="activity-tab">
      <div className="flex items-center gap-2 mb-5">
        <Activity size={16} className="text-zinc-400" strokeWidth={1.5} />
        <h3 className="font-semibold text-zinc-900 font-heading">Activity Log ({logs.length})</h3>
      </div>

      {loading ? (
        <div className="text-center py-10 text-zinc-400 text-sm">Loading activity...</div>
      ) : logs.length === 0 ? (
        <div className="text-center py-10 text-zinc-400 text-sm" data-testid="empty-activity">
          No activity recorded yet
        </div>
      ) : (
        <div className="space-y-1" data-testid="activity-list">
          {logs.map((log, idx) => {
            const cfg = ACTION_CONFIG[log.action] || ACTION_CONFIG.UPDATE;
            const Icon = cfg.icon;
            return (
              <div key={log.id} className="flex items-start gap-3 py-3 border-b border-zinc-100 last:border-0 animate-fade-in" style={{ animationDelay: `${idx * 20}ms` }} data-testid={`activity-${log.id}`}>
                <div className={`w-6 h-6 rounded-sm flex items-center justify-center shrink-0 mt-0.5 ${cfg.bg}`}>
                  <Icon size={11} className={cfg.color} strokeWidth={2} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-medium text-zinc-900">{log.user?.name || "User"}</span>
                    <span className={`text-xs font-medium ${cfg.color}`}>{cfg.label}</span>
                    <span className="text-sm text-zinc-600">{log.entity_type.replace(/_/g, " ")}</span>
                  </div>
                  {log.new_values && Object.keys(log.new_values).length > 0 && (
                    <div className="mt-1 text-xs text-zinc-400 font-mono bg-zinc-50 rounded-sm px-2 py-1 inline-block max-w-full overflow-hidden text-ellipsis">
                      {Object.entries(log.new_values).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                    </div>
                  )}
                </div>
                <span className="text-xs text-zinc-400 shrink-0 tabular-nums">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
