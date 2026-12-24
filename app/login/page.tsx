import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginView } from "@/components/account/LoginView";

export const metadata: Metadata = { title: "Вход" };

export default function Page() {
  // Куда вернуться после входа, читается из адреса, а при сборке параметров еще нет.
  return (
    <Suspense>
      <LoginView />
    </Suspense>
  );
}
