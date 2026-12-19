"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Bell,
  BookMarked,
  Boxes,
  ChevronRight,
  CircleCheck,
  CirclePause,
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

type Props = {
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

const filters = [
  { label: "Repositories", Icon: BookMarked, enabled: undefined },
  { label: "Reviews enabled", Icon: CircleCheck, enabled: true },
  { label: "Reviews off", Icon: CirclePause, enabled: false },
];

export function RepositoryDashboard({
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
  const [filter, setFilter] = useState(filters[0]);
  const [read, setRead] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const notifications = useRef<HTMLDialogElement>(null);
  const workspace = memberships.find((m) => m.workspace.id === id);
  const repos = data?.groups.flatMap((g) => g.repositories) ?? [];
  const groups =
    data?.groups.map((group) => ({
      ...group,
      repositories: group.repositories.filter(
        (repo) =>
          (filter.enabled === undefined ||
            filter.enabled === repo.reviewEnabled) &&
          repo.fullName.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    })) ?? [];
  const filtering = !!query.trim() || filter.enabled !== undefined;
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
      <nav aria-label="Repository filters">
        <h2>Review filters</h2>
        {filters.map((item) => (
          <button
            key={item.label}
            aria-pressed={item === filter}
            className="nm-nav nm-button"
            onClick={() => {
              setFilter(item);
              drawer.current?.close();
            }}
          >
            <item.Icon size={19} />
            {item.label}
          </button>
        ))}
      </nav>
      <nav aria-label="Workspaces">
        <h2>Workspaces</h2>
        {memberships.map(({ workspace: w, role }) => (
          <Link
            key={w.id}
            href={"/repositories?workspace=" + w.id}
            onClick={() => drawer.current?.close()}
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
      <button
        className="nm-button settings"
        onClick={() => {
          drawer.current?.close();
          settings.current?.showModal();
        }}
      >
        <Settings size={19} /> Settings
      </button>
    </div>
  );
  return (
    <div className="workspace-shell">
      <aside>{navigation}</aside>
      <dialog className="drawer" ref={drawer} aria-label="Navigation">
        <button
          className="drawer-close"
          aria-label="Close navigation"
          onClick={() => drawer.current?.close()}
        >
          <X />
        </button>
        {navigation}
      </dialog>
      <main className="workspace-main">
        <header className="nm-flat topbar">
          <button
            className="nm-button nm-circle menu"
            aria-label="Open navigation"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu size={19} />
          </button>
          <div className="crumb">
            <span>{workspace?.workspace.name ?? "Workspace"}</span>
            <ChevronRight size={16} />
            Repositories
          </div>
          <div className="nm-row utilities">
            <ThemeToggle />
            <button
              className="nm-button nm-circle"
              aria-label="Notifications"
              onClick={() => {
                setRead(true);
                notifications.current?.showModal();
              }}
            >
              <Bell size={19} />
              {!read && <span className="status-dot" />}
            </button>
            <button
              className="nm-button nm-circle avatar"
              aria-label={"Account settings for " + username}
              onClick={() => settings.current?.showModal()}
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
            </button>
          </div>
        </header>
        <div className="nm-between page-heading">
          <h1>{filter.label}</h1>
          {id && manager && configured && (
            <form action={install.bind(null, id)}>
              <button className="nm-button primary">
                <Plus size={18} /> Install GitHub App
              </button>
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
            <div className="repository-panels">
              <section
                className="nm-flat repository-groups"
                aria-label="Repository list"
              >
                {repos.length > 0 && (
                  <label className="nm-inset repo-search">
                    <Search size={18} />
                    <input
                      type="search"
                      aria-label="Search repositories"
                      placeholder="Search repositories"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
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
                      <button className="nm-button primary">
                        Connect installation
                      </button>
                    </form>
                  ))}
                {filtering && !groups.some((g) => g.repositories.length) && (
                  <div className="nm-between connect" role="status">
                    No matching repositories.
                    <button
                      className="nm-button"
                      onClick={() => {
                        setQuery("");
                        setFilter(filters[0]);
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
                {!filtering && !groups.length && (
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
                {groups
                  .filter((g) => !filtering || g.repositories.length)
                  .map((group) => (
                    <InstallationGroup
                      key={group.id}
                      id={id}
                      group={group}
                      canManage={data.canManage}
                    />
                  ))}
              </section>
              <ReviewCoverage repos={repos} />
            </div>
          </>
        )}
      </main>
      <dialog className="nm-popup" ref={settings} aria-label="Settings">
        <div className="nm-between">
          <h2>Settings</h2>
          <button
            className="nm-button nm-circle"
            aria-label="Close settings"
            onClick={() => settings.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <p>@{username}</p>
        <div className="nm-between">
          Color theme <ThemeToggle />
        </div>
        <form action={signOut}>
          <button className="nm-button">
            <LogOut size={18} /> Sign out
          </button>
        </form>
      </dialog>
      <dialog
        className="nm-popup"
        ref={notifications}
        aria-label="Notifications"
      >
        <div className="nm-between">
          <h2>Notifications</h2>
          <button
            className="nm-button nm-circle"
            aria-label="Close notifications"
            onClick={() => notifications.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <p>{status}</p>
      </dialog>
    </div>
  );
}
