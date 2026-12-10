import { components } from '../../components.ts';
import { type FileRule, wholeNumberOptions } from '../../../domain/rules/rule.ts';
import { group, withOrdinals } from '../../shared.ts';

const defaults = { maxLines: 40 };

export const functionCohesion: FileRule<typeof defaults> = {
  id: 'function-cohesion',
  defaults,
  parseOptions: wholeNumberOptions(defaults),
  check: ({ file, options }) =>
    withOrdinals(file.functions).flatMap(([fn, name]) => {
      if (fn.lines <= options.maxLines) return [];
      const groups = components(fn.statements, ['code']).map(group);
      if (groups.length <= 1) return [];
      return [
        {
          rule: 'function-cohesion',
          key: `function-cohesion:${file.path}:${name}`,
          file: file.path,
          line: fn.line,
          value: groups.length,
          limit: 1,
          message:
            `Function ${fn.name} in ${file.path}:${fn.line} is ${fn.lines} lines (tripwire ${options.maxLines}) and its statements fall into ` +
            `${groups.length} groups that share no locals: ${groups.map((g) => `lines ${g.lines[0]}-${g.lines[1]}`).join('; ')}. ` +
            'Each group can become its own function.',
          details: { lines: fn.lines, tripwire: options.maxLines, groups },
        },
      ];
    }),
};
