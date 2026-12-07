import { createClient } from "@/lib/supabase/server";

function toCSV(rows) {
  if (!rows || rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}

function fileResponse(content, filename, mimeType) {
  return new Response(content, {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export async function GET(request) {
  const supabase = createClient();
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "students";
  const format = searchParams.get("format") || "csv";
  const stamp = new Date().toISOString().slice(0, 10);

  if (type === "students") {
    const { data } = await supabase.from("students").select("*").order("name");
    if (format === "json") return fileResponse(JSON.stringify(data || [], null, 2), `students_export_${stamp}.json`, "application/json");
    return fileResponse(toCSV(data || []), `students_export_${stamp}.csv`, "text/csv");
  }

  if (type === "fees") {
    const { data } = await supabase.from("fee_payments").select("*, students(name)").order("paid_on", { ascending: false });
    if (format === "json") return fileResponse(JSON.stringify(data || [], null, 2), `fees_export_${stamp}.json`, "application/json");
    const rows = (data || []).map((p) => ({
      receipt_number: p.receipt_number,
      date: p.paid_on,
      student: p.students?.name,
      amount: p.amount,
      advance: p.advance_amount,
      method: p.method,
      note: p.note,
    }));
    return fileResponse(toCSV(rows), `fees_export_${stamp}.csv`, "text/csv");
  }

  if (type === "expenses") {
    const { data, error } = await supabase.from("expenses").select("*").order("expense_date", { ascending: false });
    const rows = error ? [] : data || [];
    return fileResponse(toCSV(rows), `expenses_export_${stamp}.csv`, "text/csv");
  }

  if (type === "all") {
    const [students, fees, dues, allocs, attendance, topics, tests] = await Promise.all([
      supabase.from("students").select("*"),
      supabase.from("fee_payments").select("*"),
      supabase.from("monthly_dues").select("*"),
      supabase.from("payment_allocations").select("*"),
      supabase.from("attendance").select("*"),
      supabase.from("topics").select("*"),
      supabase.from("tests").select("*"),
    ]);
    const backup = {
      exported_at: new Date().toISOString(),
      students: students.data || [],
      fee_payments: fees.data || [],
      monthly_dues: dues.data || [],
      payment_allocations: allocs.data || [],
      attendance: attendance.data || [],
      topics: topics.data || [],
      tests: tests.data || [],
    };
    return fileResponse(JSON.stringify(backup, null, 2), `full_backup_${stamp}.json`, "application/json");
  }

  return new Response("Unknown export type", { status: 400 });
}
