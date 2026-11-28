"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Volta a pedir a página ao servidor de X em X segundos (ex.: enquanto o robô faz a venda
// no SAP), para os passos irem aparecendo sem o utilizador recarregar.
export function AutoRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
