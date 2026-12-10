"use client";

import Messages from "@/components/chat/Messages";

export default function AdminMessagesPage() {
  return <Messages base="/admin/messages" patientFile={(id) => `/admin/patient?id=${id}`} empty={{ title: "گفت‌وگویی برای نمایش نیست", text: "گفت‌وگوهای هر بیمار را از پروندهٔ او، با دکمهٔ «پیام‌ها»، می‌بینید. این بیمار هنوز گفت‌وگویی ندارد یا بیماری انتخاب نشده است." }} />;
}
