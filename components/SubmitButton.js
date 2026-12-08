"use client";
import { useFormStatus } from "react-dom";

export default function SubmitButton({ children, pendingText = "Working… please wait", disabled, className = "btn" }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending || disabled} style={pending ? { opacity: 0.7 } : undefined}>
      {pending ? "⏳ " + pendingText : children}
    </button>
  );
}
