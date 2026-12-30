"use client";

import { createContext, useContext } from "react";
import type { FundsContext } from "@/lib/funds/sources";

type Value = FundsContext & { workspaceSlug: string };

const Ctx = createContext<Value | null>(null);

/** Shares one copy of the ledger with every form on the page. */
export function FundsProvider({
  workspaceSlug,
  value,
  children,
}: {
  workspaceSlug: string;
  value: FundsContext;
  children: React.ReactNode;
}) {
  return (
    <Ctx.Provider value={{ ...value, workspaceSlug }}>{children}</Ctx.Provider>
  );
}

export function useFunds() {
  return useContext(Ctx);
}
