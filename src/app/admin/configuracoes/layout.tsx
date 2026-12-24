import { PageHeader } from "@/components/ui/page-header";
import { SETTINGS_PERMISSIONS } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { SETTINGS_SECTIONS } from "./sections";
import { SettingsTabs } from "./tabs";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff(SETTINGS_PERMISSIONS);
  const tabs = SETTINGS_SECTIONS.filter((s) => session.permissions.includes(s.permission));
  return (
    <div className="space-y-6">
      <PageHeader title="Configurações"><SettingsTabs tabs={tabs.map(({ href, label }) => ({ href, label }))} /></PageHeader>
      {children}
    </div>
  );
}
