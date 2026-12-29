import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={signOutAction}>
      <button type="submit" className={className ?? "inline-flex items-center gap-2 rounded-lg px-3 py-2 pointer-coarse:py-3 text-sm text-neutral-600 hover:bg-neutral-100"}>
        <LogOut className="h-4 w-4" /> Sair
      </button>
    </form>
  );
}
