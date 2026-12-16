'use client';

import { createContext, useContext } from 'react';

const Hosted = createContext(false);

export function AdminEnvironment({ hosted, children }) {
  return <Hosted.Provider value={hosted}>{children}</Hosted.Provider>;
}

export function useHosted() {
  return useContext(Hosted);
}

export function FinanceMode() {
  return useHosted() ? 'Provider verification required' : 'Local simulation · No money moves';
}
