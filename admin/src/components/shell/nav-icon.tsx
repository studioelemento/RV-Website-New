import {
  BarChart3,
  Globe,
  Inbox,
  LayoutDashboard,
  MessageSquareQuote,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  TicketPercent,
  Users,
} from "lucide-react";
import type { AdminIconName } from "@/lib/navigation";

export function AdminNavIcon({ name, size = 18 }: { name: AdminIconName; size?: number }) {
  switch (name) {
    case "LayoutDashboard":
      return <LayoutDashboard size={size} aria-hidden="true" />;
    case "ShoppingBag":
      return <ShoppingBag size={size} aria-hidden="true" />;
    case "Package":
      return <Package size={size} aria-hidden="true" />;
    case "Users":
      return <Users size={size} aria-hidden="true" />;
    case "MessageSquareQuote":
      return <MessageSquareQuote size={size} aria-hidden="true" />;
    case "TicketPercent":
      return <TicketPercent size={size} aria-hidden="true" />;
    case "Inbox":
      return <Inbox size={size} aria-hidden="true" />;
    case "Globe":
      return <Globe size={size} aria-hidden="true" />;
    case "BarChart3":
      return <BarChart3 size={size} aria-hidden="true" />;
    case "Settings":
      return <Settings size={size} aria-hidden="true" />;
    case "ShieldCheck":
      return <ShieldCheck size={size} aria-hidden="true" />;
  }
}
