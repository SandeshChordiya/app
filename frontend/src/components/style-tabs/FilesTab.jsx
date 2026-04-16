import { useState, useEffect, useRef } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload, Download, Trash2, FileText, Image, File, FileArchive } from "lucide-react";

const API_URL = process.env.REACT_APP_BACKEND_URL;

function getFileIcon(mimeType) {
  if (!mimeType) return File;
  if (mimeType.startsWith("image/")) return Image;
  if (mimeType.includes("pdf")) return FileText;
  if (mimeType.includes("zip") || mimeType.includes("tar")) return FileArchive;
  return FileText;
}

function formatSize(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FilesTab({ styleId, canEdit }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [entityType, setEntityType] = useState("style");
  const fileRef = useRef();

  useEffect(() => {
    client.get(`/styles/${styleId}/files`).then(r => setFiles(r.data)).catch(() => {});
  }, [styleId]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("entity_type", entityType);
      const res = await client.post(`/styles/${styleId}/files`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFiles(f => [res.data, ...f]);
    } catch (e) { console.error(e); }
    setUploading(false);
    fileRef.current.value = "";
  };

  const handleDelete = async (fileId) => {
    if (!window.confirm("Delete this file?")) return;
    await client.delete(`/files/${fileId}`);
    setFiles(f => f.filter(x => x.id !== fileId));
  };

  return (
    <div className="p-6" data-testid="files-tab">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-zinc-900 font-heading">Files & Attachments</h3>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Select value={entityType} onValueChange={setEntityType}>
              <SelectTrigger className="h-8 text-xs rounded-sm border-zinc-200 w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="style">Style</SelectItem>
                <SelectItem value="techpack">Tech Pack</SelectItem>
                <SelectItem value="sample">Sample</SelectItem>
              </SelectContent>
            </Select>
            <input ref={fileRef} type="file" onChange={handleUpload} className="hidden" data-testid="file-input" />
            <Button onClick={() => fileRef.current?.click()} size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs gap-1.5" disabled={uploading} data-testid="upload-file-btn">
              <Upload size={12} strokeWidth={2} />{uploading ? "Uploading..." : "Upload"}
            </Button>
          </div>
        )}
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        {files.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-zinc-400" data-testid="empty-files">
            <Upload size={24} strokeWidth={1} className="mb-2 text-zinc-300" />
            <p className="text-sm">No files uploaded yet</p>
            {canEdit && <p className="text-xs mt-1">Click "Upload" to attach files</p>}
          </div>
        ) : (
          <table className="w-full text-sm" data-testid="files-table">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50">
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400">File</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400">Type</th>
                <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400">Size</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400">Uploaded</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {files.map((file, idx) => {
                const FileIcon = getFileIcon(file.mime_type);
                return (
                  <tr key={file.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${idx % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`file-row-${file.id}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FileIcon size={14} className="text-zinc-400 shrink-0" strokeWidth={1.5} />
                        <span className="text-zinc-900 font-medium truncate max-w-xs">{file.original_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-zinc-500 text-xs">{file.entity_type}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-500">{formatSize(file.size)}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{new Date(file.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 justify-end">
                        <a href={`${API_URL}/api/files/download/${file.id}`} download={file.original_name} className="text-zinc-400 hover:text-zinc-900 transition-colors" data-testid={`download-file-${file.id}`} onClick={e => e.stopPropagation()}>
                          <Download size={13} strokeWidth={1.5} />
                        </a>
                        {canEdit && (
                          <button onClick={() => handleDelete(file.id)} className="text-zinc-400 hover:text-red-500 transition-colors" data-testid={`delete-file-${file.id}`}>
                            <Trash2 size={13} strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
