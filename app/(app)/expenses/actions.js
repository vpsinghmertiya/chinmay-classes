"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

export async function addExpense(formData) {
  const supabase = createClient();
  const category = String(formData.get("category") || "").trim();
  const amount = Number(formData.get("amount"));
  const expenseDate = String(formData.get("expense_date") || "") || todayIST();
  const method = String(formData.get("payment_method") || "cash");
  const description = String(formData.get("description") || "").trim();
  const back = `/expenses?month=${expenseDate.slice(0, 7)}`;

  if (!category) redirect(back + "&error=" + encodeURIComponent("Category required"));
  if (!(amount > 0)) redirect(back + "&error=" + encodeURIComponent("Amount must be > 0"));
  if (!["cash", "upi", "bank", "other"].includes(method)) redirect(back + "&error=" + encodeURIComponent("Invalid method"));

  const { error } = await supabase.from("expenses").insert({
    category, amount, expense_date: expenseDate, payment_method: method, description,
  });
  if (error) redirect(back + "&error=" + encodeURIComponent(error.message));

  revalidatePath("/expenses");
  redirect(back);
}

export async function deleteExpense(expenseId) {
  const supabase = createClient();
  await supabase.from("expenses").delete().eq("id", expenseId);
  revalidatePath("/expenses");
  redirect("/expenses");
}
