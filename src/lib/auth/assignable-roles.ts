import "server-only";
import { createClient } from "@/lib/supabase/server";
import { STAFF_ROLES, type StaffRole } from "./permissions";

/** Perfis que a pessoa logada pode atribuir (regra única: can_assign_role, no banco). */
export async function assignableRoles(): Promise<StaffRole[]> {
  const supabase = await createClient();
  const results = await Promise.all(STAFF_ROLES.map((p_role) => supabase.rpc("can_assign_role", { p_role })));
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return STAFF_ROLES.filter((_, i) => results[i]!.data === true);
}
