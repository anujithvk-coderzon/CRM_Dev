"use client";

import { createContext, use } from "react";

export type Branch = {
  id: string;
  name: string;
  createdAt: string;
  _count: { users: number; leads: number };
  users: { role: { name: string } }[]; // everyone in the branch, for the "2 Sales executive" line
};

// The owner's branch switcher: which branch the pages show ("" = all branches).
export const BranchContext = createContext<{
  branches: Branch[];
  branchId: string;
  setBranch: (id: string) => void;
  reloadBranches: () => void;
}>({ branches: [], branchId: "", setBranch: () => {}, reloadBranches: () => {} });

export const useBranch = () => use(BranchContext);
