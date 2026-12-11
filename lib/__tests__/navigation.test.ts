import {
  SITE_NAV_GROUPS,
  buildSiteNavigation,
  collectOpenKeysForActivePath,
  isNavPathActive,
  roleMeetsMin,
} from "@/lib/navigation";

const t = (key: string) => key;

const ALL_MODULES = [
  "dashboard",
  "dashboard-forecast",
  "projects",
  "kanban",
  "calendar",
  "attendance",
  "clients",
  "suppliers",
  "manufacturers",
  "resellers",
  "collaborators",
  "products",
  "inventory",
  "categories",
];

describe("SITE_NAV_GROUPS", () => {
  it("defines the six areas in the specified order", () => {
    expect(SITE_NAV_GROUPS.map((group) => group.id)).toEqual([
      "panoramica",
      "lavoro",
      "pianificazione",
      "anagrafiche",
      "listino",
      "configurazione",
    ]);
  });

  it("keeps item order inside each area", () => {
    expect(SITE_NAV_GROUPS[0].items.map((item) => item.key)).toEqual([
      "overview",
      "forecast",
    ]);
    expect(SITE_NAV_GROUPS[1].items.map((item) => item.key)).toEqual([
      "projects",
      "kanban",
      "documents",
    ]);
    expect(SITE_NAV_GROUPS[2].items.map((item) => item.key)).toEqual([
      "calendars",
      "attendance",
    ]);
    expect(SITE_NAV_GROUPS[3].items.map((item) => item.key)).toEqual([
      "clients",
      "suppliers",
      "manufacturers",
      "resellers",
      "collaborators",
    ]);
    expect(SITE_NAV_GROUPS[4].items.map((item) => item.key)).toEqual([
      "products",
      "supplementi",
      "coefficienti",
      "warehouse",
    ]);
    expect(SITE_NAV_GROUPS[5].items.map((item) => item.key)).toEqual([
      "categories",
      "settings",
      "my-tickets",
      "support",
    ]);
  });

  it("does not include Home", () => {
    const keys = SITE_NAV_GROUPS.flatMap((group) =>
      group.items.flatMap(function collect(item): string[] {
        return [item.key, ...(item.children?.flatMap(collect) ?? [])];
      })
    );
    expect(keys).not.toContain("home");
  });

  it("keeps calendar and category children visible in the tree", () => {
    const calendars = SITE_NAV_GROUPS[2].items.find(
      (item) => item.key === "calendars"
    );
    expect(calendars?.children?.map((child) => child.key)).toEqual([
      "calendar-production",
      "calendar-installation",
      "calendar-service",
    ]);

    const projects = SITE_NAV_GROUPS[1].items.find(
      (item) => item.key === "projects"
    );
    expect(projects?.href).toBe("/projects");
    expect(projects?.children?.map((child) => child.key)).toEqual([
      "projects-arredamento",
      "projects-porte",
      "projects-serramenti",
      "projects-accessori",
      "projects-posa",
      "projects-service",
    ]);
    expect(projects?.children?.map((child) => child.href)).toEqual([
      "/projects?category=arredamento",
      "/projects?category=porte",
      "/projects?category=serramenti",
      "/projects?category=accessori",
      "/projects?category=posa",
      "/projects?category=service",
    ]);
    expect(projects?.children?.map((child) => child.lucideIcon)).toEqual([
      "Armchair",
      "KeyRound",
      "Building",
      "List",
      "Drill",
      "Settings",
    ]);

    const categories = SITE_NAV_GROUPS[5].items.find(
      (item) => item.key === "categories"
    );
    expect(categories?.children?.map((child) => child.key)).toEqual([
      "categories-inventory",
      "categories-products",
      "categories-suppliers",
    ]);
  });
});

describe("roleMeetsMin", () => {
  it("treats user as below admin", () => {
    expect(roleMeetsMin("user", "admin")).toBe(false);
    expect(roleMeetsMin("admin", "admin")).toBe(true);
    expect(roleMeetsMin("superadmin", "admin")).toBe(true);
  });
});

describe("buildSiteNavigation", () => {
  it("keeps anagrafiche and prodotti/magazzino visible to user", () => {
    const groups = buildSiteNavigation({
      basePath: "/sites/santini",
      enabledModules: ALL_MODULES,
      role: "user",
      t,
      settingsHref: "/administration/sites/1/edit",
    });
    const anagrafiche = groups.find((group) => group.id === "anagrafiche");
    expect(anagrafiche?.items.map((item) => item.key)).toEqual([
      "clients",
      "suppliers",
      "manufacturers",
      "resellers",
      "collaborators",
    ]);
    expect(anagrafiche?.items.every((item) => !item.children?.length)).toBe(
      true
    );
    const listino = groups.find((group) => group.id === "listino");
    expect(listino?.items.map((item) => item.key)).toEqual([
      "products",
      "warehouse",
    ]);
    expect(listino?.items.map((item) => item.href)).toEqual([
      "/sites/santini/products",
      "/sites/santini/inventory",
    ]);
  });

  it("shows all six areas to admin when modules are enabled", () => {
    const groups = buildSiteNavigation({
      basePath: "/sites/santini",
      enabledModules: ALL_MODULES,
      role: "admin",
      t,
      settingsHref: "/administration/sites/1/edit",
    });
    expect(groups.map((group) => group.id)).toEqual([
      "panoramica",
      "lavoro",
      "pianificazione",
      "anagrafiche",
      "listino",
      "configurazione",
    ]);
    expect(groups[1].items.map((item) => item.key)).toEqual([
      "projects",
      "kanban",
      "documents",
    ]);
    const anagrafiche = groups.find((group) => group.id === "anagrafiche");
    expect(anagrafiche?.items.map((item) => item.href)).toEqual([
      "/sites/santini/clients",
      "/sites/santini/suppliers",
      "/sites/santini/manufacturers",
      "/sites/santini/resellers",
      "/sites/santini/collaborators",
    ]);
    expect(anagrafiche?.items.map((item) => item.icon)).toEqual([
      "faUser",
      "faHelmetSafety",
      "faIndustry",
      "faTruckField",
      "faUserTie",
    ]);
    const listino = groups.find((group) => group.id === "listino");
    expect(listino?.items.map((item) => ({ key: item.key, icon: item.icon, href: item.href }))).toEqual([
      {
        key: "products",
        icon: "faBox",
        href: "/sites/santini/products",
      },
      {
        key: "supplementi",
        icon: "faListUl",
        href: "/sites/santini/supplementi",
      },
      {
        key: "coefficienti",
        icon: "faListUl",
        href: "/sites/santini/coefficienti",
      },
      {
        key: "warehouse",
        icon: "faWarehouse",
        href: "/sites/santini/inventory",
      },
    ]);
    expect(groups[0].items[0].href).toBe("/sites/santini/dashboard");
    const projects = groups[1].items.find((item) => item.key === "projects");
    expect(projects?.href).toBe("/sites/santini/projects");
    expect(projects?.children?.[1]).toEqual(
      expect.objectContaining({
        key: "projects-porte",
        href: "/sites/santini/projects?category=porte",
        label: "nav.projectsPorte",
      })
    );
  });

  it("hides support tickets from the menu while the feature is off", () => {
    const keysOf = (hiddenItemKeys?: string[]) =>
      buildSiteNavigation({
        basePath: "/sites/santini",
        enabledModules: ALL_MODULES,
        role: "admin",
        t,
        settingsHref: "/administration/sites/1/edit",
        ...(hiddenItemKeys ? { hiddenItemKeys } : {}),
      })
        .find((group) => group.id === "configurazione")
        ?.items.map((item) => item.key);
    // Default: SHOW_SUPPORT_TICKETS = false in lib/feature-visibility.ts.
    expect(keysOf()).toEqual(["categories", "settings"]);
    // The definition is intact: switched back on, both items come back.
    expect(keysOf([])).toEqual(["categories", "settings", "my-tickets", "support"]);
  });

  it("drops a group left empty by hidden items", () => {
    const groups = buildSiteNavigation({
      basePath: "/sites/santini",
      enabledModules: ALL_MODULES,
      role: "user",
      t,
      settingsHref: null,
    });
    expect(groups.find((group) => group.id === "configurazione")).toBeUndefined();
  });

  it("collects open keys for a nested calendar route", () => {
    const groups = buildSiteNavigation({
      basePath: "/sites/santini",
      enabledModules: ALL_MODULES,
      role: "admin",
      t,
      settingsHref: "/administration/sites/1/edit",
    });
    expect(
      collectOpenKeysForActivePath(
        groups,
        "/sites/santini/calendar-installation",
        ""
      )
    ).toEqual(["calendars", "pianificazione"]);
  });

  it("collects open keys for a filtered projects route", () => {
    const groups = buildSiteNavigation({
      basePath: "/sites/santini",
      enabledModules: ALL_MODULES,
      role: "admin",
      t,
      settingsHref: "/administration/sites/1/edit",
    });
    expect(
      collectOpenKeysForActivePath(
        groups,
        "/sites/santini/projects",
        "category=porte"
      )
    ).toEqual(["projects", "lavoro"]);
  });
});

describe("isNavPathActive", () => {
  it("matches query params as a subset of the current search", () => {
    expect(
      isNavPathActive(
        "/sites/santini/projects?category=porte",
        "/sites/santini/projects",
        "category=porte"
      )
    ).toBe(true);
    expect(
      isNavPathActive(
        "/sites/santini/projects?category=porte",
        "/sites/santini/projects",
        "category=porte&edit=12"
      )
    ).toBe(true);
    expect(
      isNavPathActive(
        "/sites/santini/projects?category=porte",
        "/sites/santini/projects",
        "category=arredamento"
      )
    ).toBe(false);
  });

  it("treats a path without query as active on that path", () => {
    expect(
      isNavPathActive(
        "/sites/santini/projects",
        "/sites/santini/projects",
        "category=porte"
      )
    ).toBe(true);
  });
});
