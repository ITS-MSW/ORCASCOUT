import {
  LayoutDashboard,
  Columns3,
  Mail,
  FileText,
  Copy,
  User,
} from "@keyline-icons/react/duotone";
export const destinations = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/jobs", label: "Jobs", icon: Columns3 },
  { to: "/emails", label: "Email DB", icon: Mail },
  { to: "/cvs", label: "CVs", icon: FileText },
  { to: "/templates", label: "Templates", icon: Copy },
  { to: "/profile", label: "Profile", icon: User },
] as const;
