import React, { useState, useRef } from "react";
import { 
  FileText, 
  Files, 
  Scissors, 
  FileType, 
  Upload, 
  Download, 
  CheckCircle2, 
  X, 
  Loader2, 
  ChevronRight,
  FileSpreadsheet
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Tool = "split" | "merge" | "word" | "excel";

interface FileWithStatus {
  file: File;
  id: string;
  status: "pending" | "processing" | "success" | "error";
  resultUrl?: string;
}

export default function App() {
  const [activeTool, setActiveTool] = useState<Tool>("split");
  const [files, setFiles] = useState<FileWithStatus[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pageRange, setPageRange] = useState("1-3"); // For split
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files).map(f => ({
        file: f,
        id: Math.random().toString(36).substr(2, 9),
        status: "pending" as const
      }));
      setFiles(prev => [...prev, ...newFiles]);
    }
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const processFiles = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);

    try {
      if (activeTool === "split") {
        const fileToSplit = files[0];
        const formData = new FormData();
        formData.append("pdf", fileToSplit.file);
        
        // Parse "1-3, 5" into [{start: 1, end: 3}, 5]
        const rangeArr = pageRange.split(",").map(part => {
          const val = part.trim();
          if (val.includes("-")) {
            const [start, end] = val.split("-").map(Number);
            return { start, end };
          }
          return Number(val);
        });
        formData.append("pages", JSON.stringify(rangeArr));

        const res = await fetch("/api/split", { method: "POST", body: formData });
        if (!res.ok) throw new Error("Split failed");
        
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        setFiles(prev => prev.map(f => f.id === fileToSplit.id ? { ...f, status: "success", resultUrl: url } : f));
      } 
      else if (activeTool === "merge") {
        const formData = new FormData();
        files.forEach(f => formData.append("pdfs", f.file));

        const res = await fetch("/api/merge", { method: "POST", body: formData });
        if (!res.ok) throw new Error("Merge failed");

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        // Mark all as success and provide one result
        setFiles(prev => prev.map(f => ({ ...f, status: "success", resultUrl: url })));
      }
      else {
        // Word or Excel conversion
        for (const fileObj of files) {
          const formData = new FormData();
          formData.append("pdf", fileObj.file);
          
          const endpoint = activeTool === "word" ? "/api/convert/word" : "/api/convert/excel";
          const res = await fetch(endpoint, { method: "POST", body: formData });
          if (!res.ok) throw new Error("Conversion failed");

          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          setFiles(prev => prev.map(f => f.id === fileObj.id ? { ...f, status: "success", resultUrl: url } : f));
        }
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred during processing.");
    } finally {
      setIsProcessing(false);
    }
  };

  const getToolTitle = () => {
    switch (activeTool) {
      case "split": return "Split PDF Pages";
      case "merge": return "Merge PDFs";
      case "word": return "PDF to Word";
      case "excel": return "PDF to Excel";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center p-4 md:p-8">
      {/* Header */}
      <header className="w-full max-w-5xl flex justify-between items-center mb-12">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
            <FileType size={28} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">PDF Converter <span className="text-blue-600">Pro</span></h1>
            <p className="text-sm text-slate-500 font-medium">Enterprise PDF Management</p>
          </div>
        </div>
      </header>

      <main className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-4 gap-8">
        {/* Sidebar Tools */}
        <div className="md:col-span-1 space-y-2">
          {[
            { id: "split", icon: Scissors, label: "Split PDF", color: "hover:bg-amber-50 hover:text-amber-600", active: "bg-amber-100 text-amber-700 border-amber-200" },
            { id: "merge", icon: Files, label: "Merge PDFs", color: "hover:bg-blue-50 hover:text-blue-600", active: "bg-blue-100 text-blue-700 border-blue-200" },
            { id: "word", icon: FileText, label: "To Word", color: "hover:bg-indigo-50 hover:text-indigo-600", active: "bg-indigo-100 text-indigo-700 border-indigo-200" },
            { id: "excel", icon: FileSpreadsheet, label: "To Excel", color: "hover:bg-emerald-50 hover:text-emerald-600", active: "bg-emerald-100 text-emerald-700 border-emerald-200" },
          ].map((tool) => (
            <button
              key={tool.id}
              onClick={() => {
                setActiveTool(tool.id as Tool);
                setFiles([]);
              }}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-medium border border-transparent text-slate-600",
                activeTool === tool.id ? tool.active : tool.color
              )}
            >
              <tool.icon size={20} />
              {tool.label}
              {activeTool === tool.id && <ChevronRight size={16} className="ml-auto" />}
            </button>
          ))}
        </div>

        {/* Main Workspace */}
        <div className="md:col-span-3 space-y-6">
          <motion.div 
            key={activeTool}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-panel rounded-2xl p-6 md:p-8"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-slate-800">{getToolTitle()}</h2>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Step 1: Upload</span>
            </div>

            {/* Dropzone */}
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="pdf-preview-card cursor-pointer group"
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                multiple={activeTool === "merge"}
                accept=".pdf"
              />
              <div className="flex flex-col items-center text-center gap-4">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 transition-colors group-hover:bg-blue-100 group-hover:text-blue-600">
                  <Upload size={32} />
                </div>
                <div>
                  <p className="text-lg font-medium text-slate-700">Click or drag & drop to upload</p>
                  <p className="text-sm text-slate-400">PDF files only. Max 50MB per file.</p>
                </div>
              </div>
            </div>

            {/* Tool specific options */}
            {activeTool === "split" && files.length > 0 && (
              <div className="mt-6 p-4 bg-slate-50 rounded-xl border border-slate-100">
                <label className="block text-sm font-semibold text-slate-700 mb-2">Page Selection</label>
                <input 
                  type="text" 
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder="e.g. 1-3, 5, 8-10"
                  className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all font-mono text-sm"
                />
                <p className="text-xs text-slate-400 mt-2">Enter page numbers or ranges separated by commas.</p>
              </div>
            )}

            {/* File List */}
            <AnimatePresence>
              {files.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-8 space-y-3"
                >
                  <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest pl-1">Documents ({files.length})</h3>
                  {files.map((f) => (
                    <div key={f.id} className="flex items-center justify-between p-4 bg-white rounded-xl border border-slate-100 shadow-sm transition-all hover:shadow-md">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400">
                          <FileType size={20} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-700 truncate max-w-[200px] md:max-w-xs">{f.file.name}</p>
                          <p className="text-xs text-slate-400">{(f.file.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {f.status === "success" && f.resultUrl && (
                          <a 
                            href={f.resultUrl} 
                            download={activeTool === "merge" ? "merged.pdf" : `processed_${f.file.name.replace(".pdf", "")}${activeTool === "word" ? ".docx" : activeTool === "excel" ? ".xlsx" : ".pdf"}`}
                            className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          >
                            <Download size={20} />
                          </a>
                        )}
                        {f.status === "success" && <CheckCircle2 size={20} className="text-emerald-500" />}
                        <button 
                          onClick={() => removeFile(f.id)}
                          className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                        >
                          <X size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action Footer */}
            <div className="mt-8 pt-6 border-t border-slate-100 flex justify-end gap-4">
              <button 
                onClick={() => setFiles([])}
                className="px-6 py-2 rounded-xl font-semibold text-slate-500 hover:bg-slate-100 transition-colors"
              >
                Clear
              </button>
              <button 
                onClick={processFiles}
                disabled={files.length === 0 || isProcessing}
                className={cn(
                  "px-8 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg",
                  files.length === 0 ? "bg-slate-200 text-slate-400 cursor-not-allowed" : "bg-blue-600 text-white hover:bg-blue-700 shadow-blue-200"
                )}
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    Start Processing
                    <ChevronRight size={20} />
                  </>
                )}
              </button>
            </div>
          </motion.div>

          <footer className="text-center text-slate-400 text-xs">
            PDF Converter Pro &copy; 2026. Secure, Serverless Processing. No files are stored permanently.
          </footer>
        </div>
      </main>
    </div>
  );
}
