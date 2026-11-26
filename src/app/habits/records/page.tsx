import { Metadata } from "next";
import { PrevMonthRecordsClient } from "@/components/habits/PrevMonthRecordsClient";

export const metadata: Metadata = {
  title: "Previous Month Habit Records | Tilawat AI",
  description: "Read-only archive of previous month habit percentages and 70% consistency targets.",
};

export default function PrevMonthRecordsPage() {
  return <PrevMonthRecordsClient />;
}
