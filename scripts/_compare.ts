import { appendFileSync, existsSync, readFileSync } from 'node:fs';

type Finding = { rule: string; key: string; value: number };
type Module = { id: string; test?: boolean; files: string[]; looseFiles: string[] };
export type Run = { findings: Finding[]; modules: Module[] };
export type Comparison = { summary: string; differs: boolean; report: string };

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const oneLine = (text: string) => text.replace(/\s+/g, ' ');

const placements = (modules: Module[]) =>
  new Map(
    modules.flatMap((module) =>
      module.files.map((file) => {
        const mark = module.looseFiles.includes(file) ? ' (loose)' : module.test ? ' (test)' : '';
        return [file, `${module.id}${mark}`] as const;
      }),
    ),
  );

const findingLines = (base: Finding[], head: Finding[]) => {
  const was = new Map(base.map((finding) => [finding.key, finding.value]));
  const now = new Map(head.map((finding) => [finding.key, finding.value]));
  return {
    added: [...now].filter(([key]) => !was.has(key)).map(([key, value]) => `+ ${key} (${value})`),
    removed: [...was].filter(([key]) => !now.has(key)).map(([key, value]) => `- ${key} (${value})`),
    changed: [...now]
      .filter(([key, value]) => was.has(key) && was.get(key) !== value)
      .map(([key, value]) => `! ${key} (${was.get(key)} → ${value})`),
  };
};

const movedLines = (base: Module[], head: Module[]) => {
  const was = placements(base);
  const now = placements(head);
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((file) => was.get(file) !== now.get(file))
    .map((file) => `! ${file} (${was.get(file) ?? 'not read'} → ${now.get(file) ?? 'not read'})`);
};

const section = (title: string, lines: string[]) =>
  lines.length === 0 ? [] : ['', `### ${title}`, '', '```diff', ...lines.map(oneLine).sort(), '```'];

export const compare = (base: Run, head: Run, baseName: string): Comparison => {
  const { added, removed, changed } = findingLines(base.findings, head.findings);
  const moved = movedLines(base.modules, head.modules);
  const over = `over the source at ${baseName}, which gives ${plural(base.findings.length, 'finding')} in ${plural(placements(base.modules).size, 'file')}`;
  const differs = [added, removed, changed, moved].some((lines) => lines.length > 0);
  const summary = differs
    ? `This change adds ${plural(added.length, 'finding')}, removes ${removed.length}, changes the value of ${changed.length} and moves ${plural(moved.length, 'file')} to another module, ${over}.`
    : `This change alters no finding and moves no file, ${over}.`;
  const report = [
    '## Warp compared with its base',
    '',
    summary,
    ...section('Findings added', added),
    ...section('Findings removed', removed),
    ...section('Values changed', changed),
    ...section('Files moved', moved),
  ].join('\n');
  return { summary, differs, report };
};

export const failed = (error: string, baseName: string): Comparison => {
  const summary = `This change's warp could not check the source at ${baseName}, so nothing was compared.`;
  const report = ['## Warp compared with its base', '', summary, '', '```text', error.trim(), '```'].join('\n');
  return { summary, differs: true, report };
};

const main = () => {
  const [, , folder, baseName] = process.argv;
  const read = (name: string) => readFileSync(`${folder}/${name}`, 'utf8');
  const run = (side: string): Run => ({
    findings: JSON.parse(read(`${side}-check.json`)).findings,
    modules: JSON.parse(read(`${side}-model.json`)).modules,
  });
  const { summary, differs, report } = existsSync(`${folder}/head-model.json`)
    ? compare(run('base'), run('head'), baseName)
    : failed(read('head-error'), baseName);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  if (process.env.GITHUB_ACTIONS === 'true' && differs)
    console.log(`::notice title=Warp compared with its base::${summary} The run's summary has the detail.`);
};

if (import.meta.main) main();
