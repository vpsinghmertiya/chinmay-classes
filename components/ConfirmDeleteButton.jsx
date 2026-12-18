"use client";

export default function ConfirmDeleteButton({ action }) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm("Delete this weekly test and all its saved marks? This cannot be undone.")) {
          event.preventDefault();
        }
      }}
    >
      <button type="submit" className="btn btn--outline btn--sm">
        Delete this weekly test
      </button>
    </form>
  );
}