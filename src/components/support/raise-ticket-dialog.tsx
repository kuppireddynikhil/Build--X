"use client";

import { AlertTriangle, Check, ChevronDown, ImagePlus, Lock, Search, Send, Trash2, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import {
  DESCRIPTION_MAX_LENGTH,
  MAX_SCREENSHOT_BYTES,
  MAX_TICKET_SCREENSHOTS,
  SUBJECT_MAX_LENGTH,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_PRIORITIES,
  SUPPORT_TICKET_TYPES,
  validateScreenshotFile,
  validateTicketSubmissionInput,
  type CreateTicketFieldErrors,
} from "@/lib/support-validation";
import type {
  SupportTicketAttachment,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const selectClass =
  "border-input focus-visible:ring-ring/50 flex h-9 w-full min-w-0 max-w-full rounded-md border bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image preview."));
    };
    reader.onerror = () => reject(new Error("Could not read image preview."));
    reader.readAsDataURL(file);
  });
}

export function RaiseTicketDialog({
  open,
  onOpenChange,
  onCreated,
  cooldownBlocked,
  cooldownMessage,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onCreated: (created: { ticketId: string; referenceNumber: string }) => void;
  cooldownBlocked: boolean;
  cooldownMessage?: string;
}) {
  const { state, taxonomy, supportCatalogProjects, actions } = useStudentStore();
  const viewer = state.viewer;

  const [ticketType, setTicketType] = useState<SupportTicketType>("student_support");
  const [category, setCategory] = useState<SupportTicketCategory>("technical_problem");
  const [priority, setPriority] = useState<SupportTicketPriority>("normal");
  const [departmentOverride, setDepartmentOverride] = useState<string | null>(null);
  const [contactNumberOverride, setContactNumberOverride] = useState<string | null>(null);
  const [isProjectRelated, setIsProjectRelated] = useState(false);
  const [projectId, setProjectId] = useState<string>("");
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<SupportTicketAttachment[]>([]);
  const [attachmentFiles, setAttachmentFiles] = useState<Record<string, File>>({});
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CreateTicketFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [discardPromptOpen, setDiscardPromptOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const departmentCode =
    departmentOverride ?? (viewer.departmentCode || taxonomy.departments[0]?.code || "CSE");
  const contactNumber = contactNumberOverride ?? (viewer.phone ?? "");

  const missingProfileFields = useMemo(() => {
    const missing: string[] = [];
    if (!viewer.handle?.trim()) missing.push("Username");
    if (!viewer.email?.trim()) missing.push("College email");
    if (!viewer.rollNumber?.trim()) missing.push("Roll number");
    return missing;
  }, [viewer.handle, viewer.email, viewer.rollNumber]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return supportCatalogProjects;
    return supportCatalogProjects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.departmentCode.toLowerCase().includes(q),
    );
  }, [supportCatalogProjects, projectSearch]);

  const selectedProject = useMemo(
    () => supportCatalogProjects.find((p) => p.id === projectId) ?? null,
    [supportCatalogProjects, projectId],
  );

  const hasUnsavedInput = Boolean(
    subject.trim() ||
      description.trim() ||
      attachments.length > 0 ||
      isProjectRelated ||
      (contactNumber.trim() && contactNumber.trim() !== (viewer.phone ?? "").trim()),
  );

  const resetForm = () => {
    setTicketType("student_support");
    setCategory("technical_problem");
    setPriority("normal");
    setDepartmentOverride(null);
    setContactNumberOverride(null);
    setIsProjectRelated(false);
    setProjectId("");
    setProjectDropdownOpen(false);
    setProjectSearch("");
    setSubject("");
    setDescription("");
    setAttachments([]);
    setAttachmentFiles({});
    setUploadError(null);
    setFieldErrors({});
    setSubmitError(null);
    setDiscardPromptOpen(false);
  };

  const handleRequestClose = () => {
    if (submitting) return;
    if (hasUnsavedInput) {
      setDiscardPromptOpen(true);
      return;
    }
    resetForm();
    onOpenChange(false);
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    setUploadError(null);
    const list = Array.from(files);
    if (list.length === 0) return;

    const remainingSlots = MAX_TICKET_SCREENSHOTS - attachments.length;
    if (remainingSlots <= 0) {
      setUploadError(
        `Maximum ${MAX_TICKET_SCREENSHOTS} screenshots allowed per ticket. Remove an image to add another.`,
      );
      return;
    }

    if (list.length > remainingSlots) {
      setUploadError(
        `You can only attach up to ${MAX_TICKET_SCREENSHOTS} screenshots total. Only the first ${remainingSlots} valid file(s) will be evaluated.`,
      );
    }

    const candidates = list.slice(0, remainingSlots);
    const nextAttachments: SupportTicketAttachment[] = [];
    const nextFileEntries: Record<string, File> = {};

    for (const file of candidates) {
      const check = await validateScreenshotFile(file);
      if (!check.ok) {
        setUploadError(check.error);
        continue;
      }
      try {
        const previewUrl = await readFileAsDataUrl(file);
        const attId = `att-${crypto.randomUUID().slice(0, 8)}`;
        nextFileEntries[attId] = file;
        nextAttachments.push({
          id: attId,
          fileName: file.name,
          mimeType: check.mimeType,
          sizeBytes: file.size,
          previewUrl,
          storageKey: `support-tickets/pending/${crypto.randomUUID().slice(0, 8)}-${file.name}`,
          uploadedAt: new Date().toISOString(),
        });
      } catch {
        setUploadError(`Failed to load preview for "${file.name}".`);
      }
    }

    if (nextAttachments.length > 0) {
      setAttachmentFiles((prev) => ({ ...prev, ...nextFileEntries }));
      setAttachments((prev) => [...prev, ...nextAttachments].slice(0, MAX_TICKET_SCREENSHOTS));
      setFieldErrors((prev) => ({ ...prev, attachments: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitError(null);

    if (missingProfileFields.length > 0) {
      setSubmitError(
        `Complete your profile (${missingProfileFields.join(", ")}) before raising a ticket.`,
      );
      return;
    }

    if (cooldownBlocked) {
      setSubmitError(
        cooldownMessage ||
          "You have reached the 48-hour ticket creation limit. Please wait for the cooldown to expire.",
      );
      return;
    }

    const payload = {
      type: ticketType,
      category,
      priority,
      departmentCode,
      contactNumber,
      isProjectRelated,
      projectId: isProjectRelated ? projectId || null : null,
      subject,
      description,
      attachments,
    };

    const errors = validateTicketSubmissionInput(
      payload,
      taxonomy.departments.map((d) => d.code),
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error("Please fix the highlighted fields before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const files = attachments
        .map((att) => attachmentFiles[att.id])
        .filter((f): f is File => Boolean(f));
      const res = await actions.createSupportTicket(payload, files);
      if (!res.ok) {
        setSubmitError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(`Support ticket ${res.referenceNumber} created successfully.`);
      onCreated({ ticketId: res.ticketId, referenceNumber: res.referenceNumber });
      resetForm();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) handleRequestClose();
          else onOpenChange(true);
        }}
      >
        <DialogContent
          className="flex max-h-[90svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
          onEscapeKeyDown={(e) => {
            if (hasUnsavedInput) {
              e.preventDefault();
              setDiscardPromptOpen(true);
            }
          }}
        >
          <DialogHeader className="border-b px-6 py-4 pr-12 text-left">
            <DialogTitle>Raise a Support Ticket</DialogTitle>
            <DialogDescription>
              Provide the details of your issue so that our support team can assist you.
            </DialogDescription>
          </DialogHeader>

          <form
            id="raise-ticket-form"
            onSubmit={handleSubmit}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
            noValidate
          >
            <div className="grid min-w-0 gap-5 overflow-y-auto px-6 py-5">
              {missingProfileFields.length > 0 ? (
                <div
                  role="alert"
                  className="border-warning/40 bg-warning/10 flex flex-col gap-2 rounded-lg border p-3.5 text-sm"
                >
                  <div className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="text-warning mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      Missing profile details: {missingProfileFields.join(", ")}.
                    </span>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Please update your Build-X profile before raising a support ticket.{" "}
                    <Link
                      href="/settings/profile"
                      className="text-accent-brand font-medium underline underline-offset-2"
                    >
                      Go to Edit Profile
                    </Link>
                  </p>
                </div>
              ) : null}

              {submitError ? (
                <div
                  role="alert"
                  className="border-danger/40 bg-danger/10 text-danger rounded-lg border px-3.5 py-2.5 text-sm font-medium"
                >
                  {submitError}
                </div>
              ) : null}

              {/* Auto-populated read-only student identity */}
              <div className="bg-muted/40 grid gap-3 rounded-xl border p-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="ticket-username"
                      className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"
                    >
                      <Lock className="size-3" aria-hidden /> Username
                    </label>
                    <Input
                      id="ticket-username"
                      value={viewer.handle || "Not set"}
                      readOnly
                      disabled
                      className="bg-background/60 font-mono text-xs"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="ticket-email"
                      className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"
                    >
                      <Lock className="size-3" aria-hidden /> College email
                    </label>
                    <Input
                      id="ticket-email"
                      value={viewer.email || "Not set"}
                      readOnly
                      disabled
                      className="bg-background/60 text-xs"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <label
                      htmlFor="ticket-roll"
                      className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"
                    >
                      <Lock className="size-3" aria-hidden /> Roll number
                    </label>
                    <Input
                      id="ticket-roll"
                      value={viewer.rollNumber || "Not set"}
                      readOnly
                      disabled
                      className="bg-background/60 font-mono text-xs"
                    />
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">
                  These details are automatically retrieved from your Build-X profile.
                </p>
              </div>

              {/* Ticket Type, Issue Category & Priority */}
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label="Ticket Type"
                  htmlFor="ticket-type"
                  required
                  error={fieldErrors.type}
                >
                  <select
                    id="ticket-type"
                    className={selectClass}
                    value={ticketType}
                    onChange={(e) => {
                      setTicketType(e.target.value as SupportTicketType);
                      setFieldErrors((prev) => ({ ...prev, type: undefined }));
                    }}
                  >
                    {SUPPORT_TICKET_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label="Issue Category"
                  htmlFor="ticket-category"
                  required
                  error={fieldErrors.category}
                >
                  <select
                    id="ticket-category"
                    className={selectClass}
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value as SupportTicketCategory);
                      setFieldErrors((prev) => ({ ...prev, category: undefined }));
                    }}
                  >
                    {SUPPORT_TICKET_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label="Priority"
                  htmlFor="ticket-priority"
                  required
                  error={fieldErrors.priority}
                >
                  <select
                    id="ticket-priority"
                    className={selectClass}
                    value={priority}
                    onChange={(e) => {
                      setPriority(e.target.value as SupportTicketPriority);
                      setFieldErrors((prev) => ({ ...prev, priority: undefined }));
                    }}
                  >
                    {SUPPORT_TICKET_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              {/* Department & Contact Number */}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Department"
                  htmlFor="ticket-dept"
                  required
                  error={fieldErrors.departmentCode}
                >
                  <select
                    id="ticket-dept"
                    className={selectClass}
                    value={departmentCode}
                    onChange={(e) => {
                      setDepartmentOverride(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, departmentCode: undefined }));
                    }}
                  >
                    {taxonomy.departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label="Contact Number"
                  htmlFor="ticket-phone"
                  required
                  error={fieldErrors.contactNumber}
                >
                  <Input
                    id="ticket-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+91 9876543210"
                    value={contactNumber}
                    onChange={(e) => {
                      setContactNumberOverride(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, contactNumber: undefined }));
                    }}
                    required
                  />
                </FormField>
              </div>

              {/* Optional Project-Related Toggle & Searchable Dropdown */}
              <div className="grid gap-3 rounded-xl border p-4">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                  <Checkbox
                    id="ticket-project-toggle"
                    checked={isProjectRelated}
                    onCheckedChange={(checked) => {
                      const next = checked === true;
                      setIsProjectRelated(next);
                      if (!next) {
                        setProjectId("");
                        setProjectSearch("");
                        setProjectDropdownOpen(false);
                        setFieldErrors((prev) => ({ ...prev, projectId: undefined }));
                      }
                    }}
                  />
                  <span>Is this a project-related issue?</span>
                </label>

                {isProjectRelated ? (
                  <div className="grid gap-2 pt-1">
                    <label htmlFor="ticket-project-trigger" className="text-sm font-medium">
                      Select Project <span className="text-danger">*</span>
                    </label>
                    <div className="relative">
                      <button
                        id="ticket-project-trigger"
                        type="button"
                        aria-expanded={projectDropdownOpen}
                        onClick={() => setProjectDropdownOpen((prev) => !prev)}
                        className={cn(
                          selectClass,
                          "items-center justify-between text-left",
                          !selectedProject && "text-muted-foreground",
                          fieldErrors.projectId && "border-danger",
                        )}
                      >
                        <span className="truncate">
                          {selectedProject ? selectedProject.title : "Choose an authorized project..."}
                        </span>
                        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
                      </button>

                      {projectDropdownOpen ? (
                        <div className="bg-popover text-popover-foreground shadow-overlay absolute z-30 mt-1.5 w-full rounded-lg border p-2">
                          <div className="relative mb-2">
                            <Search
                              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                              aria-hidden
                            />
                            <Input
                              value={projectSearch}
                              onChange={(e) => setProjectSearch(e.target.value)}
                              placeholder="Search accessible projects..."
                              className="h-8 pl-8 text-xs"
                              autoFocus
                            />
                          </div>
                          <ul
                            role="listbox"
                            aria-label="Accessible projects"
                            className="max-h-48 space-y-0.5 overflow-y-auto"
                          >
                            {filteredProjects.length === 0 ? (
                              <li className="text-muted-foreground px-2.5 py-3 text-center text-xs">
                                No matching authorized projects found.
                              </li>
                            ) : (
                              filteredProjects.map((proj) => {
                                const isSelected = proj.id === projectId;
                                const isOwnDraft =
                                  proj.ownerId === viewer.id &&
                                  proj.status !== "published" &&
                                  proj.status !== "featured";
                                return (
                                  <li key={proj.id}>
                                    <button
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      onClick={() => {
                                        setProjectId(proj.id);
                                        setProjectDropdownOpen(false);
                                        setFieldErrors((prev) => ({ ...prev, projectId: undefined }));
                                      }}
                                      className={cn(
                                        "hover:bg-accent flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm",
                                        isSelected && "bg-accent font-medium",
                                      )}
                                    >
                                      <span className="min-w-0 truncate">
                                        {proj.title}
                                        {isOwnDraft ? (
                                          <span className="text-muted-foreground ml-1.5 text-xs">
                                            (Your {proj.status})
                                          </span>
                                        ) : null}
                                      </span>
                                      {isSelected ? (
                                        <Check className="text-accent-brand size-4 shrink-0" aria-hidden />
                                      ) : null}
                                    </button>
                                  </li>
                                );
                              })
                            )}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                    {fieldErrors.projectId ? (
                      <p role="alert" className="text-danger text-xs font-medium">
                        {fieldErrors.projectId}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Subject */}
              <FormField
                label="Subject"
                htmlFor="ticket-subject"
                required
                hint={`${subject.trim().length}/${SUBJECT_MAX_LENGTH}`}
                error={fieldErrors.subject}
              >
                <Input
                  id="ticket-subject"
                  maxLength={SUBJECT_MAX_LENGTH}
                  placeholder="Briefly summarize the issue you are facing."
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, subject: undefined }));
                  }}
                  required
                />
              </FormField>

              {/* Description */}
              <FormField
                label="Description"
                htmlFor="ticket-description"
                required
                hint={`${description.trim().length}/${DESCRIPTION_MAX_LENGTH}`}
                error={fieldErrors.description}
              >
                <Textarea
                  id="ticket-description"
                  rows={4}
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  placeholder="Describe the issue in detail, including what happened and what you were trying to do."
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, description: undefined }));
                  }}
                  required
                />
              </FormField>

              {/* Screenshot Upload (Max 2 images) */}
              <div className="grid gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ticket-screenshots" className="text-sm font-medium">
                    Upload Error Screenshots{" "}
                    <span className="text-muted-foreground font-normal">(Optional)</span>
                  </label>
                  <span className="text-muted-foreground text-xs">
                    {attachments.length} / {MAX_TICKET_SCREENSHOTS} selected
                  </span>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    if (e.dataTransfer.files?.length) {
                      void handleFilesSelected(e.dataTransfer.files);
                    }
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors",
                    dragActive ? "border-accent-brand bg-accent-brand/5" : "border-border bg-muted/20",
                    attachments.length >= MAX_TICKET_SCREENSHOTS && "opacity-60",
                  )}
                >
                  <div className="bg-muted flex size-9 items-center justify-center rounded-full">
                    <ImagePlus className="text-muted-foreground size-4" aria-hidden />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium">
                      Drag and drop screenshots here, or browse files
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      PNG, JPG, JPEG, or WebP · Max {MAX_TICKET_SCREENSHOTS} images · Up to{" "}
                      {formatFileSize(MAX_SCREENSHOT_BYTES)} each
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    id="ticket-screenshots"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    disabled={attachments.length >= MAX_TICKET_SCREENSHOTS}
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleFilesSelected(e.target.files);
                      }
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={attachments.length >= MAX_TICKET_SCREENSHOTS}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="size-3.5" aria-hidden /> Select Screenshots
                  </Button>
                </div>

                {uploadError || fieldErrors.attachments ? (
                  <p role="alert" className="text-danger text-xs font-medium">
                    {uploadError || fieldErrors.attachments}
                  </p>
                ) : null}

                {attachments.length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="bg-card flex items-center gap-3 rounded-lg border p-2.5"
                      >
                        <Image
                          src={att.previewUrl}
                          alt={att.fileName}
                          width={48}
                          height={48}
                          unoptimized
                          className="size-12 shrink-0 rounded-md border object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{att.fileName}</p>
                          <p className="text-muted-foreground text-[11px]">
                            {formatFileSize(att.sizeBytes)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-danger size-8 shrink-0"
                          aria-label={`Remove ${att.fileName}`}
                          onClick={() => {
                            setAttachments((prev) => prev.filter((item) => item.id !== att.id));
                            setAttachmentFiles((prev) => {
                              const next = { ...prev };
                              delete next[att.id];
                              return next;
                            });
                            setUploadError(null);
                          }}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <DialogFooter className="border-t px-6 py-4">
              <Button type="button" variant="outline" onClick={handleRequestClose} disabled={submitting}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting || missingProfileFields.length > 0}
                className="bg-accent-brand hover:bg-accent-brand/90 text-white"
              >
                <Send className="size-4" aria-hidden />
                {submitting ? "Submitting..." : "Submit Ticket"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Unsaved changes confirmation dialog */}
      <Dialog open={discardPromptOpen} onOpenChange={setDiscardPromptOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard ticket draft?</DialogTitle>
            <DialogDescription>
              You have unsaved details in this support ticket form. Closing now will discard your
              entered information.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDiscardPromptOpen(false)}>
              Continue Editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                resetForm();
                onOpenChange(false);
              }}
            >
              Discard Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
