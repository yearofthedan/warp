import { createHash } from 'node:crypto';
import { anchorAtChange, type Delta, diff } from '../domain/rules/diff.ts';
import type { Finding, Site } from '../domain/rules/rule.ts';
import type { ConfigData } from '../domain/config/data.ts';
import type { ProjectCheck } from './check.ts';
import type { ChangedLines, FindingsCache, Overlay, Repository } from './ports.ts';

export interface Range {
  base: string;
  head?: string;
  fromMergeBase: boolean;
}

export class InvalidRange extends Error {}

export const parseRange = (range: string): Range => {
  const match = /^(.+?)(\.\.\.|\.\.)(.*)$/.exec(range);
  const [base, separator, head] = match ? match.slice(1) : [range, '', ''];
  if (!base || base.includes('..') || head.includes('..'))
    throw new InvalidRange(`${range} is not a range: expected <base>, <base>..<head> or <base>...<head>`);
  return { base, ...(head ? { head } : {}), fromMergeBase: separator === '...' };
};

export interface BaseConfig {
  file: string;
  parse(text: string): ConfigData | undefined;
}

export interface DiffRequest {
  range: Range;
  root: string;
  project: ProjectCheck;
  configDigest?: string;
  toolDigest: string;
  sinceLastRun?: boolean;
  baseConfig?: BaseConfig;
}

const changedAt =
  (lines: readonly ChangedLines[]) =>
  ({ file, line }: Site): boolean =>
    lines.some((range) => range.file === file && range.from <= line && line <= range.to);

type Ports = { repository: Repository; cache: FindingsCache };

const baseOf = ({ base, head, fromMergeBase }: Range, repository: Repository): string =>
  fromMergeBase ? repository.mergeBase(base, head ?? 'HEAD') : base;

export const diffProject = (request: DiffRequest, ports: Ports): Delta =>
  anchorAtChange(compareProject(request, ports), () =>
    changedAt(ports.repository.changedLines(baseOf(request.range, ports.repository), request.range.head)),
  );

interface Context {
  request: DiffRequest;
  ports: Ports;
  configHash: string;
  base: string;
}

const compareProject = (request: DiffRequest, ports: Ports): Delta => {
  const { range, project, configDigest = '', sinceLastRun = false } = request;
  if (sinceLastRun && range.head !== undefined)
    throw new InvalidRange('a diff since the last run compares the working tree, so its range takes no <head>');
  const configHash = createHash('sha256')
    .update(JSON.stringify(project.config))
    .update(configDigest)
    .digest('hex')
    .slice(0, 16);
  const context = { request, ports, configHash, base: baseOf(range, ports.repository) };
  if (range.head !== undefined)
    return { ...diff(atCommit(context, context.base), atCommit(context, range.head)), loosened: loosened(context) };
  if (sinceLastRun) return sinceTheLastRun(context);
  const current = project.check(request.root);
  return { ...diff(atCommit(context, context.base), current), loosened: loosened(context) };
};

const overlaid = ({ request, ports }: Context, ref: string, run: (overlay: Overlay) => Finding[]): Finding[] => {
  const overlay = ports.repository.overlay(ports.repository.commit(ref), request.project.requiredFile);
  return overlay ? run(overlay) : [];
};

const atCommit = (context: Context, ref: string): Finding[] => {
  const { request, ports, configHash } = context;
  const { repository, cache } = ports;
  const key = `${request.toolDigest}-${configHash}-${repository.commit(ref)}-${repository.projectPath().replaceAll('/', '_')}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const findings = overlaid(context, ref, (overlay) => request.project.check(request.root, overlay));
  cache.set(key, findings);
  cache.prune((other) => other.startsWith(`${request.toolDigest}-`));
  return findings;
};

const loosened = (context: Context): Finding[] => {
  const { request, ports, base } = context;
  const { baseConfig, project, root, range } = request;
  const text = baseConfig && ports.repository.fileAt(ports.repository.commit(base), baseConfig.file);
  const config = text === undefined ? undefined : baseConfig!.parse(text);
  if (!config || JSON.stringify(config) === JSON.stringify(project.config)) return [];
  if (range.head === undefined) return project.loosened(root, config);
  return overlaid(context, range.head, (overlay) => project.loosened(root, config, overlay));
};

const sinceTheLastRun = (context: Context): Delta => {
  const { request, ports, configHash } = context;
  const { cache, repository } = ports;
  const current = request.project.check(request.root);
  const worktree = `${request.toolDigest}-${configHash}-last-run-${createHash('sha256').update(request.root).digest('hex').slice(0, 16)}-`;
  const lastRunKey = `${worktree}${repository.commit('HEAD')}`;
  const delta = diff(cache.get(lastRunKey) ?? atCommit(context, context.base), current);
  cache.set(lastRunKey, current);
  cache.prune((key) => key.startsWith(lastRunKey) || !key.startsWith(worktree));
  if (!request.baseConfig) return delta;
  const hidden = loosened(context);
  const shown = cache.get(`${lastRunKey}-loosened`) ?? [];
  cache.set(`${lastRunKey}-loosened`, hidden);
  return { ...delta, loosened: diff(shown, hidden).added };
};
