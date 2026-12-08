"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import PdfSheet from "./PdfSheet";
import { paginate } from "@/lib/pdfLayout";
import { createClient } from "@/lib/supabase/client";
import { approveWithPdf, savePdfPaths } from "@/app/(app)/worksheets/actions";

async function renderPdf(container) {
  if (document.fonts?.ready) await document.fonts.ready;
  const html2canvas = (await import("html2canvas")).default;
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  const pages = container.querySelectorAll("[data-pdf-page]");
  for (let i = 0; i < pages.length; i++) {
    const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
    if (i > 0) pdf.addPage();
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  }
  return pdf.output("blob");
}

export default function WorksheetPdfTools({ w, meta, questions }) {
  const router = useRouter();
  const sRef = useRef(null);
  const kRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const pages = paginate(questions, !!meta.note);
  const fname = (suffix) => `${meta.studentName}_${meta.subjectName}_${meta.date}${suffix}.pdf`.replace(/[^\w.\-\u0900-\u097F]+/g, "_");

  async function run(label, fn) {
    setBusy(label); setMsg("");
    try { await fn(); } catch (e) { setMsg("Error: " + (e?.message || "something went wrong")); }
    setBusy("");
  }
  const download = (blob, name) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  };
  const view = (answers) => run("Preparing PDF…", async () => {
    const win = window.open("", "_blank");
    try {
      const blob = await renderPdf(answers ? kRef.current : sRef.current);
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url; else download(blob, fname(answers ? "_key" : ""));
    } catch (e) { win?.close(); throw e; }
  });
  const dl = (answers) => run("Preparing PDF…", async () => download(await renderPdf(answers ? kRef.current : sRef.current), fname(answers ? "_AnswerKey" : "")));

  async function storeBoth() {
    const supabase = createClient();
    const base = `${w.student_id}/${w.id}`;
    const up = async (blob, name) => {
      const path = `${base}-${name}.pdf`;
      const { error } = await supabase.storage.from("pdfs").upload(path, blob, { contentType: "application/pdf", upsert: true });
      if (error) throw new Error("Upload failed: " + error.message);
      return path;
    };
    const pdfPath = await up(await renderPdf(sRef.current), "worksheet");
    const keyPath = await up(await renderPdf(kRef.current), "answer-key");
    return { pdfPath, keyPath };
  }
  const approve = () => run("Creating PDF and saving… (up to a minute)", async () => {
    const { pdfPath, keyPath } = await storeBoth();
    const r = await approveWithPdf(w.id, pdfPath, keyPath);
    if (r?.error) throw new Error(r.error);
    router.refresh();
  });
  const saveOnly = () => run("Creating PDF and saving…", async () => {
    const { pdfPath, keyPath } = await storeBoth();
    const r = await savePdfPaths(w.id, pdfPath, keyPath);
    if (r?.error) throw new Error(r.error);
    router.refresh();
  });
  const openSaved = (path) => run("Opening…", async () => {
    const win = window.open("", "_blank");
    const { data, error } = await createClient().storage.from("pdfs").createSignedUrl(path, 300);
    if (error) { win?.close(); throw new Error(error.message); }
    if (win) win.location.href = data.signedUrl;
  });

  const b = { disabled: !!busy };
  return (
    <div className="card">
      <h2>PDF</h2>
      <div className="row">
        <button className="btn sec" {...b} onClick={() => view(false)}>View / Print</button>
        <button className="btn sec" {...b} onClick={() => dl(false)}>Download PDF</button>
        <button className="btn sec" {...b} onClick={() => dl(true)}>Download answer key</button>
      </div>
      {w.status === "draft" && <div style={{ marginTop: 12 }}><button className="btn" {...b} onClick={approve}>Approve &amp; assign (saves PDF)</button></div>}
      {w.status !== "draft" && !w.pdf_path && <div style={{ marginTop: 12 }}><button className="btn" {...b} onClick={saveOnly}>Save PDF to student's history</button></div>}
      {w.pdf_path && (
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn sec" {...b} onClick={() => openSaved(w.pdf_path)}>Open saved PDF</button>
          {w.answer_key_path && <button className="btn sec" {...b} onClick={() => openSaved(w.answer_key_path)}>Open saved answer key</button>}
        </div>
      )}
      {busy && <p className="muted">⏳ {busy}</p>}
      {msg && <div className="err">{msg}</div>}
      <div aria-hidden style={{ position: "absolute", left: -10000, top: 0 }}>
        <div ref={sRef}><PdfSheet pages={pages} meta={meta} answers={false} /></div>
        <div ref={kRef}><PdfSheet pages={pages} meta={meta} answers={true} /></div>
      </div>
    </div>
  );
}
