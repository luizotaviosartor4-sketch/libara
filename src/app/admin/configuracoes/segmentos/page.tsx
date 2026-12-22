import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { SegmentsManager } from "./segments-manager";

export const metadata: Metadata = { title: "Segmentos" };

export default async function SegmentsPage() {
  await requireStaff("segments.write");
  const supabase = await createClient();
  const { data, error } = await supabase.from("segments").select("id, name, description, active").order("name");
  if (error) throw new Error(error.message);
  return <SegmentsManager segments={data as { id: string; name: string; description: string | null; active: boolean }[]} />;
}
