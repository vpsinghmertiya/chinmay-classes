"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

export async function addPayment(studentId, month, formData) {
  const supabase = createClient();
  const amount = Number(formData.get("amount"));
  const method = String(formData.get("method") || "cash");
  const back = `/fees?month=${month}`;
  if (!(amount > 0)) redirect(back + "&error=" + encodeURIComponent("Enter an amount greater than 0"));
  if (!["cash", "upi", "other"].includes(method)) redirect(back + "&error=" + encodeURIComponent("Invalid method"));
  const { error } = await supabase.from("fee_payments").insert({
    student_id: studentId, fee_month: month + "-01", amount, method,
    paid_on: String(formData.get("paid_on") || "") || todayIST(),
    note: String(formData.get("note") || "").trim() || null,
  });
  if (error) redirect(back + "&error=" + encodeURIComponent(error.message));
  revalidatePath("/fees"); revalidatePath("/"); revalidatePath(`/students/${studentId}`);
  redirect(back);
}

export async function deletePayment(paymentId, month) {
  const supabase = createClient();
  await supabase.from("fee_payments").delete().eq("id", paymentId);
  revalidatePath("/fees"); revalidatePath("/");
  redirect(`/fees?month=${month}`);
}
