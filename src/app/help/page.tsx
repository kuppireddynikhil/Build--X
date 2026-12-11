import type { Metadata } from "next";
import { HelpSupportView } from "@/components/support/help-support-view";

export const metadata: Metadata = {
  title: "Help & Support",
  description: "Get assistance with your account, projects, teams and technical issues on Build-X.",
};

export default function HelpSupportPage() {
  return <HelpSupportView />;
}
