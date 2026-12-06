"use client";

import DashboardLayout from "@/components/DashboardLayout";
import { TasksSection } from "@/components/sections/TasksSection";

/* -------------------------------------------------------------
   /app - Terminal. Daily missions, full width: the run that does
   all six in one pass, the standalone counter, and the badge.
   Swap lives on its own page (/swap) now, so the missions take
   the whole centre column. The page header is the missions hero
   inside TasksSection — no separate intro block.
   ------------------------------------------------------------- */

export default function AppPage() {
  return (
    <DashboardLayout title="Terminal" subtitle="// daily missions — one page">
      <section id="daily-tasks" className="scroll-mt-28">
        <TasksSection />
      </section>
    </DashboardLayout>
  );
}
