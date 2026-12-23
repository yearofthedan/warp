import { type FileRule, wholeNumberOptions } from '../../../domain/rules/rule.ts';
import { withOrdinals } from '../../shared.ts';

const defaults = { max: 15 };

export const complexFunction: FileRule<typeof defaults> = {
  id: 'complex-function',
  defaults,
  parseOptions: wholeNumberOptions(defaults),
  check: ({ file, options }) =>
    withOrdinals(file.functions).flatMap(([fn, name]) => {
      if (!fn.complexity || fn.complexity.total <= options.max) return [];
      return [
        {
          rule: 'complex-function',
          key: `complex-function:${file.path}:${name}`,
          file: file.path,
          line: fn.line,
          value: fn.complexity.total,
          limit: options.max,
          message:
            `Function ${fn.name} in ${file.path}:${fn.line} has cognitive complexity ${fn.complexity.total} (limit ${options.max}). ` +
            'Find the separate ideas it holds and give each a function named for what it decides. ' +
            'Moving code out only to lower the score hides the problem.',
          details: { increments: fn.complexity.increments },
        },
      ];
    }),
};
