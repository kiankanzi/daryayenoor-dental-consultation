"use client";

import { useArea } from "@/components/SessionProvider";
import { Loading } from "@/components/Loading";

// The root address only forwards people to the right step.
export default function Index() {
  useArea();
  return <Loading full />;
}
