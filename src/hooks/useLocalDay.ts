import { createContext, useContext } from 'react';

export const LocalDayContext = createContext('');

export function useLocalDay() {
  return useContext(LocalDayContext);
}
