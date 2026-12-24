import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/auth/permissions";

const GROUPS: { label: string; roles: StaffRole[] }[] = [
  { label: "Diretoria", roles: ["ceo", "coo", "cco"] },
  { label: "Equipe", roles: ["manager", "sales", "sdr", "closer", "inventory", "finance"] },
  { label: "Sistema", roles: ["admin"] },
];

export function RoleOptions({ allowed }: { allowed: readonly StaffRole[] }) {
  return GROUPS.map((g) => {
    const roles = g.roles.filter((r) => allowed.includes(r));
    return roles.length > 0 && (
      <optgroup key={g.label} label={g.label}>
        {roles.map((r) => <option key={r} value={r}>{STAFF_ROLE_LABEL[r]}</option>)}
      </optgroup>
    );
  });
}

