"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";

export default function NotificationPreferencesPage() {
  const { state, actions } = useStudentStore();

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        title="Notification Preferences"
        description="Control which channels alert you for reviews, guidance replies, and team invites."
        breadcrumbs={[
          { label: "Notifications", href: "/notifications" },
          { label: "Preferences" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Delivery Channels</CardTitle>
          <CardDescription>Saved automatically in your browser workspace.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {state.notificationPrefs.map((pref) => (
            <div
              key={pref.eventType}
              className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-medium">{pref.label}</p>
                <p className="text-muted-foreground text-xs">{pref.description}</p>
              </div>
              <div className="flex shrink-0 items-center gap-4 text-xs font-medium">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <Checkbox
                    checked={pref.inApp}
                    onCheckedChange={(v) => {
                      actions.updateNotificationPref(pref.eventType, { inApp: v === true });
                      toast.success("Preference updated.");
                    }}
                  />
                  In-app
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <Checkbox
                    checked={pref.email}
                    onCheckedChange={(v) => {
                      actions.updateNotificationPref(pref.eventType, { email: v === true });
                      toast.success("Preference updated.");
                    }}
                  />
                  Email
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <Checkbox
                    checked={pref.digest}
                    onCheckedChange={(v) => {
                      actions.updateNotificationPref(pref.eventType, { digest: v === true });
                      toast.success("Preference updated.");
                    }}
                  />
                  Weekly Digest
                </label>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
