import type { Education, Skill } from "./types";

const EDUCATION_STORAGE_PREFIX = "buildx:student-education:";

function normalizeSkillName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function isEducation(value: unknown): value is Education {
  if (!value || typeof value !== "object") return false;
  const education = value as Partial<Education>;
  return (
    typeof education.institutionName === "string" &&
    typeof education.passOutYear === "number" &&
    Number.isInteger(education.passOutYear) &&
    typeof education.cgpa === "number" &&
    Number.isFinite(education.cgpa)
  );
}

export function loadEducation(studentId: string): Education | null {
  const stored = window.localStorage.getItem(`${EDUCATION_STORAGE_PREFIX}${studentId}`);
  if (!stored) return null;

  const parsed: unknown = JSON.parse(stored);
  if (!isEducation(parsed)) {
    throw new Error("Saved education details have an invalid format.");
  }
  return parsed;
}

export function saveEducation(studentId: string, education: Education): void {
  window.localStorage.setItem(
    `${EDUCATION_STORAGE_PREFIX}${studentId}`,
    JSON.stringify(education),
  );
}

export function removeEducation(studentId: string): void {
  window.localStorage.removeItem(`${EDUCATION_STORAGE_PREFIX}${studentId}`);
}

export function toSkillItems(names: string[]): Skill[] {
  return names.map((name, index) => ({
    id: `${index}-${normalizeSkillName(name)}`,
    name,
  }));
}

export function addSkillName(
  existingSkills: string[],
  rawName: string,
): { skills: string[]; error?: "empty" | "duplicate" } {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) return { skills: existingSkills, error: "empty" };
  const normalizedName = normalizeSkillName(name);
  if (existingSkills.some((skill) => normalizeSkillName(skill) === normalizedName)) {
    return { skills: existingSkills, error: "duplicate" };
  }
  return { skills: [...existingSkills, name] };
}

export function removeSkillAt(existingSkills: string[], index: number): string[] {
  return existingSkills.filter((_, currentIndex) => currentIndex !== index);
}
