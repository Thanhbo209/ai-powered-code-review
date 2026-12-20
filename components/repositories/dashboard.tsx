"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { FilterSelect } from "@/components/filter-select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Bell,
  BookMarked,
  GitPullRequest,
  Boxes,
  ChevronRight,
  ChevronLeft,
  ListFilter,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/neumorphic";
import { signOut } from "@/actions/auth";
import { install } from "@/actions/install";
import { updateRepository } from "@/actions/repositories";
import type { listWorkspaces } from "@/lib/dal/workspaces";
import type { repositoryDashboard } from "@/lib/github/repositories";
import { InstallationGroup } from "./installation-group";
import { Overview, ReviewCoverage } from "./overview";
import { repositoryPage } from "./repository-page";

type Props = {
  activity: React.ReactNode;
  failures: React.ReactNode;
  username: string;
  avatarUrl: string | null;
  memberships: Awaited<ReturnType<typeof listWorkspaces>>;
  id?: string;
  manager: boolean;
  configured: boolean;
  notice?: string;
  data: Awaited<ReturnType<typeof repositoryDashboard>> | null;
};

const notices = new Map([
  [
    "denied",
    "Couldn’t complete that action. Check your GitHub permissions and workspace role, then try again.",
  ],
  [
    "connected",
    "GitHub connected. Choose which repositories should receive reviews.",
  ],
  ["connect", "Installation connected."],
  ["sync", "Repository access refreshed."],
  [
    "disconnect",
    "Workspace disconnected. Your GitHub installation is unchanged.",
  ],
  ["enable", "Automatic reviews enabled."],
  ["disable", "Automatic reviews disabled."],
]);

export function RepositoryDashboard({
  activity,
  failures,
  username,
  avatarUrl,
  memberships,
  id,
  manager,
  configured,
  notice,
  data,
}: Props) {
  const [query, setQuery] = useState("");
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [requestedPage, setPage] = useState(1);
  const list = useRef<HTMLElement>(null);
  const [read, setRead] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const workspace = memberships.find((m) => m.workspace.id === id);
  const repos = data?.groups.flatMap((g) => g.repositories) ?? [];
  const { visible, total, pages, page, start } = repositoryPage(
    repos,
    query,
    filter,
    requestedPage,
  );
  const filtering = !!query.trim() || filter !== "all";
  function changePage(next: number) {
    setPage(next);
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ block: "start" });
  }
  function clearFilters() {
    setQuery("");
    setFilter("all");
    setPage(1);
  }
  const message = notices.get(notice ?? "");
  const status =
    message ||
    (!configured
      ? "GitHub App configuration is incomplete."
      : !data
        ? "Repository access is unavailable."
        : data.available.length
          ? "A GitHub installation is available to connect."
          : data.groups.length
            ? "GitHub connected. " + repos.length + " accessible repositories."
            : "No GitHub installations connected.");
  const navigation = (
    <div className="side-content">
      <div className="nm-flat brand-card">
        <Brand />
      </div>
      <nav aria-label="Navigation">
        <a
          href="#repositories"
          aria-current="page"
          className="nm-nav nm-button"
          onClick={() => {
            clearFilters();
            setDrawer(false);
          }}
        >
          <BookMarked size={19} />
          Repositories
        </a>
        {id && (
          <a href={"/reviews?workspace=" + id} className="nm-nav nm-button">
            <GitPullRequest size={19} />
            Reviews
          </a>
        )}
      </nav>
      <nav aria-label="Workspaces">
        <h2>Workspaces</h2>
        {memberships.map(({ workspace: w, role }) => (
          <Link
            key={w.id}
            href={"/repositories?workspace=" + w.id}
            onClick={() => setDrawer(false)}
            aria-current={w.id === id ? "page" : undefined}
            className="nm-nav nm-button"
          >
            <Boxes size={19} />
            <span>
              {w.name}
              <small>{role.toLowerCase()}</small>
            </span>
          </Link>
        ))}
      </nav>
      <Button
        variant="plain"
        className="nm-button settings"
        onClick={() => {
          setDrawer(false);
          setSettings(true);
        }}
      >
        <Settings size={19} /> Settings
      </Button>
    </div>
  );
  return (
    <div className="workspace-shell">
      <aside>{navigation}</aside>
      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogContent showCloseButton={false} className="drawer">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <Button
            variant="plain"
            className="drawer-close"
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          >
            <X />
          </Button>
          {navigation}
        </DialogContent>
      </Dialog>
      <main className="workspace-main" id="repositories">
        <header className="nm-flat topbar">
          <Button
            variant="plain"
            className="nm-button nm-circle menu"
            aria-label="Open navigation"
            onClick={() => setDrawer(true)}
          >
            <Menu size={19} />
          </Button>
          <div className="crumb">
            <span>{workspace?.workspace.name ?? "Workspace"}</span>
            <ChevronRight size={16} />
            Repositories
          </div>
          <div className="nm-row utilities">
            <ThemeToggle />
            <Button
              variant="plain"
              className="nm-button nm-circle"
              aria-label="Notifications"
              onClick={() => {
                setRead(true);
                setNotifications(true);
              }}
            >
              <Bell size={19} />
              {!read && <span className="status-dot" />}
            </Button>
            <Button
              variant="plain"
              className="nm-button nm-circle avatar"
              aria-label={"Account settings for " + username}
              onClick={() => setSettings(true)}
            >
              {avatarUrl?.startsWith(
                "https://avatars.githubusercontent.com/",
              ) && avatarUrl !== failedAvatar ? (
                <Image
                  src={avatarUrl}
                  alt=""
                  width={40}
                  height={40}
                  className="size-full rounded-full object-cover"
                  unoptimized
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatar(avatarUrl)}
                />
              ) : (
                username.slice(0, 2).toUpperCase()
              )}
            </Button>
          </div>
        </header>
        <div className="nm-between page-heading">
          <h1>Repositories</h1>
          {id && manager && configured && (
            <form action={install.bind(null, id)}>
              <Button
                variant="plain"
                type="submit"
                className="nm-button primary"
              >
                <Plus size={18} /> Install GitHub App
              </Button>
            </form>
          )}
        </div>
        {message && (
          <p role="status" className="notice nm-inset">
            {message}
          </p>
        )}
        {!id ? (
          <p>No workspace memberships found.</p>
        ) : !configured ? (
          <p>GitHub App configuration is incomplete.</p>
        ) : !data ? (
          <p role="alert">
            GitHub access could not be verified. Sign in again or try later.
          </p>
        ) : (
          <>
            <Overview repos={repos} />
            {failures}
            <div className="repository-panels">
              <section
                className="nm-flat repository-groups"
                aria-label="Repository list"
                ref={list}
                tabIndex={-1}
              >
                {(repos.length > 0 || filtering) && (
                  <div className="repo-toolbar">
                    <label className="nm-inset repo-search">
                      <Search size={18} />
                      <Input
                        className="border-0 shadow-none bg-transparent dark:bg-transparent px-0 focus-visible:ring-0"
                        type="search"
                        aria-label="Search repositories"
                        placeholder="Search repositories"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPage(1);
                        }}
                      />
                    </label>
                    <FilterSelect
                      label="Review status"
                      icon={<ListFilter size={17} />}
                      value={filter}
                      onChange={(next) => {
                        setFilter(next);
                        setPage(1);
                      }}
                      options={[
                        { value: "all", label: "All repositories" },
                        { value: "enabled", label: "Reviews enabled" },
                        { value: "off", label: "Reviews off" },
                      ]}
                    />
                  </div>
                )}
                {!filtering &&
                  data.canManage &&
                  data.available.map((item) => (
                    <form
                      key={item.externalId}
                      className="nm-between connect"
                      action={updateRepository.bind(
                        null,
                        id,
                        "connect",
                        item.externalId,
                      )}
                    >
                      <span>@{item.login}</span>
                      <Button
                        variant="plain"
                        type="submit"
                        className="nm-button primary"
                      >
                        Connect installation
                      </Button>
                    </form>
                  ))}
                {filtering && !total && (
                  <div className="nm-between connect" role="status">
                    No matching repositories.
                    <Button
                      variant="plain"
                      className="nm-button"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </Button>
                  </div>
                )}
                {!filtering && !data.groups.length && (
                  <div className="empty">
                    <BookMarked />
                    <h2>No accessible repositories yet</h2>
                    <p>
                      {manager
                        ? "Install the app on selected repositories or connect an existing installation."
                        : "Ask a workspace admin to connect GitHub."}
                    </p>
                  </div>
                )}
                {data.groups.map((group) => {
                  const repositories = group.repositories.filter((repo) =>
                    visible.has(repo),
                  );
                  if (
                    !repositories.length &&
                    (filtering || page !== 1 || group.repositories.length)
                  )
                    return null;
                  return (
                    <InstallationGroup
                      key={group.id}
                      id={id}
                      group={{ ...group, repositories }}
                      canManage={data.canManage}
                    />
                  );
                })}
                {pages > 1 && (
                  <nav
                    className="nm-between repo-pagination"
                    aria-label="Repository pages"
                  >
                    <span aria-live="polite">
                      {start + 1}–{start + visible.size} of {total}
                    </span>
                    <div className="nm-row">
                      <Button
                        variant="plain"
                        className="nm-button nm-circle"
                        aria-label="Previous page"
                        disabled={page === 1}
                        onClick={() => changePage(page - 1)}
                      >
                        <ChevronLeft size={18} />
                      </Button>
                      <span>
                        Page {page} of {pages}
                      </span>
                      <Button
                        variant="plain"
                        className="nm-button nm-circle"
                        aria-label="Next page"
                        disabled={page === pages}
                        onClick={() => changePage(page + 1)}
                      >
                        <ChevronRight size={18} />
                      </Button>
                    </div>
                  </nav>
                )}
              </section>
              <div className="repository-summary">
                <ReviewCoverage repos={repos} />
                {activity}
              </div>
            </div>
          </>
        )}
      </main>
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent showCloseButton={false} className="nm-popup">
          <div className="nm-between">
            <DialogTitle>Settings</DialogTitle>
            <Button
              variant="plain"
              className="nm-button nm-circle"
              aria-label="Close settings"
              onClick={() => setSettings(false)}
            >
              <X size={18} />
            </Button>
          </div>
          <p>@{username}</p>
          <div className="nm-between">
            Color theme <ThemeToggle />
          </div>
          <form action={signOut}>
            <Button variant="plain" type="submit" className="nm-button">
              <LogOut size={18} /> Sign out
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={notifications} onOpenChange={setNotifications}>
        <DialogContent showCloseButton={false} className="nm-popup">
          <div className="nm-between">
            <DialogTitle>Notifications</DialogTitle>
            <Button
              variant="plain"
              className="nm-button nm-circle"
              aria-label="Close notifications"
              onClick={() => setNotifications(false)}
            >
              <X size={18} />
            </Button>
          </div>
          <p>{status}</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
