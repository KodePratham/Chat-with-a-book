"use client";

import { useState, DragEvent } from "react";

export default function Home() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isConfigured, setIsConfigured] = useState(false);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type === "application/pdf") {
      setPdfFile(file);
    } else {
      alert("Please drop a valid PDF file.");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setPdfFile(file);
  };

  if (!isConfigured) {
    return (
      <main className="flex min-h-screen items-center justify-center p-4">
        <div className="mac-window w-full max-w-md">
          <div className="brushed-metal h-8 flex items-center px-4 border-b border-slate-400">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[#ff5f56] border border-[#e0443e]"></div>
              <div className="w-3 h-3 rounded-full bg-[#ffbd2e] border border-[#dea123]"></div>
              <div className="w-3 h-3 rounded-full bg-[#27c93f] border border-[#1aab29]"></div>
            </div>
            <span className="flex-1 text-center text-xs font-bold text-slate-600 mr-10">
              PDF Import Assistant
            </span>
          </div>

          <div className="p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="text-5xl drop-shadow-md">📂</div>
              <h1 className="text-xl font-bold text-slate-700">
                Load your Book
              </h1>
              <p className="text-xs text-slate-500 uppercase tracking-widest">
                Drag & Drop to Begin
              </p>
            </div>

            <div
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className="mac-recessed group relative flex h-40 flex-col items-center justify-center border-2 border-dashed border-slate-400 transition-colors hover:bg-slate-200"
            >
              <input
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {pdfFile ? (
                <div className="text-center">
                  <span className="text-3xl">📄</span>
                  <p className="mt-2 text-xs font-bold text-blue-600 truncate max-w-[200px]">
                    {pdfFile.name}
                  </p>
                </div>
              ) : (
                <div className="text-center opacity-40 group-hover:opacity-60">
                  <span className="text-3xl">📥</span>
                  <p className="mt-2 text-[10px] font-bold text-slate-600">
                    DROP PDF HERE
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-center gap-4 pt-2">
              <button
                onClick={() => setPdfFile(null)}
                className="aqua-button !from-slate-300 !to-slate-500 !text-slate-800"
              >
                Clear
              </button>
              <button
                disabled={!pdfFile}
                onClick={() => pdfFile && setIsConfigured(true)}
                className={`aqua-button ${!pdfFile ? "opacity-50 grayscale cursor-not-allowed" : ""}`}
              >
                Initialize
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="flex w-64 flex-col brushed-metal border-r border-slate-400">
        <div className="h-12 flex items-center px-6 border-b border-slate-400">
          <span className="text-sm font-bold text-slate-700">📖 Library</span>
        </div>
        <div className="flex-1 p-4">
          <div className="w-full rounded-lg border border-slate-400 bg-white/80 p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="text-xl">📄</span>
              <div className="overflow-hidden">
                <p className="text-[10px] font-bold text-slate-700 truncate">
                  {pdfFile?.name}
                </p>
                <p className="text-[8px] text-slate-500 uppercase">Current Volume</p>
              </div>
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-slate-400">
          <button
            onClick={() => setIsConfigured(false)}
            className="text-xs font-bold text-slate-600 hover:text-blue-600"
          >
            🚪 Eject Document
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <section className="flex flex-1 flex-col bg-white">
        <header className="h-12 flex items-center justify-between px-8 brushed-metal border-b border-slate-400">
          <h2 className="text-xs font-bold text-slate-600 italic">
            Untitled Document
          </h2>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_5px_#3b82f6]"></div>
            <span className="text-[10px] font-bold text-slate-500 uppercase">
              Aqua Active
            </span>
          </div>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#f5f5f5]">
          <div className="max-w-sm space-y-4">
            <div className="text-7xl opacity-80">🖥️</div>
            <h3 className="text-lg font-bold text-slate-700">
              Ready for Processing
            </h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Please insert a document into the library to begin the analytical
              process.
            </p>
          </div>
        </div>

        <div className="p-6 brushed-metal border-t border-slate-400">
          <div className="mx-auto max-w-3xl flex gap-3">
            <input
              type="text"
              placeholder="Enter command..."
              className="mac-input flex-1"
            />
            <button className="aqua-button">Send</button>
          </div>
        </div>
      </section>
    </main>
  );
}
