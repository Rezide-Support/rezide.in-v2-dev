"use client";

import { create } from "zustand";
import type { SavedItem } from "@/stores/saved";

/**
 * Project IDs from an explicit comparison link, so the header can reflect that comparison.
 */
export const usePageCompare = create<{ items: SavedItem[] | null; set: (items: SavedItem[] | null) => void; pinned: SavedItem | null; setPinned: (item: SavedItem | null) => void }>()((set) => ({
  items: null,
  set: (items) => set({ items }),
  pinned: null,
  setPinned: (pinned) => set({ pinned }),
}));
