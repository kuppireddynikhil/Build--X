"use client";

import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { FormField } from "@buildx/ui/components/form-field";
import { Input, Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRef, useState } from "react";
import { fieldError, firstError } from "@/lib/action-errors";
import { createSupportMessageAction } from "./actions";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

type FaqItem = { id: string; question: string; answer: string };

const DEFAULT_FAQS: FaqItem[] = [
  {
    id: "faq-1",
    question: "How does Admin Verification work on Build-X?",
    answer:
      "When you upload a complete project, it enters the Build-X Administrator review queue. Admins verify code repositories, working demos, and team contributions within 48 hours to award the Verified badge.",
  },
  {
    id: "faq-2",
    question: "Can incomplete or early-stage projects request Admin Guidance?",
    answer:
      "Yes. Use Request Guidance from the Upload Project page or the Guidance tab in the sidebar to submit your problem abstract and repository link for mentor support.",
  },
];

export function ContactPanel({
  defaultName,
  defaultEmail,
  faqs,
}: {
  defaultName: string;
  defaultEmail: string;
  faqs: FaqItem[];
}) {
  const faqList = faqs.length ? faqs : DEFAULT_FAQS;
  const [openFaqId, setOpenFaqId] = useState<string | null>(faqList[0]?.id ?? null);
  const formRef = useRef<HTMLFormElement>(null);

  const { execute, result, isPending } = useAction(createSupportMessageAction, {
    onSuccess: ({ data }) => {
      toast.success(
        `Support ticket #${data?.number ?? ""} submitted. Our campus team will reply soon.`,
      );
      formRef.current?.reset();
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not send message."),
  });

  const fe = (k: string) => fieldError(result, k);

  return (
    <div className="grid gap-6">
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
                    Research & Student Prototyping Wing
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
              {faqList.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="rounded-lg border">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium"
                    >
                      <span>{faq.question}</span>
                      {isOpen ? (
                        <ChevronUp className="text-muted-foreground size-4 shrink-0" aria-hidden />
                      ) : (
                        <ChevronDown
                          className="text-muted-foreground size-4 shrink-0"
                          aria-hidden
                        />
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
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>Send us a Message</CardTitle>
                <CardDescription>
                  Creates a tracked campus support ticket with instant confirmation.
                </CardDescription>
              </div>
              <MessageSquare className="text-primary size-5 shrink-0" aria-hidden />
            </div>
          </CardHeader>
          <CardContent>
            <form
              ref={formRef}
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const s = (k: string) => String(fd.get(k) ?? "");
                execute({
                  name: s("name"),
                  email: s("email"),
                  role: s("role") as "Student" | "Team Lead" | "Faculty Mentor" | "Club Lead",
                  message: s("message"),
                });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="contact-name" label="Your Name" error={fe("name")}>
                  <Input
                    name="name"
                    required
                    defaultValue={defaultName}
                    placeholder="e.g. K. Nikhil"
                  />
                </FormField>
                <FormField id="contact-email" label="Campus Email" error={fe("email")}>
                  <Input
                    name="email"
                    type="email"
                    required
                    defaultValue={defaultEmail}
                    placeholder="name@svce.ac.in"
                  />
                </FormField>
              </div>

              <FormField id="contact-role" label="Your Role" error={fe("role")}>
                <select name="role" className={selectClass} defaultValue="Student">
                  <option value="Student">Student</option>
                  <option value="Team Lead">Team Lead</option>
                  <option value="Faculty Mentor">Faculty Mentor</option>
                  <option value="Club Lead">Club Lead</option>
                </select>
              </FormField>

              <FormField id="contact-message" label="Message" error={fe("message")}>
                <Textarea
                  name="message"
                  rows={5}
                  required
                  maxLength={4000}
                  placeholder="Share your question, project ID, or lab request details…"
                />
              </FormField>

              {result.serverError || firstError(result) ? (
                <p role="alert" className="text-danger text-sm font-medium">
                  {firstError(result)}
                </p>
              ) : null}

              <Button type="submit" disabled={isPending} className="w-fit">
                <Send className="size-4" aria-hidden />
                {isPending ? "Sending…" : "Submit Support Message"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
