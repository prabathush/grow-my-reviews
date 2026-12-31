import type { Metadata } from "next";
import { dueForReminder, getPatients, getPractice, withoutMessage } from "@/lib/data";
import { PatientsView } from "./view";

export const metadata: Metadata = { title: "Patients" };
export const maxDuration = 60;

export default async function Patients() {
  const [practice, patients] = await Promise.all([getPractice(), getPatients()]);
  return (
    <PatientsView
      patients={patients}
      missing={withoutMessage(patients).map((p) => p.id)}
      due={dueForReminder(patients, practice.reminder_days).map((p) => p.id)}
      reminderDays={practice.reminder_days}
    />
  );
}
