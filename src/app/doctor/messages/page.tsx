"use client";

import Messages from "@/components/chat/Messages";

export default function DoctorMessagesPage() {
  return <Messages base="/doctor/messages" patientFile={(id) => `/doctor/patient?id=${id}`} empty={{ title: "هنوز گفت‌وگویی باز نشده است", text: "گفت‌وگو با هر بیمار پس از رزرو نوبت او با شما باز می‌شود." }} />;
}
