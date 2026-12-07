"use server";
import { redirect } from "next/navigation";

export async function exportStudents(formData) {
  const format = String(formData.get("format") || "csv");
  redirect(`/reports/export?type=students&format=${format}`);
}

export async function exportFees(formData) {
  const format = String(formData.get("format") || "csv");
  redirect(`/reports/export?type=fees&format=${format}`);
}

export async function exportExpenses() {
  redirect(`/reports/export?type=expenses&format=csv`);
}

export async function exportAll() {
  redirect(`/reports/export?type=all&format=json`);
}
