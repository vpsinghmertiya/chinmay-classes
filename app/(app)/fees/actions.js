"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

function encodeErr(e) { return encodeURIComponent(e); }

// ---- PAYMENTS ----
export async function addPayment(studentId, month, formData) {
  const supabase = createClient();
  const amount = Number(formData.get("amount"));
  const advanceAmount = Number(formData.get("advance_amount") || 0);
  const method = String(formData.get("method") || "cash");
  const back = `/fees?month=${month}`;
  if (!(amount > 0)) redirect(back + "&error=" + encodeURIComponent("Enter amount > 0"));
  if (!(advanceAmount >= 0)) redirect(back + "&error=" + encodeURIComponent("Advance amount cannot be negative"));

  const { data: cfg } = await supabase.from("fee_config").select("receipt_prefix, receipt_next_number").single();
  const prefix = cfg?.receipt_prefix || "RCPT";
  const nextNum = cfg?.receipt_next_number || 1;
  const receiptNumber = `${prefix}${String(nextNum).padStart(6, "0")}`;

  const { error } = await supabase.from("fee_payments").insert({
    student_id: studentId,
    fee_month: month + "-01",
    amount,
    advance_amount: advanceAmount,
    paid_on: String(formData.get("paid_on") || "") || todayIST(),
    method,
    note: String(formData.get("note") || "").trim() || null,
    receipt_number: receiptNumber,
  });
  if (error) redirect(`/fees?month=${month}&error=` + encodeURIComponent(error.message));

  await supabase.from("fee_config").update({ receipt_next_number: nextNum + 1 }).eq("id", 1);

  // Auto-allocate payment
  const { data: payment } = await supabase.from("fee_payments").select("id").eq("receipt_number", receiptNumber).single();
  if (payment) await allocatePayment(payment.id);

  revalidatePath("/fees");
  revalidatePath("/");
  redirect(back);
}

// Allocate payment to oldest dues first
// Allocate payment to oldest dues first
// Allocate payment to oldest dues first
export async function allocatePayment(paymentId) {
  const supabase = createClient();
  const { data: payment } = await supabase.from("fee_payments").select("*").eq("id", paymentId).single();
  if (!payment) return;

  const remainingInitial = payment.amount - (payment.advance_amount || 0);

  // Handle advance amount
  if ((payment.advance_amount || 0) > 0) {
    const dueMonth = new Date(payment.paid_on);
    dueMonth.setDate(1);
    dueMonth.setHours(0, 0, 0, 0);
    const dueMonthStr = dueMonth.toISOString().slice(0, 10);
    const { error } = await supabase.from("monthly_dues").upsert({
      student_id: payment.student_id,
      due_month: dueMonthStr,
      amount: payment.advance_amount,
      status: 'advance'
    }, { onConflict: 'student_id,due_month' });
  }

  let remaining = remainingInitial;

  // Allocate to oldest unpaid/partial/overdue dues
  const { data: dues } = await supabase
    .from("monthly_dues")
    .select("*")
    .eq("student_id", payment.student_id)
    .in("status", ["unpaid", "partial", "overdue"])
    .order("due_month", { ascending: true });

  for (const due of (dues || [])) {
    if (remaining <= 0) break;
    if (due.status === "unpaid") {
      if (remaining >= due.amount) {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: due.amount });
        await supabase.from("monthly_dues").update({ status: "paid" }).eq("id", due.id);
        remaining -= due.amount;
      } else {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: remaining });
        await supabase.from("monthly_dues").update({ status: "partial" }).eq("id", due.id);
        remaining = 0;
      }
    } else if (due.status === "partial") {
      const { data: allocs } = await supabase.from("payment_allocations").select("amount").eq("monthly_due_id", due.id);
      const paidSoFar = (allocs || []).reduce((a, b) => a + Number(b.amount), 0);
      const remainingDue = Number(due.amount) - paidSoFar;
      if (remaining >= remainingDue) {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: remainingDue });
        await supabase.from("monthly_dues").update({ status: "paid" }).eq("id", due.id);
        remaining -= remainingDue;
      } else {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: remaining });
        remaining = 0;
      }
    }
    if (remaining <= 0) break;
  }

  // Remaining becomes advance for next month
  if (remaining > 0) {
    const nextMonth = new Date(payment.paid_on);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const nextMonthStr = nextMonth.toISOString().slice(0, 7) + "-01";
    await supabase.from("monthly_dues").upsert({
      student_id: payment.student_id,
      due_month: nextMonthStr,
      amount: remaining,
      status: "advance"
    }, { onConflict: "student_id,due_month" });
  }

  revalidatePath("/fees");
  revalidatePath("/");
}
export async function allocatePayment(paymentId) {
  const supabase = createClient();
  const { data: payment } = await supabase.from("fee_payments").select("*").eq("id", paymentId).single();
  if (!payment) return;

  const remainingInitial = payment.amount - (payment.advance_amount || 0);

  // Handle advance amount
  if ((payment.advance_amount || 0) > 0) {
    const dueMonth = new Date(payment.paid_on);
    dueMonth.setDate(1);
    dueMonth.setHours(0, 0, 0, 0);
    const dueMonthStr = dueMonth.toISOString().slice(0, 10);
    const { error } = await supabase.from("monthly_dues").upsert({
      student_id: payment.student_id,
      due_month: dueMonthStr,
      amount: payment.advance_amount,
      status: 'advance'
    }, { onConflict: 'student_id,due_month' });
  }

  let remaining = remainingInitial;

  // Allocate to oldest unpaid/partial/overdue dues
  const { data: dues } = await supabase
    .from("monthly_dues")
    .select("*")
    .eq("student_id", payment.student_id)
    .in("status", ["unpaid", "partial", "overdue"])
    .order("due_month", { ascending: true });

  for (const due of (dues || [])) {
    if (remaining <= 0) break;
    if (due.status === "unpaid") {
      if (remaining >= due.amount) {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: due.amount });
        await supabase.from("monthly_dues").update({ status: "paid" }).eq("id", due.id);
        remaining -= due.amount;
      } else {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: remaining });
        await supabase.from("monthly_dues").update({ status: "partial" }).eq("id", due.id);
        remaining = 0;
      }
    } else if (due.status === "partial") {
      // For simplicity, treat partial as needing remaining balance
      const { data: allocs } = await supabase.from("payment_allocations").select("amount").eq("monthly_due_id", due.id);
      const paidSoFar = (allocs || []).reduce((a, b) => a + Number(b.amount), 0);  // Note: (a, b) not (a, a)
      const remainingDue = Number(due.amount) - paidSoFar;
      if (remaining >= remainingDue) {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: remainingDue });
        await supabase.from("monthly_dues").update({ status: "paid" }).eq("id", due.id);
        remaining -= remainingDue;
      } else {
        await supabase.from("payment_allocations").insert({ payment_id: payment.id, monthly_due_id: due.id, amount: remaining });
        remaining = 0;
      }
    }
    if (remaining <= 0) break;
  }

  // Remaining becomes advance for next month
  if (remaining > 0) {
    const nextMonth = new Date(payment.paid_on);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const nextMonthStr = nextMonth.toISOString().slice(0, 7) + "-01";
    await supabase.from("monthly_dues").upsert({
      student_id: payment.student_id,
      due_month: nextMonthStr,
      amount: remaining,
      status: "advance"
    }, { onConflict: "student_id,due_month" });
  }

  revalidatePath("/fees");
  revalidatePath("/");
}

  // Remaining becomes advance for next month
  if (remaining > 0) {
    const nextMonth = new Date(payment.paid_on);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const nextMonthStr = nextMonth.toISOString().slice(0, 7) + "-01";
    await supabase.from("monthly_dues").upsert({
      student_id: payment.student_id,
      due_month: nextMonthStr,
      amount: remaining,
      status: "advance"
    }, { onConflict: "student_id,due_month" });
  }

  revalidatePath("/fees");
  revalidatePath("/");
}

export async function deletePayment(paymentId, month) {
  const supabase = createClient();
  const { data: payment } = await supabase.from("fee_payments").select("*").eq("id", paymentId).single();
  if (!payment) return redirect(`/fees?error=Payment not found`);

  // Reverse allocations
  const { data: allocations } = await supabase.from("payment_allocations").select("*").eq("payment_id", paymentId);
  for (const alloc of (allocations || [])) {
    const { data: due } = await supabase.from("monthly_dues").select("*").eq("id", alloc.monthly_due_id).single();
    if (due) {
      // Recalculate due status based on remaining allocations
      const { data: otherAllocs } = await supabase.from("payment_allocations")
        .select("amount").eq("monthly_due_id", alloc.monthly_due_id).neq("payment_id", paymentId);
      const otherPaid = (otherAllocs || []).reduce((a, b) => a + Number(b.amount), 0);
      let newStatus = "unpaid";
      if (otherPaid >= due.amount) newStatus = "paid";
      else if (otherPaid > 0) newStatus = "partial";
      await supabase.from("monthly_dues").update({ status: newStatus }).eq("id", alloc.monthly_due_id);
    }
    await supabase.from("payment_allocations").delete().eq("id", alloc.id);
  }

  // Handle advance reversal
  if (payment.advance_amount > 0) {
    const dueMonth = new Date(payment.paid_on).toISOString().slice(0, 7) + "-01";
    const { data: advDue } = await supabase.from("monthly_dues").select("*").eq("student_id", payment.student_id).eq("due_month", dueMonth).eq("status", "advance").single();
    if (advDue) {
      const newAmt = Number(advDue.amount) - payment.advance_amount;
      if (newAmt <= 0) {
        await supabase.from("monthly_dues").delete().eq("id", advDue.id);
      } else {
        await supabase.from("monthly_dues").update({ amount: newAmt }).eq("id", advDue.id);
      }
    }
  }

  await supabase.from("fee_payments").delete().eq("id", paymentId);
  revalidatePath("/fees");
  revalidatePath("/");
  redirect(`/fees?month=${month}`);
}

// Generate receipt PDF
export async function printReceipt(paymentId) {
  const supabase = createClient();
  const { data: payment } = await supabase.from("fee_payments")
    .select("*, students(name, classes(name))")
    .eq("id", paymentId).single();
  if (!payment) return { error: "Payment not found" };

  const { data: cfg } = await supabase.from("fee_config").select("receipt_prefix").single();
  const prefix = cfg?.receipt_prefix || "RCPT";

  // Store receipt for re-printing
  const receiptData = {
    receipt_number: payment.receipt_number || `${cfg?.receipt_prefix || "RCPT"}${String(Date.now()).slice(-6)}`,
    date: payment.paid_on,
    student: payment.students?.name,
    class: payment.students?.classes?.name,
    amount: payment.amount,
    advance: payment.advance_amount,
    method: payment.method,
    note: payment.note,
  };

  await supabase.from("receipts").upsert({
    payment_id: payment.id,
    receipt_number: payment.receipt_number || `RCPT${Date.now().toString().slice(-6)}`,
    receipt_data: receiptData,
    generated_by: (await supabase.auth.getUser()).data.user?.id,
  }, { onConflict: "payment_id" });

  // Return HTML for printing
  const html = `
    <!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @page { margin: 1cm; } body { font-family: system-ui, sans-serif; }
      .receipt { border: 1px solid #ccc; padding: 20px; max-width: 400px; margin: 0 auto; }
      .header { text-align: center; border-bottom: 2px solid #1f4fd8; padding-bottom: 10px; margin-bottom: 20px; }
      .row { display: flex; justify-content: space-between; margin: 8px 0; }
      .label { color: #666; } .value { font-weight: bold; }
      .total { border-top: 2px solid #111; padding-top: 10px; font-size: 1.2em; }
    </style></head><body>
    <div class="receipt">
      <div class="header"><h1>CHINMAY CLASSES</h1><p>Fee Receipt</p></div>
      <div class="row"><span class="label">Receipt #:</span><span class="value">${payment.receipt_number || "—"}</span></div>
      <div class="row"><span class="label">Date:</span><span class="value">${payment.paid_on}</span></div>
      <div class="row"><span class="label">Student:</span><span class="value">${payment.students?.name || "—"}</span></div>
      <div class="row"><span class="label">Class:</span><span class="value">${payment.students?.classes?.name || "—"}</span></div>
      <div class="row"><span class="label">Mode:</span><span class="value">${payment.method}</span></div>
      <div class="row total"><span class="label">Amount Paid:</span><span class="value">₹${Number(payment.amount).toLocaleString("en-IN")}</span></div>
      ${payment.advance_amount ? `<div class="row"><span class="label">Advance:</span><span class="value">₹${payment.advance_amount}</span></div>` : ""}
      <div class="row"><span class="label">Note:</span><span class="value">${payment.note || "—"}</span></div>
      <hr style="margin:20px 0"><p style="text-align:center;color:#666;font-size:0.9em">Thank you!</p>
    </div></body></html>
  `;
  return { html };
}

export async function reversePayment(paymentId, month) {
  const supabase = createClient();
  const { data: payment } = await supabase.from("fee_payments").select("*").eq("id", paymentId).single();
  if (!payment) return { error: "Payment not found" };

  const reason = "Manual reversal"; // In real UI, prompt for reason
  await supabase.from("payment_reversals").insert({
    payment_id: paymentId,
    original_amount: payment.amount,
    reversal_amount: payment.amount,
    reason,
    reversed_by: (await supabase.auth.getUser()).data.user?.id,
    allocations_reversed: { /* snapshot logic here */ }
  });

  // Reverse allocations (same logic as deletePayment)
  const { data: allocations } = await supabase.from("payment_allocations").select("*").eq("payment_id", payment.id);
  for (const alloc of (allocations || [])) {
    const { data: due } = await supabase.from("monthly_dues").select("*").eq("id", alloc.monthly_due_id).single();
    if (due) {
      const { data: otherAllocs } = await supabase.from("payment_allocations")
        .select("amount").eq("monthly_due_id", alloc.monthly_due_id).neq("payment_id", payment.id);
      const otherPaid = (otherAllocs || []).reduce((a, b) => a + Number(b.amount), 0);
      let newStatus = "unpaid";
      if (otherPaid >= due.amount) newStatus = "paid";
      else if (otherPaid > 0) newStatus = "partial";
      await supabase.from("monthly_dues").update({ status: newStatus }).eq("id", alloc.monthly_due_id);
    }
    await supabase.from("payment_allocations").delete().eq("id", alloc.id);
  }

  // Advance reversal
  if (payment.advance_amount > 0) {
    const dueMonth = new Date(payment.paid_on).toISOString().slice(0, 7) + "-01";
    const { data: advDue } = await supabase.from("monthly_dues").select("*")
      .eq("student_id", payment.student_id)
      .eq("due_month", dueMonth)
      .eq("status", "advance")
      .single();
    if (advDue) {
      const newAmt = Number(advDue.amount) - payment.advance_amount;
      if (newAmt <= 0) await supabase.from("monthly_dues").delete().eq("id", advDue.id);
      else await supabase.from("monthly_dues").update({ amount: newAmt }).eq("id", advDue.id);
    }
  }

  await supabase.from("fee_payments").delete().eq("id", paymentId);
  revalidatePath("/fees");
  return { ok: true };
}

// Generate monthly dues for a month
export async function generateDues(formData) {
  const supabase = createClient();
  const month = formData.get("month") || todayIST().slice(0, 7) + "-01";
  const { error } = await supabase.rpc("generate_monthly_dues", { target_month: month });
  if (error) return { error: error.message };
  revalidatePath("/fees");
  revalidatePath("/");
  return { ok: true };
}

export async function updateFeeConfig(formData) {
  const supabase = createClient();
  const due_day = Number(formData.get("due_day"));
  const receipt_prefix = String(formData.get("receipt_prefix") || "RCPT");
  const receipt_next_number = Number(formData.get("receipt_next_number"));
  const advance_allowed = formData.get("advance_allowed") === "on";
  const { error } = await supabase.from("fee_config").update({
    due_day, receipt_prefix, receipt_next_number, advance_allowed
  }).eq("id", 1);
  if (error) return { error: error.message };
  revalidatePath("/fees");
  return { ok: true };
}
