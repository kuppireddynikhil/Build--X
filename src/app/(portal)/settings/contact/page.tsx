"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Mail,
  MapPin,
  Phone,
  Send,
} from "lucide-react";
import { useState } from "react";

const selectClass =
  "h-9 w-full min-w-0 max-w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

export default function ContactSettingsPage() {
  const { state, faqs, actions } = useStudentStore();
  const [openFaqId, setOpenFaqId] = useState<string | null>(faqs[0]?.id ?? null);
  const [name, setName] = useState(state.viewer.fullName);
  const [email, setEmail] = useState(state.viewer.email);
  const [role, setRole] = useState("Student");
  const [message, setMessage] = useState("");

  return (
    <div className="grid max-w-6xl gap-6">
      <PageHeader
        title="Contact Build-X Administrators"
        description="Reach the SVCE campus engineering team or inspect common verification FAQs."
        breadcrumbs={[{ label: "Settings", href: "/settings/profile" }, { label: "Contact" }]}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl space-y-1.5">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Get in Touch with <span className="text-accent-brand">Build-X</span> Administrators
          </h2>
          <p className="text-muted-foreground text-sm">
            Questions about Admin Verification, lab equipment access, hackathon submissions, or
            project guidance requests? Reach our campus team directly.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: "Response Time", value: "< 24 Hrs" },
            { label: "Admin Reviewers", value: "12 Active" },
            { label: "Innovation Center", value: "Room 3112" },
            { label: "Support Coverage", value: "Mon – Sat" },
          ].map((stat) => (
            <div key={stat.label} className="bg-card shadow-card rounded-xl border px-3.5 py-2.5">
              <p className="text-muted-foreground text-[11px]">{stat.label}</p>
              <p className="mt-0.5 text-sm font-semibold">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-6">
          <Card>
            <CardContent className="grid gap-4 pt-6">
              <div className="flex items-start gap-3">
                <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <Building2 className="size-5" aria-hidden />
                </div>
                <div>
                  <p className="font-semibold">Sri Venkateswara College of Engineering</p>
                  <p className="text-muted-foreground text-xs">
                    Research &amp; Student Prototyping Wing
                  </p>
                </div>
              </div>

              <ul className="text-muted-foreground grid gap-2.5 text-sm">
                <li className="flex items-start gap-2.5">
                  <MapPin className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    Innovation Center, Room No - 3112, Sri Venkateswara College of Engineering
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="text-primary size-4 shrink-0" aria-hidden />
                  <span>support@buildxsvce.me</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="text-primary size-4 shrink-0" aria-hidden />
                  <span>+91 9391353310</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Clock className="text-primary size-4 shrink-0" aria-hidden />
                  <span>Project Guidance Hours: Mon – Sat, 9:30 AM – 4:30 PM</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Frequently Asked Questions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2.5">
              {faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="rounded-lg border">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
                    >
                      <span>{faq.question}</span>
                      {isOpen ? (
                        <ChevronUp className="size-4 shrink-0" aria-hidden />
                      ) : (
                        <ChevronDown className="size-4 shrink-0" aria-hidden />
                      )}
                    </button>
                    {isOpen ? (
                      <p className="text-muted-foreground border-t px-4 py-3 text-xs leading-relaxed">
                        {faq.answer}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Send us a Message</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid min-w-0 gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!message.trim()) {
                  toast.error("Please enter a support message.");
                  return;
                }
                const sub = actions.createSupportMessage({
                  name,
                  email,
                  role,
                  message,
                });
                setMessage("");
                toast.success(
                  `Support ticket #${sub.number} created! Administrators will reply soon.`,
                );
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Your Name" htmlFor="c-name" required>
                  <Input
                    id="c-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Campus Email" htmlFor="c-email" required>
                  <Input
                    id="c-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <FormField label="Your Role" htmlFor="c-role">
                <select
                  id="c-role"
                  className={selectClass}
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="Student">Student</option>
                  <option value="Team Lead">Team Lead</option>
                  <option value="Club Coordinator">Club Coordinator</option>
                </select>
              </FormField>

              <FormField label="Message" htmlFor="c-msg" required>
                <Textarea
                  id="c-msg"
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your question, project ID, or lab request details..."
                  required
                />
              </FormField>

              <Button
                type="submit"
                className="bg-accent-brand hover:bg-accent-brand/90 w-fit text-white"
              >
                <Send className="size-4" aria-hidden /> Submit Support Message
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
