# CM-0060 — Main menu areas open their page, with no submenu in the sidebar

- Status: accepted (2026-12-21, the owner asked for it)
- Date: 2026-12-21
- Amends: [CM-0046](CM-0046-departments-menu.md) §1 (Departments no longer folds out), [CM-0047](CM-0047-department-sidebar-menus.md) §5 (the main menu lists no departments)
- Relates to: [CM-0039](CM-0039-full-page-menu-layout.md) (the full-page menu), [CM-0020](CM-0020-project-sidebar-menu.md) (the Project's own menu), ADR-0049 (submenus and the sidebar search)

## Context

In the sidebar layout three main-menu areas, **Departments**, **Workspace** and **Masters**, had a `>` arrow on the right of their row. The arrow folded a submenu of the area's screens out in the sidebar. Clicking the row's name opened the area's own page, where the same screens are cards on the right.

So each area offered its screens twice, in two different ways, and users were confused about which one to use. The owner asked to remove the arrow from the main menu only and let the row open the page, where the screens are picked from the cards.

## Decision

### 1. Departments, Workspace and Masters are plain rows

Each is one link, like Dashboard, Projects and Settings, to its page of cards (`/app/departments`, `/app/workspace`, `/app/masters`). The row has no arrow and nothing folds out under it.

### 2. The row stays lit on every page of the area

On a screen of the area (`/app/masters/materials`, `/app/workspace/central-store`, Manage Departments) the area's row carries the highlight, as a folded submenu's row did before, so the sidebar still says where you are.

### 3. The menu search still finds screens

While the sidebar search has a query, each matching area lists the screens it found under its row, grouped as before ("pay" lists Workspace → Payments → Central Payment and Party Balance), and the screen you are on is lit there. These are search results, not a submenu: they have no arrow and go away when the search is cleared or a row is picked. The matching rules are unchanged (`menu-filter.ts`, `departments-menu.ts`).

### 4. Other menus are unchanged

Only the main menu changes. A Project's menu (CM-0020) keeps its submenus and arrows, and a department's menu (CM-0047) keeps its Staff and HRMS groups that fold. Those menus have no page of cards to fall back on. The full-page menu layout (CM-0039) has no sidebar outside a Project and is unchanged.

## Consequences

- One click on Departments, Workspace or Masters now shows its page of cards. Reaching a screen from the sidebar takes two clicks (the row, then the card) instead of an arrow and a submenu entry, unless the search is used.
- `AreaNavMenu` no longer uses `Collapsible` or `SubmenuRow`. `SubmenuRow` stays for the Project menu.
- **Back to Main Menu** in a department's menu (CM-0047) leads to the Departments page, where Departments is lit rather than open.
