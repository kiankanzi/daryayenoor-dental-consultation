import type { CSSProperties } from "react";
import { Images } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";

export default function DocumentsPage() {
  return (
    <>
      <PageHeader title="تصاویر و مدارک" text="هر فایلی که در طول مشاوره و درمان بارگذاری شود، اینجا می‌ماند." />
      <section className="card" style={{ "--i": 1 } as CSSProperties}>
        <EmptyState icon={Images} title="فایلی بارگذاری نشده است" text="عکس‌های دهان و دندان، رادیوگرافی‌ها و مدارک شما پس از بارگذاری توسط مشاور یا پزشک در این بخش دیده می‌شوند." />
      </section>
    </>
  );
}
