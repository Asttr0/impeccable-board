import type { SessionState } from "../../shared/protocol";

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/**
 * RFC 5545 lines must be folded at 75 octets; continuation lines start with a space.
 * Count UTF-8 bytes and split only between code points so emoji and accents survive.
 */
const encoder = new TextEncoder();
function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    const limit = parts.length ? 74 : 75;
    if (bytes + size > limit) { parts.push(current); current = ""; bytes = 0; }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function compactDate(iso: string): string { return iso.replace(/-/g, ""); }

function nextDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10).replace(/-/g, "");
}

function stamp(now: Date): string { return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** All-day calendar events for the project deadline and every task with a due date. */
export function projectCalendar(roomId: string, session: SessionState, now = new Date()): string {
  const title = session.decision.decision.trim() || session.decision.question;
  const events: Array<{ uid: string; date: string; summary: string; description: string }> = [];
  if (session.deadline && isoDate.test(session.deadline)) {
    events.push({ uid: `deadline-${roomId}`, date: session.deadline, summary: `📌 Due: ${title}`, description: session.decision.question });
  }
  for (const task of session.decision.actions) {
    if (!task.dueDate || !isoDate.test(task.dueDate) || task.status === "done") continue;
    events.push({
      uid: `task-${task.id}`,
      date: task.dueDate,
      summary: `${task.description.trim() || "Task"}${task.owner ? ` (${task.owner})` : ""}`,
      description: `Part of: ${title}`
    });
  }
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Impeccable Board//Project plan//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}@impeccable-board`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${compactDate(event.date)}`,
      `DTEND;VALUE=DATE:${nextDay(event.date)}`,
      `SUMMARY:${escapeText(event.summary)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
