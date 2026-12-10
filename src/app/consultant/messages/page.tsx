"use client";

import Messages from "@/components/chat/Messages";

export default function ConsultantMessagesPage() {
  return <Messages base="/consultant/messages" patientFile={(id) => `/consultant/patient?id=${id}`} empty={{ title: "هنوز گفت‌وگویی ندارید", text: "با هر بیماری که از صف انتظار بپذیرید، یک گفت‌وگو در اینجا باز می‌شود." }} />;
}
