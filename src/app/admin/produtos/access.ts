import "server-only";
import { can } from "@/lib/auth/session";

/** Mesma regra da política product_costs_select no banco. */
export const seesCost = (session: Parameters<typeof can>[0]) => can(session, "inventory.read") || can(session, "finance.read") || can(session, "pricing.write");
