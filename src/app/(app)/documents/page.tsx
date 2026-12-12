"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Images } from "lucide-react";
import { FileGrid } from "@/components/records";
import { useSession } from "@/components/SessionProvider";
import { EmptyState, PageHeader } from "@/components/ui";
import { listFiles, type MediaFile } from "@/lib/api";

export default function DocumentsPage() {
  const { user } = useSession();
  const [files, setFiles] = useState<MediaFile[] | null>(null);
  useEffect(() => {
    if (user) listFiles(user.id).then(setFiles);
  }, [user]);

  return (
    <>
      <PageHeader title="تصاویر و مدارک" text="هر فایلی که در طول مشاوره و درمان بارگذاری شود، اینجا می‌ماند." />
      {files !== null && (
        <section className={files.length ? "" : "card"} style={{ "--i": 1 } as CSSProperties}>
          {files.length === 0 ? <EmptyState icon={Images} title="فایلی بارگذاری نشده است" text="عکس‌های دهان و دندان، رادیوگرافی‌ها و مدارک شما پس از بارگذاری توسط اکانت منیجر یا پزشک در این بخش دیده می‌شوند." /> : <FileGrid files={files} />}
        </section>
      )}
    </>
  );
}
