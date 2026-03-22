import { useContext } from "react";
import { AuthContext } from "../contexts/AuthContext";

// Separated into its own file so AuthContext.tsx only exports the AuthProvider
// component — satisfying Vite Fast Refresh (files must export only components
// OR only non-components, never both).
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
