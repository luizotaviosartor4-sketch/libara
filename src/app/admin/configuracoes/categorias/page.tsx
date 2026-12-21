import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { flattenCategories } from "@/lib/categories";
import { createClient } from "@/lib/supabase/server";
import { CategoriesManager } from "./categories-manager";

export const metadata: Metadata = { title: "Categorias" };

export default async function CategoriesPage() {
  await requireStaff("products.write");
  const supabase = await createClient();
  const [categories, segments] = await Promise.all([
    supabase.from("categories").select("id, name, parent_id, segment_id, active"),
    supabase.from("segments").select("id, name, active").order("name"),
  ]);
  if (categories.error) throw new Error(categories.error.message);
  if (segments.error) throw new Error(segments.error.message);
  return (
    <CategoriesManager
      categories={flattenCategories(categories.data)}
      segments={segments.data as { id: string; name: string; active: boolean }[]}
    />
  );
}
