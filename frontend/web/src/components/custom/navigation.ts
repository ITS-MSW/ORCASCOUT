import {
  LayoutDashboard,
  Columns3,
  Mail,
  FileText,
  Copy,
  User,
} from "@keyline-icons/react/duotone";
export const workspaceDestinations = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/jobs", label: "Jobs", icon: Columns3 },
  { to: "/emails", label: "Email DB", icon: Mail },
  { to: "/resume", label: "Resume", icon: FileText },
  { to: "/templates", label: "Templates", icon: Copy },
] as const;

export const profileDestination = {
  to: "/profile",
  label: "Profile",
  icon: User,
} as const;
export const destinations = [
  ...workspaceDestinations,
  profileDestination,
] as const;
