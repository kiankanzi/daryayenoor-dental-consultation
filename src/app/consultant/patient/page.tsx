"use client";

import PatientWorkspace from "@/components/consultant/PatientWorkspace";

export default function ConsultantPatientPage() {
  return <PatientWorkspace back={{ href: "/consultant/patients", label: "بیماران من" }} messages="/consultant/messages" />;
}
