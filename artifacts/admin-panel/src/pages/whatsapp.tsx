import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OverviewTab } from "@/components/whatsapp/OverviewTab";
import { ConnectionsTab } from "@/components/whatsapp/ConnectionsTab";
import { TemplatesTab } from "@/components/whatsapp/TemplatesTab";
import { CampaignsTab } from "@/components/whatsapp/CampaignsTab";
import { DiscountsTab } from "@/components/whatsapp/DiscountsTab";
import { ConversationsTab } from "@/components/whatsapp/ConversationsTab";
import { AiSettingsTab } from "@/components/whatsapp/AiSettingsTab";
import { ActionsTab } from "@/components/whatsapp/ActionsTab";
import { KnowledgeTab } from "@/components/whatsapp/KnowledgeTab";

const TABS = [
  { value: "overview", label: "Overview", Component: OverviewTab },
  { value: "connections", label: "Connections", Component: ConnectionsTab },
  { value: "templates", label: "Templates", Component: TemplatesTab },
  { value: "campaigns", label: "Campaigns", Component: CampaignsTab },
  { value: "discounts", label: "Discounts", Component: DiscountsTab },
  { value: "conversations", label: "Conversations", Component: ConversationsTab },
  { value: "ai", label: "AI settings", Component: AiSettingsTab },
  { value: "actions", label: "Actions", Component: ActionsTab },
  { value: "knowledge", label: "Knowledge", Component: KnowledgeTab },
];

export default function WhatsApp() {
  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader title="WhatsApp Hub" description="Connect numbers, manage templates, broadcast to shop owners and review the assistant's conversations." />
      <Tabs defaultValue="overview" className="space-y-4">
        {/* scrolls inside itself on phones so the page never scrolls sideways */}
        <div className="overflow-x-auto">
          <TabsList className="w-max">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
            ))}
          </TabsList>
        </div>
        {TABS.map(({ value, Component }) => (
          <TabsContent key={value} value={value} className="space-y-4">
            <Component />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
