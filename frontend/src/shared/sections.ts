/**
 * Shared helpers for URL-driven consoles.
 *
 * Each console declares its screens once (`{ name, slug }`) and generates both
 * its route table and its ConsoleShell `<NavLink>` list from that one list, so a
 * nav click and a typed URL always land on the same screen. The screens' own
 * section names stay unchanged, so no screen component has to be rewritten.
 */
import type { ReactNode } from 'react';
import type { NavItem } from './ui';

/**
 * One console screen: the human section name, its URL slug relative to the
 * space home (omit it for the home screen, e.g. Overview) and an optional
 * visible nav label that differs from the name.
 */
export type SectionEntry = {
  name: string;
  slug?: string;
  label?: string;
  end?: boolean;
};

export type SectionRouting = ReturnType<typeof createSectionRouting>;

/**
 * @param prefix   space home, e.g. '/recruiter'
 * @param sections console screens in display order
 */
export function createSectionRouting(prefix: string, sections: SectionEntry[]) {
  const byName = new Map(sections.map((section) => [section.name, section]));
  const bySlug = new Map(sections.filter((section) => section.slug).map((section) => [section.slug!, section.name]));

  function pathForSection(section: SectionEntry) {
    return section.slug ? `${prefix}/${section.slug}` : prefix;
  }

  return {
    prefix,
    sections,
    /** Full URL of a section ('Jobs' -> '/recruiter/jobs'). */
    pathFor(section: string) {
      const entry = byName.get(section);
      return entry ? pathForSection(entry) : prefix;
    },
    /**
     * Top-level section for a pathname, or null when the path is not a screen
     * in this space (so a caller can hand it to the 404 page instead of
     * silently showing the home screen).
     */
    sectionFor(pathname: string): string | null {
      const trimmed = pathname.replace(/\/+$/, '') || '/';
      if (trimmed === prefix) return sections.find((section) => !section.slug)?.name ?? null;
      if (!trimmed.startsWith(`${prefix}/`)) return null;
      return bySlug.get(trimmed.slice(prefix.length + 1)) ?? null;
    },
    /** Nav list for {@link ConsoleShell}, in display order, with real URLs. */
    navItems(mapping: (section: SectionEntry) => { icon: ReactNode; badge?: number | string; hint?: string }): NavItem[] {
      return sections.map((section) => ({
        key: section.name,
        path: pathForSection(section),
        label: section.label ?? section.name,
        end: section.end ?? !section.slug,
        ...mapping(section),
      }));
    },
  };
}

/**
 * Nested route path for a section, relative to its space ('' for the home).
 * Overview -> index, Jobs -> 'jobs', Post a job -> 'jobs/new'.
 */
export function routeFor(section: SectionEntry) {
  return section.slug ?? '';
}
