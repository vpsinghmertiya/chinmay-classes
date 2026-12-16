"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function login(formData) {
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") || "").trim(),
    password: String(formData.get("password") || ""),
  });
  if (error) {
    console.error("[LOGIN AUTH ERROR]", {
      message: error.message,
      status: error.status,
      code: error.code,
    });
    redirect("/login?error=" + encodeURIComponent("Invalid email or password"));
  }
  redirect("/");
}

export async function logout() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

