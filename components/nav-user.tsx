"use client";

import {
  BadgeCheck,
  Bell,
  BookOpen,
  ChevronsUpDown,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { memo } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type { UserContext } from "@/lib/auth-utils";
import { getUserDisplayName } from "@/lib/user-display-name";
import Link from "next/link";
import { useLogout } from "@/hooks/use-logout";
import { useSiteId } from "@/hooks/use-site-id";
import { useAssistantVisibility } from "@/hooks/use-assistant-visibility";
import { SHOW_AI_ASSISTANTS } from "@/lib/feature-visibility";
import { ManagerGuideMascot, useManagerGuide } from "@/components/manager-guide";
import { useT } from "@/components/i18n/i18n-provider";

export const NavUser = memo(function NavUser({
  user,
  domain,
}: {
  user: UserContext;
  domain?: string;
}) {
  const { isMobile } = useSidebar();
  const { logout } = useLogout();
  const { siteId } = useSiteId(domain);
  const { openGuide, showOnLogin, setShowOnLogin } = useManagerGuide();
  const { visible: assistantVisible, setVisible: setAssistantVisible } =
    useAssistantVisibility();
  const t = useT();

  // Extract user information from the context
  const userData = user.user;

  // Get display name (first name + last name) or fallback to email
  const displayName = getUserDisplayName(user) || "User";
  const userProfile = user.user?.user_metadata;

  // Get role for display
  const roleDisplay = user.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : "";

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label={`Apri menu utente ${displayName}`}
              className="rounded-2xl border border-slate-600/70 bg-[hsl(var(--sidebar-card)/0.5)] px-3 shadow-[0_8px_20px_hsl(var(--sidebar-card-shadow)/0.1)] transition-colors data-[state=open]:bg-[hsl(var(--sidebar-card))] data-[state=open]:text-[hsl(var(--sidebar-foreground))] dark:rounded-xl dark:bg-black/10 dark:shadow-none dark:hover:bg-white/[0.06] dark:data-[state=open]:bg-white/15 dark:data-[state=open]:text-white"
            >
              <Avatar className="h-8 w-8 rounded-lg border border-[hsl(var(--sidebar-border))] dark:border-white/20">
                <AvatarImage
                  src={userProfile?.picture || undefined}
                  alt={displayName}
                />
                <AvatarFallback className="rounded-lg bg-[hsl(var(--sidebar-card-strong))] text-[hsl(var(--sidebar-foreground))] dark:bg-white/10 dark:text-white">
                  {displayName
                    .split(" ")
                    .map((n: string) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold text-[hsl(var(--sidebar-foreground))] dark:text-white">
                  {displayName}
                </span>
                <span className="truncate text-xs text-[hsl(var(--sidebar-foreground)/0.62)] dark:text-white/60">
                  {userData?.email}
                </span>
                {roleDisplay && (
                  <span className="truncate text-xs text-[hsl(var(--sidebar-foreground)/0.62)] dark:text-white/60">
                    {roleDisplay}
                  </span>
                )}
              </div>
              <ChevronsUpDown className="ml-auto size-4 text-[hsl(var(--sidebar-foreground)/0.6)] dark:text-white/70" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage
                    src={userProfile?.picture || undefined}
                    alt={displayName}
                  />
                  <AvatarFallback className="rounded-lg">
                    {displayName
                      .split(" ")
                      .map((n: string) => n[0])
                      .join("")
                      .toUpperCase()
                      .slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{displayName}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {userData?.email}
                  </span>
                  {roleDisplay && (
                    <span className="truncate text-xs text-muted-foreground">
                      {roleDisplay}
                    </span>
                  )}
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem>
                <BadgeCheck />
                Account
              </DropdownMenuItem>
              <DropdownMenuItem>
                <Bell />
                Notifiche
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => openGuide()}
                className="cursor-pointer"
              >
                <ManagerGuideMascot size="sm" />
                <BookOpen />
                Guida manager
              </DropdownMenuItem>
              <DropdownMenuCheckboxItem
                checked={showOnLogin}
                onCheckedChange={(checked) => setShowOnLogin(checked === true)}
              >
                Mostra guida all&apos;accesso
              </DropdownMenuCheckboxItem>
              {SHOW_AI_ASSISTANTS ? (
                <DropdownMenuCheckboxItem
                  checked={assistantVisible}
                  onCheckedChange={(checked) => setAssistantVisible(checked === true)}
                >
                  Mostra assistente
                </DropdownMenuCheckboxItem>
              ) : null}
              <DropdownMenuItem asChild>
                <Link href="/pwa/home" className="w-full cursor-pointer">
                  <Smartphone />
                  {t("pwa.changeView")}
                </Link>
              </DropdownMenuItem>
              {(user.role === "admin" || user.role === "superadmin") && (
                <DropdownMenuItem asChild>
                  <Link
                    href={
                      siteId
                        ? `/administration/sites/${siteId}/edit`
                        : "/administration"
                    }
                    className="w-full"
                  >
                    <ShieldCheck />
                    Administration
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout} className="cursor-pointer">
              <LogOut />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
});
