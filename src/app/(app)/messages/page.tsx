"use client";

import Messages from "@/components/chat/Messages";

export default function PatientMessagesPage() {
  return (
    <Messages
      base="/messages"
      empty={{ title: "هنوز گفت‌وگویی ندارید", text: "پس از آنکه اکانت منیجر کلینیک پروندهٔ شما را بپذیرد، از همین‌جا با او گفت‌وگو می‌کنید. گفت‌وگو با هر پزشک پس از رزرو نوبت با او باز می‌شود." }}
      hint="گفت‌وگو با هر پزشک پس از رزرو نوبت با او باز می‌شود."
    />
  );
}
