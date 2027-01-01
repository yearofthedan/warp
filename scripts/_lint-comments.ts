import { definePlugin, defineRule } from 'vite-plus/lint/plugins';

const forms = [
  { prefix: 'simplified:', marker: '; upgrade when ' },
  { prefix: 'workaround:', marker: '; remove when ' },
];

const directive =
  /^(@ts-(expect-error|ignore|nocheck|check)|(oxlint|eslint)-(disable|enable)(-next-line|-line)?|prettier-ignore|oxfmt-ignore|biome-ignore|Stryker (disable|restore)|[cv]8 ignore|istanbul ignore|\/ <reference )/;

const vague =
  /\b(never|n\/a|tbd|todo|forever|ever|someday|eventually|maybe|perhaps|whenever|if|unless|unknown|always|tbc|needed)\b|^(-+|\?+|none|na|later|soon)$/i;

const joined = (comment: string) =>
  comment
    .split('\n')
    .map((line) => line.trim().replace(/^\*+/, '').trim())
    .filter((line) => line !== '')
    .join(' ');

export const problemWith = (comment: string): 'form' | 'vague' | undefined => {
  const text = joined(comment);
  if (directive.test(text)) return undefined;
  const form = forms.find(({ prefix }) => text.startsWith(prefix));
  if (form === undefined) return 'form';
  const at = text.lastIndexOf(form.marker);
  if (at < 0 || text.slice(form.prefix.length, at).trim() === '') return 'form';
  const ending = text
    .slice(at + form.marker.length)
    .replace(/\.$/, '')
    .trim();
  if (ending === '') return 'form';
  return vague.test(ending) ? 'vague' : undefined;
};

const rule = defineRule({
  meta: {
    messages: {
      form: 'A comment is "simplified: <the limit>; upgrade when <check>", "workaround: <the tool and version, and what it gets wrong>; remove when <check>" or a directive a tool reads.',
      vague:
        'The ending does not say when the comment can go: name a condition a reader can check and answer yes or no.',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.type === 'Shebang') continue;
          const messageId = problemWith(comment.value);
          if (messageId !== undefined) context.report({ loc: comment.loc, messageId });
        }
      },
    };
  },
});

export default definePlugin({
  meta: { name: 'comments' },
  rules: { form: rule },
});
