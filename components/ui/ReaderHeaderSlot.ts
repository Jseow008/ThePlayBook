"use client";

import { createContext } from "react";

// The shell owns the header. The reader owns the action, count and focus ref.
export const ReaderHeaderSlot = createContext<HTMLDivElement | null>(null);
