"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { StudentHoldingCard, type HoldingItem } from "./StudentHoldingCard";
import { inputClass } from "@/components/ui/Field";

// The holdings roster with the same search pattern as the students
// page: typing filters cards by student name OR by the material names
// they hold (e.g. "mandarin" shows every student holding that book).
export function StudentHoldingsList({
  students,
  holdingsByStudent,
  issueableMaterials,
  today,
}: {
  students: { id: string; name: string; active: boolean }[];
  holdingsByStudent: Record<string, HoldingItem[]>;
  issueableMaterials: { id: string; name: string; quantity: number }[];
  today: string;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (holdingsByStudent[s.id] ?? []).some((item) =>
          item.materialName.toLowerCase().includes(q),
        ),
    );
  }, [students, holdingsByStudent, query]);

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search students or materials..."
          className={`w-full pl-8 ${inputClass}`}
        />
      </div>

      <div className="space-y-2">
        {filtered.map((student) => (
          <StudentHoldingCard
            key={student.id}
            studentId={student.id}
            studentName={student.name}
            inactive={!student.active}
            items={holdingsByStudent[student.id] ?? []}
            issueableMaterials={issueableMaterials}
            today={today}
          />
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No students match &ldquo;{query.trim()}&rdquo;.
          </p>
        )}
      </div>
    </div>
  );
}
