"use client";

import { useRouter } from "next/navigation";
import { Stethoscope } from "lucide-react";
import { useArea, useSession } from "@/components/SessionProvider";
import { EmptyState } from "@/components/ui";
import { logout } from "@/lib/api";

// Placeholder until the doctor panel is built.
export default function DoctorPage() {
  const ready = useArea("doctor");
  const { setUser } = useSession();
  const router = useRouter();
  if (!ready) return null;
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <div className="card w-full max-w-lg text-center">
        <EmptyState icon={Stethoscope} title="پنل پزشک هنوز آماده نیست" text="در این نسخهٔ آزمایشی، پنل بیمار و مشاور ساخته شده است. پنل پزشک در گام بعدی اضافه می‌شود." />
        <button
          type="button"
          className="btn btn-quiet mb-8"
          onClick={async () => {
            await logout();
            setUser(null);
            router.replace("/login");
          }}
        >
          خروج
        </button>
      </div>
    </div>
  );
}
