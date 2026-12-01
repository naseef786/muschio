"use client";

import React, { createContext, useCallback, useContext, useState } from "react";

export interface SupportChatOptions {
  orderNumber?: string;
  returnRequestId?: string;
  subject?: string;
  guestEmail?: string;
  guestContactVerify?: string;
  prefillMessage?: string;
}

interface SupportContextValue {
  isOpen: boolean;
  launchOptions: SupportChatOptions;
  openSupportChat: (options?: SupportChatOptions) => void;
  closeSupportChat: () => void;
}

const SupportContext = createContext<SupportContextValue | undefined>(undefined);

export function SupportProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [launchOptions, setLaunchOptions] = useState<SupportChatOptions>({});

  const openSupportChat = useCallback((options: SupportChatOptions = {}) => {
    setLaunchOptions(options);
    setIsOpen(true);
  }, []);

  const closeSupportChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <SupportContext.Provider value={{ isOpen, launchOptions, openSupportChat, closeSupportChat }}>
      {children}
    </SupportContext.Provider>
  );
}

export function useSupportChat() {
  const ctx = useContext(SupportContext);
  if (!ctx) {
    return {
      isOpen: false,
      launchOptions: {} as SupportChatOptions,
      openSupportChat: () => {},
      closeSupportChat: () => {},
    };
  }
  return ctx;
}
