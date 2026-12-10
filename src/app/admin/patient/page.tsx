"use client";

import PatientWorkspace from "@/components/consultant/PatientWorkspace";

// The admin works in a patient's file with the same tools as the consultant.
export default function AdminPatientPage() {
  return <PatientWorkspace back={{ href: "/admin/patients", label: "بیماران" }} messages="/admin/messages" />;
}
