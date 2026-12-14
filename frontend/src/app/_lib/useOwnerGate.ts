"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "./api";

export function useOwnerGate(page: "register" | "login") {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    api
      .get<{ ownerExists: boolean }>("/auth/status")
      .then(({ data }) => {
        if (cancelled) return;
        if (page === "register" && data.ownerExists) return router.replace("/login");
        if (page === "login" && !data.ownerExists) return router.replace("/register");
        setReady(true);
      })
      .catch(() => !cancelled && setReady(true));

    return () => {
      cancelled = true;
    };
  }, [page, router]);

  return ready;
}
