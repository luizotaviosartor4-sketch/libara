export function ruleStatus(r: { active: boolean; starts_at: string | null; ends_at: string | null }): { label: string; tone: "green" | "amber" | "red" | "neutral" } {
  const now = Date.now();
  if (!r.active) return { label: "Inativa", tone: "neutral" };
  if (r.ends_at && new Date(r.ends_at).getTime() <= now) return { label: "Encerrada", tone: "red" };
  if (r.starts_at && new Date(r.starts_at).getTime() > now) return { label: "Agendada", tone: "amber" };
  return { label: "Em vigor", tone: "green" };
}
