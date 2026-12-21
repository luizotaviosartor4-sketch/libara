import { redirect } from "next/navigation";
import { SETTINGS_PERMISSIONS } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { SETTINGS_SECTIONS } from "./sections";

export default async function SettingsIndex() {
  const session = await requireStaff(SETTINGS_PERMISSIONS);
  const first = SETTINGS_SECTIONS.find((s) => session.permissions.includes(s.permission));
  redirect(first?.href ?? "/admin/sem-permissao");
}
