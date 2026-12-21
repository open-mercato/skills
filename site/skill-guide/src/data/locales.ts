import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import englishGuide from './guide.json';
import polish from './guide.pl.json';
import en from './ui.en.json';
import pl from './ui.pl.json';

export type Locale = 'en' | 'pl';
export const ui = { en, pl } satisfies Record<Locale, typeof en>;

export function skillDocUrl(name: string) {
  const overview = `docs/skills/${name}.md`;
  const source = `skills/${name}/SKILL.md`;
  const target = [overview, source].find(path => existsSync(resolve('../..', path)));
  if (!target) throw new Error(`No guide documentation found for ${name}`);
  return `https://github.com/open-mercato/skills/blob/main/${target}`;
}

export function getGuide(locale: Locale) {
  return {
    groups: englishGuide.groups.map(group => ({
      ...group,
      name: locale === 'pl' ? polish.groups[group.name as keyof typeof polish.groups] : group.name,
      skills: group.skills.map(skill => ({
        ...skill,
        docUrl: skillDocUrl(skill.name),
        ...(locale === 'pl' ? polish.skills[skill.name as keyof typeof polish.skills] : {}),
      })),
    })),
    phases: englishGuide.phases.map(phase => ({
      ...phase,
      key: phase.name,
      ...(locale === 'pl' ? polish.phases[phase.name as keyof typeof polish.phases] : {}),
    })),
  };
}
