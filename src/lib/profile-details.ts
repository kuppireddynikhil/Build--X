import type { EducationEntry, EducationLevel, Skill } from "./types";

const EDUCATION_STORAGE_PREFIX = "buildx:student-education:";

function normalizeSkillName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function isEducationLevel(value: unknown): value is EducationLevel {
  return value === "SSC" || value === "Inter" || value === "BTech";
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Normalizes stored `education` jsonb or localStorage values (supporting both
 * the multi-level `EducationEntry[]` format and legacy single `{ institutionName, passOutYear, cgpa }`).
 */
export function normalizeEducationEntries(raw: unknown): EducationEntry[] {
  if (!raw) return [];

  const list = Array.isArray(raw) ? raw : [raw];
  const normalized: EducationEntry[] = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;

    // Legacy single-object shape: { institutionName, passOutYear, cgpa }
    if (!isEducationLevel(rec.level) && rec.passOutYear !== undefined) {
      const inst = typeof rec.institutionName === "string" ? rec.institutionName.trim() : "";
      const passOut = toFiniteNumber(rec.passOutYear);
      const cgpa = toFiniteNumber(rec.cgpa);
      if (inst && passOut !== null && Number.isInteger(passOut)) {
        normalized.push({
          id: `edu-legacy-${i}`,
          level: "BTech",
          institutionName: inst,
          startYear: null,
          endYear: passOut,
          percentage: null,
          cgpa,
        });
      }
      continue;
    }

    if (!isEducationLevel(rec.level)) continue;
    const endYear = toFiniteNumber(rec.endYear);
    if (endYear === null || !Number.isInteger(endYear)) continue;

    const startYear = toFiniteNumber(rec.startYear);
    const percentage = toFiniteNumber(rec.percentage);
    const cgpa = toFiniteNumber(rec.cgpa);
    const institutionName =
      typeof rec.institutionName === "string" ? rec.institutionName.trim() : "";

    normalized.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id : `edu-${rec.level}-${i}`,
      level: rec.level,
      institutionName,
      startYear: startYear !== null && Number.isInteger(startYear) ? startYear : null,
      endYear,
      percentage,
      cgpa,
    });
  }

  return normalized;
}

export function validateEducationEntries(entries: EducationEntry[]): string | null {
  const currentYear = new Date().getFullYear();
  const maxYear = currentYear + 10;

  for (const entry of entries) {
    if (!isEducationLevel(entry.level)) {
      return "Select an education level (SSC, Inter, or BTech).";
    }
    if (!Number.isInteger(entry.endYear) || entry.endYear < 1950 || entry.endYear > maxYear) {
      return `Enter a valid ${entry.level} passout / end year between 1950 and ${maxYear}.`;
    }

    if (entry.level === "SSC") {
      if (!entry.institutionName.trim()) {
        return "Enter your SSC school or institution name.";
      }
      if (
        entry.percentage === null ||
        entry.percentage === undefined ||
        !Number.isFinite(entry.percentage) ||
        entry.percentage < 0 ||
        entry.percentage > 100
      ) {
        return "Enter a valid SSC percentage between 0 and 100.";
      }
    } else if (entry.level === "Inter") {
      if (
        entry.startYear === null ||
        entry.startYear === undefined ||
        !Number.isInteger(entry.startYear) ||
        entry.startYear < 1950 ||
        entry.startYear > currentYear
      ) {
        return `Select a valid Inter start year up to ${currentYear}.`;
      }
      if (entry.endYear < entry.startYear) {
        return "Inter end year cannot be earlier than start year.";
      }
      if (
        entry.percentage === null ||
        entry.percentage === undefined ||
        !Number.isFinite(entry.percentage) ||
        entry.percentage < 0 ||
        entry.percentage > 100
      ) {
        return "Enter a valid Inter percentage between 0 and 100.";
      }
    } else if (entry.level === "BTech") {
      if (!entry.institutionName.trim()) {
        return "Enter your BTech institution or college name.";
      }
      if (
        entry.startYear === null ||
        entry.startYear === undefined ||
        !Number.isInteger(entry.startYear) ||
        entry.startYear < 1950 ||
        entry.startYear > currentYear
      ) {
        return `Select a valid BTech start year up to ${currentYear}.`;
      }
      if (entry.endYear < entry.startYear) {
        return "BTech passout year cannot be earlier than start year.";
      }
      if (
        entry.cgpa === null ||
        entry.cgpa === undefined ||
        !Number.isFinite(entry.cgpa) ||
        entry.cgpa < 0 ||
        entry.cgpa > 10
      ) {
        return "Enter a valid BTech current CGPA between 0 and 10.";
      }
    }
  }

  return null;
}

export function formatEducationBatch(entry: EducationEntry): string {
  if (entry.startYear && entry.endYear) {
    return `${entry.startYear}-${entry.endYear}`;
  }
  return `Passout ${entry.endYear}`;
}

export function formatEducationScore(entry: EducationEntry): string {
  if (entry.level === "BTech" && entry.cgpa !== null && entry.cgpa !== undefined) {
    return `Current CGPA: ${entry.cgpa}`;
  }
  if (entry.percentage !== null && entry.percentage !== undefined) {
    return `Percentage: ${entry.percentage}%`;
  }
  if (entry.cgpa !== null && entry.cgpa !== undefined) {
    return `CGPA: ${entry.cgpa}`;
  }
  return "";
}

export function formatEducationTitle(entry: EducationEntry): string {
  if (entry.institutionName.trim()) return entry.institutionName.trim();
  if (entry.level === "Inter") return "Intermediate (10+2)";
  if (entry.level === "SSC") return "Secondary School (SSC)";
  return "BTech";
}

export function loadEducations(studentId: string): EducationEntry[] {
  if (typeof window === "undefined" || !studentId) return [];
  const stored = window.localStorage.getItem(`${EDUCATION_STORAGE_PREFIX}${studentId}`);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    return normalizeEducationEntries(parsed);
  } catch {
    return [];
  }
}

export function saveEducations(studentId: string, educations: EducationEntry[]): void {
  if (typeof window === "undefined" || !studentId) return;
  if (educations.length === 0) {
    window.localStorage.removeItem(`${EDUCATION_STORAGE_PREFIX}${studentId}`);
    return;
  }
  window.localStorage.setItem(
    `${EDUCATION_STORAGE_PREFIX}${studentId}`,
    JSON.stringify(educations),
  );
}

export function removeEducation(studentId: string): void {
  if (typeof window === "undefined" || !studentId) return;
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
